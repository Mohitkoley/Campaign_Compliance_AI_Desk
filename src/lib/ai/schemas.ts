import { z } from "zod";

export const analysisIssueSchema = z.object({
  rule: z.string(),
  evidence: z.string(),
  explanation: z.string(),
  suggested_fix: z.string(),
  severity: z.enum(["low", "medium", "high"]),
});

export const analysisReportSchema = z.object({
  risk_level: z.enum(["low", "medium", "high"]),
  risk_categories: z.array(
    z.enum([
      "safe",
      "ai_label_missing",
      "mcmc_review_needed",
      "misinformation_risk",
      "hate_or_abuse_risk",
      "personal_attack",
      "religion_or_caste_sensitive",
      "uncited_claim",
      "impersonation_risk",
      "voting_process_confusion",
      "needs_legal_review",
    ]),
  ),
  ai_label_required: z.boolean(),
  mcmc_review_likely_required: z.boolean(),
  issues: z.array(analysisIssueSchema),
  safe_rewrite_suggestions: z.array(z.string()),
  human_review_required: z.boolean(),
  final_recommendation: z.string(),
});

export const analysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    risk_level: { type: "string", enum: ["low", "medium", "high"] },
    risk_categories: {
      type: "array",
      items: {
        type: "string",
        enum: [
          "safe",
          "ai_label_missing",
          "mcmc_review_needed",
          "misinformation_risk",
          "hate_or_abuse_risk",
          "personal_attack",
          "religion_or_caste_sensitive",
          "uncited_claim",
          "impersonation_risk",
          "voting_process_confusion",
          "needs_legal_review",
        ],
      },
    },
    ai_label_required: { type: "boolean" },
    mcmc_review_likely_required: { type: "boolean" },
    issues: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          rule: { type: "string" },
          evidence: { type: "string" },
          explanation: { type: "string" },
          suggested_fix: { type: "string" },
          severity: { type: "string", enum: ["low", "medium", "high"] },
        },
        required: ["rule", "evidence", "explanation", "suggested_fix", "severity"],
      },
    },
    safe_rewrite_suggestions: { type: "array", items: { type: "string" } },
    human_review_required: { type: "boolean" },
    final_recommendation: { type: "string" },
  },
  required: [
    "risk_level",
    "risk_categories",
    "ai_label_required",
    "mcmc_review_likely_required",
    "issues",
    "safe_rewrite_suggestions",
    "human_review_required",
    "final_recommendation",
  ],
} as const;
