import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { config } from '../config';
import { demoLogin } from '../api/auth';
import { setToken } from '../api/client';
import { errorMessage } from '../api/client';
import { useState } from 'react';

const features = [
  {
    title: 'Resume-based questions',
    text: 'Upload your resume (PDF) and get interview questions generated around your skills, projects and experience.',
    icon: '📄',
  },
  {
    title: 'AI answer analysis',
    text: 'Every answer is scored for relevance, communication and technical depth by the built-in AI service.',
    icon: '🧠',
  },
  {
    title: 'Webcam feedback',
    text: 'The platform tracks emotion and eye contact during your mock interview and includes it in your score.',
    icon: '🎥',
  },
  {
    title: 'Detailed feedback',
    text: 'After each interview you get strengths, weaknesses and actionable suggestions to improve.',
    icon: '📈',
  },
];

export function Landing() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState('');

  const startDemo = async () => {
    if (!config.demoMode) {
      navigate('/login');
      return;
    }
    setDemoBusy(true);
    setDemoError('');
    try {
      const res = await demoLogin('Demo User', config.demoEmail, config.demoPassword);
      setToken(res.token);
      await refreshUser();
      navigate('/dashboard');
    } catch (err) {
      setDemoError(errorMessage(err));
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-dark-bg transition-colors duration-200">
      <header className="border-b border-light-border bg-white/80 backdrop-blur-lg dark:border-dark-border dark:bg-dark-bg/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-base font-bold text-white shadow-md shadow-brand-600/30">
              S
            </div>
            <span className="text-lg font-semibold tracking-tight text-gray-900 dark:text-dark-text">Smart Interview</span>
          </div>
          <nav className="flex items-center gap-2">
            {user ? (
              <Link
                to="/dashboard"
                className="rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-4 py-2 text-sm font-medium text-white shadow-md shadow-brand-600/25 hover:from-brand-600 hover:to-brand-700 transition-all duration-200"
              >
                Go to dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-4 py-2 text-sm font-medium text-gray-700 hover:bg-light-surface dark:text-dark-muted dark:hover:bg-dark-surface transition-colors duration-200"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  className="rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-4 py-2 text-sm font-medium text-white shadow-md shadow-brand-600/25 hover:from-brand-600 hover:to-brand-700 transition-all duration-200"
                >
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-accent-pink dark:from-brand-800 dark:via-brand-900 dark:to-purple-950 text-white">
          <div className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 right-1/4 h-80 w-80 rounded-full bg-accent-pink/30 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-4 py-24 text-center">
            {config.demoMode && (
              <span className="mb-4 inline-block animate-fade-in rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white/90 backdrop-blur-sm">
                DEMO MODE ENABLED
              </span>
            )}
            <h1 className="animate-fade-in-up mx-auto max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
              Practice interviews with{' '}
              <span className="bg-gradient-to-r from-white via-brand-100 to-white bg-clip-text text-transparent">
                AI-powered feedback
              </span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-white/80">
              Answer resume-based questions, get real-time emotion and eye-contact feedback, and
              receive a detailed performance report — all running locally on your machine.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {user ? (
                <Link
                  to="/interview/setup"
                  className="rounded-xl bg-white px-6 py-3 font-semibold text-brand-700 shadow-lg shadow-black/10 hover:bg-brand-50 active:scale-[0.98] transition-all duration-200"
                >
                  Start a mock interview
                </Link>
              ) : (
                <>
                  <Link
                    to="/signup"
                    className="rounded-xl bg-white px-6 py-3 font-semibold text-brand-700 shadow-lg shadow-black/10 hover:bg-brand-50 active:scale-[0.98] transition-all duration-200"
                  >
                    Create free account
                  </Link>
                  <button
                    onClick={startDemo}
                    disabled={demoBusy}
                    className="rounded-xl border border-white/30 px-6 py-3 font-semibold text-white backdrop-blur-sm hover:bg-white/15 disabled:opacity-60 transition-all duration-200"
                  >
                    {demoBusy ? 'Starting...' : 'Try the demo'}
                  </button>
                </>
              )}
            </div>
            {demoError && <p className="mt-3 text-sm text-red-200">{demoError}</p>}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-2xl font-bold tracking-tight text-gray-900 dark:text-dark-text">
            Everything you need to get ready
          </h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f, i) => (
              <div
                key={f.title}
                style={{ animationDelay: `${i * 80}ms` }}
                className="group animate-fade-in-up rounded-2xl border border-light-border bg-white p-6 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover hover:border-brand-200 dark:border-dark-border dark:bg-dark-card dark:hover:border-brand-700"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-light-surface text-2xl transition-transform duration-300 group-hover:scale-110 dark:bg-dark-surface">
                  {f.icon}
                </div>
                <h3 className="mt-4 font-semibold text-gray-900 dark:text-dark-text">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-500 dark:text-dark-muted/70">{f.text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-light-border py-4 text-center text-xs text-gray-400 dark:border-dark-border dark:text-dark-muted/60">
        Smart Interview Preparation Platform
      </footer>
    </div>
  );
}
