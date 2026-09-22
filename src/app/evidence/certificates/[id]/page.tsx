import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck, ShieldAlert } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { PrintButton } from "@/components/print-button";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { verifyChain, verifyPayloadSignature } from "@/lib/evidence/integrity";
import { formatDate, titleCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

type CertificateRow = {
  id: string;
  reference_code: string;
  entity_type: string;
  entity_id: string;
  content_hash: string | null;
  hash_algorithm: string;
  observed_at: string | null;
  captured_at: string;
  issued_at: string;
  chain_from_index: number | null;
  chain_to_index: number | null;
  payload: Record<string, unknown> & {
    assessment?: {
      manipulation_indication?: string | null;
      impersonation_indication?: string | null;
      confidence_note?: string | null;
    };
    attests?: string;
    does_not_attest?: string;
    media_title?: string | null;
    media_type?: string | null;
    source_url?: string | null;
    subject_name?: string | null;
  };
  payload_signature: string | null;
  signature_algorithm: string | null;
};

export default async function CertificatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const { id } = await params;
  const { data } = await context.supabase
    .from("evidence_certificates")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const certificate = data as CertificateRow;

  // Both checks run at view time rather than being trusted from storage: a
  // certificate that says it is valid without re-verifying is worth nothing.
  const signatureValid = verifyPayloadSignature(
    certificate.payload,
    certificate.payload_signature,
  );

  const { data: auditRows } = await context.supabase
    .from("audit_logs")
    .select(
      "organization_id, actor_id, actor_name, actor_role, action, entity_type, entity_id, metadata, created_at, chain_index, previous_hash, entry_hash",
    )
    .not("chain_index", "is", null)
    .lte("chain_index", certificate.chain_to_index ?? 0)
    .order("chain_index", { ascending: true });

  const chain = verifyChain(auditRows ?? []);
  const assessment = certificate.payload.assessment ?? {};

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/evidence">
      <article className="mx-auto max-w-3xl">
        <div className="no-print mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <Link
            href="/evidence/forensics"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Assessments
          </Link>
          <PrintButton />
        </div>

        <header className="rounded-lg border border-border bg-surface p-4 md:p-6">
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Evidence certificate
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            {certificate.reference_code}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Issued {formatDate(certificate.issued_at)}
          </p>
        </header>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">What this certifies</h2>
          <p className="mt-3 text-sm leading-7">{certificate.payload.attests}</p>
          <h3 className="mt-5 text-sm font-semibold">What it does not certify</h3>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            {certificate.payload.does_not_attest}
          </p>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">Preserved item</h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <Row label="Media" value={certificate.payload.media_title ?? "Untitled"} />
            <Row label="Type" value={certificate.payload.media_type ?? "Not recorded"} />
            <Row label="Subject" value={certificate.payload.subject_name ?? "Not stated"} />
            <Row label="Source" value={certificate.payload.source_url ?? "Not recorded"} />
            <Row
              label="Observed on platform"
              value={certificate.observed_at ? formatDate(certificate.observed_at) : "Not recorded"}
            />
            <Row label="Preserved" value={formatDate(certificate.captured_at)} />
          </dl>
          <p className="mt-4 break-all rounded-md border border-border bg-background p-3 font-mono text-xs">
            {certificate.hash_algorithm.toUpperCase()}: {certificate.content_hash}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Recompute this hash over the file you hold to confirm it is the same
            one that was preserved.
          </p>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">Assessment recorded at issue</h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <Row
              label="Manipulation"
              value={titleCase(assessment.manipulation_indication ?? "inconclusive")}
            />
            <Row
              label="Impersonation"
              value={titleCase(assessment.impersonation_indication ?? "inconclusive")}
            />
          </dl>
          {assessment.confidence_note ? (
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              {assessment.confidence_note}
            </p>
          ) : null}
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">Integrity checks</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Re-run each time this page is opened, not read from storage.
          </p>

          <div className="mt-4 space-y-3">
            <CheckRow
              ok={signatureValid}
              label="Certificate signature"
              okText={`Valid (${certificate.signature_algorithm})`}
              failText={
                certificate.payload_signature
                  ? "Does not match — the certificate or the signing key has changed"
                  : "Unsigned — no signing key was configured when this was issued"
              }
            />
            <CheckRow
              ok={chain.intact}
              label={`Audit chain (${chain.checked} entries)`}
              okText="Intact — no entry altered or removed"
              failText={`${chain.brokenAt.length} altered, ${chain.missing.length} missing`}
            />
          </div>

          <p className="mt-5 rounded-md border border-border bg-surface-strong p-4 text-xs leading-6 text-muted-foreground">
            The signature is an HMAC produced by this system, which shows the
            certificate was issued here and has not been edited since. It is not
            a digital signature under the Information Technology Act — that
            requires a Digital Signature Certificate from a licensed Certifying
            Authority.
          </p>
        </section>
      </article>
    </AppShell>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm">{value}</dd>
    </div>
  );
}

function CheckRow({
  ok,
  label,
  okText,
  failText,
}: {
  ok: boolean;
  label: string;
  okText: string;
  failText: string;
}) {
  const Icon = ok ? ShieldCheck : ShieldAlert;

  return (
    <div className="flex items-start gap-3 rounded-md border border-border bg-background p-3">
      <Icon
        className={`mt-0.5 h-4 w-4 shrink-0 ${ok ? "text-accent" : "text-danger"}`}
        aria-hidden="true"
      />
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className={`mt-1 text-sm ${ok ? "text-muted-foreground" : "text-danger"}`}>
          {ok ? okText : failText}
        </p>
      </div>
    </div>
  );
}
