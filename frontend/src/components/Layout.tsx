import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `relative rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-200 ${
    isActive
      ? 'bg-brand-600 text-white shadow-md shadow-brand-600/25'
      : 'text-gray-600 hover:bg-light-surface hover:text-gray-900 dark:text-dark-muted dark:hover:bg-dark-surface dark:hover:text-brand-400'
  }`;

function SunIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
    </svg>
  );
}

export function Layout() {
  const { logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-bg dark:bg-dark-bg transition-colors duration-200">
      <header className="sticky top-0 z-20 border-b border-light-border bg-white/80 backdrop-blur-lg dark:border-dark-border dark:bg-dark-bg/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/dashboard" className="group flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-base font-bold text-white shadow-md shadow-brand-600/30 transition-shadow group-hover:shadow-glow">
              S
            </div>
            <span className="hidden text-lg font-semibold tracking-tight text-gray-900 dark:text-dark-text sm:block">
              Smart Interview
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            <NavLink to="/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>
            <NavLink to="/resume" className={navLinkClass}>
              Resume Analyzer
            </NavLink>
            <NavLink to="/interview/setup" className={navLinkClass}>
              New Interview
            </NavLink>
            <NavLink to="/history" className={navLinkClass}>
              History
            </NavLink>
            <NavLink to="/profile" className={navLinkClass}>
              Profile
            </NavLink>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={toggle}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-gray-500 transition-all duration-200 hover:bg-light-surface hover:text-brand-600 dark:text-dark-muted dark:hover:bg-dark-surface dark:hover:text-brand-400"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>

            <button
              onClick={handleLogout}
              className="rounded-xl border border-light-border px-3 py-1.5 text-sm font-medium text-gray-700 transition-all duration-200 hover:bg-light-surface hover:border-brand-200 dark:border-dark-border dark:text-dark-muted dark:hover:bg-dark-surface dark:hover:text-dark-text"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <div className="bg-glow">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-light-border py-4 text-center text-xs text-gray-400 dark:border-dark-border dark:text-dark-muted/60">
        Smart Interview Preparation Platform
      </footer>
    </div>
  );
}
