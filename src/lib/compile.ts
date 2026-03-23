import { getSetting, saveBrief, getBrief, checkQuota } from '@/lib/ipc';
import type { CachedBrief } from '@/lib/ipc';
import { getConnector } from '@/connectors';
import { compileBrief, createClaudeClient, HAIKU_MODEL } from '@/pipeline';
import { DEMO_TICKET_ID, getDemoPayloads } from './demo-scenario';
import type { SourceType, SourcePayload, TicketRef } from '@/types/sources';
import type {
  PipelineResult,
  CachedExtractionEntry,
  ExtractedFacts,
} from '@/pipeline/types';

/**
 * Map a PipelineResult to a CachedBrief for persistence.
 *
 * Generates fresh UUIDs for the brief and each child row, extracts
 * source types from the extractions array, and serialises the full
 * StructuredBrief as a JSON string in the `markdown` field so we can
 * reconstruct it when loading from cache.
 *
 * The extractions array now includes contentHash so that future
 * compilations can skip unchanged sources (delta-aware extraction).
 */
function mapResultToCache(ticketId: string, result: PipelineResult): CachedBrief {
  const briefId = crypto.randomUUID();

  return {
    id: briefId,
    ticketId,
    version: 1,
    status: 'complete',
    generatedAt: new Date().toISOString(),
    sourcesUsed: result.extractions.map((e) => e.sourceType),
    inputHash: null,
    pass2Reconciled: result.reconciliation,
    markdown: JSON.stringify(result.brief),
    agentFormat: result.brief.agentFormat,
    generationTimeMs: result.generationTimeMs,
    tokenUsage: result.tokenUsage,
    people: result.reconciliation.people.map((p) => ({
      id: crypto.randomUUID(),
      briefId,
      name: p.canonicalName,
      role: p.role ?? null,
      stance: p.stance ?? null,
      activityLevel: p.activityLevel ?? null,
      sources: p.sources ?? null,
    })),
    contradictions: result.reconciliation.contradictions.map((c) => ({
      id: crypto.randomUUID(),
      briefId,
      severity: c.severity,
      description: c.description,
      sourceA: c.factA.attribution.sourceType ?? null,
      sourceB: c.factB.attribution.sourceType ?? null,
      resolved: null,
    })),
    extractions: result.extractions.map((e) => ({
      id: crypto.randomUUID(),
      briefId,
      sourceType: e.sourceType,
      contentHash: e.contentHash ?? '',
      facts: e.facts,
      tokenUsage: e.tokenUsage,
      createdAt: new Date().toISOString(),
    })),
  };
}

/**
 * Build a cached extractions map from a CachedBrief's extraction rows.
 *
 * This reconstructs the Map<SourceType, CachedExtractionEntry> that
 * compileBrief needs in order to skip LLM calls for sources whose
 * content hash hasn't changed since the last run.
 */
function buildCachedExtractionsMap(
  cached: CachedBrief,
): Map<SourceType, CachedExtractionEntry> {
  const map = new Map<SourceType, CachedExtractionEntry>();
  for (const ext of cached.extractions ?? []) {
    if (ext.contentHash && ext.facts) {
      map.set(ext.sourceType as SourceType, {
        contentHash: ext.contentHash,
        facts: ext.facts as ExtractedFacts,
        tokenUsage: ext.tokenUsage ?? { input: 0, output: 0 },
      });
    }
  }
  return map;
}

/**
 * Check which sources have all required credentials configured.
 *
 * Each source needs a specific set of settings to be present. We check
 * them in parallel per-source and only include sources where every
 * required field is non-null.
 */
export async function getConfiguredSources(): Promise<SourceType[]> {
  const configured: SourceType[] = [];

  // Check Jira -- needs base URL, email, and API token
  const [jiraUrl, jiraEmail, jiraToken] = await Promise.all([
    getSetting<string>('jira_base_url'),
    getSetting<string>('jira_email'),
    getSetting<string>('jira_api_token'),
  ]);
  if (jiraUrl && jiraEmail && jiraToken) configured.push('jira');

  // Check GitHub -- needs PAT, owner, and repo
  const [ghPat, ghOwner, ghRepo] = await Promise.all([
    getSetting<string>('github_pat'),
    getSetting<string>('github_owner'),
    getSetting<string>('github_repo'),
  ]);
  if (ghPat && ghOwner && ghRepo) configured.push('github');

  // Check Slack -- needs user token
  const slackToken = await getSetting<string>('slack_user_token');
  if (slackToken) configured.push('slack');

  // Check Confluence -- needs base URL, email, and API token
  const [confUrl, confEmail, confToken] = await Promise.all([
    getSetting<string>('confluence_base_url'),
    getSetting<string>('confluence_email'),
    getSetting<string>('confluence_api_token'),
  ]);
  if (confUrl && confEmail && confToken) configured.push('confluence');

  // Check Linear -- needs API key
  const linearKey = await getSetting<string>('linear_api_key');
  if (linearKey) configured.push('linear');

  // Granola -- reads local filesystem, no API credentials needed.
  // Enabled via settings flag or custom cache path. The connector handles
  // "file not found" gracefully via Promise.allSettled in fetchSources.
  const granolaEnabled = await getSetting<string>('granola_enabled');
  const granolaCachePath = await getSetting<string>('granola_cache_path');
  if (granolaEnabled === 'true' || granolaCachePath) configured.push('granola');

  return configured;
}

/**
 * Fetch source data from all connected sources in parallel.
 *
 * Uses Promise.allSettled so a single failing source doesn't block
 * the others. Only successfully-fetched payloads are returned.
 */
export async function fetchSources(
  ticketRef: TicketRef,
  sources: SourceType[],
  onProgress?: (stage: string) => void,
): Promise<SourcePayload[]> {
  const results = await Promise.allSettled(
    sources.map(async (sourceType) => {
      onProgress?.(`fetching:${sourceType}`);
      const connector = getConnector(sourceType);
      if (!connector) throw new Error(`No connector for ${sourceType}`);
      return connector.fetchContext(ticketRef);
    }),
  );

  return results
    .filter(
      (r): r is PromiseFulfilledResult<SourcePayload> =>
        r.status === 'fulfilled',
    )
    .map((r) => r.value);
}

/**
 * Run the full compilation flow:
 * 1. Retrieve the Anthropic API key from settings
 * 2. Determine which sources are configured
 * 3. Fetch from all connected sources in parallel
 * 4. Run the 3-pass synthesis pipeline (extract -> reconcile -> generate)
 *
 * When a cached brief exists for this ticket, its extraction hashes are
 * loaded and passed through to the pipeline so unchanged sources can
 * skip the LLM extraction call entirely (delta-aware recompilation).
 */
export async function runCompilation(
  ticketId: string,
  onProgress?: (stage: string) => void,
  onDelta?: (changed: SourceType[], unchanged: SourceType[]) => void,
): Promise<PipelineResult> {
  // Get LLM API key
  const apiKey = await getSetting<string>('anthropic_api_key');
  if (!apiKey) {
    throw new Error('No Anthropic API key configured. Add it in Settings.');
  }

  // Check quota (advisory -- saves user's BYOK tokens)
  // If this fails (e.g., IPC not available in MCP mode), proceed anyway
  // and let the backend enforce on save.
  try {
    const quota = await checkQuota();
    if (!quota.allowed) {
      throw new Error(
        `QUOTA_EXCEEDED:${quota.used}:${quota.limit}:${quota.resetsAt}`
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('QUOTA_EXCEEDED')) {
      throw err;
    }
    // IPC failure -- proceed and let backend enforce
  }

  // Load cached brief for delta-aware extraction.
  // If a previous brief exists with extraction hashes, we can skip
  // re-extracting sources whose content hasn't changed.
  let cachedExtractions: Map<SourceType, CachedExtractionEntry> | undefined;
  try {
    const cachedBrief = await getBrief(ticketId);
    if (cachedBrief?.extractions?.length) {
      cachedExtractions = buildCachedExtractionsMap(cachedBrief);
    }
  } catch {
    // Cache unavailable -- proceed with full extraction
  }

  // Demo mode -- use fixture data instead of real connectors
  if (ticketId === DEMO_TICKET_ID) {
    onProgress?.('initializing');
    onProgress?.('fetching:jira');
    await new Promise((r) => setTimeout(r, 400));
    onProgress?.('fetching:github');
    await new Promise((r) => setTimeout(r, 400));
    onProgress?.('fetching:slack');
    await new Promise((r) => setTimeout(r, 400));
    onProgress?.('fetching:confluence');
    await new Promise((r) => setTimeout(r, 400));

    const payloads = getDemoPayloads();
    const llm = createClaudeClient({ apiKey });
    const extractionLlm = createClaudeClient({ apiKey, model: HAIKU_MODEL });
    const result = await compileBrief(payloads, llm, ticketId, {
      onProgress,
      onDelta,
      cachedExtractions,
      extractionLlm,
    });
    result.generatedAt = new Date().toISOString();
    const cached = mapResultToCache(ticketId, result);
    saveBrief(cached).catch((err) => console.warn('Failed to cache brief:', err));
    return result;
  }

  // Check configured sources
  const sources = await getConfiguredSources();
  if (sources.length === 0) {
    throw new Error(
      'No sources connected. Configure at least one source in Settings.',
    );
  }

  onProgress?.('initializing');

  // Create ticket ref -- assume Jira-style ID if Jira is configured,
  // otherwise fall back to Linear
  const ticketRef: TicketRef = {
    externalId: ticketId,
    sourceType: sources.includes('jira') ? 'jira' : 'linear',
  };

  // Fetch from all connected sources
  const payloads = await fetchSources(ticketRef, sources, onProgress);
  if (payloads.length === 0) {
    throw new Error(
      'All source fetches failed. Check your credentials in Settings.',
    );
  }

  // Run the synthesis pipeline with delta-aware extraction
  const llm = createClaudeClient({ apiKey });
  const extractionLlm = createClaudeClient({ apiKey, model: HAIKU_MODEL });
  const result = await compileBrief(payloads, llm, ticketId, {
    onProgress,
    onDelta,
    cachedExtractions,
    extractionLlm,
  });
  result.generatedAt = new Date().toISOString();
  const cached = mapResultToCache(ticketId, result);
  saveBrief(cached).catch((err) => console.warn('Failed to cache brief:', err));
  return result;
}
