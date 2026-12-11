import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Webcam from 'react-webcam';
import { getInterview, completeInterview, appendTranscriptEntry, type CompleteInterviewPayload } from '../api/interviews';
import { analyzeEmotion, analyzeAnswer, generateFollowUp, speak, transcribeAudio } from '../api/ai';
import { errorMessage } from '../api/client';
import { Spinner } from '../components/Spinner';
import { InterviewerAvatar } from '../components/InterviewerAvatar';
import { ConversationTranscript } from '../components/ConversationTranscript';
import { AudioMeter } from '../components/AudioMeter';
import { CodeEditor } from '../components/CodeEditor';
import { useConversationLoop } from '../hooks/useConversationLoop';
import { formatTimer } from '../utils/format';
import { countFillers } from '../utils/speechAnalyzer';
import { getActiveStream, isAudioRecordingSupported, startContinuousDictation, stopContinuousDictation } from '../utils/audioRecorder';
import type { EmotionResult, Interview, Question, TranscriptEntry } from '../types';

const QUESTION_SECONDS = 120;
const CAPTURE_INTERVAL_MS = 3000;
const VIDEO_MIRRORED = true;

interface StoredAnswer {
  question?: string;
  answer: string;
  scores: { relevance: number; communication: number; technical: number };
  emotion: string;
  code?: string;
  codeLanguage?: string;
  executionResult?: { output: string; error: string; passed: boolean } | null;
}

function localAnalyze(_question: string, answer: string) {
  const len = answer.trim().length;
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  const relevance = Math.min(88, 45 + Math.round(len / 18) + (words >= 15 ? 10 : 0));
  const communication = Math.min(88, 45 + Math.round(len / 14) + (words >= 12 ? 10 : 0));
  const technical = Math.min(88, 40 + Math.round(len / 20) + (words >= 20 ? 10 : 0));
  return { relevance, communication, technical };
}

export function InterviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [interview, setInterview] = useState<Interview | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loadError, setLoadError] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerText, setAnswerText] = useState('');
  const [codeText, setCodeText] = useState('');
  const [codeLanguage, setCodeLanguage] = useState('');
  const [executionResult, setExecutionResult] = useState<{ output: string; error: string; passed: boolean } | null>(null);
  const [liveEmotion, setLiveEmotion] = useState<EmotionResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');
  const [questionTime, setQuestionTime] = useState(QUESTION_SECONDS);
  const [elapsed, setElapsed] = useState(0);
  const [webcamError, setWebcamError] = useState(false);
  const [aiNotice, setAiNotice] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [dictStatus, setDictStatus] = useState<'idle' | 'listening' | 'transcribing' | 'stopping'>('idle');
  const [dictError, setDictError] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [liveWpm, setLiveWpm] = useState(0);
  const [liveFillers, setLiveFillers] = useState(0);
  const [voiceSupported] = useState<boolean>(() => isAudioRecordingSupported());
  const [generatingFollowUp, setGeneratingFollowUp] = useState(false);

  const [muted, setMuted] = useState(false);
  // Conversational mode: require one user click before speaking so the browser's
  // autoplay policy does not silently block the interviewer's voice.
  const [voiceStarted, setVoiceStarted] = useState(false);

  const [avatarState, setAvatarState] = useState<'idle' | 'speaking' | 'listening' | 'loading' | 'nodding'>('idle');
  const [avatarAudioUrl, setAvatarAudioUrl] = useState<string | null>(null);
  const [avatarVisemes, setAvatarVisemes] = useState<Array<{ time: number; shape: number }>>([]);
  const [avatarAmplitude, setAvatarAmplitude] = useState<Array<{ time: number; amplitude: number }>>([]);
  const [avatarEmotion] = useState('neutral');

  const webcamRef = useRef<Webcam>(null);
  const answersRef = useRef<StoredAnswer[]>([]);
  const emotionCountsRef = useRef<Record<string, number>>({});
  const eyeGoodRef = useRef(0);
  const eyeTotalRef = useRef(0);
  const captureBusyRef = useRef(false);
  const startedAtRef = useRef<number>(Date.now());
  const questionStartedRef = useRef<number>(Date.now());
  const analyzingRef = useRef(false);
  const dictatingRef = useRef(false);
  const dictatedTextRef = useRef('');
  const dictationStartedAtRef = useRef(0);
  const dictationChainRef = useRef<Promise<void>>(Promise.resolve());
  const answerTextRef = useRef('');
  const followUpCountRef = useRef(0);
  const avatarBlobUrlRef = useRef<string | null>(null);
  const speakReqIdRef = useRef(0);
  const [transcriptEntries, setTranscriptEntries] = useState<TranscriptEntry[]>([]);

  const handleTranscriptEntry = useCallback(
    (entry: Omit<TranscriptEntry, 'timestamp'>) => {
      if (!entry.text.trim()) return;
      const full: TranscriptEntry = {
        ...entry,
        text: entry.text.trim(),
        timestamp: Date.now(),
        questionIndex: currentIndex,
      };
      setTranscriptEntries((prev) => [...prev, full]);
      // Persist to backend (best effort — don't block the UI on failure)
      if (id) {
        appendTranscriptEntry(id, {
          speaker: entry.speaker,
          text: entry.text,
          questionIndex: currentIndex,
        }).catch((err) => {
          console.error('Failed to persist transcript entry:', err);
        });
      }
    },
    [currentIndex, id]
  );

  useEffect(() => {
    if (!id) return;
    getInterview(id)
      .then((res) => {
        setInterview(res.interview);
        setQuestions(res.interview.questions);
        if (res.interview.questions.length > 0) {
          const q = res.interview.questions[0];
          setCodeLanguage(res.interview.language || 'python');
          if (q.type === 'coding' && q.starterCode) {
            const lang = res.interview.language || 'python';
            setCodeText(q.starterCode[lang] || '');
          }
        }
      })
      .catch((err) => setLoadError(errorMessage(err)));
  }, [id]);

  useEffect(() => {
    questionStartedRef.current = Date.now();
    const timer = window.setInterval(() => {
      const left = Math.max(
        0,
        QUESTION_SECONDS - Math.floor((Date.now() - questionStartedRef.current) / 1000)
      );
      setQuestionTime(left);
    }, 500);
    return () => window.clearInterval(timer);
  }, [currentIndex]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    answerTextRef.current = answerText;
  }, [answerText]);

  const transcribeDictatedBlob = useCallback(async (blob: Blob) => {
    if (!blob || blob.size < 300) return;
    setDictStatus('transcribing');
    try {
      const res = await transcribeAudio(blob);
      if (res.success && res.transcript && res.transcript.trim()) {
        const text = res.transcript.trim();
        setAnswerText((prev) => (prev ? `${prev.trimEnd()} ${text}` : text));
        setLiveTranscript(text);
        dictatedTextRef.current = dictatedTextRef.current
          ? `${dictatedTextRef.current.trimEnd()} ${text}`
          : text;
        const answer = answerTextRef.current ? `${answerTextRef.current.trimEnd()} ${text}` : text;
        const words = answer.trim().split(/\s+/).filter(Boolean).length;
        const ms = Date.now() - questionStartedRef.current;
        setLiveWpm(ms > 0 ? Math.round(words / (ms / 60000)) : 0);
        const { count } = countFillers(text);
        setLiveFillers(count);
        setDictError('');
      } else {
        setDictError('Transcription failed — check that the AI service is running.');
      }
    } catch {
      console.error('Dictation transcription error');
      setDictError('Could not transcribe audio — check that the AI service is running.');
    } finally {
      if (dictatingRef.current) setDictStatus('listening');
    }
  }, []);

  useEffect(() => {
    return () => {
      dictatingRef.current = false;
      stopContinuousDictation().catch(() => {});
    };
  }, []);

  useEffect(() => {
    setLiveTranscript('');
    setLiveWpm(0);
    setLiveFillers(0);
    if (!micOn) {
      setMicStream(null);
      setDictError('');
    }
  }, [micOn]);

  useEffect(() => {
    setLiveTranscript('');
    setLiveWpm(0);
    setLiveFillers(0);
    setDictError('');
  }, [currentIndex]);

  const captureEmotion = useCallback(async () => {
    if (captureBusyRef.current) return;
    const img = webcamRef.current?.getScreenshot();
    if (!img) return;
    captureBusyRef.current = true;
    try {
      const base64 = img.replace(/^data:image\/\w+;base64,/, '');
      const result = await analyzeEmotion(base64);
      setLiveEmotion(result);
      if (result.faceDetected && result.emotion && result.emotion !== 'unknown') {
        emotionCountsRef.current[result.emotion] =
          (emotionCountsRef.current[result.emotion] || 0) + 1;
        eyeTotalRef.current += 1;
        if (result.eyeContact === 'good') eyeGoodRef.current += 1;
      }
    } catch {
      setAiNotice(true);
    } finally {
      captureBusyRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (webcamError) return;
    const interval = window.setInterval(captureEmotion, CAPTURE_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [captureEmotion, webcamError]);

  const speakQuestion = useCallback(async (text: string) => {
    if (!text.trim()) return;
    const reqId = ++speakReqIdRef.current;
    handleTranscriptEntry({ speaker: 'interviewer', text });
    if (muted) return;
    setAvatarState('loading');
    try {
      const res = await speak(text);
      if (reqId !== speakReqIdRef.current) return;
      if (res.success && res.audio) {
        const byteString = atob(res.audio);
        const ab = new ArrayBuffer(byteString.length);
        const ia = new Uint8Array(ab);
        for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
        const blob = new Blob([ab], { type: res.audioFormat || 'audio/mpeg' });
        const url = URL.createObjectURL(blob);
        if (avatarBlobUrlRef.current) URL.revokeObjectURL(avatarBlobUrlRef.current);
        avatarBlobUrlRef.current = url;
        setAvatarAudioUrl(url);
        setAvatarVisemes(res.visemes || []);
        setAvatarAmplitude(res.amplitude || []);
        setAvatarState('speaking');
      } else {
        setAvatarState('idle');
      }
    } catch {
      setAvatarState('idle');
    }
  }, [muted, handleTranscriptEntry]);

  const handleAvatarSpeechEnd = useCallback(() => {
    setAvatarState('idle');
    setAvatarAudioUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      if (avatarBlobUrlRef.current) URL.revokeObjectURL(avatarBlobUrlRef.current);
    };
  }, []);

  const currentQuestion = useMemo(
    () => (questions.length > 0 ? questions[currentIndex] : null),
    [questions, currentIndex]
  );

  const isConversational = interview?.interviewMode === 'conversational';
  const totalQuestions = questions.length;
  const isLast = currentIndex === totalQuestions - 1;
  const conversationalHistory = useMemo(() => {
    return answersRef.current.map((a) => [
      { role: 'assistant', content: a.question || '' },
      { role: 'user', content: a.answer },
    ]).flat();
  }, [answersRef.current.length]);

  useEffect(() => {
    if (!isConversational && currentQuestion?.text) {
      setAvatarState('idle');
      setAvatarAudioUrl(null);
      speakQuestion(currentQuestion.text);
    }
  }, [currentIndex, isConversational, currentQuestion?.text, speakQuestion]);

  const convoLoop = useConversationLoop(
    currentQuestion?.text || '',
    conversationalHistory,
    currentQuestion?.category,
    followUpCountRef.current,
    (turn) => {
      answersRef.current.push({
        question: turn.question,
        answer: turn.answer,
        scores: { relevance: 0, communication: 0, technical: 0 },
        emotion: turn.emotion || 'unknown',
      });
    },
    () => {
      if (isLast) {
        submit(answersRef.current);
      } else {
        setCurrentIndex((i) => i + 1);
      }
    },
    handleTranscriptEntry
  );

  const isCoding = currentQuestion?.type === 'coding';

  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    if (convoLoop.phase === 'listening' || convoLoop.phase === 'transcribing') {
      const s = getActiveStream();
      if (s) {
        setMicStream(s);
      } else {
        const interval = window.setInterval(() => {
          const found = getActiveStream();
          if (found) {
            setMicStream(found);
            window.clearInterval(interval);
          }
        }, 50);
        return () => window.clearInterval(interval);
      }
    } else {
      setMicStream(null);
    }
  }, [convoLoop.phase]);

  // Auto-start conversation in conversational mode
  const conversationStartedRef = useRef(false);
  useEffect(() => {
    if (!isConversational) return;
    conversationStartedRef.current = false;
  }, [currentIndex, isConversational]);

  useEffect(() => {
    if (!isConversational || !currentQuestion || !voiceStarted || conversationStartedRef.current) return;
    conversationStartedRef.current = true;
    convoLoop.startConversation(currentQuestion.text);
  }, [isConversational, currentQuestion, voiceStarted]);

  const analyzeCurrent = async (): Promise<StoredAnswer | null> => {
    if (!currentQuestion) return null;
    const question = currentQuestion.text;

    if (isCoding) {
      const code = codeText.trim();
      if (!code) {
        setError('Please write some code before continuing.');
        return null;
      }
      let scores = { relevance: 0, communication: 0, technical: 0 };
      const res = await analyzeAnswer(question, code);
      if (res.success) {
        scores = {
          relevance: Math.round(res.relevance || 0),
          communication: Math.round(res.communication || 0),
          technical: Math.round(res.technical || 0),
        };
      } else {
        scores = localAnalyze(question, code);
        setAiNotice(true);
      }
      const emotion = liveEmotion?.faceDetected ? liveEmotion.emotion : 'unknown';
      return {
        question,
        answer: code,
        scores,
        emotion,
        code,
        codeLanguage,
        executionResult,
      };
    } else {
      const answer = answerText.trim();
      if (!answer) {
        setError('Please write an answer before continuing.');
        return null;
      }
      let scores = { relevance: 0, communication: 0, technical: 0 };
      try {
        const res = await analyzeAnswer(question, answer);
        if (res.success) {
          scores = {
            relevance: Math.round(res.relevance || 0),
            communication: Math.round(res.communication || 0),
            technical: Math.round(res.technical || 0),
          };
        } else {
          scores = localAnalyze(question, answer);
          setAiNotice(true);
        }
      } catch {
        scores = localAnalyze(question, answer);
        setAiNotice(true);
      }
      const emotion = liveEmotion?.faceDetected ? liveEmotion.emotion : 'unknown';
      return { question, answer, scores, emotion };
    }
  };

  const tryFollowUp = async (question: string, answer: string) => {
    if (followUpCountRef.current >= 1) return;
    try {
      setGeneratingFollowUp(true);
      const res = await generateFollowUp(question, answer, followUpCountRef.current);
      if (res.success && res.followUp) {
        const newQ: Question = {
          text: res.followUp.text,
          category: res.followUp.category,
          type: 'behavioral',
          isFollowUp: true,
        };
        setQuestions((prev) => {
          const updated = [...prev];
          updated.splice(currentIndex + 1, 0, newQ);
          return updated;
        });
        followUpCountRef.current += 1;
      }
    } catch {
      // follow-up failure is non-critical
    } finally {
      setGeneratingFollowUp(false);
    }
  };

  const next = async () => {
    if (!interview || analyzingRef.current) return;
    analyzingRef.current = true;
    setAnalyzing(true);
    setError('');
    try {
      const stored = await analyzeCurrent();
      if (!stored) {
        analyzingRef.current = false;
        setAnalyzing(false);
        return;
      }
      answersRef.current.push(stored);
      handleTranscriptEntry({ speaker: 'candidate', text: stored.code || stored.answer });

      if (!isCoding && stored.question) {
        await tryFollowUp(stored.question, stored.answer);
      }

      setAnswerText('');
      setCodeText('');
      setExecutionResult(null);
      setLiveEmotion(null);
      setLiveTranscript('');
      setLiveWpm(0);
      setLiveFillers(0);
      if (isLast) {
        await submit(answersRef.current);
      } else {
        setCurrentIndex((i) => i + 1);
      }
    } finally {
      analyzingRef.current = false;
      setAnalyzing(false);
    }
  };

  const skipQuestion = () => {
    if (!interview || analyzingRef.current) return;
    setError('');

    const q = currentQuestion?.text || '';
    answersRef.current.push({
      question: q,
      answer: '',
      scores: { relevance: 0, communication: 0, technical: 0 },
      emotion: 'unknown',
    });
    handleTranscriptEntry({ speaker: 'candidate', text: '[Skipped]' });

    setAnswerText('');
    setCodeText('');
    setExecutionResult(null);
    setLiveEmotion(null);
    setLiveTranscript('');
    setLiveWpm(0);
    setLiveFillers(0);

    if (isLast) {
      submit(answersRef.current);
    } else {
      setCurrentIndex((i) => i + 1);
    }
  };

  const submit = async (answers: StoredAnswer[]) => {
    if (!interview || finishing) return;
    setFinishing(true);
    try {
      const counts = emotionCountsRef.current;
      const dominant = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || 'unknown';
      const totalFrames = eyeTotalRef.current;
      const goodFrames = eyeGoodRef.current;

      const payload: CompleteInterviewPayload = {
        answers,
        duration: Math.floor((Date.now() - startedAtRef.current) / 1000),
        emotionSummary: { totalFrames, counts, dominant },
        eyeContactSummary: {
          totalFrames,
          goodFrames,
          goodRatio: totalFrames ? goodFrames / totalFrames : 0,
        },
        voiceMetrics: (() => {
          const dictated = dictatedTextRef.current.trim();
          if (!dictated) return null;
          const speakingMs = dictationStartedAtRef.current
            ? Date.now() - dictationStartedAtRef.current
            : 0;
          const { count, detected } = countFillers(dictated);
          return {
            transcript: dictated,
            wpm: speakingMs > 0
              ? Math.round(
                  dictated.split(/\s+/).filter(Boolean).length / (speakingMs / 60000)
                )
              : 0,
            fillerCount: count,
            detectedFillers: detected,
            speakingTimeMs: speakingMs,
          };
        })(),
        transcript: transcriptEntries,
      };

      await completeInterview(interview._id, payload);
      navigate(`/result/${interview._id}`);
    } catch (err) {
      setError(errorMessage(err));
      setFinishing(false);
    }
  };

  const skipWebcam = () => {
    setWebcamError(true);
    setAiNotice(true);
  };

  const toggleMic = async () => {
    if (micOn && dictatingRef.current) {
      dictatingRef.current = false;
      setMicOn(false);
      setMicStream(null);
      setDictStatus('stopping');
      try {
        const tail = await stopContinuousDictation();
        if (tail && tail.size >= 300) {
          dictationChainRef.current = dictationChainRef.current
            .then(() => transcribeDictatedBlob(tail))
            .catch(() => {});
          await dictationChainRef.current;
        }
      } catch {
        console.error('Failed to stop dictation');
      }
      setDictStatus('idle');
      return;
    }

    if (!voiceSupported) {
      setError('Microphone access is not supported in this browser. Use Chrome or Edge with HTTPS.');
      return;
    }

    setError('');
    setDictError('');
    if (!dictationStartedAtRef.current) dictationStartedAtRef.current = Date.now();
    dictatingRef.current = true;
    setMicOn(true);
    setDictStatus('listening');
    try {
      await startContinuousDictation((blob) => {
        dictationChainRef.current = dictationChainRef.current
          .then(() => transcribeDictatedBlob(blob))
          .catch(() => {});
      });
      const stream = getActiveStream();
      if (stream) setMicStream(stream);
    } catch {
      console.error('Failed to start dictation');
      dictatingRef.current = false;
      setMicOn(false);
      setMicStream(null);
      setDictStatus('idle');
      setError('Microphone access was denied. Allow access in your browser and try again.');
    }
  };

  useEffect(() => {
    if (currentQuestion?.type === 'coding' && currentQuestion.starterCode) {
      setCodeText(currentQuestion.starterCode[codeLanguage] || '');
      setExecutionResult(null);
    }
  }, [currentIndex, currentQuestion, codeLanguage]);

  if (loadError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-accent-rose">
        {loadError}
      </div>
    );
  }

  if (!interview || !currentQuestion) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner className="h-12 w-12" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-6xl flex-col space-y-2 overflow-hidden px-4 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-gray-500 dark:text-dark-muted/70">
            Question {currentIndex + 1} of {totalQuestions}
            {currentQuestion.isFollowUp && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                Follow-up
              </span>
            )}
          </p>
          <p className="text-xs font-semibold text-brand-600 dark:text-brand-400">
            {currentQuestion.category}
            {currentQuestion.skill ? ` • ${currentQuestion.skill}` : ''}
            {isCoding && currentQuestion.difficulty ? ` • ${currentQuestion.difficulty}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-light-surface px-2 py-0.5 font-medium text-gray-700 dark:bg-dark-surface dark:text-dark-muted">
            ⏱ {formatTimer(questionTime)}
          </span>
          <span className="rounded-full bg-light-surface px-2 py-0.5 font-medium text-gray-700 dark:bg-dark-surface dark:text-dark-muted">
            Elapsed {formatTimer(elapsed)}
          </span>
        </div>
      </div>

      {aiNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400">
          The AI service is not responding — scores estimated locally.
        </div>
      )}

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1fr_280px]">
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          {/* Conversational mode */}
          {isConversational ? (
            <div className="card p-3">
              {!voiceStarted && (
                <div className="mb-3 rounded-lg border border-brand-200 bg-brand-50 p-3 dark:border-brand-500/20 dark:bg-brand-500/10">
                  <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">Voice interview</p>
                  <p className="mt-1 text-xs text-brand-700/80 dark:text-brand-300/80">
                    The interviewer speaks out loud and listens to your answers. Click start, then allow
                    microphone access when your browser asks.
                  </p>
                  <button
                    onClick={() => setVoiceStarted(true)}
                    className="mt-2 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
                  >
                    ▶ Start voice interview
                  </button>
                </div>
              )}
              <div className="flex gap-3">
                <div className="w-20 flex-shrink-0 md:w-24">
                  <InterviewerAvatar
                    state={
                      convoLoop.phase === 'speaking' ? 'speaking'
                      : convoLoop.phase === 'listening' ? 'listening'
                      : convoLoop.phase === 'transcribing' || convoLoop.phase === 'processing' ? 'loading'
                      : 'idle'
                    }
                    emotion={convoLoop.emotion || 'neutral'}
                    externalMouthOpen={convoLoop.phase === 'speaking' ? convoLoop.mouthOpen : undefined}
                  />
                </div>
                <div className="flex flex-1 flex-col gap-2">
                  <h2 className="text-sm font-semibold text-gray-900 dark:text-dark-text">{currentQuestion.text}</h2>
                  <div className="w-full text-center">
                  {convoLoop.lastReaction && (
                    <p className="mb-2 text-sm italic text-gray-600 dark:text-dark-muted/80">
                      "{convoLoop.lastReaction}"
                    </p>
                  )}
                  {convoLoop.phase === 'speaking' && (
                    <p className="text-xs text-brand-600 dark:text-brand-400">Interviewer is speaking...</p>
                  )}
                  {convoLoop.phase === 'listening' && (
                    <div>
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 animate-pulse">
                        🎤 Listening — speak your answer{convoLoop.autoSubmit ? ' (auto-submits after a pause)' : ''}
                      </p>
                      {convoLoop.liveCaption && (
                        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
                          {convoLoop.liveCaption}
                          <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-emerald-500 align-middle" />
                        </p>
                      )}
                    </div>
                  )}
                  {convoLoop.phase === 'transcribing' && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">Transcribing your answer...</p>
                  )}
                  {convoLoop.phase === 'processing' && (
                    <p className="text-xs text-brand-600 dark:text-brand-400">Thinking...</p>
                  )}
                  {convoLoop.error && (
                    <p className="mt-2 text-xs text-red-500">{convoLoop.error}</p>
                  )}
                  {convoLoop.retryable && (
                    <button
                      onClick={() => convoLoop.retryRecording()}
                      className="mt-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400"
                    >
                      🔁 Retry your answer
                    </button>
                  )}
                </div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <button
                  onClick={() => convoLoop.toggleMute()}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    convoLoop.isMuted
                      ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400'
                      : 'border-light-border bg-light-surface text-gray-600 hover:bg-gray-100 dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted dark:hover:bg-dark-surface/80'
                  }`}
                >
                  {convoLoop.isMuted ? '🔇 Muted' : '🔊 Voice on'}
                </button>
                <button
                  onClick={() => convoLoop.setAutoSubmit(!convoLoop.autoSubmit)}
                  title="Automatically submit your answer after a pause in speech"
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    convoLoop.autoSubmit
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400'
                      : 'border-light-border bg-light-surface text-gray-500 hover:bg-gray-100 dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted dark:hover:bg-dark-surface/80'
                  }`}
                >
                  {convoLoop.autoSubmit ? '⚡ Auto-submit on' : 'Auto-submit off'}
                </button>
                {convoLoop.phase === 'listening' && (
                  <button
                    onClick={() => convoLoop.stopAndSubmit()}
                    className="rounded-lg border bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
                  >
                    Done speaking
                  </button>
                )}
                <button
                  onClick={() => {
                    convoLoop.stopLoop();
                    const qText = currentQuestion?.text || '';
                    const lastTurn = convoLoop.turns[convoLoop.turns.length - 1];
                    const answer = convoLoop.liveCaption?.trim() || lastTurn?.answer?.trim() || '';
                    answersRef.current.push({
                      question: qText,
                      answer: answer || '[Skipped]',
                      scores: answer
                        ? localAnalyze(qText, answer)
                        : { relevance: 0, communication: 0, technical: 0 },
                      emotion: 'unknown',
                    });
                    handleTranscriptEntry({
                      speaker: 'candidate',
                      text: answer || '[Skipped]',
                    });
                    if (isLast) submit(answersRef.current);
                    else setCurrentIndex((i) => i + 1);
                  }}
                  className="rounded-lg border bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
                >
                  Next question
                </button>
                <button
                  onClick={() => {
                    convoLoop.stopLoop();
                    const qText = currentQuestion?.text || '';
                    answersRef.current.push({
                      question: qText,
                      answer: '[Skipped]',
                      scores: { relevance: 0, communication: 0, technical: 0 },
                      emotion: 'unknown',
                    });
                    handleTranscriptEntry({ speaker: 'candidate', text: '[Skipped]' });
                    if (isLast) submit(answersRef.current);
                    else setCurrentIndex((i) => i + 1);
                  }}
                  className="rounded-lg border border-light-border bg-light-surface px-4 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-100 dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted dark:hover:bg-dark-surface/80"
                >
                  Skip
                </button>
              </div>
              {/* Conversational turns history */}
              {convoLoop.turns.length > 0 && (
                <div className="mt-3 max-h-40 space-y-2 overflow-y-auto border-t border-light-border pt-3 dark:border-dark-border">
                  {convoLoop.turns.map((turn, i) => (
                    <div key={i} className="text-xs">
                      <p className="font-medium text-gray-700 dark:text-dark-text">Q: {turn.question}</p>
                      <p className="mt-0.5 text-gray-500 dark:text-dark-muted/70">A: {turn.answer}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Standard mode - question */}
              <div className="card flex gap-3 p-3">
                <div className="w-20 flex-shrink-0 md:w-24">
                  <InterviewerAvatar
                    state={avatarState}
                    audioUrl={avatarAudioUrl}
                    visemes={avatarVisemes}
                    amplitude={avatarAmplitude}
                    onSpeechEnd={handleAvatarSpeechEnd}
                    muted={muted}
                    emotion={avatarEmotion}
                  />
                </div>
                <div className="flex flex-1 flex-col justify-center gap-2">
                  <h2 className="text-sm font-semibold text-gray-900 dark:text-dark-text">{currentQuestion.text}</h2>
                  <button
                    onClick={() => setMuted((m) => !m)}
                    className={`self-start rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                      muted
                        ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400'
                        : 'border-light-border bg-light-surface text-gray-600 hover:bg-gray-100 dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted dark:hover:bg-dark-surface/80'
                    }`}
                  >
                    {muted ? '🔇 Muted' : '🔊 Voice on'}
                  </button>
                </div>
              </div>

              <div className="card flex min-h-0 flex-1 flex-col p-4">
                {isCoding ? (
                  <CodeEditor
                    language={codeLanguage}
                    starterCode={currentQuestion.starterCode}
                    testCases={currentQuestion.testCases}
                    questionId={currentQuestion.questionId}
                    onCodeChange={(code, lang) => {
                      setCodeText(code);
                      setCodeLanguage(lang);
                    }}
                    onExecutionResult={setExecutionResult}
                    executionResult={executionResult}
                  />
                ) : (
                  <>
                    <div className="mb-2 flex items-center justify-between">
                      <label
                        htmlFor="answer"
                        className="block text-sm font-medium text-gray-700 dark:text-dark-muted"
                      >
                        Your answer
                      </label>
                      <button
                        onClick={toggleMic}
                        disabled={!voiceSupported}
                        title={
                          voiceSupported
                            ? undefined
                            : 'Microphone access is not available in this browser. Use Chrome or Edge with HTTPS.'
                        }
                        className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-150 ${
                          !voiceSupported
                            ? 'cursor-not-allowed border border-light-border bg-light-surface text-gray-400 dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted/60'
                            : micOn
                            ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-500/15 dark:text-accent-rose'
                            : 'bg-brand-100 text-brand-700 hover:bg-brand-200 dark:bg-brand-500/15 dark:text-brand-400'
                        }`}
                      >
                        {micOn && (
                          <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                          </span>
                        )}
                        {!voiceSupported ? 'Mic unavailable' : micOn ? 'Stop dictation' : '🎤 Dictate with mic'}
                      </button>
                    </div>
                    <textarea
                      id="answer"
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      rows={5}
                      className="input min-h-[80px] flex-1"
                      placeholder={
                        micOn
                          ? dictStatus === 'transcribing'
                            ? 'Transcribing your voice...'
                            : 'Listening... speak your answer and it will appear here'
                          : 'Type your answer here... (You can answer in a STAR format: Situation, Task, Action, Result)'
                      }
                    />
                    {micOn && (
                      <p className="mt-1 text-right text-xs text-emerald-600 dark:text-emerald-400">
                        {dictStatus === 'transcribing'
                          ? 'Transcribing your voice...'
                          : liveTranscript
                          ? `"${liveTranscript}"`
                          : 'Listening... start speaking'}
                      </p>
                    )}
                    {dictError && (
                      <p className="mt-1 text-right text-xs text-red-500 dark:text-accent-rose">{dictError}</p>
                    )}
                    <p className="mt-1 text-right text-xs text-gray-400 dark:text-dark-muted/60">
                      {answerText.trim().length} characters
                    </p>
                  </>
                )}

                {error && (
                  <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-accent-rose">{error}</p>
                )}

                <div className="flex items-center gap-3">
                  <button
                    onClick={next}
                    disabled={analyzing || finishing || generatingFollowUp}
                    className="btn-primary"
                  >
                    {(analyzing || generatingFollowUp) && <Spinner className="h-4 w-4 border-brand-200 border-t-white" />}
                    {generatingFollowUp
                      ? 'Generating follow-up...'
                      : analyzing
                      ? 'Analyzing...'
                      : isLast
                      ? 'Finish interview'
                      : 'Save & next question'}
                  </button>
                  <button
                    onClick={skipQuestion}
                    disabled={analyzing || finishing || generatingFollowUp}
                    className="rounded-lg border border-light-border bg-light-surface px-4 py-2 text-sm font-semibold text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted dark:hover:bg-dark-surface/80 dark:hover:text-dark-text"
                  >
                    Skip
                  </button>
                </div>
              </div>
            </>
          )}
          <ConversationTranscript
            entries={transcriptEntries}
            startedAt={startedAtRef.current}
          />
        </div>

        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          <div className="overflow-hidden rounded-xl border border-light-border bg-black dark:border-dark-border">
            {webcamError ? (
              <div className="flex aspect-[4/3] items-center justify-center bg-dark-bg p-6 text-center text-sm text-dark-muted/70">
                Camera unavailable. Emotion tracking is disabled but you can still answer
                questions.
              </div>
            ) : (
              <Webcam
                ref={webcamRef}
                audio={false}
                mirrored={VIDEO_MIRRORED}
                screenshotFormat="image/jpeg"
                screenshotQuality={0.7}
                videoConstraints={{ facingMode: 'user' }}
                className="aspect-video w-full object-cover"
                onUserMediaError={() => setWebcamError(true)}
              />
            )}
          </div>

          {!webcamError && (
            <button
              onClick={skipWebcam}
              className="btn-secondary w-full"
            >
              Disable camera
            </button>
          )}

          {voiceSupported && (
            <div className="card p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-700 dark:text-dark-muted">Voice mode</p>
                <button
                  onClick={toggleMic}
                  className={`relative flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-150 ${
                    micOn
                      ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-500/15 dark:text-accent-rose'
                      : 'bg-brand-100 text-brand-700 hover:bg-brand-200 dark:bg-brand-500/15 dark:text-brand-400'
                  }`}
                >
                  {micOn && (
                    <span className="absolute -left-1 -top-1 flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                    </span>
                  )}
                  {micOn ? 'Mic on' : 'Turn on mic'}
                </button>
              </div>
              {(micOn || (isConversational && (convoLoop.phase === 'listening' || convoLoop.phase === 'transcribing'))) && (
                <div className="mt-2 flex items-center gap-2">
                  <AudioMeter stream={micStream} />
                  <span className="text-[10px] text-gray-400 dark:text-dark-muted/50">
                    {micStream ? 'Level' : 'Starting...'}
                  </span>
                </div>
              )}
              {micOn && (
                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-dark-muted/70">WPM</span>
                    <span className="font-medium text-gray-900 dark:text-dark-text">{liveWpm}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-dark-muted/70">Fillers</span>
                    <span className={`font-medium ${liveFillers > 5 ? 'text-amber-600 dark:text-amber-400' : 'text-gray-900 dark:text-dark-text'}`}>
                      {liveFillers}
                    </span>
                  </div>
                  {liveTranscript && (
                    <div className="mt-2 max-h-28 overflow-y-auto rounded-lg bg-light-surface p-2 text-xs leading-relaxed text-gray-600 dark:bg-dark-bg dark:text-dark-muted">
                      {liveTranscript}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!voiceSupported && (
            <div className="card p-4">
              <p className="text-sm font-semibold text-gray-700 dark:text-dark-muted">Voice mode</p>
              <p className="mt-1 text-xs text-gray-400 dark:text-dark-muted/60">
                Microphone access is not available in this browser. Use Chrome or Edge with HTTPS for voice
                support.
              </p>
            </div>
          )}

          <div className="card p-3">
            <p className="text-xs font-semibold text-gray-700 dark:text-dark-muted">Live feedback</p>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-gray-500 dark:text-dark-muted/70">Emotion</span>
                <span className="font-medium capitalize text-gray-900 dark:text-dark-text">
                  {liveEmotion?.faceDetected ? liveEmotion.emotion : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500 dark:text-dark-muted/70">Eye contact</span>
                <span
                  className={`font-medium ${
                    liveEmotion?.eyeContact === 'good' ? 'text-green-600 dark:text-emerald-400' : 'text-gray-900 dark:text-dark-text'
                  }`}
                >
                  {liveEmotion?.faceDetected ? liveEmotion.eyeContact : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500 dark:text-dark-muted/70">Confidence</span>
                <span className="font-medium text-gray-900 dark:text-dark-text">
                  {liveEmotion?.faceDetected && liveEmotion.confidence
                    ? `${Math.round(liveEmotion.confidence)}%`
                    : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="card p-3">
            <p className="text-xs font-semibold text-gray-700 dark:text-dark-muted">Tips</p>
            <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-[11px] text-gray-500 dark:text-dark-muted/70">
              <li>Look directly at the camera.</li>
              {isCoding ? (
                <>
                  <li>Write clean, readable code.</li>
                  <li>Test before submitting.</li>
                </>
              ) : (
                <li>Give structured answers (STAR).</li>
              )}
              <li>You have {formatTimer(questionTime)} for this question.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
