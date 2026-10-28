import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { config } from '../config';
import { demoLogin } from '../api/auth';
import { setToken } from '../api/client';
import { errorMessage } from '../api/client';
import { Spinner } from '../components/Spinner';

export function Login() {
  const { login: authLogin, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authLogin(email.trim(), password);
      navigate('/dashboard');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const useDemo = async () => {
    if (!config.demoMode) return;
    setError('');
    setBusy(true);
    try {
      const res = await demoLogin('Demo User', config.demoEmail, config.demoPassword);
      setToken(res.token);
      await refreshUser();
      navigate('/dashboard');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-light-bg dark:bg-dark-bg px-4 transition-colors duration-200">
      <div className="w-full max-w-md rounded-xl border border-light-border bg-white p-8 shadow-card dark:border-dark-border dark:bg-dark-card">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-dark-text">Welcome back</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">Log in to continue practicing.</p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700 dark:text-dark-muted">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-gray-700 dark:text-dark-muted">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-accent-rose">{error}</p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary w-full"
          >
            {busy && <Spinner className="h-4 w-4 border-brand-200 border-t-white" />}
            {busy ? 'Logging in...' : 'Log in'}
          </button>
        </form>

        {config.demoMode && (
          <button
            onClick={useDemo}
            disabled={busy}
            className="mt-3 w-full rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-700 hover:bg-amber-100 active:scale-[0.98] transition-all duration-150 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400 dark:hover:bg-amber-500/20"
          >
            Use demo account
          </button>
        )}

        <p className="mt-6 text-center text-sm text-gray-500 dark:text-dark-muted/70">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-medium text-brand-600 hover:underline dark:text-brand-400">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
