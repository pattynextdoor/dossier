# Jira Cloud REST API Integration Research for Dossier

**Research Date:** March 21, 2026  
**Dossier App:** Local-first Tauri desktop app for reading Jira tickets and context

## Executive Summary

For a local-first desktop app like Dossier, **OAuth 2.0 (3LO)** is the recommended authentication method over API tokens. While API tokens are simpler to implement, Atlassian explicitly discourages their use and they don't comply with their security requirements. OAuth 2.0 provides better security, user control, and future-proofing for a production desktop application.

## 1. Authentication Options for Desktop Apps

### OAuth 2.0 (3LO) - Recommended ✅

**Flow Overview:**
1. **Authorization URL**: `https://auth.atlassian.com/authorize`
2. **Token Endpoint**: `https://auth.atlassian.com/oauth/token`
3. **Access Resources**: `https://api.atlassian.com/oauth/token/accessible-resources`

**OAuth 2.0 Flow for Desktop Apps:**

```
1. App opens browser to authorization URL with parameters:
   - audience: api.atlassian.com
   - client_id: YOUR_CLIENT_ID
   - scope: space-separated list of required scopes
   - redirect_uri: YOUR_CALLBACK_URL
   - state: user-bound security token
   - response_type: code
   - prompt: consent

2. User authenticates and grants permissions

3. Browser redirects to callback URL with authorization code

4. App exchanges code for access token:
   POST https://auth.atlassian.com/oauth/token
   {
     "grant_type": "authorization_code",
     "client_id": "YOUR_CLIENT_ID", 
     "client_secret": "YOUR_CLIENT_SECRET",
     "code": "AUTHORIZATION_CODE",
     "redirect_uri": "YOUR_CALLBACK_URL"
   }

5. Response includes access_token, refresh_token, expires_in

6. Get accessible resources (cloud IDs):
   GET https://api.atlassian.com/oauth/token/accessible-resources
   Authorization: Bearer ACCESS_TOKEN

7. Make API calls using:
   https://api.atlassian.com/ex/jira/{cloudid}/{api_endpoint}
```

**Refresh Token Behavior:**
- Uses **rotating refresh tokens** (90-day inactivity expiry)
- Each refresh returns new access_token AND new refresh_token
- Must replace old refresh_token with new one
- 10-minute reuse window to handle network concurrency

**Pros:**
- More secure (scoped permissions)
- User can revoke access
- Complies with Atlassian security requirements
- Supports refresh tokens for long-term access
- Future-proof

**Cons:**
- More complex implementation
- Requires web browser flow
- Need to handle token refresh

### API Tokens (Basic Auth) - Not Recommended ❌

**Flow:**
```
Authorization: Basic base64(email:api_token)
```

**Pros:**
- Simple to implement
- No OAuth flow needed

**Cons:**
- **Atlassian explicitly discourages** for apps
- Doesn't comply with security requirements
- User must manually generate and share tokens
- No scoped permissions
- Less secure (full account access)
- May be deprecated in future

## 2. Required OAuth Scopes

**Minimum scope set for reading Jira data:**

```
read:jira-work read:jira-user
```

**Complete scope breakdown for Dossier's needs:**

| Feature | Scope | Description |
|---------|--------|-------------|
| **Issues** | `read:issue:jira` | Read issue details |
| **Comments** | `read:comment:jira` | Read issue comments |
| **Changelog** | `read:issue.changelog:jira` | Read issue history/changelog |
| **Issue Links** | `read:issue-link:jira` | Read linked issues |
| **Users** | `read:jira-user` | Read user profiles (for authors) |
| **Custom Fields** | `read:field:jira` | Read field definitions |
| **Sprints** | Included in `read:jira-work` | Sprint data via Agile API |
| **Projects** | `read:project:jira` | Project information |
| **Attachments** | `read:attachment:jira` | Issue attachments |

**Recommended scopes for Dossier:**
```
read:jira-work read:jira-user read:issue.changelog:jira
```

**Note:** `read:jira-work` is a broader scope that includes most issue-related permissions. For a read-only app, this provides good coverage without over-requesting permissions.

## 3. Key API Endpoints

All endpoints use the pattern: `https://api.atlassian.com/ex/jira/{cloudid}/rest/api/3/{endpoint}`

### Core Issue Operations

```http
# Get issue by key with full context
GET /rest/api/3/issue/{issueIdOrKey}?expand=changelog,comment,attachment,issuelinks

# Search issues with JQL
POST /rest/api/3/search
{
  "jql": "project = PROJ AND created >= -30d",
  "maxResults": 50,
  "fields": ["summary", "status", "assignee", "created"],
  "expand": ["changelog"]
}

# Get issue changelog  
GET /rest/api/3/issue/{issueIdOrKey}/changelog

# Get issue comments
GET /rest/api/3/issue/{issueIdOrKey}/comment

# Get linked issues
GET /rest/api/3/issue/{issueIdOrKey}/remotelink
```

### Sprint & Agile Data

Sprint data is accessed via the Jira Software REST API:

```http
# Get sprint details
GET /rest/agile/1.0/sprint/{sprintId}

# Get issues in sprint  
GET /rest/agile/1.0/sprint/{sprintId}/issue

# Get sprints for board
GET /rest/agile/1.0/board/{boardId}/sprint

# Get boards
GET /rest/agile/1.0/board
```

### User & Metadata

```http
# Get user info
GET /rest/api/3/user?accountId={accountId}

# Get current user profile (requires read:me scope)
GET https://api.atlassian.com/me

# Get custom fields
GET /rest/api/3/field

# Get recent issues for onboarding
POST /rest/api/3/search
{
  "jql": "assignee = currentUser() ORDER BY updated DESC",
  "maxResults": 20
}
```

## 4. Rate Limits

Jira Cloud enforces **three independent rate limiting systems**:

### 4.1 Points-Based Quota (Per Hour)

**Global Pool (Default):** 65,000 points/hour shared across all tenants

**Points calculation:**
- **Base cost:** 1 point per request
- **Core objects (Issues, Projects, etc.):** +1 point each
- **Identity objects (Users, Groups):** +2 points each  
- **Write operations:** 1 point total (no per-object cost)

**Examples:**
```
GET /issue/ABC-123              → 2 points (1 base + 1 issue)
GET /search (10 issues)         → 11 points (1 base + 10 issues)  
GET /user (returns 5 users)     → 11 points (1 base + 5×2 users)
POST /issue                     → 1 point (write operations flat rate)
```

### 4.2 Burst API Rate Limits (Per Second)

**Per endpoint, per tenant limits:**
- **GET requests:** 100 requests/second (default)
- **POST requests:** 100 requests/second
- **PUT requests:** 50 requests/second
- **DELETE requests:** 50 requests/second

**Special endpoint limits:**
- `GET /issue/{key}`: 150 requests/second
- `GET /issue/{key}/changelog`: 200 requests/second
- `POST /search`: 150 requests/second

### 4.3 Per-Issue Write Limits

**Write operations per issue:**
- **Short window:** 20 writes per 2 seconds
- **Long window:** 100 writes per 30 seconds

### Rate Limit Headers

```http
HTTP/1.1 429 Too Many Requests
RateLimit-Reason: jira-quota-global-based | jira-burst-based | jira-per-issue-on-write
Retry-After: 30
X-RateLimit-Limit: 65000
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 2026-03-21T01:00:00Z
```

### Rate Limit Gotchas

1. **Quota resets at top of UTC hour** (not rolling)
2. **Burst limits are per-endpoint** - hitting limit on `/search` doesn't affect `/issue`
3. **Points are based on objects returned** - paginate large responses
4. **Different RateLimit-Reason values** require different handling strategies
5. **Use exponential backoff with jitter** for retries

## 5. Data Model Specifics

### 5.1 Comments Structure

**Atlassian Document Format (ADF)** is used in v3 API:

```json
{
  "body": {
    "type": "doc",
    "version": 1,
    "content": [
      {
        "type": "paragraph",
        "content": [
          {
            "type": "text",
            "text": "This is a comment with formatting"
          }
        ]
      }
    ]
  }
}
```

**API Version Differences:**
- **v2 API:** Plain text comments (`"body": "text"`)
- **v3 API:** ADF format for rich content

**For read-only access:** Use ADF → text conversion library or extract text content from ADF nodes.

### 5.2 Changelog Structure

Issue history is in `changelog.histories[]`:

```json
{
  "changelog": {
    "histories": [
      {
        "id": "12345",
        "created": "2026-03-21T10:00:00.000+0000",
        "author": {
          "accountId": "user123",
          "displayName": "John Doe"
        },
        "items": [
          {
            "field": "status",
            "fieldtype": "jira",
            "from": "10001",
            "fromString": "To Do", 
            "to": "10002",
            "toString": "In Progress"
          }
        ]
      }
    ]
  }
}
```

**Key fields:**
- `field`: Field name that changed
- `fromString`/`toString`: Human-readable values
- `from`/`to`: Internal IDs

### 5.3 Custom Fields

**Discovery:**
```http
GET /rest/api/3/field
```

**Response structure:**
```json
{
  "id": "customfield_10001",
  "name": "Story Points", 
  "custom": true,
  "schema": {
    "type": "number",
    "custom": "com.atlassian.jira.plugin.system.customfieldtypes:float"
  }
}
```

**In issue data:** Custom fields appear as `customfield_XXXXX` in the issue's `fields` object.

### 5.4 Sprint Data

**Sprint information is a custom field** that appears in issue data when using Agile API endpoints:

```json
{
  "fields": {
    "sprint": {
      "id": 37,
      "name": "Sprint 1",
      "state": "active",
      "goal": "Complete user auth",
      "startDate": "2026-03-15T09:00:00.000Z",
      "endDate": "2026-03-29T17:00:00.000Z"
    },
    "customfield_10020": [
      {
        "id": 37,
        "name": "Sprint 1", 
        "state": "active"
      }
    ]
  }
}
```

**Sprint data location:**
- **Native sprint field:** Available when using `/rest/agile/1.0/` endpoints
- **Custom field:** Shows as `customfield_XXXXX` in regular issue API
- **Closed sprints:** Available in `closedSprints` array

## 6. Atlassian App Registration

### App Registration Process

**You do NOT need to register as an Atlassian Connect app.** You can use standalone OAuth 2.0 (3LO).

**Registration steps:**

1. **Go to Developer Console**
   - Visit [developer.atlassian.com](https://developer.atlassian.com)
   - Click profile icon → "Developer console"

2. **Create new app**
   - Click "Create" → "OAuth 2.0 integration"
   - Provide app name and description

3. **Configure OAuth 2.0**
   - Add callback URL (e.g., `http://localhost:8080/callback` for desktop)
   - Note your Client ID and Client Secret

4. **Add API permissions**
   - Go to "Permissions" 
   - Add Jira API with required scopes

5. **Distribution (optional)**
   - Enable sharing for multi-user apps
   - Apps are private by default

### Connect vs OAuth 2.0 (3LO)

| Aspect | Connect Apps | OAuth 2.0 (3LO) |
|--------|--------------|------------------|
| **Registration** | Full app descriptor required | Simple developer console setup |
| **Hosting** | Must be web-hosted | Can be desktop/local |
| **Authentication** | JWT-based | OAuth 2.0 standard |
| **Installation** | Admin installs via Marketplace | User authorizes directly |
| **Best for** | Web apps, complex integrations | Desktop apps, simple integrations |

**For Dossier:** OAuth 2.0 (3LO) is the right choice as a desktop app.

### Marketplace Listing

**Not required** for OAuth 2.0 apps, but available:
- OAuth apps can be listed for discovery
- Listing is informational only (no direct install)
- Required for Atlassian approval/review

## Implementation Recommendations

### 1. Authentication Flow for Tauri Desktop App

```rust
// Simplified flow
1. Open system browser to OAuth URL
2. Start local server to listen for callback  
3. Extract authorization code from callback
4. Exchange for access token
5. Store refresh token securely
6. Get cloud ID for API calls
```

### 2. Error Handling Strategy

```javascript
// Rate limit handling
if (response.status === 429) {
  const reason = response.headers.get('RateLimit-Reason');
  const retryAfter = response.headers.get('Retry-After');
  
  switch(reason) {
    case 'jira-quota-global-based':
      // Pause all API requests until reset
      break;
    case 'jira-burst-based':  
      // Slow down this specific endpoint
      break;
    case 'jira-per-issue-on-write':
      // Add delay for this issue only
      break;
  }
  
  await delay(retryAfter * 1000);
}
```

### 3. Optimal API Usage Patterns

```javascript
// Batch data fetching
GET /issue/{key}?expand=changelog,comment,attachment,issuelinks,transitions

// Paginate large result sets  
POST /search { "startAt": 0, "maxResults": 50 }

// Filter fields to reduce points
POST /search { "fields": ["summary", "status", "assignee"] }
```

### 4. Local Storage Strategy

- **Tokens:** Store securely (Tauri's secure storage)
- **Issue cache:** Local SQLite/IndexedDB for offline access
- **Sync strategy:** Delta syncs using `updated >= lastSync`

## Security Considerations

1. **Client Secret:** Store securely in desktop app (Tauri keystore)
2. **State parameter:** Use cryptographically secure random values
3. **PKCE:** Consider implementing PKCE for additional security
4. **Token rotation:** Handle refresh token rotation properly
5. **Scope minimization:** Request only needed permissions

## Next Steps

1. Set up development Atlassian Cloud instance
2. Register OAuth 2.0 app in Developer Console
3. Implement OAuth flow in Tauri
4. Build API client with rate limiting
5. Design local caching strategy
6. Implement ADF → text conversion
7. Test with various issue types and custom fields

---

**Last Updated:** March 21, 2026  
**Sources:** Atlassian Developer Documentation, REST API v3, Software REST API v1.0