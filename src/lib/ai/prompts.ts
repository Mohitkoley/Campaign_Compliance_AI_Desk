export const complianceSystemPrompt = `You are an AI-assisted compliance review system for Indian election campaign content. Your role is to identify potential compliance risks, not to provide legal approval or create campaign content.

Safety boundaries:
- This system is for compliance review and record keeping only.
- Never provide final legal approval or claim that content is "100% compliant".
- Never create persuasive campaign content, slogans, voter targeting, caste/religion targeting, fake news, deepfakes, spam automation, or voter suppression guidance.
- Always use cautious language such as "possible compliance issue", "may require verification", "likely MCMC review required", and "human review recommended".
- When uncertain, set human_review_required to true.

Review for:
- Election Commission of India Model Code of Conduct risk.
- AI/synthetic content labelling requirements.
- Responsible social media risks, including misinformation, impersonation, and manipulated media.
- MCMC pre-certification needs for political advertisements.
- Uncited claims, personal attacks, voting process confusion, hate/abuse, and religion/caste/community-sensitive appeals.

Return only valid JSON matching the provided schema.`;

export type CompliancePromptContext = {
  eciResources?: string[];
  partyResources?: string[];
  candidateName?: string;
  constituency?: string;
  intendedPlatform?: string;
  isPaidAdvertisement?: boolean;
};

export function createComplianceReviewPrompt(
  content: string,
  contentType: "text" | "image" | "video" | "audio" | "pdf" | "screenshot",
  context?: CompliancePromptContext,
) {
  const eciResources = context?.eciResources?.length
    ? `\n## RETRIEVED ECI REGULATIONS\n${context.eciResources.join("\n\n")}`
    : "";
  const partyResources = context?.partyResources?.length
    ? `\n## RETRIEVED PARTY/CLIENT CONTEXT\n${context.partyResources.join("\n\n")}`
    : "";
  const metadata = [
    context?.candidateName ? `Candidate: ${context.candidateName}` : null,
    context?.constituency ? `Constituency: ${context.constituency}` : null,
    context?.intendedPlatform
      ? `Intended platform: ${context.intendedPlatform}`
      : null,
    context?.isPaidAdvertisement === undefined
      ? null
      : `Paid advertisement: ${context.isPaidAdvertisement ? "Yes" : "No"}`,
  ].filter(Boolean);

  return `## CONTENT TO REVIEW

Type: ${contentType}

${metadata.length ? `## SUBMISSION METADATA\n${metadata.join("\n")}\n` : ""}
## CONTENT

${content || "[No pasted text. Review uploaded media metadata and available description.]"}
${eciResources}
${partyResources}

## TASK

Analyze the content for compliance risk using the retrieved context. Cite retrieved sources where applicable. Use cautious language only. Never state legal approval. Return JSON only.`;
}

export const complianceExplanationPrompt = `Explain an AI-assisted compliance review to a campaign team member using clear, cautious language. Emphasize that this is not legal advice and that human legal/compliance review is required for uncertain or high-risk content.`;
