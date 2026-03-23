import { useState, useCallback } from 'react';
import { Copy, ClipboardPaste, RefreshCw } from 'lucide-react';
import { Toast } from './Toast';
import { briefToMarkdown, briefToAgentFormat } from '@/lib/brief-markdown';
import type { PipelineResult } from '@/pipeline/types';

interface BriefToolbarProps {
  result: PipelineResult;
  ticketId: string;
  onRegenerate?: () => void;
}

export function BriefToolbar({ result, ticketId, onRegenerate }: BriefToolbarProps) {
  const [toast, setToast] = useState<string | null>(null);

  const copyMarkdown = useCallback(async () => {
    const md = briefToMarkdown(result.brief, ticketId);
    await navigator.clipboard.writeText(md);
    setToast('Markdown copied');
  }, [result, ticketId]);

  const copyAgent = useCallback(async () => {
    const agentText = briefToAgentFormat(result.brief, ticketId);
    await navigator.clipboard.writeText(agentText);
    setToast('Agent format copied');
  }, [result, ticketId]);

  const btnStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: '6px 10px',
    borderRadius: '5px',
    fontSize: '12px',
    color: 'var(--ds-tertiary)',
    fontFamily: 'var(--font-mono)',
    transition: 'color 0.15s ease, background 0.15s ease',
  };

  return (
    <>
      <Toast
        message={toast ?? ''}
        visible={toast !== null}
        onDone={() => setToast(null)}
      />
      <div
        className="flex items-center gap-1"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          background: 'var(--bg)',
          paddingBottom: '8px',
          marginBottom: '16px',
          borderBottom: '1px solid var(--ds-border)',
        }}
      >
        <button
          style={btnStyle}
          onClick={copyMarkdown}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ds-primary)'; e.currentTarget.style.background = 'var(--surface-hover)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--ds-tertiary)'; e.currentTarget.style.background = 'none'; }}
        >
          <Copy size={13} />
          <span>Copy Markdown</span>
        </button>

        <button
          style={btnStyle}
          onClick={copyAgent}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ds-primary)'; e.currentTarget.style.background = 'var(--surface-hover)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--ds-tertiary)'; e.currentTarget.style.background = 'none'; }}
        >
          <ClipboardPaste size={13} />
          <span>Copy for Agent</span>
        </button>

        {onRegenerate && (
          <button
            style={btnStyle}
            onClick={onRegenerate}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ds-primary)'; e.currentTarget.style.background = 'var(--surface-hover)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--ds-tertiary)'; e.currentTarget.style.background = 'none'; }}
          >
            <RefreshCw size={13} />
            <span>Recompile</span>
          </button>
        )}
      </div>
    </>
  );
}
