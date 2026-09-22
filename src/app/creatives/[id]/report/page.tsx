import Link from "next/link";
import { ArrowLeft, CheckCircle2, Scale } from "lucide-react";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { PrintButton } from "@/components/print-button";
import { RiskBadge, StatusBadge } from "@/components/badge";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { languageName, languageNativeName } from "@/lib/ai/languages";
import { approvedRiskCategories } from "@/lib/ai/schemas";
import { storageBucket } from "@/lib/env";
import { requireUser } from "@/lib/auth";
import type { AnalysisReport, Creative, RiskLevel } from "@/lib/types";
import { formatDate, titleCase } from "@/lib/utils";
import { saveHumanReview } from "./actions";

export const dynamic = "force-dynamic";

type AnalysisRow = {
  id: string;
  risk_level: RiskLevel;
  risk_categories: string[];
  ai_label_required: boolean;
  mcmc_review_likely_required: boolean;
  issues: AnalysisReport["issues"];
  safe_rewrite_suggestions: string[];
  human_review_required: boolean;
  final_recommendation: string;
  report: AnalysisReport;
  model_name: string | null;
  prompt_version: string | null;
  created_at: string;
};

type HumanReview = {
  id: string;
  reviewer_name: string | null;
  reviewer_role: string | null;
  decision: string;
  notes: string | null;
  created_at: string;
};

type ContextLink = {
  id: string;
  rank: number;
  similarity: number;
  quoted_context: string;
  knowledge_chunks: {
    section_heading: string;
    subsection_heading: string | null;
    knowledge_sources: {
      title: string;
      source_path: string;
      source_type: string;
    } | null;
  } | null;
};

type RawContextLink = Omit<ContextLink, "knowledge_chunks"> & {
  knowledge_chunks:
    | (Omit<NonNullable<ContextLink["knowledge_chunks"]>, "knowledge_sources"> & {
        knowledge_sources:
          | NonNullable<NonNullable<ContextLink["knowledge_chunks"]>["knowledge_sources"]>
          | NonNullable<NonNullable<ContextLink["knowledge_chunks"]>["knowledge_sources"]>[];
      })
    | Array<
        Omit<NonNullable<ContextLink["knowledge_chunks"]>, "knowledge_sources"> & {
          knowledge_sources:
            | NonNullable<NonNullable<ContextLink["knowledge_chunks"]>["knowledge_sources"]>
            | NonNullable<NonNullable<ContextLink["knowledge_chunks"]>["knowledge_sources"]>[];
        }
      >
    | null;
};

function issueRuleTitle(issue: AnalysisReport["issues"][number]) {
  const legacy = issue as AnalysisReport["issues"][number] & { rule?: string };
  return issue.rule_title ?? legacy.rule ?? "Compliance rule";
}

function issueRuleSource(issue: AnalysisReport["issues"][number]) {
  return issue.rule_source ?? "Compliance guidance";
}

function isVideoCreative(creative: Creative) {
  return creative.source_type === "video" || creative.file_type?.startsWith("video/");
}

export default async function CreativeReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const { id } = await params;
  const [creativeResult, analysisResult, reviewsResult] = await Promise.all([
    context.supabase.from("creatives").select("*").eq("id", id).maybeSingle(),
    context.supabase
      .from("analysis_results")
      .select("*")
      .eq("creative_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    context.supabase
      .from("human_reviews")
      .select("*")
      .eq("creative_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (!creativeResult.data) {
    notFound();
  }

  const creative = creativeResult.data as Creative;
  const analysis = analysisResult.data as AnalysisRow | null;
  const reviews = (reviewsResult.data ?? []) as HumanReview[];
  const reportLanguage =
    analysis?.report?.detected_language ?? creative.detected_language ?? creative.language ?? null;
  const originalLanguageRewrites = (analysis?.report?.original_language_rewrites ?? []).filter(
    (suggestion) => suggestion.trim().length > 0,
  );
  const contextLinksResult = analysis
    ? await context.supabase
        .from("analysis_context_links")
        .select(
          "id, rank, similarity, quoted_context, knowledge_chunks(section_heading, subsection_heading, knowledge_sources(title, source_path, source_type))",
        )
        .eq("analysis_result_id", analysis.id)
        .order("rank", { ascending: true })
    : { data: [] };
  const contextLinks = ((contextLinksResult.data ?? []) as unknown as RawContextLink[])
    .map((link) => {
      const chunk = Array.isArray(link.knowledge_chunks)
        ? link.knowledge_chunks[0]
        : link.knowledge_chunks;
      const source = chunk
        ? Array.isArray(chunk.knowledge_sources)
          ? chunk.knowledge_sources[0]
          : chunk.knowledge_sources
        : null;

      return {
        ...link,
        knowledge_chunks: chunk ? { ...chunk, knowledge_sources: source ?? null } : null,
      };
    }) as ContextLink[];
  let signedFileUrl: string | null = null;

  if (creative.file_path) {
    const { data } = await context.supabase.storage
      .from(storageBucket)
      .createSignedUrl(creative.file_path, 60 * 10);
    signedFileUrl = data?.signedUrl ?? null;
  }

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin}>
      <article className="mx-auto max-w-5xl">
        <div className="no-print mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to dashboard
          </Link>
          <PrintButton />
        </div>

        <header className="rounded-lg border border-border bg-surface p-4 md:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
                Printable compliance report
              </p>
              <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
                {creative.title ?? "Untitled creative"}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Created {formatDate(creative.created_at)} · Source{" "}
                {creative.source_type}
                {reportLanguage ? ` · Language ${languageName(reportLanguage)}` : ""}
                {creative.intake_channel && creative.intake_channel !== "web"
                  ? ` · via ${titleCase(creative.intake_channel)}`
                  : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge value={creative.status} />
              {analysis ? <RiskBadge level={analysis.risk_level} /> : null}
            </div>
          </div>

          <div className="mt-6 rounded-md border border-border bg-surface-strong p-4 text-sm leading-6 text-muted-foreground">
            AI-assisted review only. Human legal/compliance review is required
            before publishing, filing complaints, or taking legal action. This
            report must not be treated as proof of compliance or legal approval.
          </div>
        </header>

        {creative.extracted_text || creative.transcript ? (
          <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">
              Extracted content
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Read from the uploaded media in its original script
              {reportLanguage ? ` (${languageNativeName(reportLanguage)})` : ""}. The
              review is based on this text.
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {creative.extracted_text ? (
                <ExtractedBlock label="On-screen text" value={creative.extracted_text} />
              ) : null}
              {creative.transcript ? (
                <ExtractedBlock label="Spoken transcript" value={creative.transcript} />
              ) : null}
              {creative.english_gloss ? (
                <ExtractedBlock
                  label="English gloss"
                  value={creative.english_gloss}
                  className="md:col-span-2"
                />
              ) : null}
            </div>
          </section>
        ) : null}

        {analysis ? (
          <div className="mt-6 grid gap-6">
            <section className="grid gap-4 md:grid-cols-3">
              <Flag
                label="AI label required"
                value={analysis.ai_label_required ? "Likely" : "Not flagged"}
                action={
                  analysis.ai_label_required ? (
                    <Link
                      href={`/creatives/${creative.id}/label`}
                      className="no-print mt-3 inline-flex rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-surface-strong"
                    >
                      Apply a compliant label
                    </Link>
                  ) : null
                }
              />
              <Flag
                label="MCMC review"
                value={
                  analysis.mcmc_review_likely_required ? "Likely needed" : "Not flagged"
                }
              />
              <Flag
                label="Human review"
                value={analysis.human_review_required ? "Required" : "Still advised"}
              />
            </section>

            <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
              <h2 className="text-base md:text-lg font-semibold">Risk categories</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {analysis.risk_categories.map((category) => (
                  <StatusBadge key={category} value={category} />
                ))}
              </div>
            </section>

            <section className="rounded-lg border border-border bg-surface">
              <div className="border-b border-border px-4 md:px-6 py-4">
                <h2 className="text-base md:text-lg font-semibold">Issues and fixes</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-surface-strong text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Severity</th>
                      <th className="px-4 py-3 font-medium">Rule</th>
                      <th className="px-4 py-3 font-medium">Evidence</th>
                      <th className="px-4 py-3 font-medium">Suggested fix</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {analysis.issues.length > 0 ? (
                      analysis.issues.map((issue) => (
                        <tr key={`${issueRuleTitle(issue)}-${issue.evidence}`}>
                          <td className="px-4 py-3">
                            <RiskBadge level={issue.severity} />
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium">{issueRuleTitle(issue)}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {issueRuleSource(issue)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {issue.evidence}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {issue.suggested_fix}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-8 text-center text-muted-foreground"
                        >
                          No major issues were flagged by the mock checker.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="grid gap-6 md:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface p-4 md:p-6">
                <h2 className="text-base md:text-lg font-semibold">Suggested rewrites</h2>
                <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                  {analysis.safe_rewrite_suggestions.map((suggestion) => (
                    <li key={suggestion} className="flex gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                        aria-hidden="true"
                      />
                      <span>{suggestion}</span>
                    </li>
                  ))}
                </ul>
                {originalLanguageRewrites.length > 0 ? (
                  <div className="mt-5 border-t border-border pt-4">
                    <h3 className="text-sm font-semibold">
                      Ready to publish in {languageNativeName(reportLanguage)}
                    </h3>
                    <ul className="mt-3 space-y-3 text-sm">
                      {originalLanguageRewrites.map((suggestion) => (
                        <li
                          key={suggestion}
                          className="rounded-md border border-border bg-background p-3 leading-6"
                        >
                          {suggestion}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <div className="rounded-lg border border-border bg-surface p-4 md:p-6">
                <h2 className="text-base md:text-lg font-semibold">Final recommendation</h2>
                <p className="mt-4 text-sm leading-6 text-muted-foreground">
                  {analysis.final_recommendation}
                </p>
                <p className="mt-4 text-xs text-muted-foreground">
                  Model: {analysis.model_name ?? "unknown"} · Prompt:{" "}
                  {analysis.prompt_version ?? "unknown"}
                </p>
              </div>
            </section>

            <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
              <h2 className="text-base md:text-lg font-semibold">Retrieved source context</h2>
              {contextLinks.length > 0 ? (
                <div className="mt-4 grid gap-3">
                  {contextLinks.map((link) => {
                    const chunk = link.knowledge_chunks;
                    const source = chunk?.knowledge_sources;

                    return (
                      <div
                        key={link.id}
                        className="rounded-md border border-border bg-surface-strong p-4"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <StatusBadge value={`rank ${link.rank}`} />
                          <span className="font-medium">
                            {source?.title ?? "Knowledge source"}
                          </span>
                          <span className="text-muted-foreground">
                            {chunk?.section_heading ?? "Section"} · similarity{" "}
                            {Number(link.similarity).toFixed(3)}
                          </span>
                        </div>
                        {source?.source_path ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            {source.source_type} · {source.source_path}
                          </p>
                        ) : null}
                        <p className="mt-3 text-sm leading-6 text-muted-foreground">
                          {link.quoted_context}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  No RAG source context was linked to this report. Run ingestion and
                  configure embeddings to enable citations.
                </p>
              )}
            </section>
          </div>
        ) : (
          <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
            No analysis report exists for this creative.
          </section>
        )}

        <section className="no-print mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="text-base md:text-lg font-semibold">Human review</h2>
          </div>
          <form action={saveHumanReview} className="mt-5 grid gap-4 md:grid-cols-2">
            <input type="hidden" name="creative_id" value={creative.id} />
            <label className="block">
              <span className="text-sm font-medium">Reviewer name</span>
              <input
                name="reviewer_name"
                defaultValue={context.profile.full_name ?? ""}
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Reviewer role</span>
              <input
                name="reviewer_role"
                defaultValue={context.profile.role}
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="block md:col-span-2">
              <span className="text-sm font-medium">Decision</span>
              <select
                name="decision"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                defaultValue="legal_review"
              >
                <option value="approved">Approve</option>
                <option value="rejected">Reject</option>
                <option value="needs_revision">Request revision</option>
                <option value="legal_review">Send to legal review</option>
              </select>
            </label>
            <label className="block md:col-span-2">
              <span className="text-sm font-medium">Notes</span>
              <textarea
                name="notes"
                rows={4}
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                placeholder="Record review reasoning, evidence checked, or revision instructions."
              />
            </label>

            {analysis ? (
              <fieldset className="md:col-span-2 rounded-md border border-border bg-background p-4">
                <legend className="px-1 text-sm font-medium">
                  Correct the assessment
                </legend>
                <p className="text-xs text-muted-foreground">
                  Only fill in what you would change. A field left blank records
                  no view and is not counted as agreement.
                </p>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-sm font-medium">
                      Risk level{" "}
                      <span className="text-muted-foreground">
                        (model said {analysis.risk_level})
                      </span>
                    </span>
                    <select
                      name="corrected_risk_level"
                      defaultValue=""
                      className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2"
                    >
                      <option value="">No change</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium">
                      AI label required{" "}
                      <span className="text-muted-foreground">
                        (model said {analysis.ai_label_required ? "yes" : "no"})
                      </span>
                    </span>
                    <select
                      name="corrected_ai_label_required"
                      defaultValue=""
                      className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2"
                    >
                      <option value="">No change</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium">
                      MCMC review likely{" "}
                      <span className="text-muted-foreground">
                        (model said{" "}
                        {analysis.mcmc_review_likely_required ? "yes" : "no"})
                      </span>
                    </span>
                    <select
                      name="corrected_mcmc_required"
                      defaultValue=""
                      className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2"
                    >
                      <option value="">No change</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium">Why</span>
                    <input
                      name="correction_rationale"
                      placeholder="One line, for the record"
                      className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2"
                    />
                  </label>
                </div>

                <div className="mt-4">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      name="categories_reviewed"
                      value="yes"
                      className="h-4 w-4"
                    />
                    I reviewed the flags below and the ticked set is correct
                  </label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Leave unticked to record no view on the flags. Ticking with
                    nothing selected records that none apply.
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {approvedRiskCategories
                      .filter((category) => category !== "safe")
                      .map((category) => (
                        <label
                          key={category}
                          className="flex items-start gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            name="corrected_risk_categories"
                            value={category}
                            defaultChecked={analysis.risk_categories.includes(category)}
                            className="mt-1 h-4 w-4"
                          />
                          <span>{titleCase(category)}</span>
                        </label>
                      ))}
                  </div>
                </div>
              </fieldset>
            ) : null}
            <div className="md:col-span-2">
              <SubmitButton
                pendingLabel="Saving..."
                className="rounded-md bg-accent px-5 py-2 font-semibold text-accent-foreground"
              >
                Save human review
              </SubmitButton>
            </div>
          </form>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">Review history</h2>
          <div className="mt-4 divide-y divide-border">
            {reviews.length > 0 ? (
              reviews.map((review) => (
                <div key={review.id} className="py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={review.decision} />
                    <span className="text-sm text-muted-foreground">
                      {review.reviewer_name ?? "Reviewer"} ·{" "}
                      {review.reviewer_role ?? "role not set"} ·{" "}
                      {formatDate(review.created_at)}
                    </span>
                  </div>
                  {review.notes ? (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {review.notes}
                    </p>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                No human review decisions have been recorded yet.
              </p>
            )}
          </div>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">Original content</h2>
          {creative.raw_text ? (
            <pre className="mt-4 whitespace-pre-wrap rounded-md bg-surface-strong p-4 text-sm leading-6">
              {creative.raw_text}
            </pre>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              No pasted text was submitted.
            </p>
          )}
          {signedFileUrl ? (
            <div className="mt-4">
              {isVideoCreative(creative) ? (
                <video
                  controls
                  preload="metadata"
                  className="aspect-video w-full rounded-md border border-border bg-black"
                >
                  <source
                    src={signedFileUrl}
                    type={creative.file_type ?? "video/mp4"}
                  />
                </video>
              ) : null}
              <a
                href={signedFileUrl}
                className="mt-3 inline-flex text-sm font-medium text-accent"
              >
                Open uploaded file
              </a>
            </div>
          ) : null}
        </section>
      </article>
    </AppShell>
  );
}

function ExtractedBlock({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 whitespace-pre-wrap rounded-md border border-border bg-background p-3 text-sm leading-7">
        {value}
      </p>
    </div>
  );
}

function Flag({
  label,
  value,
  action,
}: {
  label: string;
  value: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 md:p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-lg font-semibold">{titleCase(value)}</p>
      {action}
    </div>
  );
}
