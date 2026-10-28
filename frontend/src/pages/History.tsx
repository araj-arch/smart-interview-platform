import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listInterviews, cancelInterview, deleteInterviews } from '../api/interviews';
import { PageLoader } from '../components/Spinner';
import { errorMessage } from '../api/client';
import { formatDate, formatDuration, scoreColor } from '../utils/format';
import type { Interview } from '../types';

function DotsMenu({ inv, onAction, onToggleSelect, isSelected, selectionMode }: {
  inv: Interview;
  onAction: (action: string, id: string) => void;
  onToggleSelect: (id: string) => void;
  isSelected: boolean;
  selectionMode: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  if (selectionMode) {
    return (
      <input
        type="checkbox"
        checked={isSelected}
        onChange={() => onToggleSelect(inv._id)}
        className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
      />
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="rounded-md p-1.5 text-gray-400 hover:bg-light-surface hover:text-gray-700 dark:hover:bg-dark-surface dark:hover:text-dark-text transition-colors"
      >
        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
          <circle cx="10" cy="4" r="1.5" />
          <circle cx="10" cy="10" r="1.5" />
          <circle cx="10" cy="16" r="1.5" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-1 w-44 rounded-lg border border-light-border bg-white py-1 shadow-xl dark:border-dark-border dark:bg-dark-card">
          {inv.status === 'in_progress' && (
            <>
              <button
                onClick={() => { setOpen(false); onAction('resume', inv._id); }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-light-surface dark:text-dark-text dark:hover:bg-dark-surface"
              >
                <svg className="h-4 w-4 text-brand-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                Resume
              </button>
              <button
                onClick={() => { setOpen(false); onAction('cancel', inv._id); }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                Cancel
              </button>
            </>
          )}
          {inv.status === 'completed' && (
            <Link
              to={`/result/${inv._id}`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-light-surface dark:text-dark-text dark:hover:bg-dark-surface"
            >
              <svg className="h-4 w-4 text-brand-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
              View Result
            </Link>
          )}
          {inv.status === 'cancelled' && (
            <span className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 dark:text-dark-muted/50">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728A9 9 0 015.636 5.636" /></svg>
              Cancelled
            </span>
          )}
          <div className="my-1 border-t border-light-border dark:border-dark-border" />
          <button
            onClick={() => { setOpen(false); onToggleSelect(inv._id); }}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-light-surface dark:text-dark-text dark:hover:bg-dark-surface"
          >
            <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            Select
          </button>
          <button
            onClick={() => { setOpen(false); onAction('delete', inv._id); }}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

export function History() {
  const navigate = useNavigate();
  const [interviews, setInterviews] = useState<Interview[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ mode: 'single' | 'bulk'; ids: string[] } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);

  const load = useCallback(() => {
    listInterviews()
      .then((res) => setInterviews(res.interviews))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAction = (action: string, id: string) => {
    if (action === 'resume') navigate(`/interview/${id}`);
    else if (action === 'cancel') setConfirmCancel(id);
    else if (action === 'delete') setConfirmDelete({ mode: 'single', ids: [id] });
  };

  const handleCancel = async (id: string) => {
    setConfirmCancel(null);
    setBusy(true);
    try {
      await cancelInterview(id);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (ids: string[]) => {
    setConfirmDelete(null);
    setBusy(true);
    try {
      await deleteInterviews(ids);
      setSelected((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-accent-rose">
        {error}
        <button onClick={() => { setError(''); load(); }} className="ml-2 underline">Retry</button>
      </div>
    );
  }

  if (!interviews) return <PageLoader />;

  if (interviews.length === 0) {
    return (
      <div className="rounded-xl border border-light-border bg-white p-12 text-center shadow-card dark:border-dark-border dark:bg-dark-card">
        <p className="text-lg font-semibold text-gray-700 dark:text-dark-text">No interviews yet</p>
        <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">
          Complete an interview to see it here with your feedback.
        </p>
        <Link to="/interview/setup" className="mt-4 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 transition-colors duration-150">
          Start an interview
        </Link>
      </div>
    );
  }

  const hasSelection = selected.size > 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-dark-text">Interview history</h1>
          <p className="text-sm text-gray-500 dark:text-dark-muted/70">Review your past interviews and their results.</p>
        </div>
        {hasSelection && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSelected(new Set())}
              className="rounded-lg border border-light-border px-4 py-2 text-sm font-medium text-gray-700 hover:bg-light-surface dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface transition-colors"
            >
              Clear selection
            </button>
            <button
              onClick={() => setConfirmDelete({ mode: 'bulk', ids: Array.from(selected) })}
              disabled={busy}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors disabled:opacity-50"
            >
              Delete {selected.size} selected
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-light-border bg-white shadow-card dark:border-dark-border dark:bg-dark-card dark:shadow-none">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="border-b border-light-border bg-light-surface text-xs uppercase text-gray-500 dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted/70">
            <tr>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">Mode</th>
              <th className="px-5 py-3">Questions</th>
              <th className="px-5 py-3">Duration</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Overall</th>
              <th className="px-5 py-3 w-12" />
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border">
            {interviews.map((inv) => (
              <tr
                key={inv._id}
                className={`transition-colors duration-150 ${
                  selected.has(inv._id)
                    ? 'bg-brand-50 dark:bg-brand-500/10'
                    : 'hover:bg-light-surface dark:hover:bg-dark-surface'
                }`}
              >
                <td className="px-5 py-3 text-gray-600 dark:text-dark-text/80">{formatDate(inv.date)}</td>
                <td className="px-5 py-3">
                  <span className="text-xs text-gray-500 dark:text-dark-muted/70">
                    {inv.interviewMode === 'conversational' ? 'Conversational' : 'Standard'}
                  </span>
                </td>
                <td className="px-5 py-3 text-gray-600 dark:text-dark-text/80">{inv.questions.length}</td>
                <td className="px-5 py-3 text-gray-600 dark:text-dark-text/80">
                  {inv.status === 'completed' ? formatDuration(inv.duration) : '—'}
                </td>
                <td className="px-5 py-3">
                  {inv.status === 'completed' && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                      Completed
                    </span>
                  )}
                  {inv.status === 'in_progress' && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                      In progress
                    </span>
                  )}
                  {inv.status === 'cancelled' && (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500 dark:bg-gray-500/15 dark:text-gray-400">
                      Cancelled
                    </span>
                  )}
                </td>
                <td className={`px-5 py-3 text-right font-bold ${scoreColor(inv.overallScore || 0)}`}>
                  {inv.status === 'completed' ? inv.overallScore : '—'}
                </td>
                <td className="px-5 py-3">
                  <DotsMenu
                    inv={inv}
                    onAction={handleAction}
                    onToggleSelect={toggleSelect}
                    isSelected={selected.has(inv._id)}
                    selectionMode={hasSelection}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Cancel Confirmation Modal */}
      {confirmCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="rounded-xl border border-light-border bg-white p-6 shadow-xl dark:border-dark-border dark:bg-dark-card max-w-sm w-full">
            <h3 className="text-lg font-bold text-gray-900 dark:text-dark-text">Cancel Interview?</h3>
            <p className="mt-2 text-sm text-gray-500 dark:text-dark-muted/70">
              This interview will be marked as cancelled. You won&apos;t be able to resume it.
            </p>
            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => setConfirmCancel(null)}
                className="rounded-lg border border-light-border px-4 py-2 text-sm font-medium text-gray-700 hover:bg-light-surface dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface transition-colors"
              >
                Go back
              </button>
              <button
                onClick={() => handleCancel(confirmCancel)}
                disabled={busy}
                className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 transition-colors disabled:opacity-50"
              >
                {busy ? 'Cancelling...' : 'Cancel interview'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="rounded-xl border border-light-border bg-white p-6 shadow-xl dark:border-dark-border dark:bg-dark-card max-w-sm w-full">
            <h3 className="text-lg font-bold text-gray-900 dark:text-dark-text">
              Delete {confirmDelete.ids.length > 1 ? `${confirmDelete.ids.length} interviews` : 'interview'}?
            </h3>
            <p className="mt-2 text-sm text-gray-500 dark:text-dark-muted/70">
              This action cannot be undone. All data for {confirmDelete.ids.length > 1 ? 'these interviews' : 'this interview'} will be permanently removed.
            </p>
            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-light-border px-4 py-2 text-sm font-medium text-gray-700 hover:bg-light-surface dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface transition-colors"
              >
                Go back
              </button>
              <button
                onClick={() => handleDelete(confirmDelete.ids)}
                disabled={busy}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {busy ? 'Deleting...' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
