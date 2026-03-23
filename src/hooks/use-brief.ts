import { useState, useCallback, useEffect, useRef } from 'react';
import { runCompilation } from '@/lib/compile';
import { getBrief } from '@/lib/ipc';
import type { PipelineResult, StructuredBrief, ReconciliationResult, ExtractedFacts } from '@/pipeline/types';
import type { SourceType } from '@/types/sources';
import { getConfiguredSources } from '@/lib/compile';

export type BriefStatus = 'idle' | 'loading' | 'complete' | 'error';

interface SourceStatus {
  sourceType: SourceType;
  status: 'pending' | 'loading' | 'done' | 'error';
}

interface UseBriefReturn {
  status: BriefStatus;
  result: PipelineResult | null;
  stage: string;
  sources: SourceStatus[];
  error: string | null;
  deltaToast: string | null;
  clearDeltaToast: () => void;
  compile: (skipCache?: boolean) => void;
  retry: () => void;
}

export function useBrief(ticketId: string | undefined): UseBriefReturn {
  const [status, setStatus] = useState<BriefStatus>('idle');
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [stage, setStage] = useState('');
  const [sources, setSources] = useState<SourceStatus[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [deltaToast, setDeltaToast] = useState<string | null>(null);
  const abortRef = useRef(false);

  const compile = useCallback(async (skipCache = false) => {
    if (!ticketId) return;

    // Check cache first -- if we have a complete cached brief, use it
    // instead of re-running the full pipeline.
    if (!skipCache) {
      try {
        const cached = await getBrief(ticketId);
        if (cached && cached.status === 'complete' && cached.markdown) {
          const cachedResult: PipelineResult = {
            brief: JSON.parse(cached.markdown) as StructuredBrief,
            reconciliation: (cached.pass2Reconciled ?? {}) as ReconciliationResult,
            extractions: (cached.sourcesUsed ?? []).map((st) => ({
              sourceType: st as SourceType,
              facts: {} as ExtractedFacts,
              tokenUsage: { input: 0, output: 0 },
            })),
            tokenUsage: cached.tokenUsage ?? { pass1: 0, pass2: 0, pass3: 0, total: 0 },
            generationTimeMs: cached.generationTimeMs ?? 0,
            generatedAt: cached.generatedAt,
          };
          setResult(cachedResult);
          setStatus('complete');
          return;
        }
      } catch {
        // Cache miss or error -- proceed with compilation
      }
    }

    abortRef.current = false;
    setStatus('loading');
    setResult(null);
    setError(null);
    setStage('initializing');

    // Initialize source badges
    const configuredSources = await getConfiguredSources();
    setSources(
      configuredSources.map((s) => ({ sourceType: s, status: 'pending' as const })),
    );

    try {
      setDeltaToast(null);
      const pipelineResult = await runCompilation(ticketId, (progressStage) => {
        if (abortRef.current) return;
        setStage(progressStage);

        // Update source badge status based on progress stage
        if (progressStage.startsWith('fetching:')) {
          const src = progressStage.replace('fetching:', '') as SourceType;
          setSources((prev) =>
            prev.map((s) =>
              s.sourceType === src ? { ...s, status: 'loading' } : s,
            ),
          );
        } else if (progressStage.startsWith('extracting:')) {
          // When extraction starts, mark the corresponding fetch as done
          const src = progressStage.replace('extracting:', '') as SourceType;
          setSources((prev) =>
            prev.map((s) =>
              s.sourceType === src ? { ...s, status: 'done' } : s,
            ),
          );
        } else if (progressStage === 'preprocessing') {
          // All fetches done
          setSources((prev) =>
            prev.map((s) => (s.status === 'loading' ? { ...s, status: 'done' } : s)),
          );
        }
      }, (changed, unchanged) => {
        // Delta callback: report which sources were re-extracted vs reused
        if (changed.length === 0 && unchanged.length > 0) {
          setDeltaToast('No changes detected \u2014 recompiling anyway');
        }
      });

      if (!abortRef.current) {
        setStage('completing');
        setResult(pipelineResult);
        // Brief delay so the completion flash plays before the view swaps
        await new Promise((r) => setTimeout(r, 600));
        if (!abortRef.current) {
          setStatus('complete');
        }
      }
    } catch (err) {
      if (!abortRef.current) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred');
        setStatus('error');
      }
    }
  }, [ticketId]);

  const clearDeltaToast = useCallback(() => {
    setDeltaToast(null);
  }, []);

  const retry = useCallback(() => {
    compile(true);
  }, [compile]);

  // Auto-compile when ticketId changes
  useEffect(() => {
    if (ticketId) {
      compile();
    }
    return () => {
      abortRef.current = true;
    };
  }, [ticketId, compile]);

  return { status, result, stage, sources, error, deltaToast, clearDeltaToast, compile, retry };
}
