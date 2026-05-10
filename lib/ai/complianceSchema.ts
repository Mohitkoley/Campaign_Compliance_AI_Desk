import { z } from "zod";

/**
 * Schema for individual compliance issues found in campaign content.
 * Each issue references a specific rule and provides evidence and remediation guidance.
 */
export const ComplianceIssueSchema = z.object({
  /** Source document or regulation that triggered this issue (e.g., "ECI Model Code of Conduct", "MCMC Guidelines") */
  rule_source: z.string(),

  /** Specific rule or section title within the source document */
  rule_title: z.string(),

  /** Specific text or element from the input that triggered this issue */
  evidence: z.string(),

  /** Detailed explanation of why this content may be problematic */
  explanation: z.string(),

  /** Suggested neutral fix that maintains campaign message while reducing risk */
  suggested_fix: z.string(),

  /** Severity level of this specific issue */
  severity: z.enum(["low", "medium", "high"]),
});

/**
 * Main schema for AI-assisted compliance analysis of campaign content.
 * This schema ensures consistent, structured output from the compliance review system.
 */
export const ComplianceAnalysisSchema = z.object({
  /** Overall risk assessment for the content */
  risk_level: z.enum(["low", "medium", "high"]),

  /** 
   * Categories of risk identified in the content.
   * Use approved tags only.
   */
  risk_categories: z.array(z.string()),

  /** Whether AI-generated content labelling is required per ECI advisory */
  ai_label_required: z.boolean(),

  /** Whether MCMC pre-certification is likely required for this content */
  mcmc_review_likely_required: z.boolean(),

  /** Array of specific compliance issues identified (empty if none) */
  issues: z.array(ComplianceIssueSchema),

  /** 
   * Suggested safe rewrites that address identified issues.
   * These maintain the core campaign message while reducing compliance risk.
   */
  safe_rewrite_suggestions: z.array(z.string()),

  /** 
   * Whether human legal review is required before publication.
   * Set to true for high-risk content or when uncertainty exists.
   */
  human_review_required: z.boolean(),

  /** 
   * Final recommendation summary.
   * Use cautious language: "AI-assisted risk review indicates...", "possible compliance issue..."
   * Never use: "legally approved", "100% compliant", "definitely safe"
   */
  final_recommendation: z.string(),
});

/**
 * TypeScript type inferred from ComplianceAnalysisSchema.
 * Use this type for type-safe handling of compliance analysis results.
 */
export type ComplianceAnalysis = z.infer<typeof ComplianceAnalysisSchema>;

/**
 * TypeScript type for individual compliance issues.
 */
export type ComplianceIssue = z.infer<typeof ComplianceIssueSchema>;

/**
 * Approved risk category tags for consistent classification.
 * These tags align with ECI guidelines and compliance requirements.
 */
export const APPROVED_RISK_CATEGORIES = [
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

/**
 * Type for approved risk category tags.
 */
export type RiskCategory = (typeof APPROVED_RISK_CATEGORIES)[number];

/**
 * Helper function to validate if a string is an approved risk category.
 */
export function isApprovedRiskCategory(category: string): category is RiskCategory {
  return APPROVED_RISK_CATEGORIES.includes(category as RiskCategory);
}

/**
 * Default/empty compliance analysis for initialization or error cases.
 */
export const DEFAULT_COMPLIANCE_ANALYSIS: ComplianceAnalysis = {
  risk_level: "low",
  risk_categories: [],
  ai_label_required: false,
  mcmc_review_likely_required: false,
  issues: [],
  safe_rewrite_suggestions: [],
  human_review_required: false,
  final_recommendation: "AI-assisted risk review completed. No immediate compliance concerns identified.",
};

/**
 * Schema validation helper that returns typed result or error.
 */
export function validateComplianceAnalysis(
  data: unknown
): { success: true; data: ComplianceAnalysis } | { success: false; error: z.ZodError } {
  const result = ComplianceAnalysisSchema.safeParse(data);
  return result;
}
