# Campaign Compliance AI Desk — Project Brief & Build Guide

> **Purpose:** This document is your master reference for building an AI-assisted election/campaign compliance product for Indian political parties, candidates, and campaign teams.
>
> **Positioning:** Do **not** position this as “AI to manipulate voters” or “AI to win elections.” Position it as:
>
> **“AI Compliance Desk for campaign creatives, MCMC workflow, AI-content labelling, fake-content evidence handling, and human review.”**

---

## 0. One-Line Product Definition

**Campaign Compliance AI Desk** helps political campaign teams upload posters, scripts, videos, audio clips, and social media creatives, then receive an AI-assisted compliance risk report before publishing.

The product checks for:

- Missing AI/synthetic-content labels
- MCMC pre-certification risk
- Model Code of Conduct risk
- Unverified claims
- Personal attack risk
- Hate/abuse risk
- Potential misinformation
- Need for human legal/compliance review
- Evidence/report storage for later audit

---

## 1. Safe Product Boundary

### Build This

Build tools that help campaign teams:

- Review content before publication
- Detect compliance risk
- Add required labels/disclaimers
- Keep evidence and approval records
- Track fake or manipulated content reported by workers
- Generate human-review reports
- Prepare MCMC-related checklists
- Maintain audit history

### Do Not Build This

Do **not** build features for:

- Caste/religion/community-based voter targeting
- Voter manipulation
- Persuasion scoring of individual voters
- Deepfake generation
- Fake news generation
- WhatsApp spam automation
- Scraping private WhatsApp groups
- Troll/comment automation
- Suppressing turnout
- Confusing voters about dates, places, or voting process
- Impersonating candidates, journalists, officials, or public figures

### Product Rule

Every AI output must be framed as:

> **AI-assisted risk detection. Human review required before publishing or legal action.**

Never claim:

> “100% compliant,” “deepfake proven,” or “legally approved.”

---

## 2. First MVP Scope

Start with only one module:

# Political Creative Compliance Checker

### MVP User Flow

```text
User uploads/pastes content
↓
System extracts text/transcript
↓
AI checks compliance risk
↓
AI returns structured JSON report
↓
Dashboard displays issues and fixes
↓
Human reviewer approves/rejects/marks legal review
↓
System stores report and evidence
↓
User exports PDF/printable report
```

### Supported Inputs for MVP

Start with:

- Pasted text
- Poster/image upload
- PDF upload

Add later:

- Audio
- Video
- Social media URL
- Screenshot evidence
- Bulk campaign creatives

### MVP Output

The system should produce:

- Risk level: `low | medium | high`
- Risk categories
- Possible compliance issues
- Suggested fixes
- Whether AI/synthetic label may be required
- Whether MCMC review may be needed
- Human-review recommendation
- Printable/PDF report

---

## 3. Official Raw Resources to Collect

Create this folder in your repo:

```text
/resources/eci/
```

Put official PDFs/pages or summaries inside it.

### 3.1 Election Commission of India — Model Code of Conduct

Use this as the base rulebook for political content.

Official page:

```text
https://eci.gov.in/mcc/
```

What to extract into your app:

- General conduct
- Restrictions on criticism/personal attacks
- Religion/caste/community-related restrictions
- Bribery/intimidation/appeal restrictions
- Public meeting/procession conduct
- Polling-day conduct
- Party/candidate guidelines

Suggested local file:

```text
/resources/eci/model-code-of-conduct-summary.md
```

### 3.2 ECI Advisory — AI/Synthetic Content Labelling

Official advisory source:

```text
https://www.eci.gov.in/eci-backend/public/api/download?url=LMAhAK6sOPBp%2FNFF0iRfXbEB1EVSLT41NNLRjYNJJP1KivrUxbfqkDatmHy12e%2FzX%2FLARKC1lI3JwqUiIIk3e%2B7gOOlUZXPW%2BNP40Y7lTYHctZoALayD8g8gQjxekHZkSIq%2Fi7zDsrcP74v%2FKr8UNw%3D%3D
```

What to extract:

- AI-generated content needs clear label
- Digitally enhanced/synthetic content should be disclosed
- Political parties/candidates/campaigners should avoid misleading AI content
- Maintain internal records of AI-generated campaign materials
- Human accountability remains important

Suggested local file:

```text
/resources/eci/ai-synthetic-content-labelling-summary.md
```

### 3.3 ECI / MCMC — Advertisement Pre-Certification

Official source:

```text
https://www.eci.gov.in/eci-backend/public/api/download?url=LMAhAK6sOPBp%2FNFF0iRfXbEB1EVSLT41NNLRjYNJJP1KivrUxbfqkDatmHy12e%2FzBiU51zPFZI5qMtjV1qgjFg193XTtp6Zn6FU9qB%2FYxKjzbBICjPaEgxXUIYhjT4k%2BCSv%2B1yJkuMeCkTzY9fhBvw%3D%3D
```

What to extract:

- Political advertisements on electronic/digital/social platforms may need pre-certification
- Candidates/parties may need to share official social media account details
- MCMC approval status should be tracked
- Ad expenditure documentation may be required

Suggested local file:

```text
/resources/eci/mcmc-pre-certification-summary.md
```

### 3.4 ECI Advisory — Responsible Social Media Use

Useful source:

```text
https://elections24.eci.gov.in/docs/2eJLyv9x2w.pdf
```

What to extract:

- Do not publish manipulated/distorted/edited content
- Do not spread misinformation
- Track takedown actions
- Maintain responsible conduct during campaign period

Suggested local file:

```text
/resources/eci/responsible-social-media-summary.md
```

---

## 4. Product Modules

## 4.1 Module 1 — Creative Compliance Checker

### Purpose

Review campaign creatives before publishing.

### Inputs

- Poster image
- PDF
- Video transcript
- Audio transcript
- Speech script
- Social media caption
- WhatsApp message draft

### Checks

- Is there political advertisement content?
- Does this likely need MCMC review?
- Is AI/synthetic label missing?
- Are claims unsupported?
- Is there a personal attack?
- Is there hate/abuse risk?
- Is there religion/caste/community-based risk?
- Is there misinformation risk?
- Does it mention voting date/place/process incorrectly?
- Does it need human legal review?

### Output

A structured compliance report.

---

## 4.2 Module 2 — MCMC Checklist Helper

### Purpose

Help teams prepare ad-submission material.

### Track

- Creative file
- Script/transcript
- Platform
- Publish date
- Candidate/party
- Language
- Target geography
- Approval status
- Rejection reason
- Revision history
- Expenditure notes
- Submitted by
- Approved by
- Date/time

### Status Flow

```text
draft
↓
needs_review
↓
mcmc_required
↓
submitted_to_mcmc
↓
approved
↓
published
```

Alternative paths:

```text
rejected
needs_revision
archived
```

---

## 4.3 Module 3 — Fake Content Evidence Desk

### Purpose

Let campaign teams report suspicious or manipulated content.

### Inputs

- URL
- Screenshot
- Video
- Audio
- News clipping
- Social media post
- WhatsApp-forwarded screenshot

### Checks

- Is the content claiming to show a candidate/party?
- Is the content potentially edited or manipulated?
- Does it include unsupported claims?
- Is it impersonation?
- Is it using AI/synthetic media?
- Does it need human fact-check/legal review?

### Output

- Evidence packet
- Timestamp
- URL
- Screenshot
- Risk classification
- Suggested public clarification draft
- Platform complaint draft
- Internal escalation note

### Important

The system should say:

> “Potentially manipulated / requires verification.”

Not:

> “Definitely fake.”

---

## 4.4 Module 4 — Evidence Vault

### Purpose

Store proof of what the team reviewed and did.

### Store

- Uploaded file
- Original text
- Extracted OCR text
- Transcript
- AI report
- Human reviewer decision
- Approval/rejection notes
- MCMC status
- Screenshots
- URLs
- Timestamps
- Exported report
- Audit logs

### Why This Is Valuable

If later someone asks “who approved this?” or “when did we report this fake post?”, the party has records.

---

## 4.5 Module 5 — Human Review Workflow

### Reviewer Roles

- Admin
- Social media manager
- Legal/compliance reviewer
- Candidate office reviewer
- Viewer

### Review Status

```text
pending_ai_analysis
ai_analysis_complete
needs_human_review
needs_legal_review
approved
rejected
revision_required
published
archived
```

---

## 5. Recommended Tech Stack

## 5.1 Frontend

Use:

```text
Next.js
React
Tailwind CSS
shadcn/ui
```

Pages:

```text
/
 /dashboard
 /creatives/new
 /creatives/[id]
 /creatives/[id]/report
 /evidence
 /settings
```

## 5.2 Backend

Start simple:

```text
Next.js API routes
```

Later scale to:

```text
FastAPI or NestJS
```

## 5.3 Database

Use:

```text
PostgreSQL + Prisma
```

## 5.4 File Storage

Local development:

```text
/uploads
```

Production:

```text
AWS S3
Cloudflare R2
Supabase Storage
```

## 5.5 Queue

For audio/video/OCR processing later:

```text
BullMQ + Redis
```

or

```text
Celery + Redis
```

## 5.6 AI APIs

Use:

- OpenAI structured outputs for JSON reports
- OpenAI vision for image/poster/screenshot analysis
- OpenAI speech-to-text for audio/video transcription
- OpenAI moderation for text/image harm checks

Official docs:

```text
Structured Outputs:
https://developers.openai.com/api/docs/guides/structured-outputs

Images and Vision:
https://developers.openai.com/api/docs/guides/images-vision

Speech to Text:
https://developers.openai.com/api/docs/guides/speech-to-text

Moderation:
https://developers.openai.com/api/docs/guides/moderation

Codex CLI:
https://developers.openai.com/codex/cli
https://developers.openai.com/codex/quickstart
```

---

## 6. Suggested Repo Structure

```text
campaign-compliance-ai/
├── app/
│   ├── dashboard/
│   ├── creatives/
│   │   ├── new/
│   │   └── [id]/
│   │       └── report/
│   ├── evidence/
│   ├── settings/
│   └── api/
│       ├── creatives/
│       ├── analyze/
│       └── reports/
├── components/
│   ├── upload/
│   ├── report/
│   ├── risk/
│   └── layout/
├── lib/
│   ├── ai/
│   │   ├── analyzeCreative.ts
│   │   ├── schemas.ts
│   │   ├── prompts.ts
│   │   └── moderation.ts
│   ├── db.ts
│   ├── fileStorage.ts
│   └── pdf.ts
├── prisma/
│   └── schema.prisma
├── resources/
│   └── eci/
│       ├── model-code-of-conduct-summary.md
│       ├── ai-synthetic-content-labelling-summary.md
│       ├── mcmc-pre-certification-summary.md
│       └── responsible-social-media-summary.md
├── uploads/
├── .env.example
├── README.md
└── PROJECT_BRIEF.md
```

---

## 7. Database Schema Draft

Use this as starting Prisma schema.

```prisma
model Creative {
  id          String   @id @default(cuid())
  title       String?
  description String?
  fileUrl     String?
  fileType    String
  rawText     String?
  sourceType  String   // text | image | pdf | audio | video | url | screenshot
  language    String?
  status      String   @default("draft")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  analyses    AnalysisResult[]
  reviews     HumanReview[]
  evidence    EvidenceItem[]
}

model AnalysisResult {
  id                        String   @id @default(cuid())
  creativeId                String
  creative                  Creative @relation(fields: [creativeId], references: [id])

  riskLevel                 String   // low | medium | high
  riskCategories            Json
  aiLabelRequired           Boolean
  mcmcReviewLikelyRequired  Boolean
  issues                    Json
  finalRecommendation       String
  modelName                 String?
  promptVersion             String?
  createdAt                 DateTime @default(now())
}

model HumanReview {
  id          String   @id @default(cuid())
  creativeId  String
  creative    Creative @relation(fields: [creativeId], references: [id])

  reviewerName String?
  reviewerRole String?
  decision     String // approved | rejected | needs_revision | legal_review
  notes        String?
  createdAt    DateTime @default(now())
}

model EvidenceItem {
  id          String   @id @default(cuid())
  creativeId  String?
  creative    Creative? @relation(fields: [creativeId], references: [id])

  title       String?
  sourceUrl   String?
  fileUrl     String?
  evidenceType String // screenshot | url | video | audio | document | report
  notes       String?
  createdAt   DateTime @default(now())
}

model AuditLog {
  id          String   @id @default(cuid())
  actorName   String?
  actorRole   String?
  action      String
  entityType  String
  entityId    String
  metadata    Json?
  createdAt   DateTime @default(now())
}
```

---

## 8. AI Output JSON Schema

Use this as your core structured output.

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "risk_level": {
      "type": "string",
      "enum": ["low", "medium", "high"]
    },
    "risk_categories": {
      "type": "array",
      "items": {
        "type": "string",
        "enum": [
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
          "needs_legal_review"
        ]
      }
    },
    "ai_label_required": {
      "type": "boolean"
    },
    "mcmc_review_likely_required": {
      "type": "boolean"
    },
    "issues": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "rule": {
            "type": "string"
          },
          "evidence": {
            "type": "string"
          },
          "explanation": {
            "type": "string"
          },
          "suggested_fix": {
            "type": "string"
          },
          "severity": {
            "type": "string",
            "enum": ["low", "medium", "high"]
          }
        },
        "required": ["rule", "evidence", "explanation", "suggested_fix", "severity"]
      }
    },
    "safe_rewrite_suggestions": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "human_review_required": {
      "type": "boolean"
    },
    "final_recommendation": {
      "type": "string"
    }
  },
  "required": [
    "risk_level",
    "risk_categories",
    "ai_label_required",
    "mcmc_review_likely_required",
    "issues",
    "safe_rewrite_suggestions",
    "human_review_required",
    "final_recommendation"
  ]
}
```

---

## 9. System Prompt for AI Analysis

Use this as the first version of your compliance analysis prompt.

```text
You are an AI assistant for an Indian political campaign compliance dashboard.

Your job is to review campaign creatives, scripts, captions, posters, speeches, audio transcripts, and video transcripts for possible compliance risk.

You are not a lawyer. You do not give final legal approval. You only flag risk for human review.

You must check for:
1. Missing AI-generated / digitally enhanced / synthetic content labels.
2. Political advertisement content that may need MCMC review.
3. Model Code of Conduct risk.
4. Unverified or uncited claims.
5. Personal attacks.
6. Hate, abuse, or demeaning content.
7. Religion, caste, community, language, or regional sensitive appeals.
8. Misleading statements about voting dates, polling places, EVMs, election process, or official authorities.
9. Impersonation or fake endorsement risk.
10. Need for human legal/compliance review.

Do not generate manipulative political persuasion.
Do not suggest caste/religion/community targeting.
Do not produce fake claims.
Do not generate deepfakes or impersonation content.
Do not help suppress voting or confuse voters.

Return only valid JSON matching the provided schema.
Use cautious language.
If uncertain, set human_review_required to true.
```

---

## 10. First Codex Prompt

Paste this into Codex inside your repo.

```text
Build a Next.js MVP called Campaign Compliance AI Desk.

Goal:
Create a dashboard where a user can upload or paste a political campaign creative and receive a structured AI-assisted compliance risk report.

Important safety boundary:
Do not build voter manipulation, persuasion scoring, caste/religion targeting, WhatsApp spam, troll automation, or deepfake generation.

Features:
1. Use Next.js App Router with TypeScript.
2. Add Tailwind CSS and clean dashboard UI.
3. Create a page /creatives/new with:
   - title input
   - paste text area
   - file upload input
   - source type selector: text, image, pdf, audio, video, screenshot
4. Create Prisma PostgreSQL models:
   - Creative
   - AnalysisResult
   - HumanReview
   - EvidenceItem
   - AuditLog
5. Create a mock analysis function first. It should return:
   - risk_level
   - risk_categories
   - ai_label_required
   - mcmc_review_likely_required
   - issues
   - safe_rewrite_suggestions
   - human_review_required
   - final_recommendation
6. Save Creative and AnalysisResult to database.
7. Create /creatives/[id]/report page that displays:
   - risk badge
   - risk categories
   - issues table
   - suggested fixes
   - final recommendation
   - human review required flag
8. Add a printable report view.
9. Add .env.example.
10. Keep code simple and production-ready.
```

---

## 11. Second Codex Prompt — Add OpenAI Structured Output

Use after the mock version works.

```text
Replace the mock analysis function with an OpenAI API integration.

Requirements:
1. Use the OpenAI SDK.
2. Create lib/ai/schemas.ts containing the JSON schema for AnalysisResult.
3. Create lib/ai/prompts.ts containing the compliance analysis system prompt.
4. Create lib/ai/analyzeCreative.ts that:
   - accepts text, optional image URL/base64, and metadata
   - calls an OpenAI model
   - uses structured outputs so the response matches the schema
   - validates the result
   - handles errors gracefully
5. If AI fails, save an AnalysisResult with risk_level = "medium" and human_review_required = true.
6. Never claim legal approval.
7. Return clear errors to the UI.
```

---

## 12. Third Codex Prompt — Add Image Analysis

Use after text analysis works.

```text
Add image/poster analysis.

Requirements:
1. For image uploads, send the image to the AI model with the compliance prompt.
2. Ask the model to inspect:
   - visible text
   - political symbols
   - faces/public figures if clearly visible
   - AI/synthetic visual signs
   - missing AI/synthetic label
   - risky claims
   - hate/abuse/personal attack risk
3. Return the same structured AnalysisResult JSON.
4. Store extracted visible text as rawText if available.
5. Do not identify private people. Only describe what is visible and relevant for compliance.
```

---

## 13. Fourth Codex Prompt — Add PDF Export

```text
Add PDF/printable export for the compliance report.

Requirements:
1. Add a "Print / Save PDF" button on /creatives/[id]/report.
2. Create a clean report layout with:
   - title
   - upload date
   - risk level
   - AI label required
   - MCMC review likely required
   - issues
   - suggested fixes
   - human review status
   - disclaimer: AI-assisted review only. Human legal/compliance review required.
3. Use browser print first. Do not add complicated PDF generation unless necessary.
```

---

## 14. Fifth Codex Prompt — Add Human Review

```text
Add human review workflow.

Requirements:
1. On report page, add reviewer controls:
   - approve
   - reject
   - request revision
   - send to legal review
2. Save HumanReview record with:
   - reviewerName
   - reviewerRole
   - decision
   - notes
3. Update Creative.status based on decision.
4. Write AuditLog entry for every review action.
5. Show review history on report page.
```

---

## 15. Example Report Output

```json
{
  "risk_level": "high",
  "risk_categories": [
    "ai_label_missing",
    "mcmc_review_needed",
    "uncited_claim",
    "needs_legal_review"
  ],
  "ai_label_required": true,
  "mcmc_review_likely_required": true,
  "issues": [
    {
      "rule": "AI/synthetic content should be clearly labelled",
      "evidence": "The poster appears digitally generated and includes no visible AI/synthetic label.",
      "explanation": "Campaign material using AI-generated or significantly altered media should be clearly disclosed.",
      "suggested_fix": "Add a visible label such as AI-Generated, Digitally Enhanced, or Synthetic Content.",
      "severity": "high"
    },
    {
      "rule": "Claims should be verifiable",
      "evidence": "The creative says '100% corruption removed' without source or timeframe.",
      "explanation": "Absolute claims without source can create misinformation risk.",
      "suggested_fix": "Add a source, reduce the claim, or rewrite as an opinion/promise rather than a factual claim.",
      "severity": "medium"
    }
  ],
  "safe_rewrite_suggestions": [
    "Add source citation for factual claims.",
    "Add AI-generated label at the bottom-right corner.",
    "Send for MCMC/legal review before publishing as an advertisement."
  ],
  "human_review_required": true,
  "final_recommendation": "Do not publish yet. Send to legal/compliance reviewer and check MCMC requirement."
}
```

---

## 16. UI Screens

## 16.1 Dashboard

Cards:

- Total creatives
- High-risk creatives
- Pending review
- Approved
- Needs MCMC
- Needs AI label

## 16.2 New Creative Page

Fields:

- Title
- Source type
- Language
- Upload file
- Paste text
- Notes
- Analyze button

## 16.3 Report Page

Sections:

- Risk summary
- Compliance flags
- Issues table
- Suggested fixes
- Human review panel
- Review history
- Evidence files
- Print/export

## 16.4 Evidence Page

List:

- Suspicious URL
- Screenshot
- Uploaded file
- Risk level
- Status
- Created date
- Assigned reviewer

---

## 17. Risk Badge Logic

```ts
function getRiskBadge(riskLevel: "low" | "medium" | "high") {
  if (riskLevel === "high") {
    return {
      label: "High Risk",
      message: "Do not publish before human legal/compliance review."
    };
  }

  if (riskLevel === "medium") {
    return {
      label: "Medium Risk",
      message: "Review suggested fixes before publishing."
    };
  }

  return {
    label: "Low Risk",
    message: "No major issue detected, but human review is still recommended."
  };
}
```

---

## 18. Important Disclaimers to Show in App

Put this on every report:

```text
This is an AI-assisted compliance risk review, not legal advice or final approval.
A qualified human reviewer should verify all findings before publication, complaint filing, or legal action.
```

Put this near fake/deepfake detection:

```text
The system can flag possible manipulation risk, but it cannot conclusively prove whether content is fake or AI-generated. Human verification is required.
```

Put this near MCMC:

```text
This system can flag likely MCMC review requirements, but final submission and approval decisions must follow current Election Commission and local election authority instructions.
```

---

## 19. What Not to Do in MVP

Do not build these yet:

- Live social media monitoring
- WhatsApp integration
- Deepfake detection engine
- Face recognition
- Voter database
- Individual voter CRM
- Political persuasion chatbot
- Automatic posting
- Automatic complaint filing
- Multi-party enterprise permissions
- Billing system

Build the compliance checker first.

---

## 20. 7-Day Build Plan

## Day 1

Goal:

- Create project
- Add dashboard
- Add upload/paste form
- Add Prisma schema
- Add mock analysis report

Deliverable:

- User can paste text and see fake/mock compliance report.

## Day 2

Goal:

- Add OpenAI structured output analysis

Deliverable:

- User can paste text and get real AI JSON compliance report.

## Day 3

Goal:

- Add poster/image analysis

Deliverable:

- User uploads poster and gets risk report.

## Day 4

Goal:

- Add report UI polish
- Add risk badges
- Add issues table

Deliverable:

- Report looks demo-ready.

## Day 5

Goal:

- Add human review workflow

Deliverable:

- Reviewer can approve/reject/request revision.

## Day 6

Goal:

- Add evidence vault basics

Deliverable:

- Store screenshots/URLs/files and link to reports.

## Day 7

Goal:

- Prepare demo and pitch

Deliverable:

- Show to a political consultant, candidate office, campaign designer, or local media agency.

---

## 21. Sales Positioning

Do not say:

```text
We help you win elections using AI.
```

Say:

```text
We help campaign teams move fast while reducing ECI, MCMC, AI-content, and misinformation risk.
```

Do not say:

```text
Our AI detects all deepfakes.
```

Say:

```text
Our AI helps flag suspicious or manipulated content for fast human review.
```

Do not say:

```text
Our AI approves your campaign content.
```

Say:

```text
Our AI creates a compliance risk report for your legal/social media team.
```

---

## 22. Possible Pricing

For early pilots:

```text
Local candidate / small campaign:
₹25,000 – ₹75,000 per month

District-level team:
₹75,000 – ₹2,00,000 per month

State-level party/media team:
₹3,00,000 – ₹10,00,000+ per month
```

Start with service + software:

```text
Software dashboard + AI report + manual setup + weekly review call
```

Do not try pure SaaS first. Political teams often need handholding.

---

## 23. First Demo Script

Use this demo flow:

```text
1. Open dashboard.
2. Upload a campaign poster.
3. Click Analyze.
4. Show risk report:
   - AI label missing
   - MCMC likely required
   - unsupported claim
   - human review required
5. Show suggested fixes.
6. Click "Send to Legal Review."
7. Show audit trail.
8. Click "Print Report."
```

Pitch line:

```text
Before your team posts a poster, reel, speech clip, or ad, upload it here.
In one minute, you get an AI-assisted risk report and proof trail for review.
```

---

## 24. Future Features

After MVP works:

- Multilingual analysis: Hindi, Marathi, Gujarati, Tamil, Telugu, Bengali, Kannada, Malayalam, Punjabi
- Audio/video transcription
- URL screenshot capture
- Social media handle registry
- MCMC submission packet generator
- Bulk upload for creatives
- Notification for high-risk content
- Party-specific approved claims library
- Internal manifesto knowledge base
- Evidence packet export
- Role-based permissions
- Client-specific branding

---

## 25. Internal Knowledge Base Structure

Create a simple knowledge base later:

```text
/resources/client/
├── manifesto.md
├── approved-claims.md
├── official-handles.md
├── candidate-bio.md
├── disclaimers.md
├── mcmc-submission-rules.md
└── legal-review-notes.md
```

This allows the AI to check whether a claim is approved or unsupported.

---

## 26. Claim Checking Logic

For any factual claim, the AI should classify:

```text
approved_claim
supported_with_source
unsupported_claim
absolute_claim
needs_review
```

Examples:

```text
"Built 100 roads" → needs source
"Will improve roads" → promise/opinion
"Opponent stole money" → high risk; needs legal review
"Voting date changed" → high risk; election process confusion
```

---

## 27. Safety Rules for AI Rewrites

AI may suggest:

- Neutral wording
- Add source
- Add disclaimer
- Remove personal attack
- Remove caste/religion/community appeal
- Add AI label
- Send to legal/MCMC review

AI must not suggest:

- More emotionally manipulative wording
- Targeting specific communities
- False claims
- Fake endorsements
- Suppression or confusion tactics
- Opponent defamation
- Deepfake creation

---

## 28. Environment Variables

`.env.example`

```bash
DATABASE_URL="postgresql://user:password@localhost:5432/campaign_compliance_ai"
OPENAI_API_KEY="your_openai_api_key"
UPLOAD_DIR="./uploads"
APP_URL="http://localhost:3000"
```

---

## 29. Setup Commands

```bash
npx create-next-app@latest campaign-compliance-ai
cd campaign-compliance-ai

npm install prisma @prisma/client
npx prisma init

npm install openai zod
npm install lucide-react
```

Optional UI:

```bash
npx shadcn@latest init
```

Codex:

```bash
npm install -g @openai/codex
codex
```

---

## 30. Git Workflow

Use checkpoints:

```bash
git init
git add .
git commit -m "initial project"

# after each working feature
git add .
git commit -m "add creative upload"
git commit -m "add mock analysis report"
git commit -m "add structured AI analysis"
```

Before giving Codex a big task, commit first.

---

## 31. Best First Task for Today

Build:

```text
Text-only compliance checker with mock AI result.
```

Then:

```text
Replace mock AI with OpenAI structured output.
```

Do **not** start with deepfake detection or live social monitoring.

---

## 32. Final Project Summary

You are building:

```text
Campaign Compliance AI Desk
```

For:

```text
Political parties, candidates, campaign consultants, social media teams, legal/compliance teams.
```

Main value:

```text
Review campaign content before publishing.
Reduce compliance mistakes.
Manage AI/synthetic content labels.
Prepare MCMC review checklist.
Store evidence and approval history.
Help teams respond faster to fake/manipulated content.
```

Safe product promise:

```text
AI-assisted compliance risk detection with human review.
```

Not:

```text
AI voter manipulation or election persuasion engine.
```
