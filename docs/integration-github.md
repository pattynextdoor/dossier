# GitHub API Integration Guide for Dossier

## Overview
This document outlines the GitHub REST API and GraphQL API integration strategy for Dossier, a local-first Tauri desktop app that reads PRs, reviews, commits, and issues linked to engineering tickets.

## 1. Authentication Options for Desktop Apps

### GitHub OAuth App vs GitHub App

**GitHub Apps (Recommended)**
- **Pros:**
  - Fine-grained permissions (repository-specific access)
  - Short-lived tokens (1 hour expiration)
  - Better security model with installation access tokens
  - Built-in centralized webhooks
  - Rate limits scale with number of installations
  - Independent operation (not tied to user account)
  - Can act on behalf of users OR independently
- **Cons:**
  - More complex setup and installation flow
  - Requires user/organization installation approval

**OAuth Apps**
- **Pros:**
  - Simpler authorization flow
  - Direct user authorization
  - Familiar OAuth 2.0 pattern
- **Cons:**
  - Broad scopes only (not repository-specific)
  - Tokens don't expire automatically
  - Lower rate limits (5,000 req/hour fixed)
  - Access to ALL user repositories within scope

**Recommendation for Dossier:** Use GitHub App for production due to better security and permissions model, but consider OAuth App for initial development/testing due to simpler setup.

### Device Flow (Recommended for Desktop)

The device flow is specifically designed for headless applications, CLI tools, and desktop apps without web browsers.

**How it works:**
1. App requests device and user verification codes from `POST https://github.com/login/device/code`
2. User navigates to `https://github.com/login/device` in their browser
3. User enters the verification code shown by the app
4. App polls `POST https://github.com/login/oauth/access_token` until authorization completes

**Parameters:**
```json
// Step 1: Request codes
{
  "client_id": "your_app_id",
  "scope": "repo user"
}

// Response
{
  "device_code": "3584d83530557fdd1f46af8289938c8ef79f9dc5",
  "user_code": "WDJB-MJHT",
  "verification_uri": "https://github.com/login/device",
  "expires_in": 900,
  "interval": 5
}
```

**Rate limits:** 50 verification submissions per hour per application.

### Personal Access Tokens (PAT)

**Fine-grained PATs (Recommended)**
- Repository-specific permissions
- More granular control (Contents: read, Issues: read, Pull requests: read)
- Organization approval may be required
- Expiration required (max 1 year)
- Subject to organization token policies

**Classic PATs**
- Broad scopes only (`repo`, `user`, etc.)
- Access to all accessible repositories
- Can be set to never expire
- Not subject to organization approval
- Legacy approach

**For Dossier:** Offer fine-grained PATs as a fallback option for users who prefer not to install apps.

### OAuth Web Flow with Localhost Callback

For desktop apps that can open a web browser:
- Redirect URI: `http://127.0.0.1:PORT/callback` (preferred over `localhost`)
- Use PKCE (Proof Key for Code Exchange) for security
- App listens on localhost port during authorization

## 2. Required Scopes/Permissions

### OAuth Apps (Classic Scopes)

**Minimum required:**
- `repo` - Full repository access (read/write to code, issues, PRs, etc.)
  - Includes: repository content, issues, pull requests, reviews, commit status
- `user:email` - Read user email addresses

**Alternative minimal approach:**
- `public_repo` - For public repositories only
- `repo:status` - Read/write commit statuses
- `user:email` - Read user email

### GitHub Apps (Fine-grained Permissions)

**Repository permissions:**
- **Contents:** Read (repository content, commits, branches)
- **Issues:** Read (issues and comments)  
- **Pull requests:** Read (PRs, reviews, review comments)
- **Metadata:** Read (repository metadata)
- **Commit statuses:** Read (CI/status checks)

**Optional permissions:**
- **Actions:** Read (workflow runs, artifacts)
- **Projects:** Read (repository projects)

### Fine-grained PATs

**Repository permissions:**
- **Contents:** Read
- **Issues:** Read
- **Pull requests:** Read
- **Metadata:** Read
- **Actions:** Read (optional, for CI status)

## 3. Key API Endpoints

### REST API Endpoints

**Search:**
- `GET /search/issues?q=TICKET-123+type:pr` - Search PRs by ticket ID
- `GET /search/issues?q=TICKET-123+type:issue` - Search issues by ticket ID
- `GET /search/commits?q=TICKET-123` - Search commits by message

**Pull Requests:**
- `GET /repos/{owner}/{repo}/pulls/{number}` - Get PR details
- `GET /repos/{owner}/{repo}/pulls/{number}/reviews` - Get PR reviews
- `GET /repos/{owner}/{repo}/pulls/{number}/comments` - Get review comments
- `GET /repos/{owner}/{repo}/pulls/{number}/commits` - Get PR commits
- `GET /repos/{owner}/{repo}/pulls/{number}/files` - Get changed files/diff

**Issues:**
- `GET /repos/{owner}/{repo}/issues/{number}` - Get issue details
- `GET /repos/{owner}/{repo}/issues/{number}/comments` - Get issue comments

**Commits:**
- `GET /repos/{owner}/{repo}/commits` - List commits
- `GET /repos/{owner}/{repo}/commits/{sha}` - Get commit details
- `GET /repos/{owner}/{repo}/compare/{base}...{head}` - Compare commits

**Status Checks:**
- `GET /repos/{owner}/{repo}/commits/{sha}/status` - Get combined status
- `GET /repos/{owner}/{repo}/commits/{sha}/check-runs` - Get check runs

### GraphQL Advantages

**Single query for complex data:**
```graphql
query GetPRWithReviews($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      title
      body
      state
      mergeable
      commits(first: 50) {
        nodes {
          commit {
            oid
            message
            author {
              name
              email
            }
          }
        }
      }
      reviews(first: 50) {
        nodes {
          state
          body
          author {
            login
          }
          comments(first: 50) {
            nodes {
              body
              path
              line
            }
          }
        }
      }
      comments(first: 50) {
        nodes {
          body
          author {
            login
          }
        }
      }
    }
  }
}
```

**Equivalent REST calls (4 requests):**
1. `GET /repos/{owner}/{repo}/pulls/{number}`
2. `GET /repos/{owner}/{repo}/pulls/{number}/commits`
3. `GET /repos/{owner}/{repo}/issues/{number}/comments`
4. `GET /repos/{owner}/{repo}/pulls/{number}/reviews`

## 4. Rate Limits

### REST API
- **Authenticated users:** 5,000 requests/hour
- **Search API:** 30 requests/minute
- **Secondary rate limit:** 900 points/minute (prevents abuse)

### GraphQL API
- **Point-based system:** 5,000 points/hour
- **Complex queries cost more points** (calculated by GitHub)
- **Secondary rate limit:** 2,000 points/minute
- **Points calculation:** Based on query complexity, nested fields, etc.

### Best Practices
- **Use ETags/Conditional requests** for cached responses (304 Not Modified)
- **GraphQL for complex nested data** (fewer requests, but higher point cost)
- **REST for simple data** (lower point cost per request)
- **Implement exponential backoff** for rate limit handling
- **Cache responses locally** when possible

### Rate Limit Headers
```http
X-RateLimit-Limit: 5000
X-RateLimit-Remaining: 4999
X-RateLimit-Reset: 1691591363
X-RateLimit-Used: 1
```

## 5. Data Model Specifics

### PR Review States
- **APPROVED** - Reviewer approves the changes
- **CHANGES_REQUESTED** - Reviewer requests changes before merge
- **COMMENTED** - General feedback without explicit approval/rejection
- **DISMISSED** - Review was dismissed (by repo admin or PR author)
- **PENDING** - Review started but not submitted

### Comment Types

**Issue Comments** (`/repos/{owner}/{repo}/issues/{number}/comments`):
- General comments on PR/issue
- Shown in main conversation thread
- Can include @mentions, reactions

**Review Comments** (`/repos/{owner}/{repo}/pulls/{number}/comments`):
- Line-specific code review comments
- Attached to specific file/line in diff
- Part of a review or standalone

**Review Body**:
- Summary comment when submitting a review
- Accompanies APPROVED/CHANGES_REQUESTED/COMMENTED state

### Status Checks and CI Integration
- **Status API** (legacy): Simple pass/fail status
- **Checks API** (modern): Rich status with annotations, logs
- **Combined status**: Aggregated status from all checks

### Labels, Milestones, Projects
- **Labels:** Categorization and filtering
- **Milestones:** Group issues/PRs by release/sprint
- **Projects:** Kanban-style project management

## 6. Linking PRs to Tickets

### Detection Strategies

**1. Branch Names**
```bash
feature/TICKET-123-add-new-feature
bugfix/JIRA-456-fix-login-bug
```

**2. PR Title/Description**
```
[TICKET-123] Add new feature
Fix login bug (fixes JIRA-456)
```

**3. Commit Messages**
```bash
git commit -m "TICKET-123: Implement new feature"
git commit -m "Fix login issue - resolves JIRA-456"
```

**4. API Search Patterns**
```javascript
// Search for ticket references in PRs
const searchQueries = [
  `${ticketId} type:pr repo:${owner}/${repo}`,
  `${ticketId} in:title type:pr repo:${owner}/${repo}`,
  `${ticketId} in:body type:pr repo:${owner}/${repo}`
];

// Search for ticket references in commits
const commitSearch = `${ticketId} repo:${owner}/${repo}`;
```

### Implementation Strategy
1. **Extract ticket patterns** from PR titles, descriptions, branch names
2. **Use GitHub Search API** to find related PRs/issues
3. **Parse commit messages** for ticket references
4. **Cross-reference** with JIRA/Linear/etc. APIs for validation

## 7. GitHub App Registration

### Registration Process
1. **Navigate to GitHub Settings** → Developer settings → GitHub Apps
2. **Click "New GitHub App"**
3. **Configure basic information:**
   - App name: "Dossier"
   - Homepage URL: `https://your-app-website.com`
   - Description: "Local-first engineering ticket and PR viewer"

### Required Configuration
**Webhook URL:** `https://your-webhook-endpoint.com/github` (optional)
**Permissions:** Set repository permissions as outlined in section 2
**Subscribe to events:** Pull request, Issues, Push (optional)

### Device Flow Setup
- **Enable Device Flow** in app settings
- **Callback URL:** Not required for device flow
- **Request user authorization (OAuth) during installation:** Yes

### Marketplace Listing (Optional)

**Requirements:**
- Complete app registration
- Verify webhook endpoint (if using webhooks)
- Create marketplace listing draft
- Provide app description, pricing, support info
- Submit for GitHub review

**Listing Process:**
1. **App Settings** → Marketplace section → "List in Marketplace"
2. **Complete required fields:**
   - App description and features
   - Pricing plan (free for Dossier)
   - Support information
   - Privacy policy and terms of service
3. **Submit for review** (GitHub approval process)

### Installation Flow for Users

**For Organization Installation:**
1. User navigates to GitHub App page or marketplace listing
2. Clicks "Install" 
3. Selects repositories (all or specific)
4. Confirms permissions
5. App receives installation webhook (optional)

**For User Authentication (Device Flow):**
1. User opens Dossier app
2. App displays device code and verification URL
3. User visits GitHub device authorization page
4. User enters device code
5. App receives access token and can make API calls

## 8. Implementation Recommendations

### Architecture
- **Use GraphQL for complex data fetching** (PR + reviews + comments)
- **Use REST for simple operations** and searches
- **Implement local caching** to minimize API calls
- **Store tokens securely** in OS keychain (Tauri provides APIs)

### Error Handling
- **Rate limit handling** with exponential backoff
- **Network error retry** with circuit breaker pattern
- **Token refresh** for expired credentials
- **Graceful degradation** when API is unavailable

### Security
- **Store credentials in OS keychain**, not plain text
- **Use HTTPS only** for all API calls
- **Validate GitHub webhook signatures** (if using webhooks)
- **Implement token rotation** for long-running installations

## 9. Example Integration Code

### Device Flow Authentication (Rust/Tauri)
```rust
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tokio::time::sleep;

#[derive(Deserialize)]
struct DeviceCodeResponse {
    device_code: String,
    user_code: String,
    verification_uri: String,
    expires_in: u64,
    interval: u64,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    token_type: String,
    scope: String,
}

async fn github_device_flow(client_id: &str) -> Result<String, Box<dyn std::error::Error>> {
    let client = Client::new();
    
    // Step 1: Get device code
    let device_response: DeviceCodeResponse = client
        .post("https://github.com/login/device/code")
        .form(&[("client_id", client_id)])
        .send()
        .await?
        .json()
        .await?;
    
    println!("Visit: {}", device_response.verification_uri);
    println!("Enter code: {}", device_response.user_code);
    
    // Step 2: Poll for token
    let poll_interval = Duration::from_secs(device_response.interval);
    let expires_at = std::time::Instant::now() + Duration::from_secs(device_response.expires_in);
    
    loop {
        if std::time::Instant::now() > expires_at {
            return Err("Device code expired".into());
        }
        
        let token_response = client
            .post("https://github.com/login/oauth/access_token")
            .form(&[
                ("client_id", client_id),
                ("device_code", &device_response.device_code),
                ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ])
            .header("Accept", "application/json")
            .send()
            .await?;
            
        if token_response.status().is_success() {
            let token: TokenResponse = token_response.json().await?;
            return Ok(token.access_token);
        }
        
        sleep(poll_interval).await;
    }
}
```

### GraphQL Query Example
```rust
use serde_json::json;

async fn get_pr_with_reviews(
    token: &str, 
    owner: &str, 
    repo: &str, 
    pr_number: i32
) -> Result<serde_json::Value, Box<dyn std::error::Error>> {
    let client = Client::new();
    
    let query = r#"
        query($owner: String!, $repo: String!, $number: Int!) {
            repository(owner: $owner, name: $repo) {
                pullRequest(number: $number) {
                    title
                    body
                    state
                    mergeable
                    reviews(first: 50) {
                        nodes {
                            state
                            body
                            author { login }
                        }
                    }
                    comments(first: 50) {
                        nodes {
                            body
                            author { login }
                        }
                    }
                }
            }
        }
    "#;
    
    let variables = json!({
        "owner": owner,
        "repo": repo,
        "number": pr_number
    });
    
    let response = client
        .post("https://api.github.com/graphql")
        .header("Authorization", format!("Bearer {}", token))
        .header("User-Agent", "Dossier/1.0")
        .json(&json!({
            "query": query,
            "variables": variables
        }))
        .send()
        .await?
        .json::<serde_json::Value>()
        .await?;
    
    Ok(response)
}
```

## Conclusion

For Dossier's GitHub integration:

1. **Start with OAuth App** for quick prototyping
2. **Migrate to GitHub App** for production (better security/permissions)
3. **Use Device Flow** for desktop authentication
4. **Leverage GraphQL** for complex data fetching
5. **Implement proper rate limiting** and caching
6. **Store credentials securely** in OS keychain

This approach provides a solid foundation for reading GitHub PRs, reviews, commits, and issues while maintaining good security practices and user experience.