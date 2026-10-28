import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { createInterviewWith, checkCSResume } from '../api/interviews';
import { errorMessage } from '../api/client';
import { Spinner } from '../components/Spinner';

const options = [
  { count: 5, label: 'Quick', text: '5 questions - about 5 minutes' },
  { count: 10, label: 'Standard', text: '10 questions - about 10 minutes', recommended: true },
  { count: 15, label: 'Full', text: '15 questions - about 15 minutes' },
];

const TYPES = [
  { value: 'behavioral', label: 'Behavioral', desc: 'HR, technical, and resume-based questions' },
  { value: 'resume_jobrole', label: 'Resume + Job Role', desc: 'Tailored questions for a specific role based on your resume' },
  { value: 'coding', label: 'Coding', desc: 'Programming challenges with code editor & compiler' },
  { value: 'mixed', label: 'Mixed', desc: 'Combination of behavioral and coding questions' },
];

const MODES = [
  { value: 'standard', label: 'Standard', desc: 'Type your answers in a text box', icon: '⌨️' },
  { value: 'conversational', label: 'Conversational', desc: 'Speak naturally with a 3D AI interviewer', icon: '🗣️' },
];

const LANGUAGES = [
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'java', label: 'Java' },
  { value: 'cpp', label: 'C++' },
  { value: 'go', label: 'Go' },
];

export function InterviewSetup() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [count, setCount] = useState(10);
  const [type, setType] = useState('behavioral');
  const [mode, setMode] = useState('standard');
  const [language, setLanguage] = useState('python');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [isCS, setIsCS] = useState(false);
  const [checkingCS, setCheckingCS] = useState(false);
  const [jobRole, setJobRole] = useState('');

  const hasResume = Boolean(user?.resume?.parsed);

  useEffect(() => {
    if (!hasResume) return;
    const skills = user?.resume?.parsed?.skills || [];
    if (skills.length === 0) return;
    setCheckingCS(true);
    checkCSResume(skills)
      .then((res) => setIsCS(res.isCSResume))
      .catch(() => setIsCS(false))
      .finally(() => setCheckingCS(false));
  }, [hasResume, user]);

  const start = async () => {
    setError('');
    if (type === 'resume_jobrole' && !jobRole.trim()) {
      setError('Please enter a target job role for this interview.');
      return;
    }
    setBusy(true);
    try {
      const res = await createInterviewWith(count, type, type !== 'behavioral' && type !== 'resume_jobrole' ? language : '', mode, type === 'resume_jobrole' ? jobRole.trim() : '');
      navigate(`/interview/${res.interview._id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-dark-text">Set up your interview</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted/70">
          Choose the type, number of questions, and programming language.
        </p>
      </div>

      <div
        className={`rounded-xl border p-4 text-sm ${
          hasResume
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400'
            : 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400'
        }`}
      >
        {hasResume ? (
          <>
            <span className="font-semibold">Resume detected.</span> Questions will be generated
            around your skills, projects and experience. Try <span className="font-semibold">Resume + Job Role</span> mode for role-targeted prep.
            {isCS && (
              <span className="ml-1 font-semibold text-emerald-800 dark:text-emerald-300"> Coding questions available!</span>
            )}
          </>
        ) : (
          <>
            <span className="font-semibold">No resume on file.</span> Questions will use a general
            question bank. You can{' '}
            <Link to="/resume" className="font-medium underline">upload your resume</Link>{' '}
            for personalized questions.
          </>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-gray-700 dark:text-dark-muted">Interview type</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {TYPES.map((t) => (
            <button
              key={t.value}
              onClick={() => { setType(t.value); setError(''); }}
              disabled={(!isCS && t.value !== 'behavioral' && t.value !== 'resume_jobrole') || (t.value === 'resume_jobrole' && !hasResume)}
              className={`rounded-xl border-2 p-4 text-left transition-all duration-150 disabled:opacity-40 ${
                type === t.value
                  ? 'border-brand-600 bg-white shadow-card dark:bg-dark-card'
                  : 'border-light-border bg-white hover:border-brand-300 dark:border-dark-border dark:bg-dark-card dark:hover:border-brand-700'
              }`}
            >
              <p className="text-sm font-bold text-gray-900 dark:text-dark-text">{t.label}</p>
              <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted/70">{t.desc}</p>
              {t.value === 'resume_jobrole' && !hasResume && (
                <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-400">
                  {checkingCS ? 'Checking resume...' : 'Requires uploaded resume'}
                </p>
              )}
              {t.value !== 'behavioral' && t.value !== 'resume_jobrole' && !isCS && (
                <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-400">
                  {checkingCS ? 'Checking resume...' : 'Requires CS resume'}
                </p>
              )}
            </button>
          ))}
        </div>
      </div>

      {type === 'resume_jobrole' && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-700 dark:text-dark-muted">Target job role</p>
          <input
            type="text"
            value={jobRole}
            onChange={(e) => setJobRole(e.target.value)}
            placeholder="e.g. Senior Frontend Engineer, Data Scientist, DevOps Lead..."
            className="w-full rounded-xl border-2 border-light-border bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none transition-colors focus:border-brand-600 dark:border-dark-border dark:bg-dark-card dark:text-dark-text dark:placeholder-gray-500 dark:focus:border-brand-600"
          />
          <p className="mt-1.5 text-xs text-gray-500 dark:text-dark-muted/60">
            Questions will be tailored to match the skills and experience expected for this role.
          </p>
        </div>
      )}

      {type !== 'behavioral' && type !== 'resume_jobrole' && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-700 dark:text-dark-muted">Programming language</p>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map((l) => (
              <button
                key={l.value}
                onClick={() => setLanguage(l.value)}
                className={`rounded-lg border-2 px-4 py-2 text-sm font-medium transition-colors duration-150 ${
                  language === l.value
                    ? 'border-brand-600 bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400'
                    : 'border-light-border bg-white text-gray-600 hover:border-brand-300 dark:border-dark-border dark:bg-dark-card dark:text-dark-muted dark:hover:border-brand-700'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {type === 'behavioral' && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-700 dark:text-dark-muted">Interview mode</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {MODES.map((m) => (
              <button
                key={m.value}
                onClick={() => setMode(m.value)}
                className={`rounded-xl border-2 p-4 text-left transition-all duration-150 ${
                  mode === m.value
                    ? 'border-brand-600 bg-white shadow-card dark:bg-dark-card'
                    : 'border-light-border bg-white hover:border-brand-300 dark:border-dark-border dark:bg-dark-card dark:hover:border-brand-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{m.icon}</span>
                  <p className="text-sm font-bold text-gray-900 dark:text-dark-text">{m.label}</p>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted/70">{m.desc}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="mb-2 text-sm font-semibold text-gray-700 dark:text-dark-muted">Number of questions</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {options.map((opt) => (
            <button
              key={opt.count}
              onClick={() => setCount(opt.count)}
              className={`relative rounded-xl border-2 p-5 text-left transition-all duration-150 ${
                count === opt.count
                  ? 'border-brand-600 bg-white shadow-card dark:bg-dark-card'
                  : 'border-light-border bg-white hover:border-brand-300 dark:border-dark-border dark:bg-dark-card dark:hover:border-brand-700'
              }`}
            >
              {opt.recommended && (
                <span className="absolute -top-2 right-3 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  RECOMMENDED
                </span>
              )}
              <p className="text-xl font-bold text-gray-900 dark:text-dark-text">{opt.count}</p>
              <p className="text-sm font-medium text-gray-600 dark:text-dark-muted">{opt.label}</p>
              <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted/60">{opt.text}</p>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-accent-rose">{error}</p>
      )}

      <div className="flex items-center gap-3">
        <button onClick={start} disabled={busy} className="btn-primary">
          {busy && <Spinner className="h-4 w-4 border-brand-200 border-t-white" />}
          {busy ? 'Creating interview...' : 'Start interview'}
        </button>
        <Link to="/dashboard" className="btn-secondary">Cancel</Link>
      </div>

      <div className="rounded-xl border border-light-border bg-white p-4 text-xs text-gray-500 dark:border-dark-border dark:bg-dark-card dark:text-dark-muted/70">
        <p className="font-semibold text-gray-700 dark:text-dark-muted">Before you start</p>
        <ul className="mt-2 list-inside list-disc space-y-1">
          <li>Allow camera access for emotion and eye-contact tracking.</li>
          <li>Find a well-lit room and look at the camera.</li>
          <li>Speak your answers aloud as you type them for best results.</li>
          {type !== 'behavioral' && type !== 'resume_jobrole' && <li>Use the built-in code editor to write and test your solutions.</li>}
          {type === 'resume_jobrole' && <li>Questions will target the specific skills and experience for: <span className="font-semibold">{jobRole || 'your target role'}</span></li>}
          <li>If the camera is unavailable, you can still complete the interview.</li>
        </ul>
      </div>
    </div>
  );
}
