import { useState, useEffect } from "react";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import { getSetting, setSetting, getLicense, checkQuota } from "@/lib/ipc";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { LicenseInfo, QuotaStatus } from "@/types/settings";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type CardStatus = "disconnected" | "connected" | "checking" | "error";

interface SourceDef {
  id: string;
  name: string;
  color: string;
  configurable: boolean;
}

const SOURCES: SourceDef[] = [
  { id: "jira", name: "Jira", color: "var(--jira)", configurable: true },
  { id: "github", name: "GitHub", color: "var(--github)", configurable: true },
  { id: "linear", name: "Linear", color: "var(--linear)", configurable: true },
  { id: "slack", name: "Slack", color: "var(--slack)", configurable: true },
  { id: "confluence", name: "Confluence", color: "var(--confluence)", configurable: true },
  { id: "granola", name: "Granola", color: "var(--granola)", configurable: false },
];

// ---------------------------------------------------------------------------
// Jira config form
// ---------------------------------------------------------------------------

function JiraConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [baseUrl, setBaseUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load existing values
  useEffect(() => {
    Promise.all([
      getSetting<string>("jira_base_url"),
      getSetting<string>("jira_email"),
      getSetting<string>("jira_api_token"),
    ]).then(([url, em, tok]) => {
      if (url) setBaseUrl(url);
      if (em) setEmail(em);
      if (tok) setApiToken(tok);
    });
  }, []);

  const handleConnect = async () => {
    if (!baseUrl || !email || !apiToken) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      // Save credentials first
      await Promise.all([
        setSetting("jira_base_url", baseUrl.replace(/\/$/, "")),
        setSetting("jira_email", email),
        setSetting("jira_api_token", apiToken),
      ]);

      // Health check — try to fetch myself
      const cleanUrl = baseUrl.replace(/\/$/, "");
      const response = await fetch(`${cleanUrl}/rest/api/3/myself`, {
        headers: {
          Authorization: `Basic ${btoa(`${email}:${apiToken}`)}`,
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Invalid email or API token"
            : `Jira returned ${response.status}`
        );
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="Base URL" placeholder="https://yourcompany.atlassian.net" value={baseUrl} onChange={setBaseUrl} />
      <ConfigInput label="Email" placeholder="you@company.com" value={email} onChange={setEmail} />
      <ConfigInput label="API Token" placeholder="Paste your Jira API token" value={apiToken} onChange={setApiToken} type="password" />
      <a
        href="https://id.atlassian.com/manage-profile/security/api-tokens"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 text-xs transition-opacity hover:opacity-80"
        style={{ color: "var(--jira)" }}
      >
        Get an API token <ExternalLink size={10} />
      </a>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!baseUrl || !email || !apiToken || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "var(--jira)",
          color: "#020617",
        }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// GitHub config form
// ---------------------------------------------------------------------------

function GitHubConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [pat, setPat] = useState("");
  const [owner, setOwner] = useState("");
  const [repo, setRepo] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      getSetting<string>("github_pat"),
      getSetting<string>("github_owner"),
      getSetting<string>("github_repo"),
    ]).then(([p, o, r]) => {
      if (p) setPat(p);
      if (o) setOwner(o);
      if (r) setRepo(r);
    });
  }, []);

  const handleConnect = async () => {
    if (!pat || !owner || !repo) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      await Promise.all([
        setSetting("github_pat", pat),
        setSetting("github_owner", owner),
        setSetting("github_repo", repo),
      ]);

      const response = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: {
          Authorization: `Bearer ${pat}`,
          Accept: "application/vnd.github+json",
        },
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Invalid personal access token"
            : response.status === 404
              ? "Repository not found — check owner and repo name"
              : `GitHub returned ${response.status}`
        );
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="Personal Access Token" placeholder="ghp_..." value={pat} onChange={setPat} type="password" />
      <ConfigInput label="Owner" placeholder="org-name or username" value={owner} onChange={setOwner} />
      <ConfigInput label="Repository" placeholder="repo-name" value={repo} onChange={setRepo} />
      <a
        href="https://github.com/settings/tokens/new?scopes=repo"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 text-xs transition-opacity hover:opacity-80"
        style={{ color: "var(--github)" }}
      >
        Create a token <ExternalLink size={10} />
      </a>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!pat || !owner || !repo || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "var(--github)",
          color: "#020617",
        }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Slack config form
// ---------------------------------------------------------------------------

function SlackConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSetting<string>("slack_user_token").then((tok) => {
      if (tok) setToken(tok);
    });
  }, []);

  const handleConnect = async () => {
    if (!token) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      await setSetting("slack_user_token", token);

      const response = await fetch("https://slack.com/api/auth.test", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!data.ok) {
        if (data.error === "invalid_auth" || data.error === "token_revoked") {
          throw new Error("Invalid or expired token");
        }
        throw new Error(`Slack error: ${data.error}`);
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="User OAuth Token" placeholder="xoxp-..." value={token} onChange={setToken} type="password" />
      <p className="text-xs" style={{ color: "var(--ds-tertiary)" }}>
        Generate a User OAuth Token from your Slack app. Requires search:read scope.
      </p>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!token || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "var(--slack)",
          color: "#ffffff",
        }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Confluence config form
// ---------------------------------------------------------------------------

function ConfluenceConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [baseUrl, setBaseUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      getSetting<string>("confluence_base_url"),
      getSetting<string>("confluence_email"),
      getSetting<string>("confluence_api_token"),
    ]).then(([url, em, tok]) => {
      if (url) setBaseUrl(url);
      if (em) setEmail(em);
      if (tok) setApiToken(tok);
    });
  }, []);

  const handleConnect = async () => {
    if (!baseUrl || !email || !apiToken) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      await Promise.all([
        setSetting("confluence_base_url", baseUrl.replace(/\/$/, "")),
        setSetting("confluence_email", email),
        setSetting("confluence_api_token", apiToken),
      ]);

      const cleanUrl = baseUrl.replace(/\/$/, "");
      const response = await fetch(`${cleanUrl}/wiki/rest/api/space?limit=1`, {
        headers: {
          Authorization: `Basic ${btoa(`${email}:${apiToken}`)}`,
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Invalid email or API token"
            : `Confluence returned ${response.status}`
        );
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="Base URL" placeholder="https://yourcompany.atlassian.net" value={baseUrl} onChange={setBaseUrl} />
      <ConfigInput label="Email" placeholder="you@company.com" value={email} onChange={setEmail} />
      <ConfigInput label="API Token" placeholder="Paste your API token" value={apiToken} onChange={setApiToken} type="password" />
      <p className="text-xs" style={{ color: "var(--ds-tertiary)" }}>
        Same Atlassian credentials as Jira — if on the same instance, reuse your Jira email and token.
      </p>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!baseUrl || !email || !apiToken || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "var(--confluence)",
          color: "#ffffff",
        }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared input component
// ---------------------------------------------------------------------------

function ConfigInput({
  label,
  placeholder,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs" style={{ color: "var(--ds-secondary)" }}>
        {label}
      </label>
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md px-3 py-2 text-xs outline-none transition-colors"
        style={{
          background: "var(--surface-hover)",
          border: "1px solid var(--ds-border)",
          color: "var(--ds-primary)",
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Source card
// ---------------------------------------------------------------------------

function SourceCard({ source }: { source: SourceDef }) {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<CardStatus>("disconnected");

  // Check initial connection status on mount
  useEffect(() => {
    if (!source.configurable) return;
    const checkStatus = async () => {
      if (source.id === "jira") {
        const [url, email, token] = await Promise.all([
          getSetting<string>("jira_base_url"),
          getSetting<string>("jira_email"),
          getSetting<string>("jira_api_token"),
        ]);
        if (url && email && token) setStatus("connected");
      } else if (source.id === "github") {
        const [pat, owner, repo] = await Promise.all([
          getSetting<string>("github_pat"),
          getSetting<string>("github_owner"),
          getSetting<string>("github_repo"),
        ]);
        if (pat && owner && repo) setStatus("connected");
      } else if (source.id === "slack") {
        const token = await getSetting<string>("slack_user_token");
        if (token) setStatus("connected");
      } else if (source.id === "confluence") {
        const [url, em, tok] = await Promise.all([
          getSetting<string>("confluence_base_url"),
          getSetting<string>("confluence_email"),
          getSetting<string>("confluence_api_token"),
        ]);
        if (url && em && tok) setStatus("connected");
      } else if (source.id === "linear") {
        const key = await getSetting<string>("linear_api_key");
        if (key) setStatus("connected");
      }
    };
    checkStatus();
  }, [source.id, source.configurable]);

  const statusDot = {
    disconnected: "var(--ds-tertiary)",
    connected: "var(--success)",
    checking: "var(--warning)",
    error: "var(--destructive)",
  }[status];

  const statusLabel = {
    disconnected: "Not connected",
    connected: "Connected",
    checking: "Checking...",
    error: "Connection error",
  }[status];

  return (
    <div
      className="flex flex-col gap-3"
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--ds-border)",
        borderRadius: "8px",
        padding: "16px",
      }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="inline-block rounded-full"
            style={{ width: "8px", height: "8px", backgroundColor: statusDot }}
          />
          <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--ds-primary)" }}>
            {source.name}
          </span>
        </div>
        {source.configurable && (
          <button
            onClick={() => setExpanded((e) => !e)}
            className="p-1 transition-opacity hover:opacity-80"
            style={{ color: "var(--ds-secondary)", background: "none", border: "none", cursor: "pointer" }}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        )}
      </div>

      <span style={{ fontSize: "12px", color: "var(--ds-tertiary)" }}>
        {source.configurable ? statusLabel : "Coming soon"}
      </span>

      {source.configurable && !expanded && (
        <button
          onClick={() => setExpanded(true)}
          className="mt-1 w-full rounded-md px-3 py-2 text-xs transition-colors hover:opacity-80"
          style={{
            background: "var(--surface-hover)",
            border: "1px solid var(--ds-border)",
            color: "var(--ds-secondary)",
            cursor: "pointer",
          }}
        >
          {status === "connected" ? "Edit credentials" : "Configure"}
        </button>
      )}

      {!source.configurable && (
        <button
          disabled
          className="mt-1 w-full rounded-md px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            background: "var(--surface-hover)",
            border: "1px solid var(--ds-border)",
            color: "var(--ds-secondary)",
          }}
        >
          Establish secure channel
        </button>
      )}

      {expanded && source.id === "jira" && <JiraConfigForm onStatusChange={setStatus} />}
      {expanded && source.id === "github" && <GitHubConfigForm onStatusChange={setStatus} />}
      {expanded && source.id === "slack" && <SlackConfigForm onStatusChange={setStatus} />}
      {expanded && source.id === "confluence" && <ConfluenceConfigForm onStatusChange={setStatus} />}
      {expanded && source.id === "linear" && <LinearConfigForm onStatusChange={setStatus} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Linear config form
// ---------------------------------------------------------------------------

function LinearConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSetting<string>("linear_api_key").then((k) => {
      if (k) setApiKey(k);
    });
  }, []);

  const handleConnect = async () => {
    if (!apiKey) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      await setSetting("linear_api_key", apiKey);

      const response = await fetch("https://api.linear.app/graphql", {
        method: "POST",
        headers: {
          Authorization: apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: "{ viewer { id name } }" }),
      });

      if (response.status === 401) {
        throw new Error("Invalid API key");
      }

      const data = await response.json();
      if (data.errors?.length) {
        throw new Error(data.errors[0].message);
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="Personal API Key" placeholder="lin_api_..." value={apiKey} onChange={setApiKey} type="password" />
      <p className="text-xs" style={{ color: "var(--ds-tertiary)" }}>
        Create a key at Linear Settings → Security & Access → Personal API Keys.
      </p>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!apiKey || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ background: "var(--linear)", color: "#ffffff" }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Plan section
// ---------------------------------------------------------------------------

function PlanSection() {
  const [license, setLicense] = useState<LicenseInfo | null>(null);
  const [quota, setQuota] = useState<QuotaStatus | null>(null);

  useEffect(() => {
    getLicense().then(setLicense).catch(() => {});
    checkQuota().then(setQuota).catch(() => {});
  }, []);

  const isPro = license?.tier === "pro";

  const resetDate = quota?.resetsAt
    ? new Date(quota.resetsAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const expiryDate = license?.expiresAt
    ? new Date(license.expiresAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <div
      className="mb-8 flex flex-col gap-3"
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--ds-border)",
        borderRadius: "8px",
        padding: "16px",
      }}
    >
      <div className="flex items-center justify-between">
        <h2 style={{ fontSize: "14px", fontWeight: 500, color: "var(--ds-primary)" }}>
          Plan
        </h2>
        <span
          className="rounded-full px-2 py-0.5 text-xs font-medium"
          style={{
            background: isPro ? "var(--insight)" : "var(--surface-hover)",
            color: isPro ? "#020617" : "var(--ds-secondary)",
          }}
        >
          {isPro ? "Pro" : "Free"}
        </span>
      </div>

      {license?.email && (
        <p style={{ fontSize: "12px", color: "var(--ds-tertiary)" }}>
          {license.email}
        </p>
      )}

      {quota && (
        <p style={{ fontSize: "13px", color: "var(--ds-secondary)" }}>
          {isPro
            ? `${quota.used} briefs generated this month`
            : `${quota.used} of ${quota.limit} briefs used this month`}
        </p>
      )}

      {!isPro && resetDate && (
        <p style={{ fontSize: "12px", color: "var(--ds-tertiary)" }}>
          Resets {resetDate}
        </p>
      )}

      {isPro && expiryDate && (
        <p style={{ fontSize: "12px", color: "var(--ds-tertiary)" }}>
          Renews {expiryDate}
        </p>
      )}

      {isPro ? (
        <button
          onClick={() => openUrl("https://usedossier.io/billing")}
          className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors hover:opacity-80"
          style={{
            background: "var(--surface-hover)",
            border: "1px solid var(--ds-border)",
            color: "var(--ds-secondary)",
            cursor: "pointer",
          }}
        >
          Manage Subscription
        </button>
      ) : (
        <button
          onClick={() => openUrl("https://usedossier.io/pro")}
          className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors"
          style={{
            background: "var(--insight)",
            color: "#020617",
            cursor: "pointer",
          }}
        >
          Upgrade to Pro — $12/month
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// API Key section
// ---------------------------------------------------------------------------

function ApiKeySection() {
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getSetting<string>("anthropic_api_key").then((key) => {
      if (key) setApiKey(key);
    });
  }, []);

  const handleSave = async () => {
    await setSetting("anthropic_api_key", apiKey);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div
      className="mb-8 flex flex-col gap-3"
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--ds-border)",
        borderRadius: "8px",
        padding: "16px",
      }}
    >
      <h2 style={{ fontSize: "14px", fontWeight: 500, color: "var(--ds-primary)" }}>
        AI Model
      </h2>
      <ConfigInput
        label="Anthropic API Key"
        placeholder="sk-ant-..."
        value={apiKey}
        onChange={setApiKey}
        type="password"
      />
      <a
        href="https://console.anthropic.com/settings/keys"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 text-xs transition-opacity hover:opacity-80"
        style={{ color: "var(--insight)" }}
      >
        Get an API key <ExternalLink size={10} />
      </a>
      <button
        onClick={handleSave}
        disabled={!apiKey}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "var(--insight)",
          color: "#020617",
        }}
      >
        {saved ? "Saved" : "Save API Key"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function SettingsPage() {
  return (
    <div className="mx-auto" style={{ maxWidth: "640px", padding: "64px 24px" }}>
      <PlanSection />
      <ApiKeySection />

      <h1 className="mb-6" style={{ fontSize: "18px", fontWeight: 600, color: "var(--ds-primary)" }}>
        Sources
      </h1>

      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
        {SOURCES.map((source) => (
          <SourceCard key={source.id} source={source} />
        ))}
      </div>
    </div>
  );
}
