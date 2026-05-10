import { z } from "zod";

export const approvedRiskCategories = [
  "safe",
  "ai_label_missing",
  "synthetic_content_disclosure_needed",
  "mcmc_review_likely_required",
  "misinformation_risk",
  "manipulated_media_risk",
  "personal_attack",
  "hate_or_abuse_risk",
  "religion_or_caste_sensitive",
  "uncited_claim",
  "official_account_disclosure_needed",
  "voting_process_confusion",
  "impersonation_risk",
  "needs_legal_review",
] as const;

export const analysisIssueSchema = z.object({
  rule_source: z.string(),
  rule_title: z.string(),
  evidence: z.string(),
  explanation: z.string(),
  suggested_fix: z.string(),
  severity: z.enum(["low", "medium", "high"]),
});

export const analysisReportSchema = z.object({
  risk_level: z.enum(["low", "medium", "high"]),
  risk_categories: z.array(z.enum(approvedRiskCategories)),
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
      items: { type: "string", enum: [...approvedRiskCategories] },
    },
    ai_label_required: { type: "boolean" },
    mcmc_review_likely_required: { type: "boolean" },
    issues: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          rule_source: { type: "string" },
          rule_title: { type: "string" },
          evidence: { type: "string" },
          explanation: { type: "string" },
          suggested_fix: { type: "string" },
          severity: { type: "string", enum: ["low", "medium", "high"] },
        },
        required: [
          "rule_source",
          "rule_title",
          "evidence",
          "explanation",
          "suggested_fix",
          "severity",
        ],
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

export type ComplianceAnalysis = z.infer<typeof analysisReportSchema>;
export type ComplianceIssue = z.infer<typeof analysisIssueSchema>;
export type RiskCategory = (typeof approvedRiskCategories)[number];

export const defaultComplianceAnalysis: ComplianceAnalysis = {
  risk_level: "low",
  risk_categories: ["safe"],
  ai_label_required: false,
  mcmc_review_likely_required: false,
  issues: [],
  safe_rewrite_suggestions: [],
  human_review_required: false,
  final_recommendation:
    "AI-assisted risk review completed. No immediate compliance concerns identified.",
};

export function validateComplianceAnalysis(data: unknown) {
  return analysisReportSchema.safeParse(data);
}
