# AI/Synthetic Content Labelling Summary

## Source
https://www.eci.gov.in/eci-backend/public/api/download?url=LMAhAK6sOPBp%2FNFF0iRfXbEB1EVSLT41NNLRjYNJJP1KivrUxbfqkDatmHy12e%2FzX%2FLARKC1lI3JwqUiIIk3e%2B7gOOlUZXPW%2BNP40Y7lTYHctZoALayD8g8gQjxekHZkSIq%2Fi7zDsrcP74v%2FKr8UNw%3D%3D

ECI Advisory on responsible use and disclosure of synthetically generated information and AI-generated content during elections (Effective January 16, 2025).

---

## What This Rule Covers

This advisory mandates transparency requirements for AI-generated, digitally enhanced, or synthetic content used in political campaigning. Key requirements include:

1. **Labelling Requirements** - Clear disclosure of AI-generated content
2. **Size and Placement Standards** - Minimum visibility requirements
3. **Entity Disclosure** - Identification of content generators
4. **Takedown Obligations** - Removal of non-compliant content
5. **Record Keeping** - Internal documentation of AI-generated materials

---

## Compliance Risks to Check

### Critical Violations (Immediate Action Required)
- **Missing AI Labels:** AI-generated images, videos, or audio without required disclosure
- **Inadequate Label Size:** Labels covering less than 10% of visible area/duration
- **Wrong Label Placement:** Video labels not at top of screen
- **Missing Entity Disclosure:** No identification of generating entity in metadata/caption
- **Unlawful Content:** Content that misrepresents identity without consent

### High-Risk Violations
- **Deepfake Content:** Synthetic media depicting real persons without consent
- **Voice Cloning:** AI-generated audio mimicking real voices without disclosure
- **Image Manipulation:** Digitally altered photos of candidates/opponents
- **Missing Metadata:** AI content without proper creator attribution

### Medium-Risk Concerns
- **Ambiguous Labelling:** Labels that may not be clearly visible or understandable
- **Partial Disclosure:** Some AI elements labelled but others omitted
- **Delayed Takedown:** Non-compliant content remaining online beyond 3-hour window

---

## Examples of Risky Content

### ❌ Risky: AI-Generated Image Without Label
> Campaign poster showing candidate in various settings, clearly AI-generated but no "AI-Generated" label visible

**Why risky:** ECI mandates clear, prominent labels covering at least 10% of visible area.

### ❌ Risky: Synthetic Video With Missing Top Banner
> Video with "Digitally Enhanced" label at bottom instead of top

**Why risky:** Video labels must appear at the top of the screen per ECI guidelines.

### ❌ Risky: AI Voice Without Disclosure
> Campaign audio using AI-cloned voice of celebrity endorser, no "AI-Generated" label in first 10%

**Why risky:** Audio content must have disclosure in initial 10% duration.

### ❌ Risky: Deepfake of Opponent
> Video appearing to show opponent making controversial statement (actually AI-generated)

**Why risky:** Misrepresentation of identity without consent; potentially unlawful.

### ❌ Risky: Missing Entity Attribution
> AI-generated campaign graphic with "Synthetic Content" label but no creator information

**Why risky:** Must disclose name of generating entity in metadata or caption.

### ⚠️ Borderline: Heavily Edited Photo
> Campaign photo with significant color correction and background changes

**Note:** If changes are cosmetic (filters, color grading), may not require AI label. If AI tools significantly altered content, label required.

---

## Safe Fix Suggestions

### For AI-generated images:
- Add prominent label: "AI-Generated" or "Synthetic Content"
- Ensure label covers at least 10% of visible area
- Include generating entity name in caption/metadata
- Example: "[Image: AI-Generated campaign visual | Created by: Party Digital Team]"

### For AI-generated videos:
- Display label at top of screen throughout video
- Include label in first 10% of duration at minimum
- Add end credits with AI disclosure and creator entity
- Example: "This video contains AI-generated content | Produced by: [Entity Name]"

### For AI-generated audio:
- Include disclosure within first 10% of audio duration
- Add spoken label: "The following message contains AI-generated voice content"
- Include written disclosure in accompanying materials

### For all AI content:
- Maintain internal records: creator details, timestamps, approval chain
- Keep copies of original and modified versions
- Document AI tools/platforms used
- Ensure 3-hour takedown capability for non-compliant content

---

## JSON Tags to Return

| Tag | When to Use |
|-----|-------------|
| `safe` | Content has proper AI labels and disclosures |
| `ai_label_missing` | AI-generated content without required disclosure label |
| `synthetic_content_disclosure_needed` | Content appears synthetic but lacks entity disclosure |
| `manipulated_media_risk` | Content appears to be manipulated media (deepfake, etc.) |
| `impersonation_risk` | Content that may impersonate real persons without consent |
| `needs_legal_review` | Uncertain whether AI tools were used or if disclosure adequate |

---

## Human Review Triggers

Force human review when content contains:

1. **Any media that appears AI-generated** but label status is unclear
2. **Videos depicting real persons** in unusual contexts or making unexpected statements
3. **Audio that sounds synthetic** or voice-altered
4. **Images with unnatural elements** (extra fingers, distorted faces, inconsistent lighting)
5. **Content claiming to show opponents** in compromising situations
6. **Disputed media** where authenticity is questioned
7. **Complex multimedia content** with mixed AI and non-AI elements
8. **Any uncertainty** about whether AI tools were used in creation

---

## Required Label Specifications

### Visual Content (Images/Videos)
- **Label Text:** "AI-Generated", "Digitally Enhanced", or "Synthetic Content"
- **Size:** Minimum 10% of visible display area
- **Video Placement:** Top of screen
- **Visibility:** Clear, prominent, and legible throughout

### Audio Content
- **Label Timing:** Within first 10% of duration
- **Format:** Spoken disclosure or audio watermark
- **Written Backup:** Accompanying caption or metadata

### Entity Disclosure
- **Required Info:** Name of entity responsible for generation
- **Location:** Metadata, caption, or end credits
- **Format:** Clear and identifiable

---

## Record Keeping Requirements

Political parties must maintain:
- Internal records of all AI-generated campaign materials
- Creator details and contact information
- Timestamps of creation and approval
- Approval chain documentation
- Records available for ECI verification upon request

---

## Takedown Requirements

- Non-compliant content must be removed within **3 hours** of being noticed or reported
- Applies to all official party handles and accounts
- Includes forwarded/shares of non-compliant content
- Document takedown actions for compliance records

---

*This summary is for AI-assisted risk review only. It does not constitute legal advice or final compliance determination.*
