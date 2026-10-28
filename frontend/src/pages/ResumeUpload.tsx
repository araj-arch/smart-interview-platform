import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getResume, uploadResume } from '../api/resume';
import { errorMessage } from '../api/client';
import { Spinner } from '../components/Spinner';
import ResumeAnalysisView from '../components/ResumeAnalysis';
import type { User } from '../types';

type Phase = 'idle' | 'uploading' | 'parsing' | 'done' | 'error';

export function ResumeUpload() {
  const { user, refreshUser } = useAuth();
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [resume, setResume] = useState<User['resume']>(null);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [replace, setReplace] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<number | null>(null);
  const aiPollRef = useRef<number | null>(null);

  useEffect(() => {
    getResume()
      .then((res) => {
        setResume(res.resume);
        if (res.resume?.parsed) pollForAIExtraction(0);
      })
      .catch(() => setResume(user?.resume || null));
  }, [user]);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearTimeout(pollRef.current);
      if (aiPollRef.current) window.clearTimeout(aiPollRef.current);
    };
  }, []);

  const pollParse = (attempt: number) => {
    if (attempt > 10) {
      setPhase('error');
      setError('Resume parsing is taking too long. The AI service may be offline.');
      return;
    }
    pollRef.current = window.setTimeout(async () => {
      try {
        const res = await getResume();
        if (res.resume && res.resume.parsed) {
          setResume(res.resume);
          setPhase('done');
          await refreshUser();
          pollForAIExtraction(0);
          return;
        }
        if (res.resume && res.resume.parseError) {
          setPhase('error');
          setError(
            res.resume.parseError || 'Could not parse the resume. You can still practice without it.'
          );
          return;
        }
        pollParse(attempt + 1);
      } catch {
        setPhase('error');
        setError('Could not check resume status. Please try again.');
      }
    }, 2000);
  };

  const pollForAIExtraction = (attempt: number) => {
    if (attempt > 12) return;
    aiPollRef.current = window.setTimeout(async () => {
      try {
        const res = await getResume();
        if (res.resume?.parsed) {
          setResume(res.resume);
          await refreshUser();
        }
        if (attempt < 12) pollForAIExtraction(attempt + 1);
      } catch { /* ignore */ }
    }, 10000);
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setPhase('error');
      setError('Only PDF files are supported.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhase('error');
      setError('Resume must be smaller than 5 MB.');
      return;
    }

    setError('');
    setPhase('uploading');
    setReplace(false);
    try {
      const res = await uploadResume(file);
      setMessage(res.message || 'Parsing your resume...');
      setPhase('parsing');
      pollParse(0);
    } catch (err) {
      setPhase('error');
      setError(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-dark-text">Upload your resume</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">
          Upload a PDF resume to get interview questions based on your skills, projects and
          experience. This is optional — you can practice without it.
        </p>
      </div>

      {phase === 'idle' && (!resume?.parsed || replace) && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`card cursor-pointer rounded-xl border-2 border-dashed p-12 text-center transition-all duration-150 ${
            dragOver
              ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15'
              : 'border-light-border bg-white hover:border-brand-300 dark:border-dark-border dark:bg-dark-card dark:hover:border-brand-700'
          }`}
        >
          <div className="text-4xl">📄</div>
          <p className="mt-3 font-semibold text-gray-700 dark:text-dark-text">
            Click to choose or drag a PDF here
          </p>
          <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">PDF only, up to 5 MB</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>
      )}

      {(phase === 'uploading' || phase === 'parsing') && (
        <div className="card rounded-xl border border-light-border bg-white p-8 text-center dark:border-dark-border dark:bg-dark-card">
          <Spinner className="h-10 w-10" />
          <p className="mt-3 font-semibold text-gray-700 dark:text-dark-text">
            {phase === 'uploading' ? 'Uploading...' : 'Parsing your resume...'}
          </p>
          {message && <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">{message}</p>}
        </div>
      )}

      {(phase === 'done' || (phase === 'idle' && resume?.parsed && !replace)) && resume?.parsed && (
        <div className="space-y-4">
          <div className="rounded-xl border border-green-200 bg-green-50 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <p className="font-semibold text-green-700 dark:text-emerald-400">Resume parsed successfully</p>
            <p className="mt-1 text-sm text-green-600 dark:text-emerald-400">
              {resume.originalName || resume.fileName} — you can now generate personalized
              questions.
            </p>
          </div>

          <div className="card rounded-xl border border-light-border bg-white p-6 dark:border-dark-border dark:bg-dark-card">
            <h2 className="font-semibold text-gray-900 dark:text-dark-text">Extracted information</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 font-medium text-gray-500 dark:text-dark-muted/70">Name</dt>
                <dd className="dark:text-dark-text">{resume.parsed.name || '—'}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 font-medium text-gray-500 dark:text-dark-muted/70">Email</dt>
                <dd className="dark:text-dark-text">{resume.parsed.email || '—'}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 font-medium text-gray-500 dark:text-dark-muted/70">Phone</dt>
                <dd className="dark:text-dark-text">{resume.parsed.phone || '—'}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 font-medium text-gray-500 dark:text-dark-muted/70">Skills</dt>
                <dd>
                  {resume.parsed.skills?.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {resume.parsed.skills.map((s, i) => (
                        <span
                          key={`${s}-${i}`}
                          className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-400"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 font-medium text-gray-500 dark:text-dark-muted/70">Projects</dt>
                <dd className="dark:text-dark-text">
                  {resume.parsed.projects?.length
                    ? resume.parsed.projects.map((p, i) => {
                        const text = typeof p === 'string' ? p : (p && typeof p === 'object')
                          ? String((p as Record<string,unknown>).text || (p as Record<string,unknown>).name || JSON.stringify(p))
                          : String(p ?? '');
                        return <div key={`p-${i}`} className="mb-1">{text}</div>;
                      })
                    : '—'}
                </dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 font-medium text-gray-500 dark:text-dark-muted/70">Experience</dt>
                <dd className="dark:text-dark-text">
                  {resume.parsed.experience?.length
                    ? resume.parsed.experience.map((e, i) => {
                        if (typeof e === 'string') return <div key={`e-${i}`} className="mb-1">{e}</div>;
                        if (e && typeof e === 'object') {
                          const obj = e as Record<string,unknown>;
                          const job = obj['job title'] || obj.title || '';
                          const company = obj.company || '';
                          const dur = obj.duration || '';
                          const desc = obj.description || '';
                          const parts = [job, company, dur].filter(Boolean).join(' at ');
                          return <div key={`e-${i}`} className="mb-1">{parts}{desc ? ` — ${desc}` : ''}</div>;
                        }
                        return <div key={`e-${i}`} className="mb-1">{String(e ?? '')}</div>;
                      })
                    : '—'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => {
                setPhase('idle');
                setMessage('');
                setReplace(true);
              }}
              className="btn-secondary"
            >
              Upload a different resume
            </button>
            <Link
              to="/interview/setup"
              className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors duration-150"
            >
              Start interview
            </Link>
          </div>

          {/* AI Resume Analysis */}
          <ResumeAnalysisView initialAnalysis={resume.analysis || null} />
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 dark:border-red-500/20 dark:bg-red-500/10">
          <p className="font-semibold text-red-700 dark:text-accent-rose">Upload failed</p>
          <p className="mt-1 text-sm text-red-600 dark:text-accent-rose">{error}</p>
          <button
            onClick={() => {
              setPhase('idle');
              setError('');
              setReplace(true);
            }}
            className="mt-3 rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100 dark:border-red-500/20 dark:text-accent-rose dark:hover:bg-red-500/15 transition-colors duration-150"
          >
            Try again
          </button>
        </div>
      )}

      {resume?.parsed && phase === 'idle' && replace && (
        <p className="text-sm text-gray-500 dark:text-dark-muted/70">
          Your current resume is already parsed. You can replace it anytime.
        </p>
      )}
    </div>
  );
}
