import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/format';

export function Profile() {
  const { user } = useAuth();
  if (!user) return null;

  const parsed = user.resume?.parsed;
  const skills = parsed?.skills || [];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-dark-text">Profile</h1>
        <p className="text-sm text-gray-500 dark:text-dark-muted/70">Your account details.</p>
      </div>

      <div className="card p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-2xl font-bold text-white shadow-sm">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-lg font-semibold text-gray-900 dark:text-dark-text">{user.name}</p>
            <p className="text-sm text-gray-500 dark:text-dark-muted/70">{user.email}</p>
          </div>
        </div>

        <dl className="mt-6 space-y-3 border-t border-light-border pt-4 text-sm dark:border-dark-border">
          <div className="flex justify-between gap-3">
            <dt className="text-gray-500 dark:text-dark-muted/70">Member since</dt>
            <dd className="font-medium text-gray-900 dark:text-dark-text">{formatDate(user.createdAt)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-500 dark:text-dark-muted/70">Resume</dt>
            <dd className="font-medium text-gray-900 dark:text-dark-text">
              {user.resume?.parsed ? user.resume.originalName || 'Uploaded' : 'Not uploaded'}
            </dd>
          </div>
          {parsed?.name && (
            <div className="flex justify-between gap-3">
              <dt className="text-gray-500 dark:text-dark-muted/70">Detected name</dt>
              <dd className="font-medium text-gray-900 dark:text-dark-text">{parsed.name}</dd>
            </div>
          )}
          {skills.length > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-gray-500 dark:text-dark-muted/70">Skills</dt>
              <dd className="max-w-xs text-right dark:text-dark-text/80">
                {skills.slice(0, 8).join(', ')}{skills.length > 8 ? '…' : ''}
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link to="/resume" className="btn-primary">Manage resume</Link>
        <Link to="/history" className="btn-secondary">View history</Link>
      </div>
    </div>
  );
}
