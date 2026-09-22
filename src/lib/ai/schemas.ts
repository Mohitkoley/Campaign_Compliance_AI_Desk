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
  detected_language: z.string().optional(),
  original_language_rewrites: z.array(z.string()).optional(),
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
    detected_language: { type: "string" },
    original_language_rewrites: { type: "array", items: { type: "string" } },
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
    "detected_language",
    "original_language_rewrites",
  ],
} as const;

export type ComplianceAnalysis = z.infer<typeof analysisReportSchema>;
export type ComplianceIssue = z.infer<typeof analysisIssueSchema>;
export type RiskCategory = (typeof approvedRiskCategories)[number];

const approvedRiskCategorySet: ReadonlySet<string> = new Set(approvedRiskCategories);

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
  detected_language: "en",
  original_language_rewrites: [],
};

// Category normalization mapping for legacy/variant category names
const categoryNormalizationMap: Record<string, string[]> = {
  mcmc_review_needed: ["mcmc_review_likely_required"],
  ai_label_required: ["ai_label_missing", "synthetic_content_disclosure_needed"],
  caste_religion_sensitive: ["religion_or_caste_sensitive"],
  fake_news_risk: ["misinformation_risk"],
  deepfake_risk: ["manipulated_media_risk"],
  legal_review_required: ["needs_legal_review"],
};

/**
 * Normalizes category names to approved risk categories.
 * Maps legacy or variant category names to their standardized equivalents.
 * @param categories Array of category strings to normalize
 * @returns Array of normalized category strings
 */
export function normalizeRiskCategories(categories: string[]): string[] {
  const normalized = new Set<string>();
  
  for (const category of categories) {
    const lowerCategory = category.toLowerCase().trim();
    
    // Check if this is a legacy/variant category that needs mapping
    if (categoryNormalizationMap[lowerCategory]) {
      // Add all mapped categories
      for (const mappedCategory of categoryNormalizationMap[lowerCategory]) {
        normalized.add(mappedCategory);
      }
    } else if (approvedRiskCategorySet.has(lowerCategory)) {
      // Category is already valid
      normalized.add(lowerCategory);
    }
    // If category doesn't match anything, it's dropped (invalid category)
  }
  
  return [...normalized];
}

export function validateComplianceAnalysis(data: unknown) {
  return analysisReportSchema.safeParse(data);
}
