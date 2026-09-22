import { languageName } from "@/lib/ai/languages";
import type { AnalysisReport } from "@/lib/types";
import { titleCase } from "@/lib/utils";

/**
 * Plain-text summary of a compliance report, sized for a chat message.
 *
 * Used for WhatsApp replies and alert notifications, so the wording stays
 * within the product's safety boundary: risk detection, never approval.
 */

const riskEmoji: Record<string, string> = {
  low: "🟢",
  medium: "🟡",
  high: "🔴",
};

export function formatRiskCard({
  title,
  report,
  reportUrl,
  detectedLanguage,
}: {
  title: string;
  report: AnalysisReport;
  reportUrl?: string | null;
  detectedLanguage?: string | null;
}) {
  const lines: string[] = [];
  const language = detectedLanguage ?? report.detected_language ?? null;

  lines.push(`${riskEmoji[report.risk_level] ?? "⚪"} ${report.risk_level.toUpperCase()} RISK`);
  lines.push(title);

  if (language) {
    lines.push(`Language: ${languageName(language)}`);
  }

  const flags = [
    report.ai_label_required ? "AI label likely required" : null,
    report.mcmc_review_likely_required ? "MCMC pre-certification likely required" : null,
    report.human_review_required ? "Human review required" : null,
  ].filter(Boolean);

  if (flags.length > 0) {
    lines.push("", ...flags.map((flag) => `• ${flag}`));
  }

  if (report.risk_categories.length > 0) {
    lines.push("", `Flags: ${report.risk_categories.map(titleCase).join(", ")}`);
  }

  const topIssues = report.issues.slice(0, 3);
  if (topIssues.length > 0) {
    lines.push("", "Issues:");
    for (const issue of topIssues) {
      lines.push(`• [${issue.severity}] ${issue.rule_title}: ${issue.explanation}`);
    }

    if (report.issues.length > topIssues.length) {
      lines.push(`• +${report.issues.length - topIssues.length} more in the full report`);
    }
  }

  const rewrites = report.original_language_rewrites?.length
    ? report.original_language_rewrites
    : report.safe_rewrite_suggestions;

  if (rewrites.length > 0) {
    lines.push("", "Suggested fixes:");
    for (const rewrite of rewrites.slice(0, 3)) {
      lines.push(`• ${rewrite}`);
    }
  }

  if (reportUrl) {
    lines.push("", `Full report: ${reportUrl}`);
  }

  lines.push(
    "",
    "AI-assisted risk detection only. Human legal/compliance review is required before publishing.",
  );

  return lines.join("\n");
}

export function appBaseUrl() {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : null) ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null);

  return configured?.replace(/\/+$/, "") ?? null;
}

export function reportUrlFor(creativeId: string) {
  const base = appBaseUrl();
  return base ? `${base}/creatives/${creativeId}/report` : null;
}
