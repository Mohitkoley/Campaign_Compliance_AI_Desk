export function buildReviewerSafeResponse({ claimText, verdict, summary, evidenceUrls }: {
  claimText: string; verdict: string; summary: string; evidenceUrls: string[];
}) {
  const sources = evidenceUrls.map((url) => `- ${url}`).join("\n");
  return [
    `A public post claims that “${claimText}”.`,
    `Available evidence indicates that this claim is ${verdict.replaceAll("_", " ")}: ${summary}`,
    "Supporting sources:",
    sources,
    "This response addresses the claim and available evidence, not the intent of the person or account that posted it.",
  ].join("\n\n");
}
