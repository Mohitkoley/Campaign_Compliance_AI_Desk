import { languageName } from "@/lib/ai/languages";
import type { AnalysisReport } from "@/lib/types";

/**
 * MCMC submission packet builder.
 *
 * The checker tells a team that pre-certification is likely required. This
 * assembles the paperwork that requirement actually produces: applicant
 * identification, the full script in the language it will be published in,
 * the publication plan, the expenditure statement, and a preparation
 * checklist drawn from the compliance report.
 *
 * It prepares an application for human submission. It is not an ECI filing
 * channel and it does not certify anything.
 */

export type ApplicantRoute = "state_mcmc" | "district_mcmc";

export type PacketSection = {
  heading: string;
  rows: Array<{ label: string; value: string }>;
};

export type PacketChecklistItem = {
  label: string;
  detail: string;
  /** Checklist items are prepared by a person, so nothing is auto-satisfied. */
  required: boolean;
  source: "eci_mcmc" | "analysis" | "expenditure";
};

export type McmcPacket = {
  reference_code: string;
  applicant_route: ApplicantRoute;
  submit_to: string;
  jurisdiction_note: string;
  sections: PacketSection[];
  script: {
    language: string;
    original_text: string;
    english_gloss: string;
  };
  checklist: PacketChecklistItem[];
  declarations: string[];
  attachments: string[];
  compliance_summary: {
    risk_level: string | null;
    open_issues: number;
    human_review_required: boolean;
    note: string;
  };
};

export type PacketInput = {
  referenceCode: string;
  applicantType: "party" | "candidate";
  applicantName: string | null;
  applicantDesignation: string | null;
  applicantAddress: string | null;
  applicantPhone: string | null;
  applicantEmail: string | null;
  candidateName: string | null;
  partyName: string | null;
  constituency: string | null;
  electionName: string | null;
  broadcastChannels: string | null;
  proposedTelecastDates: string | null;
  durationSeconds: number | null;
  language: string | null;
  productionCost: number | null;
  telecastCost: number | null;
  scriptText: string | null;
  transcriptText: string | null;
  englishGloss: string | null;
  creativeTitle: string | null;
  sourceType: string | null;
  report: AnalysisReport | null;
};

function value(input: string | null | undefined, fallback = "To be completed") {
  const trimmed = input?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

function money(amount: number | null) {
  if (amount === null || Number.isNaN(amount)) return "To be completed";

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export function generateReferenceCode() {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");
  const suffix = crypto.randomUUID().split("-")[0].toUpperCase();

  return `MCMC-${stamp}-${suffix}`;
}

export function totalCost(productionCost: number | null, telecastCost: number | null) {
  if (productionCost === null && telecastCost === null) return null;
  return (productionCost ?? 0) + (telecastCost ?? 0);
}

/**
 * A registered party applies to the State MCMC; an individual contesting
 * candidate applies to the District MCMC of the constituency.
 */
function routeFor(applicantType: "party" | "candidate"): ApplicantRoute {
  return applicantType === "party" ? "state_mcmc" : "district_mcmc";
}

function buildChecklist(input: PacketInput): PacketChecklistItem[] {
  const items: PacketChecklistItem[] = [
    {
      label: "Application submitted ahead of intended publication",
      detail:
        "MCMC certification must be obtained before the advertisement is published or telecast, not after.",
      required: true,
      source: "eci_mcmc",
    },
    {
      label: "Full advertisement content attached",
      detail:
        "Attach the final creative exactly as it will be published, along with the script or transcript in the publication language.",
      required: true,
      source: "eci_mcmc",
    },
    {
      label: "Media platform and telecast dates stated",
      detail: value(
        input.broadcastChannels,
        "List every channel, station, or platform the advertisement will run on.",
      ),
      required: true,
      source: "eci_mcmc",
    },
    {
      label: "Expenditure estimate enclosed",
      detail:
        "State production and telecast costs separately. These figures also feed the Section 77(1) expenditure statement.",
      required: true,
      source: "expenditure",
    },
    {
      label: "Candidate / party identification enclosed",
      detail:
        "Include the applicant's identification and authorisation to submit on behalf of the candidate or party.",
      required: true,
      source: "eci_mcmc",
    },
    {
      label: "Official social media accounts declared",
      detail:
        "Authentic account handles and URLs should be on record with the nomination affidavit and kept updated.",
      required: true,
      source: "eci_mcmc",
    },
    {
      label: "Invoices and payment proofs retained",
      detail:
        "Keep records throughout the campaign. The expenditure statement is due within 75 days of the completion of the election.",
      required: true,
      source: "expenditure",
    },
  ];

  const report = input.report;
  if (!report) return items;

  if (report.ai_label_required) {
    items.push({
      label: "AI / synthetic content label applied",
      detail:
        "The compliance review flagged that this creative may need a visible AI-generated or digitally-altered disclosure before publication.",
      required: true,
      source: "analysis",
    });
  }

  if (report.human_review_required) {
    items.push({
      label: "Human legal / compliance sign-off recorded",
      detail:
        "The compliance review marked this creative as requiring human review. Record that decision before submitting.",
      required: true,
      source: "analysis",
    });
  }

  for (const issue of report.issues.filter((entry) => entry.severity === "high")) {
    items.push({
      label: `Resolve: ${issue.rule_title}`,
      detail: `${issue.explanation} Suggested fix: ${issue.suggested_fix}`,
      required: true,
      source: "analysis",
    });
  }

  return items;
}

function buildDeclarations(input: PacketInput): string[] {
  const applicant = value(input.applicantName, "The applicant");

  return [
    `${applicant} confirms that the advertisement submitted with this application is the final version intended for publication.`,
    "The applicant confirms that the advertisement does not contain any content prohibited under the Model Code of Conduct, including appeals on the basis of religion, caste, community, or language.",
    "The applicant confirms that the advertisement does not misrepresent any person, does not carry manipulated or fabricated media, and does not contain content likely to confuse voters about the voting process.",
    "The applicant confirms that the expenditure figures stated in this application are true to the best of their knowledge and will be reflected in the election expenditure statement.",
    "The applicant undertakes not to publish or telecast this advertisement before receiving MCMC certification.",
    "The applicant confirms that any AI-generated, synthetic, or digitally altered element in this advertisement is disclosed as required.",
  ];
}

export function buildMcmcPacket(input: PacketInput): McmcPacket {
  const route = routeFor(input.applicantType);
  const total = totalCost(input.productionCost, input.telecastCost);
  const languageLabel = input.language ? languageName(input.language) : null;

  const sections: PacketSection[] = [
    {
      heading: "Applicant details",
      rows: [
        {
          label: "Applicant type",
          value: input.applicantType === "party" ? "Registered political party" : "Contesting candidate",
        },
        { label: "Applicant name", value: value(input.applicantName) },
        { label: "Designation", value: value(input.applicantDesignation) },
        { label: "Address", value: value(input.applicantAddress) },
        { label: "Phone", value: value(input.applicantPhone) },
        { label: "Email", value: value(input.applicantEmail) },
      ],
    },
    {
      heading: "Election details",
      rows: [
        { label: "Election", value: value(input.electionName) },
        { label: "Candidate", value: value(input.candidateName) },
        { label: "Party", value: value(input.partyName) },
        { label: "Constituency", value: value(input.constituency) },
      ],
    },
    {
      heading: "Advertisement details",
      rows: [
        { label: "Title", value: value(input.creativeTitle) },
        { label: "Medium", value: value(input.sourceType) },
        {
          label: "Duration",
          value:
            input.durationSeconds && input.durationSeconds > 0
              ? `${input.durationSeconds} seconds`
              : "To be completed",
        },
        { label: "Language", value: value(languageLabel) },
      ],
    },
    {
      heading: "Publication plan",
      rows: [
        { label: "Channels / platforms", value: value(input.broadcastChannels) },
        { label: "Proposed telecast dates", value: value(input.proposedTelecastDates) },
      ],
    },
    {
      heading: "Expenditure statement",
      rows: [
        { label: "Production cost", value: money(input.productionCost) },
        { label: "Telecast / placement cost", value: money(input.telecastCost) },
        { label: "Total cost", value: money(total) },
        {
          label: "Statutory basis",
          value: "Section 77(1), Representation of the People Act, 1951",
        },
      ],
    },
  ];

  const report = input.report;

  return {
    reference_code: input.referenceCode,
    applicant_route: route,
    submit_to: route === "state_mcmc" ? "State Level MCMC" : "District MCMC",
    jurisdiction_note:
      route === "state_mcmc"
        ? "Registered political parties apply to the State Level MCMC in the state where the party headquarters is located. Appeals go to the Appellate Committee headed by the CEO at state level."
        : "Contesting candidates apply to the District MCMC of the district of candidacy, before the election dates.",
    sections,
    script: {
      language: languageLabel ?? "To be completed",
      original_text: value(
        input.scriptText || input.transcriptText,
        "Attach the full script or transcript exactly as it will be published.",
      ),
      english_gloss: value(input.englishGloss, "Not required when the script is in English."),
    },
    checklist: buildChecklist(input),
    declarations: buildDeclarations(input),
    attachments: [
      "Final advertisement file (as it will be published)",
      "Script or transcript in the publication language",
      "Expenditure estimate with supporting quotations or invoices",
      "Applicant identification and authorisation letter",
      "Copy of the compliance risk report (internal record)",
    ],
    compliance_summary: {
      risk_level: report?.risk_level ?? null,
      open_issues: report?.issues.length ?? 0,
      human_review_required: report?.human_review_required ?? true,
      note: "This packet is prepared for human submission. It is not an MCMC filing and it does not certify the advertisement. A certificate is issued only by the committee.",
    },
  };
}
