import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { storageBucket } from "@/lib/env";
import { labelInstructions } from "@/lib/media/label-spec";
import type { Creative } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { LabelEditorPanel } from "./panel";

export const dynamic = "force-dynamic";

type LabelAssetRow = {
  id: string;
  file_path: string;
  label_text: string;
  label_position: string;
  coverage_percent: number | null;
  created_at: string;
};

export default async function LabelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const { id } = await params;
  const [creativeResult, assetsResult] = await Promise.all([
    context.supabase.from("creatives").select("*").eq("id", id).maybeSingle(),
    context.supabase
      .from("label_fix_assets")
      .select("id, file_path, label_text, label_position, coverage_percent, created_at")
      .eq("creative_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (!creativeResult.data) {
    notFound();
  }

  const creative = creativeResult.data as Creative;
  const assets = (assetsResult.data ?? []) as LabelAssetRow[];

  const isImage = creative.source_type === "image" || creative.source_type === "screenshot";

  let signedUrl: string | null = null;
  if (isImage && creative.file_path) {
    const { data } = await context.supabase.storage
      .from(storageBucket)
      .createSignedUrl(creative.file_path, 60 * 30);
    signedUrl = data?.signedUrl ?? null;
  }

  const instructions = labelInstructions({
    sourceType: creative.source_type,
    labelText: "AI-Generated",
    disclosure: null,
  });

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin}>
      <div className="mx-auto max-w-6xl">
        <Link
          href={`/creatives/${id}/report`}
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to report
        </Link>

        <header className="mt-6">
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            AI label
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Apply a compliant label
          </h1>
          <p className="mt-3 max-w-2xl text-sm md:text-base text-muted-foreground">
            {creative.title ?? "Untitled creative"} · {creative.source_type}
          </p>
        </header>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          {isImage && signedUrl ? (
            <LabelEditorPanel
              creativeId={id}
              imageUrl={signedUrl}
              fileName={creative.file_path?.split("/").pop() ?? `${id}.png`}
            />
          ) : (
            <div>
              <h2 className="text-base md:text-lg font-semibold">
                Labelling requirements for {creative.source_type}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {isImage
                  ? "This creative has no stored image file to label."
                  : "Video and audio labels carry timing and placement requirements that have to be applied in your editing tool. Apply the following, then upload the labelled version as a new creative."}
              </p>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm">
                {instructions.map((instruction) => (
                  <li key={instruction}>{instruction}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {assets.length > 0 ? (
          <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Saved labelled versions</h2>
            <ul className="mt-4 divide-y divide-border border-t border-border">
              {assets.map((asset) => (
                <li key={asset.id} className="py-3 text-sm">
                  <p className="font-medium">{asset.label_text}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {asset.label_position} ·{" "}
                    {asset.coverage_percent !== null
                      ? `${asset.coverage_percent}% coverage`
                      : "coverage not recorded"}{" "}
                    · {formatDate(asset.created_at)}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">
              Every labelled version is kept in the evidence vault next to the
              original.
            </p>
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
