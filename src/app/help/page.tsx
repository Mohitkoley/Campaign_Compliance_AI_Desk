import { ExternalLink } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const resourceLinks = [
  {
    title: "ECI — Model Code of Conduct (MCC)",
    description:
      "Official rulebook for political content during elections — general conduct, restrictions on criticism, religion/caste guidelines, bribery, and polling-day conduct.",
    url: "https://eci.gov.in/mcc/",
  },
  {
    title: "ECI — AI / Synthetic Content Labelling Advisory",
    description:
      "Official advisory requiring AI-generated, digitally enhanced, or synthetic campaign content to carry a clear label. Maintain internal records of all AI-generated materials.",
    url: "https://www.eci.gov.in/eci-backend/public/api/download?url=LMAhAK6sOPBp%2FNFF0iRfXbEB1EVSLT41NNLRjYNJJP1KivrUxbfqkDatmHy12e%2FzX%2FLARKC1lI3JwqUiIIk3e%2B7gOOlUZXPW%2BNP40Y7lTYHctZoALayD8g8gQjxekHZkSIq%2Fi7zDsrcP74v%2FKr8UNw%3D%3D",
  },
  {
    title: "ECI / MCMC — Advertisement Pre-Certification",
    description:
      "Guidelines on pre-certification of political advertisements on electronic, digital, and social media platforms. Track MCMC approval status and ad expenditure.",
    url: "https://www.eci.gov.in/eci-backend/public/api/download?url=LMAhAK6sOPBp%2FNFF0iRfXbEB1EVSLT41NNLRjYNJJP1KivrUxbfqkDatmHy12e%2FzBiU51zPFZI5qMtjV1qgjFg193XTtp6Zn6FU9qB%2FYxKjzbBICjPaEgxXUIYhjT4k%2BCSv%2B1yJkuMeCkTzY9fhBvw%3D%3D",
  },
  {
    title: "ECI — Responsible Social Media Use Advisory",
    description:
      "Do not publish manipulated, distorted, or edited content. Track takedown actions and maintain responsible conduct during the campaign period.",
    url: "https://elections24.eci.gov.in/docs/2eJLyv9x2w.pdf",
  },
  {
    title: "Election Commission of India — Home",
    description:
      "Official ECI website for the latest election-related announcements, advisories, and legal updates.",
    url: "https://eci.gov.in",
  },
];

const modules = [
  {
    title: "Creative Compliance Checker",
    description:
      "Upload posters, paste text, or submit PDFs to receive an AI-assisted compliance risk report. Checks for missing AI labels, MCMC review requirements, MCC violations, unsupported claims, personal attacks, hate/abuse risk, and misinformation.",
  },
  {
    title: "MCMC Checklist Helper",
    description:
      "Track advertisement pre-certification submissions. Manage creative files, scripts, platforms, publish dates, approval status, rejection reasons, and expenditure notes through a full status workflow.",
  },
  {
    title: "Fake Content Evidence Desk",
    description:
      "Report suspicious or manipulated content. Store URLs, screenshots, videos, and news clippings with risk classification. Generate evidence packets, complaint drafts, and internal escalation notes.",
  },
  {
    title: "Evidence Vault",
    description:
      "Immutable audit trail of all reviewed content — uploaded files, original text, AI reports, human reviewer decisions, approval/rejection notes, MCMC status, and exported reports. Proves what the team reviewed and when.",
  },
  {
    title: "Human Review Workflow",
    description:
      "Role-based review (Admin, Social Media Manager, Legal/Compliance, Candidate Office) with status flow: pending analysis → AI complete → human review → legal review → approved/rejected/published.",
  },
];

export default async function HelpPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  return (
    <AppShell
      profile={context.profile}
      isPlatformAdmin={context.isPlatformAdmin}
      active="/help"
    >
      <div className="mx-auto max-w-3xl space-y-8 md:space-y-10">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Campaign Compliance AI Desk
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">Help &amp; Guide</h1>
          <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
            AI-assisted compliance risk detection for campaign creatives.
            Upload posters, scripts, videos, audio clips, and social media creatives,
            then receive an AI-assisted compliance risk report before publishing. 
            Human legal or compliance review is required before any publication, 
            complaint filing, or legal action.
          </p>
        </section>

        <section>
          <h2 className="text-lg md:text-xl font-semibold tracking-tight">What This Product Does</h2>
          <div className="mt-4 space-y-3 md:space-y-4">
            {modules.map((mod) => (
              <div
                key={mod.title}
                className="rounded-lg border border-border bg-surface p-4 md:p-5"
              >
                <h3 className="font-semibold text-sm md:text-base">{mod.title}</h3>
                <p className="mt-1 text-xs md:text-sm text-muted-foreground leading-relaxed">
                  {mod.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 md:p-5">
          <h2 className="text-sm md:text-base font-semibold text-amber-900">Important Disclaimer</h2>
          <ul className="mt-3 space-y-2 text-xs md:text-sm text-amber-800">
            <li>
              This is an <strong>AI-assisted compliance risk review</strong>, not legal advice or
              final approval.
            </li>
            <li>
              A qualified human reviewer should verify all findings before publication, complaint
              filing, or legal action.
            </li>
            <li>
              The system can flag possible manipulation risk, but it cannot conclusively prove
              whether content is fake or AI-generated.
            </li>
            <li>
              This system can flag likely MCMC review requirements, but final submission and
              approval decisions must follow current Election Commission and local election
              authority instructions.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg md:text-xl font-semibold tracking-tight">
            Useful Government Resources
          </h2>
          <p className="mt-1 text-xs md:text-sm text-muted-foreground">
            Official Election Commission of India links for compliance reference.
          </p>
          <div className="mt-4 space-y-3">
            {resourceLinks.map((link) => (
              <a
                key={link.title}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 md:gap-3 rounded-lg border border-border bg-surface p-3 md:p-4 transition-colors hover:bg-surface-strong"
              >
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 md:h-4 md:w-4 shrink-0 text-accent" />
                <div className="min-w-0">
                  <h3 className="text-xs md:text-sm font-medium break-words">{link.title}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed break-words">
                    {link.description}
                  </p>
                </div>
              </a>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
