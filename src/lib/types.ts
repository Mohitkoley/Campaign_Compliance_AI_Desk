export type UserRole = "admin" | "manager" | "reviewer" | "viewer";

export type RiskLevel = "low" | "medium" | "high";

export type SourceType =
  | "text"
  | "image"
  | "pdf"
  | "audio"
  | "video"
  | "screenshot";

export type CreativeStatus =
  | "draft"
  | "pending_ai_analysis"
  | "ai_analysis_complete"
  | "needs_human_review"
  | "needs_legal_review"
  | "approved"
  | "rejected"
  | "revision_required"
  | "published"
  | "archived";

export type McmcStatus =
  | "draft"
  | "needs_review"
  | "mcmc_required"
  | "submitted_to_mcmc"
  | "approved"
  | "published"
  | "rejected"
  | "needs_revision"
  | "archived";

export type ReviewDecision =
  | "approved"
  | "rejected"
  | "needs_revision"
  | "legal_review";

export type AnalysisIssue = {
  rule_source: string;
  rule_title: string;
  evidence: string;
  explanation: string;
  suggested_fix: string;
  severity: RiskLevel;
};

export type RetrievedContextSummary = {
  chunk_id: string;
  source_title: string;
  source_path: string;
  source_type: "eci" | "party" | "client";
  section_heading: string;
  subsection_heading?: string | null;
  similarity: number;
  rank: number;
  quoted_context: string;
};

export type AnalysisReport = {
  risk_level: RiskLevel;
  risk_categories: string[];
  ai_label_required: boolean;
  mcmc_review_likely_required: boolean;
  issues: AnalysisIssue[];
  safe_rewrite_suggestions: string[];
  human_review_required: boolean;
  final_recommendation: string;
  retrieved_context?: RetrievedContextSummary[];
  analyzer_mode?: "mock" | "openai" | "gemini-video";
};

export type Profile = {
  id: string;
  organization_id: string;
  full_name: string | null;
  role: UserRole;
};

export type ClientLifecycleStatus =
  | "lead"
  | "onboarding"
  | "active"
  | "at_risk"
  | "paused"
  | "cancelled";

export type ClientSubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "paused"
  | "cancelled"
  | "expired";

export type PaymentStatus = "unpaid" | "partial" | "paid" | "overdue" | "waived";

export type SubscriptionPackage = {
  id: string;
  name: string;
  description: string | null;
  monthly_price: number;
  yearly_price: number;
  currency: string;
  max_users: number | null;
  max_creatives: number | null;
  storage_limit_mb: number | null;
  feature_flags: Record<string, unknown>;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type ClientAccount = {
  id: string;
  organization_id: string;
  client_name: string;
  primary_contact_name: string | null;
  primary_contact_email: string | null;
  primary_contact_phone: string | null;
  lifecycle_status: ClientLifecycleStatus;
  onboarding_status: string;
  internal_notes: string | null;
  owner_name: string | null;
  priority: "low" | "normal" | "high" | "urgent";
  created_at: string;
  updated_at: string;
};

export type Creative = {
  id: string;
  organization_id: string;
  created_by: string;
  title: string | null;
  description: string | null;
  file_path: string | null;
  file_type: string | null;
  raw_text: string | null;
  source_type: SourceType;
  language: string | null;
  status: CreativeStatus;
  created_at: string;
  updated_at: string;
};
