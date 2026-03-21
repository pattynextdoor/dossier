# Granola & Linear Integration Research for Dossier

**Research Date:** March 21, 2026  
**Purpose:** Evaluate Granola (meeting notes) and Linear (project management) for potential integration into Dossier, a local-first Tauri desktop app that builds context briefs from developer tools.

---

## Granola - Meeting Notes App

### Local Data Access

**✅ Excellent local access options available**

- **Primary storage location:** `~/Library/Application Support/Granola/` (macOS)
- **Cache file format:** `~/Library/Application Support/Granola/cache-v3.json`
- **File structure:** JSON format with comprehensive meeting data

**Data Structure (from cache-v3.json):**
```json
{
  "id": "meeting-uuid",
  "title": "Weekly Team Sync", 
  "date": "2024-01-15T10:00:00.000Z",
  "people": ["Alice", "Bob"],
  "summary": "AI-generated meeting summary...",
  "notes_markdown": "Your notes in markdown...",
  "transcript_text": "Full conversation with speaker labels...",
  "transcript_segments": [
    {
      "speaker": "Alice",
      "text": "Let's get started...", 
      "start": 0,
      "end": 2500
    }
  ]
}
```

**Community Tools (Proof of Concept):**
- **Raycast Extension:** Successfully reads local data, includes WorkOS authentication tokens
- **granola-export tool:** Exports transcripts to JSON, provides automatic sync capabilities
- **LobeHub Skill:** Reads local cache without API keys

### API Access

**✅ Official API now available (Enterprise plan required)**

- **API Type:** RESTful API  
- **Access Level:** Enterprise workspace administrators only
- **Scope:** Read access to publicly accessible notes within workspace
- **Rate Limits:** 
  - Burst: 25 requests
  - Sustained: 5 requests/second (300/minute)
  - Time window: 5 seconds
- **Authentication:** API keys via Settings → Workspaces → API tab

**Export Functionality:**
- Zapier integration available
- Community webhook tools (`granola-webhook`)
- JSON export via community tools
- No public export API for individual users

### Meeting-to-Ticket Matching Strategies

**Recommended approaches for Dossier:**

1. **Title-based matching:** Meeting titles often contain ticket IDs (e.g., "ENG-123 Sprint Planning")
2. **Participant correlation:** Match meeting attendees to ticket assignees/watchers
3. **Temporal correlation:** Link meetings to ticket activity within time windows
4. **Content analysis:** Extract ticket references from transcripts using NLP

---

## Linear - Project Management

### Authentication

**✅ Flexible authentication options well-suited for desktop apps**

**Personal API Keys (Recommended for Dossier):**
- Location: Account → Security & Access → Personal API Keys
- Simpler implementation for desktop app
- No redirect URLs or OAuth complexity
- Configurable permissions: Read, Write, Admin, Create issues, Create comments
- Team-level access restrictions available

**OAuth 2.0:**
- Better for applications that others will use
- More complex implementation
- Automatic webhook registration support

**Recommendation:** Personal API Keys for Dossier's local-first approach

### API Specifics

**✅ Excellent GraphQL-first API**

- **API Type:** GraphQL (native)
- **Endpoint:** `https://api.linear.app/graphql`
- **SDK:** Official TypeScript SDK available
- **Schema:** Fully introspectable, type-safe
- **Rate Limits:** 1,800 requests/minute (significantly higher than Jira)
- **Response Times:** 2-5 second P95 for standard queries (faster than Jira Cloud)

**Key Queries for Dossier:**
```graphql
# Get issues with full context
query GetIssues($filter: IssueFilter) {
  issues(filter: $filter) {
    nodes {
      id
      identifier  # e.g., ENG-123
      title
      description
      state { name }
      assignee { name email }
      labels { nodes { name } }
      priority
      createdAt
      updatedAt
      comments { nodes { body createdAt user { name } } }
      attachments { nodes { url title } }
      project { name }
      team { name }
    }
  }
}
```

### Data Model

**✅ Clean, developer-friendly structure**

**Core Entities:**
- **Issues:** title, description, state, assignee, labels, priority, team
- **Comments:** Markdown support, user attribution, timestamps
- **Projects:** Hierarchical organization, milestones
- **Teams:** Multi-team workspace support
- **Attachments:** File references with metadata
- **Issue History:** Full audit trail available

**GitHub Integration:**
- Automatic PR linking via branch names (`feature/ENG-123-fix-bug`)
- Magic words in commits (`fixes ENG-123`)
- Assignee syncing between GitHub and Linear
- PR status updates reflected in Linear timeline
- Webhook support for real-time updates

### Webhooks

**✅ Comprehensive real-time event system**

**Supported Events:**
- Issues, Comments, Issue attachments
- Documents, Emoji reactions
- Projects, Project updates, Cycles
- Labels, Users, Issue SLAs

**Integration Strategy for Dossier:**
- Use webhooks to trigger context brief updates
- React to issue state changes, new comments, etc.
- Batch webhook events to avoid excessive API calls

---

## Linear vs Jira Comparison

### Advantages of Linear over Jira

**✅ Simpler Integration:**
- **GraphQL-first:** Single endpoint, type-safe, introspectable
- **Higher rate limits:** 1,800/min vs Jira's complex points system
- **Faster responses:** 2-5s P95 vs slower Jira Cloud performance  
- **Better docs:** Interactive schema explorer, official TypeScript SDK
- **Cleaner data model:** Less enterprise complexity, more developer-focused

**✅ Shared Extraction Logic:**
- Issue-to-meeting correlation strategies can be shared
- Similar participant/assignee matching logic
- Comment/note timestamp correlation patterns
- GitHub integration patterns transferable

### Challenges Compared to Jira

**⚠️ Considerations:**
- **Analytics:** Less complex reporting than Jira (by design)
- **Enterprise features:** Fewer workflow customizations
- **Adoption:** May not be used in all organizations (vs widespread Jira usage)

**Migration Strategy:**
```typescript
// Shared interface for issue extractors
interface IssueExtractor {
  getIssues(filter: IssueFilter): Promise<Issue[]>;
  getComments(issueId: string): Promise<Comment[]>;
  getHistory(issueId: string): Promise<HistoryEntry[]>;
}

class LinearExtractor implements IssueExtractor {
  // GraphQL-based implementation
}

class JiraExtractor implements IssueExtractor {
  // REST API-based implementation  
}
```

---

## Integration Recommendations for Dossier

### Phase 1: Local Data Integration
1. **Granola:** Read from `cache-v3.json` for immediate access
2. **Linear:** Personal API key authentication with basic issue fetching
3. **Matching:** Title-based ticket ID extraction, participant correlation

### Phase 2: Enhanced Context
1. **Granola:** Implement webhook monitoring for new meetings
2. **Linear:** Add webhook support for real-time issue updates
3. **Matching:** Add temporal correlation, content analysis

### Phase 3: Enterprise Features
1. **Granola:** Enterprise API integration for teams with paid plans
2. **Linear:** OAuth support for shared team installations
3. **Advanced correlation:** ML-based topic matching, auto-tagging

### Technical Implementation

**Recommended Stack:**
```rust
// Tauri + Rust backend
use serde::{Deserialize, Serialize};
use tokio_postgres::Client;

#[derive(Serialize, Deserialize)]
struct MeetingContext {
    meeting: GranolaMeeting,
    related_issues: Vec<LinearIssue>,
    correlation_confidence: f32,
}

// Local-first storage with optional sync
async fn build_context_brief(meeting_id: &str) -> Result<MeetingContext> {
    let meeting = granola_extractor.get_meeting(meeting_id).await?;
    let issues = linear_extractor.find_related_issues(&meeting).await?;
    
    Ok(MeetingContext {
        meeting,
        related_issues: issues,
        correlation_confidence: calculate_confidence(&meeting, &issues),
    })
}
```

### Privacy & Security

**Local-first approach benefits:**
- Granola cache remains on local machine
- Linear API calls only when needed
- No persistent cloud storage of meeting transcripts
- User controls all data access and retention

---

## Conclusion

Both Granola and Linear offer excellent integration opportunities for Dossier:

**Granola:** Local cache provides immediate access to meeting data without API dependencies. Official API available for Enterprise users. Rich transcript data with speaker attribution and timestamps.

**Linear:** Superior API experience compared to Jira, with faster performance, higher rate limits, and cleaner GraphQL interface. Strong GitHub integration patterns. Well-suited for developer-focused tools.

**Integration Feasibility:** ✅ **Highly Recommended**

The combination enables powerful context briefs linking meeting discussions to relevant project work, with local-first architecture ensuring privacy and performance.