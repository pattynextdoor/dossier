# Slack Web API Integration Guide for Dossier

This document provides comprehensive research findings for integrating the Slack Web API into Dossier, a local-first Tauri desktop app that reads Slack messages, threads, and channel history to build context briefs for engineering tickets.

## 1. Authentication Options for Desktop Apps

### Slack OAuth 2.0 Flow

Slack uses **OAuth 2.0 v2** for app authentication. The v2 flow is the current standard and should be used for all new applications.

#### OAuth 2.0 V2 vs V1 Differences:
- **V2**: Uses `/oauth/v2/authorize` and `/oauth/v2/access` endpoints
- **V2**: Provides more granular scopes, especially for bot users
- **V2**: Bot access tokens are returned first in the response structure
- **V2**: Better separation between bot and user permissions
- **V1**: Legacy endpoints (`/oauth/authorize`, `/oauth/access`) - should be avoided

### User Tokens vs Bot Tokens

For Dossier's use case (reading messages the user can see), **User Tokens** are required:

#### User Tokens (xoxp-)
- **Recommended for Dossier**: Yes, this is what you need
- Represent workspace members and their permissions
- Allow the app to act on behalf of the user who installed it
- Can access messages that the user themselves can see
- Required for reading private channels, DMs that the user is part of

#### Bot Tokens (xoxb-)
- Represent the bot user's identity
- Cannot access private conversations unless explicitly invited
- More limited for reading existing message history
- Better for posting messages, not reading user's accessible content

### Desktop App OAuth with Localhost Redirect

**Challenge**: Slack requires HTTPS for redirect URIs, which complicates localhost usage.

#### Solutions for Tauri Desktop Apps:

1. **Local HTTPS Server**:
   - Set up a local HTTPS server on `https://localhost:8080/callback`
   - Use self-signed certificates (users will see warnings)
   - Configure redirect URI as `https://localhost:8080/callback`

2. **Loopback with Dynamic Port**:
   - Use `http://127.0.0.1:[port]/callback` format
   - Slack may accept localhost for internal testing
   - Register multiple redirect URIs with different ports

3. **Custom URI Schemes** (Recommended for Tauri):
   - Register a custom protocol like `dossier://auth/callback`
   - Configure in Tauri app manifest
   - More secure and user-friendly than localhost

4. **Device Code Flow Alternative**:
   - Consider using the user-centric `oauth/v2_user/authorize` flow
   - Better suited for desktop applications
   - Works well with MCP integrations

## 2. Required OAuth Scopes

For Dossier's functionality, you'll need **User Token scopes**:

### Core Required Scopes:
```
search:read              # Search messages across all accessible channels
channels:read            # Access public channel information
groups:read              # Access private channel information
im:read                  # Access direct messages
mpim:read                # Access group direct messages
users:read               # Get user profile information
team:read                # Get workspace information
```

### History Reading Scopes:
```
channels:history         # Read public channel message history
groups:history           # Read private channel message history
im:history               # Read DM message history
mpim:history             # Read group DM message history
```

### Additional Useful Scopes:
```
users:read.email         # Get user email addresses
files:read               # Access file attachments in messages
reactions:read           # Read message reactions
pins:read                # Access pinned messages
usergroups:read          # Read user group information
```

### Scope Coverage by Message Type:

| Message Type | Required Scopes |
|-------------|-----------------|
| Public Channels | `search:read`, `channels:read`, `channels:history` |
| Private Channels | `search:read`, `groups:read`, `groups:history` |
| Direct Messages | `search:read`, `im:read`, `im:history` |
| Group DMs | `search:read`, `mpim:read`, `mpim:history` |
| Files/Attachments | `files:read` |

## 3. Key API Endpoints

### Primary Endpoints for Dossier:

#### `search.messages`
- **URL**: `GET https://slack.com/api/search.messages`
- **Purpose**: Search for messages containing Jira ticket IDs across all accessible channels
- **Rate Limit**: Tier 2 (20+ requests per minute)
- **Required Scope**: `search:read`
- **Key Parameters**:
  - `query`: Search query (e.g., "PROJ-1234")
  - `count`: Results per page (max 100, default 20)
  - `sort`: "score" or "timestamp"
  - `highlight`: Enable query highlighting

#### `conversations.replies`
- **URL**: `GET https://slack.com/api/conversations.replies`
- **Purpose**: Get full thread replies for a message
- **Rate Limit**: Tier 3 (50+ requests per minute)
- **Required Scopes**: `channels:history`, `groups:history`, `im:history`, `mpim:history`
- **Key Parameters**:
  - `channel`: Channel ID
  - `ts`: Parent message timestamp
  - `limit`: Max messages (default 200)

#### `conversations.history`
- **URL**: `GET https://slack.com/api/conversations.history`
- **Purpose**: Get message history from a specific channel
- **Rate Limit**: Tier 3 (50+ requests per minute) - **Note**: New rate limits for non-Marketplace apps
- **Required Scopes**: `channels:history`, `groups:history`, `im:history`, `mpim:history`
- **Key Parameters**:
  - `channel`: Channel ID
  - `latest`, `oldest`: Time range filters
  - `limit`: Messages per request (default 100)

#### `conversations.list`
- **URL**: `GET https://slack.com/api/conversations.list`
- **Purpose**: Discover available channels
- **Rate Limit**: Tier 2 (20+ requests per minute)
- **Required Scopes**: `channels:read`, `groups:read`, `im:read`, `mpim:read`
- **Key Parameters**:
  - `types`: Channel types ("public_channel,private_channel,mpim,im")
  - `exclude_archived`: Skip archived channels

#### `users.info`
- **URL**: `GET https://slack.com/api/users.info`
- **Purpose**: Get detailed user information
- **Rate Limit**: Tier 4 (100+ requests per minute)
- **Required Scope**: `users:read`
- **Key Parameters**:
  - `user`: User ID

## 4. Rate Limits

### Tier Structure:
- **Tier 1**: 1+ requests per minute (very restrictive)
- **Tier 2**: 20+ requests per minute
- **Tier 3**: 50+ requests per minute  
- **Tier 4**: 100+ requests per minute
- **Special Tier**: Method-specific limits

### Per-Method Rate Limits for Dossier:
- `search.messages`: **Tier 2** (20/min) - **Critical bottleneck**
- `conversations.replies`: **Tier 3** (50/min)
- `conversations.history`: **Tier 3** (50/min)
- `conversations.list`: **Tier 2** (20/min)
- `users.info`: **Tier 4** (100/min)

### Important Rate Limit Considerations:

#### Search API Gotchas:
- Search is heavily rate-limited (Tier 2)
- Consider batching searches or caching results
- Use specific search terms to reduce API calls
- Implement exponential backoff for 429 responses

#### Burst Behavior:
- Slack allows brief bursts above the per-minute limits
- Design for ~1 request per second as baseline
- Monitor `Retry-After` headers on 429 responses

#### New Rate Limits (Effective May 29, 2025):
- **Non-Marketplace apps** have stricter limits on `conversations.history` and `conversations.replies`
- Existing installations are grandfathered
- Consider Marketplace approval for production use

## 5. Data Model Specifics

### Message Format Structure:
```json
{
  "ts": "1508284197.000015",          // Unique message timestamp
  "type": "message",
  "text": "The meaning of life is 42",    // Plain text content
  "user": "U2U85N1RV",               // User ID
  "channel": "C12345678",            // Channel ID
  "thread_ts": "1508284197.000015",  // Parent thread timestamp (if reply)
  "reply_count": 3,                  // Number of replies in thread
  "blocks": [...],                   // Rich Block Kit content
  "attachments": [...],              // Legacy attachments
  "files": [...],                    // File attachments
  "reactions": [...]                 // Message reactions
}
```

### Thread Structure:
- **Root Message**: `ts` field contains the original timestamp
- **Thread Replies**: `thread_ts` points to root message timestamp
- **Thread Detection**: If `thread_ts` exists and differs from `ts`, it's a reply
- **Reply Count**: Available on root messages via `reply_count`

### Finding Jira Ticket Mentions:

#### Search Strategies:
1. **Direct Search**: `search.messages` with ticket ID pattern
2. **Regex Patterns**: Search for `[A-Z]+-\d+` format
3. **Channel Scanning**: Use `conversations.history` with text filtering
4. **User Mentions**: Search for `<@USER>` patterns alongside tickets

#### Effective Search Queries:
```
"PROJ-1234"                    // Exact ticket match
"PROJ-1234 OR PROJ-1235"       // Multiple tickets  
"from:@username PROJ-1234"     // From specific user
"in:#engineering PROJ-1234"    // In specific channel
"after:2024-01-01 PROJ-1234"   // Date range filter
```

### User Profile Data Available:
```json
{
  "id": "U2U85N1RV",
  "name": "john.doe",
  "real_name": "John Doe",
  "display_name": "JohnD",
  "email": "john@company.com",      // Requires users:read.email
  "title": "Senior Engineer",
  "phone": "+1-555-123-4567",
  "image_512": "https://...",       // Profile image
  "status_text": "Working on PROJ-1234",
  "status_emoji": ":computer:",
  "tz": "America/New_York",
  "is_admin": false,
  "is_owner": false,
  "is_bot": false
}
```

### File/Attachment Handling:
- **Modern**: Use Block Kit `blocks` array
- **Legacy**: Check `attachments` array for older messages
- **Files**: Separate `files` array with download URLs
- **Access**: Requires `files:read` scope for content access
- **Downloads**: Use OAuth token in Authorization header

## 6. Slack App Registration

### Creating a Slack App:

1. **Go to**: [api.slack.com/apps](https://api.slack.com/apps)
2. **Click**: "Create New App"
3. **Choose**: "From scratch" (recommended for custom apps)
4. **Provide**: App name and workspace association
5. **Configure**: OAuth scopes under "OAuth & Permissions"

### Key Configuration Steps:

#### OAuth & Permissions:
- Add User Token Scopes (not Bot Token Scopes)
- Configure Redirect URLs
- Note Client ID and Client Secret

#### App Manifest (Optional):
```json
{
  "display_information": {
    "name": "Dossier",
    "description": "Context briefs for engineering tickets"
  },
  "oauth_config": {
    "scopes": {
      "user": [
        "search:read",
        "channels:read",
        "channels:history", 
        "groups:read",
        "groups:history",
        "im:read",
        "im:history",
        "mpim:read", 
        "mpim:history",
        "users:read",
        "files:read"
      ]
    },
    "redirect_urls": [
      "https://localhost:8080/callback",
      "dossier://auth/callback"
    ]
  }
}
```

### Distribution Options:

#### 1. Undistributed (Internal Use)
- **Best for**: Single workspace testing
- **Installation**: One-click install in associated workspace
- **Limitations**: Cannot be installed in other workspaces
- **OAuth**: Not required for single workspace

#### 2. Unlisted Distribution
- **Best for**: Pilot testing, private beta
- **Installation**: OAuth flow required
- **Access**: Via shareable URL or "Add to Slack" button
- **Review**: No Slack review required
- **Rate Limits**: Subject to new restrictions (May 2025)

#### 3. Slack Marketplace (Listed)
- **Best for**: Public/commercial distribution
- **Installation**: Through Slack App Directory
- **Requirements**: Slack review and approval process
- **Benefits**: Higher rate limits, better discoverability
- **Timeline**: Review process can take several weeks

### App Directory Approval:

#### For Individual Users (Dossier Use Case):
- **Not Required**: Users can install unlisted apps directly
- **Admin Approval**: Some workspaces require admin approval for any app
- **Marketplace Benefits**: Higher trust, better rate limits
- **Recommendation**: Start unlisted, move to Marketplace for broader adoption

#### Review Requirements (if pursuing Marketplace):
- Security review
- Privacy policy
- Terms of service
- App functionality testing
- User experience evaluation
- Scope justification

## Implementation Recommendations for Dossier

### 1. Start Simple:
- Begin with undistributed app for development
- Use user token authentication
- Focus on core search functionality

### 2. Authentication Flow:
- Implement custom URI scheme for Tauri (`dossier://auth/callback`)
- Store tokens securely in Tauri's secure storage
- Implement token refresh/validation

### 3. API Usage Strategy:
- Cache search results to minimize API calls
- Implement rate limiting with exponential backoff
- Batch related requests where possible
- Use pagination for large datasets

### 4. Error Handling:
- Handle scope-related errors gracefully
- Provide clear user feedback for permission issues
- Implement retry logic for transient failures

### 5. Future Considerations:
- Plan for Marketplace submission if scaling beyond individual use
- Consider Enterprise Grid support for larger organizations
- Implement comprehensive logging for debugging OAuth issues

---

*Research completed: March 21, 2026*
*Sources: Official Slack Developer Documentation, API Reference, Community Examples*