import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Chart as ChartJS,
  RadarController,
  LineController,
  LineElement,
  PointElement,
  RadialLinearScale,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Radar } from 'react-chartjs-2';
import { getDashboard } from '../api/dashboard';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { PageLoader } from '../components/Spinner';
import { ProgressLineChart } from '../components/ProgressLineChart';
import { scoreColor } from '../utils/format';
import { errorMessage } from '../api/client';
import type { DashboardData } from '../types';

ChartJS.register(
  RadarController,
  LineController,
  LineElement,
  PointElement,
  RadialLinearScale,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
  Legend
);

// Remove any default background color so canvases stay transparent
ChartJS.defaults.backgroundColor = 'transparent';

export function Dashboard() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getDashboard()
      .then((d) => active && setData(d))
      .catch((err) => active && setError(errorMessage(err)));
    return () => { active = false; };
  }, []);

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-accent-rose">
        {error}
      </div>
    );
  }

  if (!data) return <PageLoader />;

  const isDark = theme === 'dark';
  const accentColor = isDark ? '#A78BFA' : '#7C3AED';
  const accentBg = isDark ? 'rgba(167,139,250,0.08)' : 'rgba(124,58,237,0.08)';
  const gridColor = isDark ? 'rgba(167,139,250,0.10)' : 'rgba(124,58,237,0.10)';
  const labelColor = isDark ? '#A78BFA' : '#6B7280';

  const radarOptions = {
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
    plugins: { legend: { display: false } },
  };

  const lineSeries = [
    { key: 'overall', label: 'Overall' },
    { key: 'communication', label: 'Communication' },
    { key: 'technical', label: 'Technical' },
    { key: 'confidence', label: 'Confidence' },
  ];

  const dims = data.dimensionScores;
  const radarData = {
    labels: ['Communication', 'Confidence', 'Technical', 'Emotion'],
    datasets: [{
      label: 'Average score',
      data: [dims.communication, dims.confidence, dims.technical, dims.emotion],
      backgroundColor: accentBg,
      borderColor: accentColor,
      borderWidth: 2,
      pointBackgroundColor: accentColor,
    }],
  };

  const stats = [
    {
      label: 'Interviews taken',
      value: String(data.total),
      icon: '🗂️',
      tint: 'from-brand-500 to-brand-700',
    },
    {
      label: 'Average score',
      value: `${data.averageScore}`,
      icon: '📊',
      tint: 'from-violet-500 to-accent-pink',
    },
    {
      label: 'Highest score',
      value: `${data.highestScore}`,
      icon: '🏆',
      tint: 'from-amber-500 to-orange-600',
    },
    {
      label: 'Latest score',
      value: `${data.latestScore}`,
      icon: '✨',
      tint: 'from-emerald-500 to-teal-600',
    },
  ];

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-dark-text">
            Welcome back,{' '}
            <span className="bg-gradient-to-r from-brand-600 to-accent-pink bg-clip-text text-transparent dark:from-brand-400 dark:to-accent-pink">
              {user?.name?.split(' ')[0] || 'there'}
            </span>
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">
            Here is your interview progress.
          </p>
        </div>
        <Link
          to="/interview/setup"
          className="rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition-all duration-200 hover:from-brand-600 hover:to-brand-700 hover:shadow-lg hover:shadow-brand-600/30 active:scale-[0.98]"
        >
          Start new interview
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div
            key={s.label}
            style={{ animationDelay: `${i * 60}ms` }}
            className="card card-hover animate-fade-in-up relative overflow-hidden p-5"
          >
            <div className={`absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gradient-to-br ${s.tint} opacity-10 blur-2xl`} />
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${s.tint} text-lg text-white shadow-md`}>
                {s.icon}
              </div>
              <p className="text-sm text-gray-500 dark:text-dark-muted/70">{s.label}</p>
            </div>
            <p className={`mt-3 text-3xl font-extrabold tracking-tight ${scoreColor(Number(s.value))}`}>
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {data.total === 0 ? (
        <div className="animate-fade-in-up rounded-2xl border border-dashed border-light-border bg-white p-10 text-center dark:border-dark-border dark:bg-dark-card">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-light-surface text-3xl dark:bg-dark-surface">
            🎯
          </div>
          <p className="mt-4 text-lg font-semibold text-gray-700 dark:text-dark-text">No interviews yet</p>
          <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">
            Complete your first mock interview to see your performance here.
          </p>
          <Link
            to="/interview/setup"
            className="mt-5 inline-block rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition-all duration-200 hover:from-brand-600 hover:to-brand-700 active:scale-[0.98]"
          >
            Start now
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="card p-6">
            <h2 className="mb-4 font-semibold tracking-tight text-gray-900 dark:text-dark-text">
              Average skill scores
            </h2>
            <div className="mx-auto max-w-sm">
              <Radar data={radarData} options={radarOptions} />
            </div>
          </div>
          <div className="card p-6">
            <h2 className="mb-4 font-semibold tracking-tight text-gray-900 dark:text-dark-text">
              Score over time
            </h2>
            {data.history.length > 1 ? (
              <ProgressLineChart
                points={data.history}
                series={lineSeries}
                labelColor={labelColor}
                gridColor={gridColor}
              />
            ) : (
              <p className="py-16 text-center text-sm text-gray-500 dark:text-dark-muted/70">
                Complete more interviews to see your progress over time.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
