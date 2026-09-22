import type { AnalysisIssue, AnalysisReport, SourceType } from "@/lib/types";

type AnalyzeInput = {
  title?: string | null;
  rawText?: string | null;
  sourceType: SourceType;
  hasFile: boolean;
  language?: string | null;
};

const claimWords = ["guaranteed", "exposed", "scam", "corrupt", "traitor"];
const aiWords = ["ai generated", "synthetic", "deepfake", "edited", "morphed"];
const mcmcWords = ["vote for", "elect", "support", "campaign", "advertisement"];
const sensitiveWords = ["caste", "religion", "temple", "mosque", "church"];
const votingWords = ["polling date", "voting date", "evm", "booth", "polling place"];
const manipulatedWords = ["deepfake", "morphed", "manipulated", "fabricated", "fake screenshot"];

function includesAny(text: string, words: string[]) {
  return words.some((word) => text.includes(word));
}

export function analyzeCreativeMock(input: AnalyzeInput): AnalysisReport {
  const text = `${input.title ?? ""} ${input.rawText ?? ""}`.toLowerCase();
  const issues: AnalysisIssue[] = [];
  const categories = new Set<AnalysisReport["risk_categories"][number]>();

  if (input.hasFile && input.sourceType !== "text" && !includesAny(text, aiWords)) {
    categories.add("ai_label_missing");
    categories.add("synthetic_content_disclosure_needed");
    issues.push({
      rule_source: "ECI AI/Synthetic Content Labelling Advisory",
      rule_title: "Labelling Requirements",
      evidence: "Uploaded media does not include an explicit AI/synthetic disclosure in the submitted text.",
      explanation:
        "Campaign media that is AI-generated, digitally enhanced, or synthetic may need a clear disclosure before publication.",
      suggested_fix:
        "Add a visible disclosure such as 'AI-assisted/digitally edited creative' when applicable and keep internal records.",
      severity: "medium",
    });
  }

  if (includesAny(text, mcmcWords) || input.sourceType !== "text") {
    categories.add("mcmc_review_likely_required");
    issues.push({
      rule_source: "MCMC Pre-Certification Guidelines",
      rule_title: "Political Advertisement Pre-Certification",
      evidence: "The creative appears to be political promotional material or campaign media.",
      explanation:
        "Political advertisements on electronic, digital, and social platforms may need MCMC pre-certification before use.",
      suggested_fix:
        "Route this item through the MCMC checklist and record platform, publish date, candidate/party, and approval status.",
      severity: "medium",
    });
  }

  if (includesAny(text, claimWords)) {
    categories.add("uncited_claim");
    categories.add("misinformation_risk");
    issues.push({
      rule_source: "ECI Model Code of Conduct",
      rule_title: "General Conduct - Unverified Allegations",
      evidence: "The content includes strong claims or accusations that may need evidence.",
      explanation:
        "Unverified claims can create misinformation and legal/compliance risk if published without substantiation.",
      suggested_fix:
        "Attach citations, soften the claim, or route to legal/compliance review before publication.",
      severity: "high",
    });
  }

  if (includesAny(text, sensitiveWords)) {
    categories.add("religion_or_caste_sensitive");
    categories.add("needs_legal_review");
    issues.push({
      rule_source: "ECI Model Code of Conduct",
      rule_title: "General Conduct - Communal Appeals",
      evidence: "The content references identity-sensitive terms.",
      explanation:
        "Campaign appeals or criticism framed around religion, caste, community, language, or region require careful human review.",
      suggested_fix:
        "Remove identity-based appeals and ask legal/compliance reviewers to assess the final creative.",
      severity: "high",
    });
  }

  if (includesAny(text, votingWords)) {
    categories.add("voting_process_confusion");
    categories.add("needs_legal_review");
    issues.push({
      rule_source: "ECI Responsible Social Media Advisory",
      rule_title: "Voting Process Accuracy",
      evidence: "The content mentions voting dates, polling places, EVMs, or official election process details.",
      explanation:
        "Any incorrect voting-process detail can mislead voters and should be checked against official sources.",
      suggested_fix:
        "Verify against official ECI/local election authority sources and include source references in the review record.",
      severity: "high",
    });
  }

  if (includesAny(text, manipulatedWords)) {
    categories.add("manipulated_media_risk");
    categories.add("impersonation_risk");
    categories.add("needs_legal_review");
    issues.push({
      rule_source: "ECI Responsible Social Media Advisory",
      rule_title: "Manipulated Media and Impersonation",
      evidence: "The content references potentially manipulated or fabricated media.",
      explanation:
        "AI-assisted risk review indicates this may require verification before any publication, complaint, or escalation.",
      suggested_fix:
        "Verify the original source, preserve the evidence record, and route the item to human legal/compliance review.",
      severity: "high",
    });
  }

  if (issues.length === 0) {
    categories.add("safe");
  }

  const highCount = issues.filter((issue) => issue.severity === "high").length;
  const riskLevel = highCount > 0 ? "high" : issues.length > 0 ? "medium" : "low";

  return {
    risk_level: riskLevel,
    risk_categories: Array.from(categories),
    ai_label_required: categories.has("ai_label_missing"),
    mcmc_review_likely_required: categories.has("mcmc_review_likely_required"),
    issues,
    safe_rewrite_suggestions:
      issues.length > 0
        ? [
            "Use factual, sourced language and avoid personal or identity-based attacks.",
            "Add AI/synthetic media labels when the creative uses generated or digitally altered media.",
            "Route uncertain claims to human legal/compliance review before publishing.",
          ]
        : [
            "Keep a copy of the final creative, reviewer decision, and publication context in the evidence vault.",
          ],
    human_review_required: issues.length > 0,
    final_recommendation:
      issues.length > 0
        ? "AI-assisted risk review indicates possible compliance issues. Human legal/compliance review is required before publication."
        : "AI-assisted risk review indicates no immediate compliance concerns. Human review remains required before publishing.",
    analyzer_mode: "mock",
  };
}
