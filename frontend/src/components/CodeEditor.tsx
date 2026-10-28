import { useState } from 'react';
import Editor from '@monaco-editor/react';
import { executeCode } from '../api/ai';
import { useTheme } from '../context/ThemeContext';
import { Spinner } from './Spinner';

const LANGUAGE_MAP: Record<string, string> = {
  python: 'python',
  javascript: 'javascript',
  java: 'java',
  cpp: 'cpp',
  go: 'go',
};

const LANGUAGE_LABELS: Record<string, string> = {
  python: 'Python',
  javascript: 'JavaScript',
  java: 'Java',
  cpp: 'C++',
  go: 'Go',
};

interface Props {
  language: string;
  starterCode?: Record<string, string> | null;
  testCases?: Array<{ input: string; expected: string }>;
  questionId?: string;
  onCodeChange: (code: string, language: string) => void;
  onExecutionResult: (result: { output: string; error: string; passed: boolean } | null) => void;
  executionResult: { output: string; error: string; passed: boolean } | null;
}

export function CodeEditor({
  language,
  starterCode,
  testCases = [],
  onCodeChange,
  onExecutionResult,
  executionResult,
}: Props) {
  const { theme } = useTheme();
  const [code, setCode] = useState(starterCode?.[language] || '');
  const [running, setRunning] = useState(false);
  const [selectedTest, setSelectedTest] = useState(0);

  const monacoLang = LANGUAGE_MAP[language] || 'python';

  const handleChange = (value: string | undefined) => {
    const newCode = value || '';
    setCode(newCode);
    onCodeChange(newCode, language);
  };

  const runCode = async () => {
    if (!code.trim() || running) return;
    setRunning(true);
    onExecutionResult(null);
    try {
      const input = testCases[selectedTest]?.input || '';
      const result = await executeCode(code, language, input);
      onExecutionResult({
        output: result.output || '',
        error: result.error || '',
        passed: result.passed,
      });
    } catch {
      onExecutionResult({
        output: '',
        error: 'Failed to execute code. Please try again.',
        passed: false,
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-light-surface px-2 py-1 text-xs font-medium text-gray-600 dark:bg-dark-surface dark:text-dark-muted">
            {LANGUAGE_LABELS[language] || language}
          </span>
          {testCases.length > 0 && (
            <div className="flex items-center gap-1">
              {testCases.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedTest(i)}
                  className={`rounded px-2 py-0.5 text-xs font-medium transition-colors duration-150 ${
                    i === selectedTest
                      ? 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400'
                      : 'bg-light-surface text-gray-500 hover:bg-light-surface dark:bg-dark-surface dark:text-dark-muted/70 dark:hover:bg-dark-surface'
                  }`}
                >
                  Test {i + 1}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={runCode}
          disabled={running || !code.trim()}
          className="btn-primary flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white active:scale-[0.98] transition-all duration-150 disabled:opacity-50"
        >
          {running ? <Spinner className="h-3 w-3 border-emerald-400 border-t-white" /> : '▶'}
          Run
        </button>
      </div>

      {testCases.length > 0 && (
        <div className="card rounded-lg border border-light-border bg-light-surface p-3 text-xs dark:border-dark-border dark:bg-dark-card">
          <div className="flex items-center gap-3 text-gray-500 dark:text-dark-muted/70">
            <span className="font-medium">Test {selectedTest + 1}:</span>
            <span>
              Input: <code className="rounded bg-light-surface px-1 py-0.5 text-gray-700 dark:bg-dark-surface dark:text-dark-muted">{testCases[selectedTest].input}</code>
            </span>
            <span>
              Expected: <code className="rounded bg-light-surface px-1 py-0.5 text-gray-700 dark:bg-dark-surface dark:text-dark-muted">{testCases[selectedTest].expected}</code>
            </span>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-light-border dark:border-dark-border">
        <Editor
          height="300px"
          language={monacoLang}
          value={code}
          onChange={handleChange}
          theme={theme === 'dark' ? 'vs-dark' : 'vs'}
          options={{
            fontSize: 13,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            padding: { top: 8 },
            tabSize: 4,
            wordWrap: 'on',
          }}
        />
      </div>

      {executionResult && (
        <div
          className={`card rounded-lg border p-3 text-xs ${
            executionResult.passed
              ? 'border-emerald-500/20 bg-emerald-500/10 dark:border-emerald-500/20 dark:bg-emerald-500/10'
              : 'border-red-200 bg-red-50 dark:border-red-500/20 dark:bg-red-500/10'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            <span className={executionResult.passed ? 'text-green-600 dark:text-emerald-400' : 'text-red-600 dark:text-accent-rose'}>
              {executionResult.passed ? '✓ Passed' : '✗ Failed'}
            </span>
          </div>
          {executionResult.output && (
            <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-gray-700 dark:text-dark-muted">
              Output: {executionResult.output}
            </pre>
          )}
          {executionResult.error && (
            <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-red-600 dark:text-accent-rose">
              {executionResult.error}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
