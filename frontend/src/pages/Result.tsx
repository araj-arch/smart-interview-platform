import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
import { getInterview } from '../api/interviews';
import { useTheme } from '../context/ThemeContext';
import { PageLoader } from '../components/Spinner';
import { errorMessage } from '../api/client';
import { formatDate, formatDuration, scoreColor, scoreLabel } from '../utils/format';
import { ConversationTranscript } from '../components/ConversationTranscript';
import type { Feedback, Interview } from '../types';

ChartJS.register(
  RadarController,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
);

ChartJS.defaults.backgroundColor = 'transparent';

export function Result() {
  const { id } = useParams<{ id: string }>();
  const { theme } = useTheme();
  const [interview, setInterview] = useState<Interview | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    getInterview(id)
      .then((res) => {
        setInterview(res.interview);
        setFeedback(res.feedback);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [id]);

  const isDark = theme === 'dark';
  const accentColor = isDark ? '#A78BFA' : '#7C3AED';
  const accentBg = isDark ? 'rgba(167,139,250,0.08)' : 'rgba(124,58,237,0.08)';
  const gridColor = isDark ? 'rgba(167,139,250,0.10)' : 'rgba(124,58,237,0.10)';
  const labelColor = isDark ? '#A78BFA' : '#6B7280';

  const radarOptions = useMemo(() => ({
    scales: {
      r: {
        min: 0,
        max: 100,
        ticks: { stepSize: 20, color: labelColor, backdropColor: 'transparent' },
        grid: { color: gridColor },
        angleLines: { color: gridColor },
        pointLabels: { color: labelColor, font: { size: 12 } },
      },
    },
    plugins: {
      legend: {
        display: true,
        labels: { color: labelColor, usePointStyle: true, pointStyle: 'rectRounded', padding: 16 },
      },
    },
  }), [gridColor, labelColor]);

  const radarData = useMemo(() => {
    const s = interview?.scores;
    return {
      labels: ['Communication', 'Confidence', 'Technical', 'Emotion'],
      datasets: [
        {
          label: 'Scores',
          data: [s?.communication, s?.confidence, s?.technical, s?.emotion],
          backgroundColor: accentBg,
          borderColor: accentColor,
          borderWidth: 2,
          pointBackgroundColor: accentColor,
        },
      ],
    };
  }, [interview, accentColor, accentBg]);

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-800 dark:bg-red-500/10 dark:text-accent-rose">
        {error}
      </div>
    );
  }

  if (!interview) {
    return <PageLoader />;
  }

  const s = interview.scores || {
    communication: 0,
    confidence: 0,
    technical: 0,
    emotion: 0,
    overall: 0,
  };

  const dims = [
    { label: 'Communication', value: s.communication },
    { label: 'Confidence', value: s.confidence },
    { label: 'Technical', value: s.technical },
    { label: 'Emotion', value: s.emotion },
  ];

  const emotionSummary = (interview.emotionSummary || {}) as {
    counts?: Record<string, number>;
    dominant?: string;
  };

  const voiceMetrics = interview.voiceMetrics || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-dark-text">Interview completed</h1>
          <p className="text-sm text-gray-500 dark:text-dark-muted/70">
            {formatDate(interview.date)} • Duration {formatDuration(interview.duration)} •{' '}
            {interview.questions.length} questions
          </p>
        </div>
        <Link
          to="/interview/setup"
          className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150"
        >
          Practice again
        </Link>
      </div>

      <div className="card rounded-xl border border-light-border bg-white p-6 text-center shadow-card dark:border-dark-border dark:bg-dark-card dark:shadow-none">
        <p className="text-sm text-gray-500 dark:text-dark-muted/70">Overall score</p>
        <p className={`text-6xl font-extrabold ${scoreColor(s.overall)}`}>{s.overall}</p>
        <p className="mt-1 text-sm font-medium text-gray-600 dark:text-dark-muted">{scoreLabel(s.overall)}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card rounded-xl border border-light-border bg-white p-6 shadow-card dark:border-dark-border dark:bg-dark-card dark:shadow-none">
          <h2 className="mb-4 font-semibold text-gray-900 dark:text-dark-text">Scores by dimension</h2>
          <div className="mx-auto max-w-xs">
            <Radar data={radarData} options={radarOptions} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {dims.map((d) => (
              <div
                key={d.label}
                className="rounded-lg border border-light-border bg-light-surface p-3 text-center dark:border-dark-border dark:bg-dark-surface/50"
              >
                <p className="text-xs text-gray-500 dark:text-dark-muted/70">{d.label}</p>
                <p className={`text-2xl font-bold ${scoreColor(d.value)}`}>{d.value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {feedback && (
            <>
              {feedback.strengths.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                  <h3 className="font-semibold text-emerald-700 dark:text-emerald-400">What went well</h3>
                  <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-emerald-700 dark:text-emerald-400">
                    {feedback.strengths.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
              {feedback.weaknesses.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/20 dark:bg-amber-500/10">
                  <h3 className="font-semibold text-amber-700 dark:text-amber-400">Areas to improve</h3>
                  <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-amber-700 dark:text-amber-400">
                    {feedback.weaknesses.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
              {feedback.suggestions.length > 0 && (
                <div className="rounded-xl border border-brand-200 bg-brand-100 p-5 dark:border-brand-700 dark:bg-brand-500/10">
                  <h3 className="font-semibold text-brand-700 dark:text-brand-400">Suggestions</h3>
                  <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-brand-700 dark:text-brand-400">
                    {feedback.suggestions.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {emotionSummary.counts && (
            <div className="card rounded-xl border border-light-border bg-white p-5 dark:border-dark-border dark:bg-dark-card">
              <h3 className="font-semibold text-gray-900 dark:text-dark-text">Emotion during interview</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(emotionSummary.counts).map(([emotion, count]) => (
                  <span
                    key={emotion}
                    className="rounded-full bg-light-surface px-3 py-1 text-xs font-medium capitalize text-gray-700 dark:bg-dark-surface dark:text-dark-muted"
                  >
                    {emotion}: {count}
                  </span>
                ))}
                {emotionSummary.dominant && (
                  <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-400">
                    Dominant: {emotionSummary.dominant}
                  </span>
                )}
              </div>
            </div>
          )}

          {voiceMetrics && (
            <div className="card rounded-xl border border-light-border bg-white p-5 dark:border-dark-border dark:bg-dark-card">
              <h3 className="font-semibold text-gray-900 dark:text-dark-text">Voice performance</h3>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-light-border bg-light-surface p-3 text-center dark:border-dark-border dark:bg-dark-surface/50">
                  <p className="text-xs text-gray-500 dark:text-dark-muted/70">Words per minute</p>
                  <p className={`text-2xl font-bold ${
                    voiceMetrics.wpm >= 120 && voiceMetrics.wpm <= 160
                      ? 'text-green-600 dark:text-emerald-400'
                      : voiceMetrics.wpm < 90 || voiceMetrics.wpm > 180
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-gray-900 dark:text-dark-text'
                  }`}>
                    {voiceMetrics.wpm}
                  </p>
                  <p className="text-[10px] text-gray-400 dark:text-slate-500">
                    {voiceMetrics.wpm < 90 ? 'A bit slow' : voiceMetrics.wpm > 180 ? 'A bit fast' : 'Ideal range'}
                  </p>
                </div>
                <div className="rounded-lg border border-light-border bg-light-surface p-3 text-center dark:border-dark-border dark:bg-dark-surface/50">
                  <p className="text-xs text-gray-500 dark:text-dark-muted/70">Filler words</p>
                  <p className={`text-2xl font-bold ${
                    voiceMetrics.fillerCount <= 3
                      ? 'text-green-600 dark:text-emerald-400'
                      : voiceMetrics.fillerCount > 10
                      ? 'text-red-600 dark:text-accent-rose'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}>
                    {voiceMetrics.fillerCount}
                  </p>
                  <p className="text-[10px] text-gray-400 dark:text-slate-500">
                    {voiceMetrics.fillerCount <= 3 ? 'Excellent' : voiceMetrics.fillerCount > 10 ? 'Needs work' : 'Fair'}
                  </p>
                </div>
              </div>
              {voiceMetrics.detectedFillers.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-gray-600 dark:text-dark-muted">Detected filler types</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {voiceMetrics.detectedFillers.map((f) => (
                      <span
                        key={f}
                        className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {voiceMetrics.transcript && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-gray-600 dark:text-dark-muted">Transcript preview</p>
                  <p className="mt-1 line-clamp-4 text-xs leading-relaxed text-gray-500 dark:text-dark-muted/70">
                    {voiceMetrics.transcript}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {interview.answers.length > 0 && (
        <div className="card rounded-xl border border-light-border bg-white shadow-card dark:border-dark-border dark:bg-dark-card dark:shadow-none">
          <div className="border-b border-light-border px-5 py-3 dark:border-dark-border">
            <h2 className="font-semibold text-gray-900 dark:text-dark-text">Answer breakdown</h2>
          </div>
          <ul className="divide-y divide-light-border dark:divide-slate-700">
            {interview.answers.map((a, i) => {
              const skipped = !a.answer && !a.code;
              return (
              <li key={i} className="px-5 py-4">
                <p className="text-sm font-medium text-gray-900 dark:text-dark-text">
                  {i + 1}. {a.question}
                </p>
                {skipped ? (
                  <span className="mt-2 inline-block rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-500 dark:bg-dark-surface dark:text-dark-muted">
                    Skipped
                  </span>
                ) : a.code ? (
                  <div className="mt-2">
                    <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-dark-muted/70">
                      <span className="rounded bg-light-surface px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase dark:bg-dark-surface dark:text-dark-muted">
                        {a.codeLanguage}
                      </span>
                      {a.executionResult && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-medium ${
                            a.executionResult.passed
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                              : 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-accent-rose'
                          }`}
                        >
                          {a.executionResult.passed ? '✓ Passed' : '✗ Failed'}
                        </span>
                      )}
                    </div>
                    <pre className="mt-2 max-h-24 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-300">
                      {a.code}
                    </pre>
                    {a.executionResult && a.executionResult.output && (
                      <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted/70">
                        Output: <code className="text-gray-600 dark:text-dark-muted">{a.executionResult.output.slice(0, 200)}</code>
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 line-clamp-3 text-sm text-gray-500 dark:text-dark-muted/70">{a.answer}</p>
                )}

                {!skipped && (
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-light-surface px-2 py-0.5 text-gray-600 dark:bg-dark-surface/50 dark:text-dark-muted">
                    Relevance {a.scores?.relevance ?? 0}
                  </span>
                  <span className="rounded-full bg-light-surface px-2 py-0.5 text-gray-600 dark:bg-dark-surface/50 dark:text-dark-muted">
                    Communication {a.scores?.communication ?? 0}
                  </span>
                  <span className="rounded-full bg-light-surface px-2 py-0.5 text-gray-600 dark:bg-dark-surface/50 dark:text-dark-muted">
                    Technical {a.scores?.technical ?? 0}
                  </span>
                  <span className="rounded-full bg-light-surface px-2 py-0.5 capitalize text-gray-600 dark:bg-dark-surface/50 dark:text-dark-muted">
                    Emotion: {a.emotion || 'unknown'}
                  </span>
                </div>
                )}
              </li>
              );
            })}
          </ul>
        </div>
      )}

      {interview.transcript && interview.transcript.length > 0 && (
        <ConversationTranscript
          entries={interview.transcript}
          startedAt={new Date(interview.date).getTime()}
        />
      )}
    </div>
  );
}
