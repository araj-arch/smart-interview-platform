import { useEffect, useRef, useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';
import type { TranscriptEntry } from '../types';

interface Props {
  entries: TranscriptEntry[];
  startedAt: number;
  className?: string;
}
function normalizeTs(ts: number | string): number {
  const n = typeof ts === 'string' ? new Date(ts).getTime() : ts;
  return Number.isFinite(n) ? n : 0;
}

function formatRelativeTime(ms: number): string {
  const safe = Number.isFinite(ms) && ms >= 0 ? ms : 0;
  const totalSec = Math.floor(safe / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function ConversationTranscript({ entries, startedAt, className = '' }: Props) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const scrollRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef(false);

  const styledEntries = useMemo(() => {
    return [...entries]
      .sort((a, b) => normalizeTs(a.timestamp) - normalizeTs(b.timestamp))
      .map((e) => ({
        ...e,
        relativeTime: formatRelativeTime(normalizeTs(e.timestamp) - startedAt),
      }));
  }, [entries, startedAt]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (userScrolledUpRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [styledEntries.length]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    userScrolledUpRef.current = !atBottom;
  };

  if (entries.length === 0) return null;

  return (
    <div className={`card flex flex-col overflow-hidden ${className}`}>
      <div className="border-b border-light-border px-4 py-2 dark:border-dark-border">
        <p className="text-xs font-semibold text-gray-700 dark:text-dark-muted">
          Conversation Transcript
          <span className="ml-1.5 text-[10px] font-normal text-gray-400 dark:text-dark-muted/60">
            ({entries.length} {entries.length === 1 ? 'entry' : 'entries'})
          </span>
        </p>
      </div>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="max-h-60 space-y-1 overflow-y-auto p-3"
      >
        {styledEntries.map((entry, i) => {
          const isInterviewer = entry.speaker === 'interviewer';
          return (
            <div
              key={i}
              className={`flex ${isInterviewer ? 'justify-start' : 'justify-end'}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                  isInterviewer
                    ? isDark
                    ? 'bg-brand-500/10 text-brand-300'
                    : 'bg-brand-100 text-brand-700'
                    : isDark
                    ? 'bg-dark-surface text-dark-text'
                    : 'bg-gray-100 text-gray-800'
                }`}
              >
                <div className="mb-0.5 flex items-center gap-2">
                  <span className={`text-[10px] font-semibold uppercase tracking-wide ${
                    isInterviewer
                      ? isDark ? 'text-brand-400' : 'text-brand-600'
                      : isDark ? 'text-dark-muted' : 'text-gray-500'
                  }`}>
                    {isInterviewer ? 'Interviewer' : 'You'}
                  </span>
                  <span className="text-[10px] text-gray-400 dark:text-dark-muted/50">
                    {entry.relativeTime}
                  </span>
                  {entry.failed && (
                    <span className="rounded-full bg-amber-100 px-1.5 py-px text-[9px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                      failed
                    </span>
                  )}
                </div>
                <p className={`whitespace-pre-wrap break-words ${entry.failed ? 'italic text-amber-600 dark:text-amber-400/80' : ''}`}>
                  {entry.text}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
