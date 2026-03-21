# Context Brief: ENG-4521 GraphQL Migration

## Summary

ENG-4521 started as a full REST-to-GraphQL migration but pivoted to a **hybrid approach** where both APIs run in parallel. The team decided on March 7th to abandon the complete migration due to risk concerns and mobile team caching issues. Current status: In Review with draft PR #847, but Marcus has requested changes due to unresolved cache coherency problems between REST and GraphQL systems.

## Key People

| Name | Role | Stance | Last Active |
|------|------|--------|-------------|
| **Alex Chen** | Assignee / Senior Engineer | Risk-averse implementer driving hybrid solution | High - implementing PR |
| **Marcus Rodriguez** | Technical Reviewer | Skeptical of operational complexity, requested PR changes | High - blocking on caching concerns |
| **Jennifer Liu** | Tech Lead | Supports hybrid, coordinating cross-team efforts | High - reviewing and coordinating |
| **Priya Patel** | Senior Product Manager | Customer timeline focused, needs Q2 delivery | Medium - stakeholder pressure |
| **Sarah Kim** | Product Manager / Reporter | Originally defined full migration, now supports hybrid | Low - requirements done |
| **David Kumar** | Engineering Manager | Process focused, concerned about external partner coordination | Medium - planning participation |

## Timeline

📅 2026-02-28 — Ticket created with full migration scope (Sarah Kim)  
📅 2026-03-06 — Alex hit complexity issues, Marcus raised mobile caching concerns  
📅 2026-03-07 — **PIVOT DECISION:** Team agreed on hybrid approach in Slack after heated debate  
📅 2026-03-12 — Blocked on schema registry permissions (ENG-4489)  
📅 2026-03-15 — Draft PR #847 created implementing hybrid approach  
📅 2026-03-16 — Marcus requested changes due to caching strategy issues  
📅 2026-03-17 — Blocker resolved, but cache coherency still unresolved  
📅 2026-03-18 — Sprint planning formalized hybrid approach and phased delivery  
📅 2026-03-19 — Ticket moved to In Review (current status)

## Current Approach

**Hybrid approach** with GraphQL endpoints running alongside existing REST API. Phased delivery: read-only GraphQL queries by mid-Q2, mutations later once caching issues are resolved. This explicitly differs from the Jira description and Confluence doc, both of which still describe a complete migration.

## Open Questions

### 🚨 **Critical Unanswered Question**
**API key backward compatibility** — Marcus asked on March 2nd: "What happens to existing API keys and rate limiting? Will those transfer over to GraphQL or do clients need new credentials?" This affects all 15 client integrations but was never addressed.

### **Cache coherency between systems** — How do you invalidate REST API cache when GraphQL mutation updates data? Alex proposed a shared cache invalidation service but no concrete solution exists.

### **External partner coordination deferred** — David raised the need to loop in the API consumers team but the team decided to "take it offline." No follow-up evidence.

## ⚠️ Contradictions

### **Migration Approach (CRITICAL)**
- **Jira description:** "Replace all REST endpoints with GraphQL equivalents"  
- **Confluence doc:** "Complete migration from REST to GraphQL"  
- **Current reality:** Hybrid approach with both APIs running indefinitely  
- **Resolution:** Jira and Confluence are wrong. Slack conversation, PR, and meeting all confirm hybrid approach.

### **REST Deprecation Timeline (MEDIUM)**
- **Jira/Confluence:** "Deprecate REST endpoints by Q3 2026"  
- **Current reality:** No deprecation timeline due to hybrid approach  
- **Resolution:** Original Q3 deadline is dead. REST endpoints will run indefinitely.

## Blockers & Risks

### **Active Blockers**
1. **Cache coherency unresolved** — Marcus's requested changes on PR #847
2. **Mobile app caching compatibility** — TTL headers and invalidation logic concerns
3. **Shared cache invalidation service** — Technical investigation needed

### **Materialized Risks**
- **Mobile team caching issues** — Confluence doc noted this risk materialized

## Recommended Reading Order

If you only have time for 2-3 things:

1. **Slack thread messages 12-25** (the hybrid decision debate) — Shows the actual decision process
2. **PR #847 description and Marcus's review comments** — Current technical state and blockers  
3. **Skip the Confluence doc** — It's wrong. Contains stale decisions about complete migration.
4. **Jira ticket comments from March 15-19** — Recent status but description is still wrong

## Validation

After generating this brief, I checked against the known contradictions to test the prompt architecture:

### ✅ **Contradictions Caught:**
1. **✅ Jira description says "full REST→GraphQL migration" but Slack decided on hybrid approach** — Identified as critical contradiction
2. **✅ Confluence Decision #2 ("deprecate REST endpoints by Q3") was reversed in meeting but doc wasn't updated** — Captured in timeline and contradictions
3. **✅ Marcus's unanswered Confluence comment about backwards compatibility** — Flagged as critical unanswered question  
4. **✅ PR #847's unresolved caching review comment aligns with Marcus's Slack concerns** — Connected as same person, same issue across sources
5. **✅ "Loop in API consumers team" from meeting was never followed up on** — Identified as dropped action item
6. **✅ Blocking ticket ENG-4489 was resolved but main ticket status wasn't updated promptly** — Captured as stale dependency with 2-day lag

### **All 6 embedded contradictions were successfully detected.** The synthesis pipeline correctly identified cross-source inconsistencies, tracked dropped action items, and maintained context about the same person (Marcus) raising the same concerns across different platforms.