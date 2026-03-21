# Confluence Cloud REST API Integration for Dossier

## Overview

Research findings for integrating Dossier (local-first Tauri desktop app) with Confluence Cloud REST API to read pages linked to or referenced by engineering tickets.

---

## 1. Authentication

### OAuth 2.0 (3LO) - Recommended Approach

**Yes, same OAuth 2.0 system as Jira**: Confluence Cloud uses the same Atlassian OAuth 2.0 (3LO) system as Jira Cloud. **A single OAuth grant can cover both Jira + Confluence** through the unified Atlassian platform.

**Key Points:**
- OAuth 2.0 (3LO) is the recommended and most secure authentication method
- Consent is valid across all sites the app is installed in, as long as scopes don't change
- Single authorization flow works for both Jira and Confluence APIs
- Authorization endpoint: `https://auth.atlassian.com/authorize`

**Required OAuth Flow:**
1. Redirect to authorization URL with required scopes
2. User consents to permissions
3. Exchange authorization code for access token
4. Use access token for API requests

### API Token (Basic Auth) - Alternative

**Available but discouraged**: API tokens with basic auth are still supported but:
- Less secure than OAuth 2.0
- Atlassian strongly recommends OAuth 2.0 for new integrations
- API tokens are personal and tied to individual users
- Not affected by the new rate limiting system (still uses burst limits)

**Format**: `Authorization: Basic base64(email:api_token)`

---

## 2. Required OAuth Scopes for Read-Only Access

### Minimum Scope Set for Dossier Use Case:

```
read:content:confluence
read:content-details:confluence
read:page:confluence
read:comment:confluence
read:space:confluence
read:space-details:confluence
read:label:confluence
read:user:confluence
```

### Detailed Scope Breakdown:

| Scope | Description | Required For |
|-------|-------------|--------------|
| `read:content:confluence` | View content including pages, comments, attachments | Core page reading |
| `read:content-details:confluence` | View content details and properties | Page metadata |
| `read:page:confluence` | View pages specifically | Primary use case |
| `read:comment:confluence` | View comments on content | Inline & footer comments |
| `read:space:confluence` | View space details | Space context |
| `read:space-details:confluence` | View space details and properties | Space metadata |
| `read:label:confluence` | View labels on content/spaces | Page categorization |
| `read:user:confluence` | View user details | Comment authors, page creators |

### Advanced Scopes (if needed):
- `read:content.metadata:confluence` - View content summaries (lighter than full content)
- `read:hierarchical-content:confluence` - View page hierarchy/children
- `read:content.property:confluence` - View content properties
- `read:audit-log:confluence` - View audit records (if tracking page access)

---

## 3. Key API Endpoints

### Base URL Pattern:
- **REST API v2**: `https://{site}.atlassian.net/wiki/api/v2/`
- **REST API v1**: `https://{site}.atlassian.net/wiki/rest/api/`

### Core Endpoints:

#### Get Page by ID
```
GET /wiki/api/v2/pages/{id}
```
- **Parameters**: 
  - `body-format`: `atlas_doc_format` (ADF), `storage`, `view`
  - `include-labels`: `true/false`
  - `include-properties`: `true/false`
- **Returns**: Page content, metadata, version info

#### Search Pages (CQL)
```
GET /wiki/rest/api/search
GET /wiki/rest/api/content/search
```
- **Parameters**:
  - `cql`: Confluence Query Language string
  - `limit`: Number of results (default 25, max 100)
  - `start`: Offset for pagination
- **Example CQL**: `text ~ "PROJ-123" AND type = "page"`

#### Get Page Comments
```
# All comments (footer style)
GET /wiki/api/v2/pages/{id}/footer-comments

# Inline comments
GET /wiki/api/v2/pages/{id}/inline-comments
```

#### Get Page Version History
```
GET /wiki/rest/api/content/{id}/history
GET /wiki/api/v2/pages/{id}/versions
```

#### Get Page Labels
```
GET /wiki/api/v2/pages/{id}/labels
```

#### Full Text Search
```
GET /wiki/rest/api/search?cql=text~"search term"
```

---

## 4. Rate Limits

### New Points-Based System (Enforced March 2026)

**Global Pool (Default Tier)**:
- **65,000 points per hour** shared across all tenants
- Resets at top of each UTC hour
- Most apps operate comfortably within this limit

**Points Calculation**:
- Base cost: 1 point per request
- Additional points per object:
  - Pages, Spaces, Attachments: +1 point each
  - Users, Groups, Permissions: +2 points each
  - Write operations: Only base cost (1 point)

**Rate Limit Headers**:
```
X-RateLimit-Limit: Maximum requests allowed
X-RateLimit-Remaining: Remaining quota
X-RateLimit-Reset: ISO 8601 timestamp for reset
X-RateLimit-NearLimit: true when <20% remaining
Retry-After: Seconds to wait (on 429 responses)
```

**Example Costs**:
- Get single page: 2 points (1 base + 1 page)
- Get user info: 3 points (1 base + 2 user)
- Search 10 pages: 11 points (1 base + 10 pages)

### Burst Rate Limits
- Short-term limits (seconds) prevent traffic spikes
- Independent of hourly quota
- Reset quickly (within seconds)
- Apply especially to search, permissions, admin endpoints

---

## 5. Data Model Specifics

### Page Body Formats

#### Atlassian Document Format (ADF)
- **Modern format**: JSON-based structured format
- **Default in API v2**: Primary format for new content
- **Structure**: Nested JSON with nodes and marks
- **Example**:
```json
{
  "type": "doc",
  "content": [
    {
      "type": "paragraph", 
      "content": [
        {"type": "text", "text": "Hello world"}
      ]
    }
  ]
}
```

#### Storage Format
- **Legacy XML**: XHTML-based format
- **Still supported**: Available in both v1 and v2 APIs
- **More human-readable**: Closer to HTML
- **Request with**: `body-format=storage`

#### View Format
- **Read-only HTML**: Final rendered HTML
- **For display only**: Cannot be used for updates
- **Request with**: `body-format=view`

### Converting ADF/Storage to Markdown

**Available Tools**:
1. **adf-to-md** (Node.js): `npm install adf-to-md`
   ```javascript
   const adfToMarkdown = require('adf-to-md');
   const markdown = adfToMarkdown(adfDocument);
   ```

2. **atlas_doc_parser** (Python): 
   ```python
   from atlas_doc_parser import parse_adf
   markdown = parse_adf(adf_json)
   ```

3. **Custom parsing**: ADF structure is well-documented, can build custom converter

### Inline Comments Architecture

**How Inline Comments are Anchored**:
- Inline comments are tied to specific text ranges in ADF content
- Each inline comment has:
  - `pageId`: The containing page
  - Text anchor position/range (specific to ADF structure)
  - Resolved/unresolved status
- **Not easily portable**: Anchoring is specific to exact ADF content structure
- **Access via**: `/wiki/api/v2/pages/{id}/inline-comments`

**Comment Types**:
- **Inline comments**: Anchored to specific content ranges
- **Footer comments**: Traditional page-level comments
- **Resolved status**: Comments can be marked resolved/unresolved

### Page Hierarchy & Space Structure

**Spaces**:
- Top-level containers for content
- Each page belongs to exactly one space
- Spaces have keys (e.g., "ENGINEERING", "DOC") and IDs

**Page Hierarchy**:
- Pages can have parent-child relationships
- Tree structure within spaces
- Access via `read:hierarchical-content:confluence` scope
- Get children: `/wiki/api/v2/pages/{id}/children`

---

## 6. Finding Confluence Pages for Jira Tickets

### The Challenge
**No direct API**: There's no single API endpoint to find all Confluence pages linked to a Jira ticket. This requires multiple strategies.

### Strategy 1: CQL Search for Ticket Mentions

**Search page content for ticket IDs**:
```
GET /wiki/rest/api/search?cql=text ~ "PROJ-123"
```

**CQL Examples**:
```sql
# Find pages mentioning specific ticket
text ~ "PROJ-123" AND type = "page"

# Find pages with ticket pattern
text ~ "PROJ-" AND type = "page"

# Search in specific space
text ~ "PROJ-123" AND space = "ENGINEERING"

# Recent pages mentioning tickets
text ~ "PROJ-" AND lastModified >= "2024-01-01"
```

### Strategy 2: Search for Jira Macros

**Look for embedded Jira issue macros**:
```sql
# Pages containing Jira macros
macro = "jira"

# More specific macro search (if available)
text ~ "ac:name=\"jira\"" AND text ~ "PROJ-123"
```

### Strategy 3: Jira → Confluence Link Discovery

**From Jira side**:
1. Get Jira issue remote links: `GET /rest/api/3/issue/{issueKey}/remotelink`
2. Filter for Confluence URLs in remote links
3. Extract Confluence page IDs from URLs

**Application Links**:
- Jira and Confluence can be connected via Application Links
- Shared authentication enables cross-product linking
- Check: `GET /rest/applinks/3.0/applinks` (from Jira)

### Strategy 4: Smart Links Detection

**Modern linking approach**:
- Smart Links automatically create rich previews when Jira URLs are pasted in Confluence
- These appear as structured content in ADF
- Look for `inlineCard` or `blockCard` nodes in ADF containing Jira URLs

### Strategy 5: Content Property Tracking

**Custom solution**:
- Use Confluence content properties to track Jira associations
- When pages mention tickets, store structured metadata
- Query: `GET /wiki/rest/api/content/{pageId}/property`

### Recommended Approach for Dossier

**Multi-pronged search strategy**:

1. **Primary**: CQL text search for ticket patterns
2. **Secondary**: Jira remote links analysis  
3. **Enhancement**: Parse ADF content for Smart Links to Jira
4. **Future**: Consider content property indexing for better performance

**Implementation Example**:
```javascript
// 1. Search Confluence for ticket mentions
const cqlQuery = `text ~ "${ticketKey}" AND type = "page"`;
const confluenceResults = await confluence.search(cqlQuery);

// 2. Check Jira for Confluence links
const jiraLinks = await jira.getRemoteLinks(ticketKey);
const confluenceUrls = jiraLinks.filter(link => 
  link.object.url.includes('atlassian.net/wiki')
);

// 3. Combine and deduplicate results
const allPages = [...confluenceResults, ...extractPageIds(confluenceUrls)];
```

---

## Implementation Notes

### Authentication Flow
1. Register OAuth 2.0 app in Atlassian Developer Console
2. Configure scopes for both Jira + Confluence
3. Implement PKCE flow for desktop app security
4. Store refresh tokens securely in Tauri

### Error Handling
- Handle 429 rate limit responses with exponential backoff
- Respect `Retry-After` headers
- Monitor `X-RateLimit-Remaining` for proactive throttling

### Performance Optimization
- Cache stable data (pages, user info)  
- Use ETags for conditional requests
- Batch requests when possible
- Prefer metadata over full content when available

### Security Considerations
- Store OAuth tokens in secure Tauri storage
- Validate SSL certificates
- Implement token refresh logic
- Consider token encryption at rest

---

## Conclusion

Confluence Cloud REST API provides robust capabilities for Dossier's use case. The main challenges are:

1. **Rate limiting**: New points system requires careful request planning
2. **Content format**: ADF parsing needed for rich content extraction  
3. **Discovery**: No direct API for Jira→Confluence links; requires multiple search strategies
4. **Inline comments**: Complex anchoring system limits portability

The OAuth 2.0 integration with combined Jira+Confluence scopes provides a clean authentication solution for the desktop app architecture.