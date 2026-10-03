import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";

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

const quickStart = [
  {
    step: "1",
    title: "Screen a creative before it goes live",
    description:
      "Submit a caption, poster, PDF, audio clip, video, or screenshot. Add the campaign context and keep the original file where possible.",
    href: "/creatives/new",
    action: "Submit a creative",
  },
  {
    step: "2",
    title: "Read, correct, and route the report",
    description:
      "Review the risk findings, extracted text or transcript, source context, and suggested rewrites. Record the human decision before publishing.",
    href: "/dashboard",
    action: "Open dashboard",
  },
  {
    step: "3",
    title: "Use the specialist workflow when needed",
    description:
      "Move work needing pre-certification to MCMC, suspected fake media to Evidence, and observed public claims to Public Monitor.",
    href: "/mcmc",
    action: "Open MCMC",
  },
];

const workflows = [
  {
    title: "Creative screening and review",
    description:
      "Screen individual or bulk uploads for compliance risk before publication. The desk can read visible text, transcribe supported audio or video, work in the original language, flag possible AI-labelling or MCMC needs, and show the retrieved rule context behind a report. Print the report and record the human review decision; AI findings are not approval.",
    href: "/creatives/new",
    action: "New creative",
  },
  {
    title: "Bulk and WhatsApp intake",
    description:
      "Upload a campaign batch when many assets need review, or let registered team numbers forward a poster, reel, audio clip, PDF, or caption through WhatsApp. WhatsApp submissions are stored and audited in the same workflow as web uploads; configure permitted senders and high-risk alerts in Settings.",
    href: "/creatives/bulk",
    action: "Bulk upload",
  },
  {
    title: "MCMC checklist and submission packets",
    description:
      "Track a political advertisement from draft through review, submission, approval, publication, revision, or rejection. Build a preparation packet with the linked creative, script or transcript, telecast plan, expenditure statement, and checklist. A person submits it; only the committee can certify it.",
    href: "/mcmc",
    action: "Track pre-certification",
  },
  {
    title: "Evidence, media forensics, and comparison",
    description:
      "Preserve a suspicious file, its source URL, observation time, and content hash. Register official handles to help spot impersonation signals, compare a circulating image or video with a known original, and issue a record certificate. Results describe observable indications, not proof that media is fake or genuine.",
    href: "/evidence",
    action: "Open evidence desk",
  },
  {
    title: "Complaint preparation",
    description:
      "Create a structured fact pack from a preserved assessment with recorded indications. The desk prepares clearly labelled drafts and supporting evidence for human review, signature, and filing; it does not submit a complaint or make a legal finding.",
    href: "/evidence/complaints",
    action: "Prepare a filing",
  },
  {
    title: "Public Content Integrity Monitor",
    description:
      "Add approved public sources, review captured claims, and tune workspace retention. Use Triage to inspect suggested repeat matches, confirm relationships, and open incidents. Store evidence-backed claim decisions in the Verdict Library, then create review-safe response drafts only from confirmed matches and approved verdicts.",
    href: "/monitoring",
    action: "Open public monitor",
  },
  {
    title: "Audit trail, reports, and team controls",
    description:
      "Use the Vault to inspect preserved records and audit logs. Reports provide a printable weekly operational summary, including risk, review, turnaround, and metered-use metrics. Settings lets authorized users manage team access, intake, alerts, and notification delivery history.",
    href: "/reports",
    action: "View reports",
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
      <div className="mx-auto max-w-5xl space-y-8 md:space-y-10">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Campaign Compliance AI Desk
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">Help &amp; Guide</h1>
          <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
            A workspace for screening campaign material, preparing MCMC submissions,
            preserving evidence, and reviewing public claims. It helps your team
            organize risk signals and supporting records before a human makes a
            publishing, filing, or legal decision.
          </p>
        </section>

        <section>
          <h2 className="text-lg md:text-xl font-semibold tracking-tight">Start here</h2>
          <p className="mt-1 text-xs md:text-sm text-muted-foreground">
            A typical pre-publication workflow. Use the specialist desks below when the
            task is about certification, evidence, or public-content response.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-3 md:gap-4">
            {quickStart.map((item) => (
              <div
                key={item.step}
                className="flex flex-col rounded-lg border border-border bg-surface p-4 md:p-5"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                  {item.step}
                </span>
                <h3 className="mt-3 font-semibold text-sm md:text-base">{item.title}</h3>
                <p className="mt-1 text-xs md:text-sm text-muted-foreground leading-relaxed">
                  {item.description}
                </p>
                <Link
                  href={item.href}
                  className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
                >
                  {item.action}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-lg md:text-xl font-semibold tracking-tight">Choose the right workflow</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2 md:gap-4">
            {workflows.map((workflow) => (
              <div
                key={workflow.title}
                className="flex flex-col rounded-lg border border-border bg-surface p-4 md:p-5"
              >
                <h3 className="font-semibold text-sm md:text-base">{workflow.title}</h3>
                <p className="mt-1 text-xs md:text-sm text-muted-foreground leading-relaxed">
                  {workflow.description}
                </p>
                <Link
                  href={workflow.href}
                  className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
                >
                  {workflow.action}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-surface p-4 md:p-5">
          <h2 className="text-sm md:text-base font-semibold">Good record-keeping makes the desk useful</h2>
          <ul className="mt-3 grid gap-2 text-xs md:text-sm text-muted-foreground leading-relaxed md:grid-cols-2">
            <li>Keep the original file, post URL, platform, and when it was observed.</li>
            <li>Include the target audience, geography, language, and planned publish date.</li>
            <li>Read the linked rule context and record why a reviewer accepted or changed a finding.</li>
            <li>Use approved verdicts and confirmed relationships before reusing public-response wording.</li>
          </ul>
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
