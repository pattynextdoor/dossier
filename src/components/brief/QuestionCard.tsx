import ReactMarkdown from 'react-markdown';
import type { BriefQuestion } from '@/pipeline/types';

interface QuestionCardProps {
  question: BriefQuestion;
}

export function QuestionCard({ question }: QuestionCardProps) {
  const isWarning = question.severity === 'warning';

  return (
    <div
      className="flex gap-2 items-start rounded-md"
      style={{
        padding: '10px 12px',
        marginBottom: '6px',
        background: isWarning ? 'rgba(251, 191, 36, 0.03)' : 'rgba(167, 139, 250, 0.03)',
        border: `1px solid ${isWarning ? 'rgba(251, 191, 36, 0.08)' : 'rgba(167, 139, 250, 0.08)'}`,
      }}
    >
      <span
        className="shrink-0"
        style={{
          marginTop: '1px',
          fontSize: '12px',
          width: '16px',
          textAlign: 'center',
          color: isWarning ? 'var(--warning)' : 'var(--insight)',
        }}
      >
        {isWarning ? '\u25B2' : '\u25C8'}
      </span>
      <span style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.55 }}>
        <ReactMarkdown
          components={{
            p: ({ children }) => <span>{children}</span>,
            strong: ({ children }) => (
              <strong style={{ color: 'var(--ds-primary)', fontWeight: 500 }}>
                {children}
              </strong>
            ),
          }}
        >
          {question.question}
        </ReactMarkdown>
      </span>
    </div>
  );
}
