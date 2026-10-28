import { useState } from 'react';
import {
  Chart as ChartJS,
  RadarController,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Radar } from 'react-chartjs-2';
import { useTheme } from '../context/ThemeContext';
import { analyzeResume } from '../api/resume';
import { Spinner } from './Spinner';
import type { ResumeAnalysis } from '../types';

ChartJS.register(RadarController, RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);
ChartJS.defaults.backgroundColor = 'transparent';

function ScoreCircle({ score, label }: { score: number; label: string }) {
  const color =
    score >= 70
      ? 'text-emerald-500 dark:text-emerald-400'
      : score >= 40
      ? 'text-amber-500 dark:text-amber-400'
      : 'text-red-500 dark:text-accent-rose';
  return (
    <div className="flex flex-col items-center">
      <div className={`text-3xl font-extrabold ${color}`}>{score}</div>
      <div className="text-xs text-gray-500 dark:text-dark-muted/70">{label}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="card rounded-xl border border-light-border bg-white dark:border-dark-border dark:bg-dark-card">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-5 py-3 text-left"
      >
        <h3 className="font-semibold text-gray-900 dark:text-dark-text">{title}</h3>
        <span className="text-gray-400 dark:text-dark-muted/60">{open ? '−' : '+'}</span>
      </button>
      {open && <div className="border-t border-light-border px-5 py-4 dark:border-dark-border">{children}</div>}
    </div>
  );
}

export default function ResumeAnalysisView({
  initialAnalysis,
  onAnalysisComplete,
}: {
  initialAnalysis?: ResumeAnalysis | null;
  onAnalysisComplete?: (a: ResumeAnalysis) => void;
}) {
  const { theme } = useTheme();
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(initialAnalysis || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isDark = theme === 'dark';
  const accentColor = isDark ? '#A78BFA' : '#7C3AED';
  const accentBg = isDark ? 'rgba(167,139,250,0.08)' : 'rgba(124,58,237,0.08)';
  const gridColor = isDark ? 'rgba(167,139,250,0.10)' : 'rgba(124,58,237,0.10)';
  const labelColor = isDark ? '#A78BFA' : '#6B7280';

  const handleAnalyze = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await analyzeResume();
      setAnalysis(res.analysis);
      onAnalysisComplete?.(res.analysis);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Analysis failed. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="card rounded-xl border border-light-border bg-white p-8 text-center dark:border-dark-border dark:bg-dark-card">
        <Spinner className="h-10 w-10" />
        <p className="mt-3 font-semibold text-gray-700 dark:text-dark-text">
          Analyzing your resume with AI...
        </p>
        <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">
          This may take 30-60 seconds on first run.
        </p>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="card rounded-xl border border-light-border bg-white p-6 text-center dark:border-dark-border dark:bg-dark-card">
        <p className="text-gray-600 dark:text-dark-muted">
          Get an AI-powered analysis of your resume including ATS score, keyword matching, and improvement suggestions.
        </p>
        {error && (
          <p className="mt-2 text-sm text-red-600 dark:text-accent-rose">{error}</p>
        )}
        <button
          onClick={handleAnalyze}
          className="mt-4 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 active:scale-[0.98] transition-all duration-150"
        >
          Analyze Resume
        </button>
      </div>
    );
  }

  const cs = analysis.category_scores;

  const radarData = {
    labels: ['Keyword Match', 'Content Quality', 'Structure', 'Readability'],
    datasets: [
      {
        label: 'Score',
        data: [cs.keyword_match, cs.content_quality, cs.structure_format, cs.readability],
        backgroundColor: accentBg,
        borderColor: accentColor,
        borderWidth: 2,
        pointBackgroundColor: accentColor,
      },
    ],
  };

  const radarOptions = {
    scales: {
      r: {
        min: 0,
        max: 100,
        ticks: { stepSize: 20, color: labelColor, backdropColor: 'transparent' },
        grid: { color: gridColor },
        angleLines: { color: gridColor },
        pointLabels: { color: labelColor, font: { size: 11 } },
      },
    },
    plugins: { legend: { display: false } },
  };

  return (
    <div className="space-y-4">
      {/* Overall Score Card */}
      <div className="card rounded-xl border border-light-border bg-white p-6 dark:border-dark-border dark:bg-dark-card">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500 dark:text-dark-muted/70">ATS Resume Score</p>
            <p className={`text-5xl font-extrabold ${
              analysis.overall_score >= 70
                ? 'text-emerald-500 dark:text-emerald-400'
                : analysis.overall_score >= 40
                ? 'text-amber-500 dark:text-amber-400'
                : 'text-red-500 dark:text-accent-rose'
            }`}>
              {analysis.overall_score}
            </p>
            <p className="mt-1 text-sm text-gray-600 dark:text-dark-muted">{analysis.summary}</p>
          </div>
          <div className="hidden sm:block">
            <Radar data={radarData} options={radarOptions} />
          </div>
        </div>
        <div className="mt-4 flex justify-around border-t border-light-border pt-4 dark:border-dark-border sm:hidden">
          <ScoreCircle score={cs.keyword_match} label="Keywords" />
          <ScoreCircle score={cs.content_quality} label="Content" />
          <ScoreCircle score={cs.structure_format} label="Structure" />
          <ScoreCircle score={cs.readability} label="Readability" />
        </div>
      </div>

      {/* Strengths */}
      {analysis.strengths.length > 0 && (
        <Section title="Strengths">
          <ul className="space-y-2">
            {analysis.strengths.map((s, i) => (
              <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-dark-text">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                {s}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Weaknesses */}
      {analysis.weaknesses.length > 0 && (
        <Section title="Areas to Improve">
          <ul className="space-y-2">
            {analysis.weaknesses.map((w, i) => (
              <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-dark-text">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                {w}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Common Mistakes */}
      {analysis.common_mistakes && analysis.common_mistakes.length > 0 && (
        <Section title="Mistakes Found">
          <div className="space-y-3">
            {analysis.common_mistakes.map((m, i) => {
              const sev = m.severity === 'critical'
                ? { bg: 'bg-red-50 dark:bg-red-500/10', border: 'border-red-200 dark:border-red-500/20', badge: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400', label: 'Critical' }
                : m.severity === 'major'
                ? { bg: 'bg-amber-50 dark:bg-amber-500/10', border: 'border-amber-200 dark:border-amber-500/20', badge: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400', label: 'Major' }
                : { bg: 'bg-gray-50 dark:bg-dark-surface/50', border: 'border-gray-200 dark:border-dark-border', badge: 'bg-gray-100 text-gray-600 dark:bg-dark-border dark:text-dark-muted', label: 'Minor' };
              return (
                <div key={i} className={`rounded-lg border p-4 ${sev.bg} ${sev.border}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-gray-800 dark:text-dark-text">{m.mistake}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${sev.badge}`}>{sev.label}</span>
                  </div>
                  {m.location && <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted/70">Location: {m.location}</p>}
                  {m.fix && <p className="mt-1.5 text-sm text-emerald-700 dark:text-emerald-400">Fix: {m.fix}</p>}
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {/* Formatting Issues */}
      {analysis.formatting_issues && analysis.formatting_issues.length > 0 && (
        <Section title="Formatting Issues">
          <ul className="space-y-2">
            {analysis.formatting_issues.map((f, i) => (
              <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-dark-text">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-purple-400" />
                {f}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Content Gaps */}
      {analysis.content_gaps && analysis.content_gaps.length > 0 && (
        <Section title="Content Gaps">
          <ul className="space-y-2">
            {analysis.content_gaps.map((c, i) => (
              <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-dark-text">
                <span className="text-brand-500 dark:text-brand-400">!</span>
                {c}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Action Verb Analysis */}
      {analysis.action_verb_usage && (analysis.action_verb_usage.weak_verbs_found?.length > 0 || Object.keys(analysis.action_verb_usage.suggested_replacements || {}).length > 0) && (
        <Section title="Action Verb Analysis">
          <div className="space-y-3">
            {analysis.action_verb_usage.weak_verbs_found?.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-red-600 dark:text-red-400">Weak Verbs Found</p>
                <div className="flex flex-wrap gap-1.5">
                  {analysis.action_verb_usage.weak_verbs_found.map((v) => (
                    <span key={v} className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-500/15 dark:text-red-400">{v}</span>
                  ))}
                </div>
              </div>
            )}
            {Object.keys(analysis.action_verb_usage.suggested_replacements || {}).length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">Suggested Replacements</p>
                <div className="space-y-1">
                  {Object.entries(analysis.action_verb_usage.suggested_replacements).map(([weak, strong]) => (
                    <div key={weak} className="flex gap-2 text-sm">
                      <span className="text-red-500 dark:text-red-400">{weak}</span>
                      <span className="text-gray-400">→</span>
                      <span className="text-emerald-600 dark:text-emerald-400">{strong}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Section>
      )}

      {/* Quick Wins */}
      {analysis.quick_wins.length > 0 && (
        <Section title="Quick Wins">
          <ul className="space-y-2">
            {analysis.quick_wins.map((q, i) => (
              <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-dark-text">
                <span className="text-brand-500 dark:text-brand-400">→</span>
                {q}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Matched / Missing Keywords */}
      <Section title="Keyword Analysis">
        <div className="space-y-3">
          {analysis.matched_keywords.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-gray-500 dark:text-dark-muted/70">Matched Keywords</p>
              <div className="flex flex-wrap gap-1.5">
                {analysis.matched_keywords.map((k) => (
                  <span
                    key={k}
                    className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                  >
                    {k}
                  </span>
                ))}
              </div>
            </div>
          )}
          {analysis.missing_keywords.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-gray-500 dark:text-dark-muted/70">Missing Keywords</p>
              <div className="flex flex-wrap gap-1.5">
                {analysis.missing_keywords.map((k) => (
                  <span
                    key={k}
                    className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                  >
                    {k}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </Section>

      {/* Bullet Rewrites */}
      {analysis.bullet_rewrites.length > 0 && (
        <Section title="Bullet Point Improvements">
          <div className="space-y-4">
            {analysis.bullet_rewrites.map((b, i) => (
              <div key={i} className="rounded-lg border border-light-border bg-light-surface p-4 dark:border-dark-border dark:bg-dark-surface/50">
                <p className="text-sm text-gray-500 dark:text-dark-muted/70">Original:</p>
                <p className="mt-1 text-sm font-medium text-gray-800 dark:text-dark-text">{b.original}</p>
                <p className="mt-2 text-xs text-red-600 dark:text-accent-rose">{b.issue}</p>
                <div className="mt-2 space-y-1">
                  {b.improved_versions.map((v, j) => (
                    <div key={j} className="flex gap-2 text-sm">
                      <span className="text-emerald-500 dark:text-emerald-400">✓</span>
                      <span className="text-gray-700 dark:text-dark-text">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Section Feedback */}
      <Section title="Section Feedback">
        <dl className="space-y-3 text-sm">
          {Object.entries(analysis.section_feedback)
            .filter(([k]) => k !== 'missing_sections')
            .map(([key, val]) => (
              <div key={key} className="flex gap-3">
                <dt className="w-32 shrink-0 font-medium capitalize text-gray-500 dark:text-dark-muted/70">
                  {key.replace(/_/g, ' ').replace(' section', '')}
                </dt>
                <dd className="text-gray-700 dark:text-dark-text">{val || '—'}</dd>
              </div>
            ))}
        </dl>
        {analysis.section_feedback.missing_sections?.length > 0 && (
          <p className="mt-3 text-sm text-amber-600 dark:text-amber-400">
            Missing sections: {analysis.section_feedback.missing_sections.join(', ')}
          </p>
        )}
      </Section>

      {/* Redundant Phrases */}
      {analysis.redundant_phrases.length > 0 && (
        <Section title="Redundant Phrases">
          <div className="space-y-2">
            {analysis.redundant_phrases.map((r, i) => (
              <div key={i} className="flex gap-3 text-sm">
                <span className="font-medium text-gray-800 dark:text-dark-text">"{r.phrase}"</span>
                <span className="text-gray-500 dark:text-dark-muted/70">({r.count}x)</span>
                <span className="text-brand-600 dark:text-brand-400">→ {r.suggestion}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Grammar Issues */}
      {analysis.grammar_issues.length > 0 && (
        <Section title="Grammar Issues">
          <ul className="space-y-2">
            {analysis.grammar_issues.map((g, i) => (
              <li key={i} className="text-sm">
                <span className="font-medium text-gray-800 dark:text-dark-text">{g.location}:</span>{' '}
                <span className="text-gray-600 dark:text-dark-muted">{g.issue}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* ATS Warnings */}
      {analysis.ats_parse_warnings.length > 0 && (
        <Section title="ATS Parse Warnings">
          <ul className="space-y-2">
            {analysis.ats_parse_warnings.map((w, i) => (
              <li key={i} className="flex gap-2 text-sm text-amber-600 dark:text-amber-400">
                <span>⚠</span> {w}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Long-term Improvements */}
      {analysis.long_term_improvements.length > 0 && (
        <Section title="Long-term Improvements">
          <ul className="space-y-2">
            {analysis.long_term_improvements.map((l, i) => (
              <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-dark-text">
                <span className="text-brand-500 dark:text-brand-400">●</span> {l}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Re-analyze button */}
      <div className="text-center">
        <button
          onClick={handleAnalyze}
          className="text-sm font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300 transition-colors duration-150"
        >
          Re-analyze resume
        </button>
      </div>
    </div>
  );
}
