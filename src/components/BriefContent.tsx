import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import type { PipelineResult } from '@/pipeline/types';
import type { SourceType } from '@/types/sources';
import {
  Divider,
  SectionLabel,
  BriefHeader,
  Timeline,
  PersonRow,
  QuestionCard,
  ContradictionCard,
  BlockerRow,
  ReadingRow,
  SectionNav,
} from './brief';

interface BriefContentProps {
  ticketId: string;
  result: PipelineResult;
}

/** Inline markdown renderer for narrative sections (summary, currentApproach). */
function NarrativeSection({ text }: { text: string }) {
  return (
    <div style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.75 }}>
      <ReactMarkdown
        components={{
          p: ({ children }) => <p style={{ margin: '8px 0' }}>{children}</p>,
          strong: ({ children }) => (
            <strong style={{ color: 'var(--ds-primary)', fontWeight: 500 }}>{children}</strong>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: 'var(--jira)',
                textDecoration: 'underline',
                textUnderlineOffset: '2px',
              }}
            >
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function timeAgo(isoDate: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function BriefContent({ ticketId, result }: BriefContentProps) {
  const brief = result.brief;
  const sourcesUsed = result.extractions.map((e) => e.sourceType);
  const generatedAt = result.generatedAt ?? new Date().toISOString();

  // Build nav sections based on what data exists
  const navSections = useMemo(() => {
    const sections: { id: string; label: string }[] = [
      { id: 'section-summary', label: 'Summary' },
    ];
    if (brief.currentApproach)
      sections.push({ id: 'section-approach', label: 'Approach' });
    if (brief.timeline.length > 0)
      sections.push({ id: 'section-timeline', label: 'Timeline' });
    if (brief.keyPeople.length > 0)
      sections.push({ id: 'section-people', label: 'People' });
    if (brief.openQuestions.length > 0)
      sections.push({ id: 'section-questions', label: 'Questions' });
    if (brief.contradictions.length > 0)
      sections.push({ id: 'section-contradictions', label: 'Contradictions' });
    if (brief.blockers.length > 0)
      sections.push({ id: 'section-blockers', label: 'Blockers' });
    if (brief.recommendedReading.length > 0)
      sections.push({ id: 'section-reading', label: 'Reading' });
    return sections;
  }, [brief]);

  return (
    <>
      <SectionNav sections={navSections} />

      <div className="flex flex-col">
        {/* Header */}
        <BriefHeader
          ticketId={ticketId}
          ticketTitle={brief.ticketTitle}
          meta={brief.meta}
          sourcesUsed={sourcesUsed as SourceType[]}
          generatedAt={generatedAt}
          tokenCount={result.tokenUsage.total}
          generationTimeSec={result.generationTimeMs / 1000}
        />

        {result.generatedAt && (
          <span style={{ color: "var(--ds-tertiary)", fontSize: "12px" }}>
            Compiled {timeAgo(result.generatedAt)}
          </span>
        )}

        <Divider />

        {/* Summary */}
        <SectionLabel id="section-summary">Summary</SectionLabel>
        <NarrativeSection text={brief.summary} />

        {/* Current Approach (if present) */}
        {brief.currentApproach && (
          <>
            <Divider />
            <SectionLabel id="section-approach">Current Approach</SectionLabel>
            <NarrativeSection text={brief.currentApproach} />
          </>
        )}

        {/* Timeline */}
        {brief.timeline.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-timeline" count={`${brief.timeline.length} events`}>
              Decision Trail
            </SectionLabel>
            <Timeline events={brief.timeline} />
          </>
        )}

        {/* Key People */}
        {brief.keyPeople.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-people" count={`${brief.keyPeople.length}`}>
              Key People
            </SectionLabel>
            {brief.keyPeople.map((person) => (
              <PersonRow key={person.name} person={person} />
            ))}
          </>
        )}

        {/* Open Questions */}
        {brief.openQuestions.length > 0 && (
          <>
            <Divider />
            <SectionLabel
              id="section-questions"
              count={`${brief.openQuestions.length} ${brief.openQuestions.length === 1 ? 'gap' : 'gaps'}`}
            >
              Open Questions
            </SectionLabel>
            {brief.openQuestions.map((q, i) => (
              <QuestionCard key={i} question={q} />
            ))}
          </>
        )}

        {/* Contradictions */}
        {brief.contradictions.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-contradictions" count={`${brief.contradictions.length}`}>
              Contradictions
            </SectionLabel>
            {brief.contradictions.map((c, i) => (
              <ContradictionCard key={i} contradiction={c} />
            ))}
          </>
        )}

        {/* Blockers & Risks */}
        {brief.blockers.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-blockers" count={`${brief.blockers.length}`}>
              Blockers & Risks
            </SectionLabel>
            {brief.blockers.map((b, i) => (
              <BlockerRow key={i} blocker={b} />
            ))}
          </>
        )}

        {/* Recommended Reading */}
        {brief.recommendedReading.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-reading" count={`${brief.recommendedReading.length}`}>
              Recommended Reading
            </SectionLabel>
            {brief.recommendedReading.map((item, i) => (
              <ReadingRow key={i} item={item} index={i} />
            ))}
          </>
        )}
      </div>
    </>
  );
}
