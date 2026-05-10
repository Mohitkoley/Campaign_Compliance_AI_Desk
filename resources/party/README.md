# Party Resources

This directory contains party-specific compliance resources for the Campaign Compliance AI Desk.

## Purpose

The files in this directory provide the AI system with party-specific context for compliance review. This includes approved messaging, official positions, and candidate information that helps the system distinguish between legitimate party content and potentially problematic material.

## Planned Resources

The following resources will be added to this directory:

### 1. manifesto.md
**Purpose:** Official party manifesto and policy positions

**Content:**
- Key campaign promises with official wording
- Policy positions on major issues
- Development agenda and priorities
- Official stance on controversial topics

**Compliance Use:**
- Verify claims against official party positions
- Check for unauthorized promises
- Ensure messaging aligns with approved manifesto

---

### 2. approved-slogans.md
**Purpose:** Pre-approved campaign slogans and taglines

**Content:**
- Official campaign slogans
- Approved hashtags for social media
- Standardized messaging templates
- Regional language variations

**Compliance Use:**
- Verify slogans are party-approved
- Check for unauthorized variations
- Ensure consistent messaging

---

### 3. official-handles.md
**Purpose:** Verified social media accounts and official communication channels

**Content:**
- Official Twitter/X handles
- Verified Facebook pages
- Official Instagram accounts
- YouTube channels
- WhatsApp business numbers
- Website URLs

**Compliance Use:**
- Verify account authenticity
- Identify impersonation risks
- Ensure proper account disclosure

---

### 4. candidate-names.md
**Purpose:** Official candidate list and authorized spokespersons

**Content:**
- Constituency-wise candidate names
- Official spokespersons authorized to speak for party
- Key party leaders and their roles
- Candidate contact information for official use

**Compliance Use:**
- Verify candidate authorization
- Check spokesperson permissions
- Ensure accurate attribution

---

### 5. approved-claims.md
**Purpose:** Fact-checked and approved factual claims

**Content:**
- Claims with verified sources
- Statistics with attribution
- Official party achievements with evidence
- Pre-approved criticism of opposition (fact-based only)

**Compliance Use:**
- Verify factual claims have approved sources
- Flag uncited or unverified claims
- Ensure evidence-based campaigning

---

### 6. disclaimers.md
**Purpose:** Standard legal disclaimers and disclosure language

**Content:**
- Required political disclaimers
- AI-generated content labels
- Expenditure disclosure statements
- Official account identification language

**Compliance Use:**
- Ensure proper disclaimers on all content
- Standardize AI labelling
- Meet MCMC disclosure requirements

---

### 7. legal-team-notes.md
**Purpose:** Specific guidance from party legal team

**Content:**
- High-priority compliance areas
- Sensitive topics requiring extra review
- Recent legal advisories
- Escalation procedures for complex cases

**Compliance Use:**
- Flag content requiring legal team attention
- Apply party-specific risk thresholds
- Ensure consistent legal interpretation

---

## Usage in RAG System

These resources will be:

1. **Chunked and indexed** for retrieval during compliance review
2. **Tagged with metadata** including source filename and section headings
3. **Retrieved contextually** based on content being reviewed
4. **Used to verify** claims, slogans, and official positions
5. **Referenced in AI outputs** as rule_source when applicable

## Security and Access

- These files contain party-internal information
- Access should be restricted to authorized compliance team members
- Regular updates required as campaign evolves
- Version control recommended for tracking changes

## Integration with ECI Resources

Party resources work alongside ECI resources (`/resources/eci/`) to provide:
- **ECI Resources:** Legal framework and regulatory requirements
- **Party Resources:** Specific context for accurate compliance review

Together, they enable the AI system to make informed, context-aware compliance decisions.

---

*This README serves as documentation for the party resources directory. Individual resource files will be added as the campaign develops.*
