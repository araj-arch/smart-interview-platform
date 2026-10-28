import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="text-6xl font-extrabold text-brand-600 dark:text-brand-400">404</p>
      <h1 className="mt-3 text-xl font-bold text-gray-900 dark:text-dark-text">Page not found</h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">
        The page you are looking for does not exist.
      </p>
      <Link to="/dashboard" className="mt-5 rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 transition-colors duration-150">
        Go to dashboard
      </Link>
    </div>
  );
}
