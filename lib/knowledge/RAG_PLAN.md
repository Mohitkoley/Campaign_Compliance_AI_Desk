# RAG Plan for Campaign Compliance AI Desk

This document outlines the Retrieval-Augmented Generation (RAG) architecture for the compliance review system.

## Overview

The RAG system retrieves relevant context from ECI regulations and party resources to provide accurate, grounded compliance analysis. This ensures the AI's decisions are based on official sources rather than training data alone.

## Document Corpus

### 1. ECI Resources (`/resources/eci/`)

| File | Content Type | Chunk Strategy |
|------|-------------|----------------|
| `model-code-of-conduct-summary.md` | Regulatory rules | By section (General Conduct, Polling Day, Manifesto, etc.) |
| `ai-synthetic-content-labelling-summary.md` | Technical requirements | By requirement type (Labelling, Disclosure, Takedown) |
| `responsible-social-media-summary.md` | Platform guidelines | By violation type (Fake News, Impersonation, Manipulation) |
| `mcmc-pre-certification-summary.md` | Process documentation | By media type (TV, Radio, Social Media, Bulk SMS) |
| `eci-source-index.md` | Source registry | Single chunk (reference only) |

### 2. Party Resources (`/resources/party/`)

| File | Content Type | Chunk Strategy |
|------|-------------|----------------|
| `manifesto.md` | Policy positions | By policy area (Economy, Education, Healthcare, etc.) |
| `approved-slogans.md` | Messaging templates | By slogan + context |
| `official-handles.md` | Account registry | By platform + verification status |
| `candidate-names.md` | Personnel info | By constituency + role |
| `approved-claims.md` | Fact-checked content | By claim + evidence |
| `disclaimers.md` | Legal language | By disclaimer type |
| `legal-team-notes.md` | Internal guidance | By topic + priority |

## Chunking Strategy

### Chunk Size
- **Target size:** 500-1000 tokens per chunk
- **Overlap:** 100 tokens between chunks for context continuity
- **Boundary preference:** Preserve markdown headers and bullet lists

### Metadata Attachment

Each chunk must include:

```typescript
interface ChunkMetadata {
  // Source identification
  sourceFile: string;           // e.g., "model-code-of-conduct-summary.md"
  sourceType: "eci" | "party";  // Regulatory or party-specific
  
  // Location within document
  sectionHeading: string;         // e.g., "General Conduct"
  subsectionHeading?: string;    // e.g., "Communal Appeals"
  
  // Content classification
  contentType: "rule" | "example" | "guidance" | "procedure";
  
  // Searchable tags
  tags: string[];                // e.g., ["communal", "personal-attack", "ai-labelling"]
  
  // Priority for retrieval
  priority: "critical" | "high" | "medium" | "low";
  
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
}
```

### Example Chunk Structure

```json
{
  "content": "## Communal Appeals\n\nThe MCC prohibits any appeal to caste or communal feelings for securing votes. Criticism of other parties or candidates should be confined to their policies and programmes, past record and work.\n\n### Examples of Risky Content\n\n❌ Risky: 'Vote for us because we represent the true interests of [Community X]'\n\n**Why risky:** Direct appeal to communal/caste identity for electoral gain.",
  "metadata": {
    "sourceFile": "model-code-of-conduct-summary.md",
    "sourceType": "eci",
    "sectionHeading": "Compliance Risks to Check",
    "subsectionHeading": "High-Risk Violations",
    "contentType": "rule",
    "tags": ["communal", "caste", "religion", "high-risk", "mcc"],
    "priority": "critical",
    "createdAt": "2025-01-15T00:00:00Z",
    "updatedAt": "2025-01-15T00:00:00Z"
  }
}
```

## Embedding Strategy

### Embedding Model
- **Primary:** OpenAI `text-embedding-3-large` or equivalent
- **Fallback:** `text-embedding-3-small` for cost efficiency
- **Dimensions:** 3072 (large) / 1536 (small)

### Vector Database
- **Recommended:** Pinecone, Weaviate, or ChromaDB
- **Index name:** `campaign-compliance-knowledge`
- **Namespace strategy:** Separate namespaces for ECI vs Party resources

### Index Configuration
```python
# Pinecone example
index_config = {
    "dimension": 3072,
    "metric": "cosine",
    "spec": {
        "serverless": {
            "cloud": "aws",
            "region": "us-east-1"
        }
    }
}
```

## Retrieval Strategy

### Query Preprocessing

1. **Content Classification**
   - Detect content type: text, image description, video script, audio transcript
   - Identify key entities: candidates, parties, locations, dates
   - Extract sentiment and tone indicators

2. **Query Expansion**
   - Generate semantic variations of the query
   - Add relevant synonyms for compliance terms
   - Include entity names and variations

### Retrieval Pipeline

```typescript
async function retrieveContext(query: string, options: RetrieveOptions): Promise&lt;ContextChunk[]&gt; {
  // Step 1: Generate embedding for query
  const queryEmbedding = await generateEmbedding(query);
  
  // Step 2: Multi-namespace search
  const [eciResults, partyResults] = await Promise.all([
    searchNamespace("eci", queryEmbedding, { topK: 5 }),
    searchNamespace("party", queryEmbedding, { topK: 3 })
  ]);
  
  // Step 3: Rerank by relevance
  const allResults = [...eciResults, ...partyResults];
  const reranked = await rerankResults(query, allResults);
  
  // Step 4: Filter by priority and deduplicate
  const filtered = reranked
    .filter(r =&gt; r.score &gt; 0.7)
    .filter((r, i, arr) =&gt; 
      arr.findIndex(t =&gt; t.metadata.sectionHeading === r.metadata.sectionHeading) === i
    );
  
  // Step 5: Return top N chunks
  return filtered.slice(0, options.maxChunks || 8);
}
```

### Retrieval Parameters

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| Top K (ECI) | 5 | Ensure comprehensive regulatory coverage |
| Top K (Party) | 3 | Provide context without overwhelming |
| Similarity threshold | 0.70 | Balance precision and recall |
| Max chunks total | 8 | Fit within context window |
| Reranking | Cohere/ColBERT | Improve result quality |

## Context Injection into Prompts

### Prompt Structure

```typescript
interface ComplianceReviewRequest {
  content: string;
  contentType: "text" | "image" | "video" | "audio";
  retrievedContext: {
    eciChunks: RetrievedChunk[];
    partyChunks: RetrievedChunk[];
  };
  metadata: {
    candidateName?: string;
    constituency?: string;
    intendedPlatform?: string;
    isPaidAdvertisement?: boolean;
  };
}
```

### Context Formatting

```
## RETRIEVED ECI REGULATIONS

[Source: model-code-of-conduct-summary.md | Section: General Conduct]
The MCC prohibits any appeal to caste or communal feelings for securing votes...

[Source: ai-synthetic-content-labelling-summary.md | Section: Labelling Requirements]
AI-generated content must bear a clear label covering at least 10% of visible area...

## RETRIEVED PARTY CONTEXT

[Source: manifesto.md | Section: Economic Policy]
Our party's official position on economic development includes...
```

## Rule Source Attribution

### Capturing Source Information

When the AI identifies an issue, it must capture:

```typescript
interface ComplianceIssue {
  rule_source: string;    // e.g., "ECI Model Code of Conduct"
  rule_title: string;     // e.g., "General Conduct - Communal Appeals"
  evidence: string;       // Quote from retrieved context
  explanation: string;    // AI analysis
  suggested_fix: string;  // Safe rewrite
  severity: "low" | "medium" | "high";
}
```

### Source Mapping

| Retrieved Chunk Source | rule_source Value | rule_title Format |
|------------------------|-------------------|-------------------|
| model-code-of-conduct-summary.md | "ECI Model Code of Conduct" | "{SectionHeading} - {SubsectionHeading}" |
| ai-synthetic-content-labelling-summary.md | "ECI AI/Synthetic Content Labelling Advisory" | "{SectionHeading}" |
| responsible-social-media-summary.md | "ECI Responsible Social Media Advisory" | "{SectionHeading}" |
| mcmc-pre-certification-summary.md | "MCMC Pre-Certification Guidelines" | "{SectionHeading}" |
| party resources | "Party Guidelines" | "{FileName} - {SectionHeading}" |

## Evaluation Using Test Cases

### Test Case Integration

```typescript
interface ComplianceTestCase {
  name: string;
  input: string;
  expectedRiskLevel: "low" | "medium" | "high";
  expectedCategories: string[];
  requiredContext?: string[];  // Sources that should be retrieved
}
```

### Evaluation Metrics

1. **Retrieval Accuracy**
   - Precision: % of retrieved chunks relevant to the query
   - Recall: % of relevant chunks successfully retrieved
   - MRR (Mean Reciprocal Rank): Position of first relevant chunk

2. **Compliance Analysis Accuracy**
   - Risk level accuracy: Correct classification rate
   - Category precision: Correct tag assignment
   - Human review necessity: Appropriate escalation rate

3. **Source Attribution**
   - Correct rule_source citation
   - Accurate rule_title reference
   - Proper evidence quotation

### Evaluation Process

```typescript
async function evaluateTestCase(testCase: ComplianceTestCase): Promise&lt;EvaluationResult&gt; {
  // Step 1: Run retrieval
  const retrievedChunks = await retrieveContext(testCase.input);
  
  // Step 2: Check if required context was retrieved
  const contextRecall = checkRequiredContext(retrievedChunks, testCase.requiredContext);
  
  // Step 3: Run compliance analysis
  const analysis = await analyzeCompliance(testCase.input, retrievedChunks);
  
  // Step 4: Compare with expected results
  const riskLevelMatch = analysis.risk_level === testCase.expectedRiskLevel;
  const categoryMatch = arraysEqual(
    analysis.risk_categories.sort(), 
    testCase.expectedCategories.sort()
  );
  
  // Step 5: Check source attribution
  const attributionValid = analysis.issues.every(issue =&gt; 
    validateSourceAttribution(issue.rule_source, issue.rule_title)
  );
  
  return {
    testCase: testCase.name,
    passed: riskLevelMatch && categoryMatch && attributionValid,
    metrics: { contextRecall, riskLevelMatch, categoryMatch, attributionValid },
    details: { retrievedChunks, analysis }
  };
}
```

### Continuous Evaluation

1. **Daily Batch Tests**
   - Run all test cases against current system
   - Track metrics over time
   - Alert on regression

2. **A/B Testing**
   - Compare retrieval strategies
   - Test different embedding models
   - Evaluate reranking approaches

3. **Human Review Feedback**
   - Capture corrections from legal team
   - Use feedback to improve retrieval
   - Update test cases based on real examples

## Implementation Roadmap

### Phase 1: Basic RAG (Week 1-2)
- [ ] Set up vector database
- [ ] Chunk and embed ECI resources
- [ ] Implement basic retrieval
- [ ] Integrate with compliance prompt

### Phase 2: Enhanced Retrieval (Week 3-4)
- [ ] Add party resources
- [ ] Implement metadata filtering
- [ ] Add query expansion
- [ ] Basic reranking

### Phase 3: Optimization (Week 5-6)
- [ ] Fine-tune retrieval parameters
- [ ] Implement evaluation pipeline
- [ ] Add caching layer
- [ ] Optimize for latency

### Phase 4: Production (Week 7-8)
- [ ] Monitoring and alerting
- [ ] Feedback loop integration
- [ ] Continuous evaluation
- [ ] Documentation and training

## Technical Stack Recommendations

| Component | Recommended | Alternatives |
|-----------|-------------|--------------|
| Embeddings | OpenAI text-embedding-3-large | Cohere embed, local models |
| Vector DB | Pinecone | Weaviate, ChromaDB, Qdrant |
| Reranking | Cohere Rerank | Cross-encoders, ColBERT |
| Orchestration | LangChain | LlamaIndex, custom code |
| Caching | Redis | In-memory, disk cache |
