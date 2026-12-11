import { useState, useRef, useCallback, useEffect } from 'react';
import { speakWithEmotion, converseStream, transcribeAudio } from '../api/ai';
import { startRecording, stopRecording } from '../utils/audioRecorder';
import { SpeechAnalyzer } from '../utils/speechAnalyzer';
import type { ConversationalTurn, TranscriptEntry } from '../types';

// How long (ms) of continuous silence during the listening phase before the
// answer is auto-submitted. Live caption updates reset this timer.
const SILENCE_TIMEOUT_MS = 2600;

/**
 * Browser-native speech synthesis fallback.
 *
 * Used when the server TTS (edge-tts) is unavailable, returns no audio, or the
 * browser blocks playback via its autoplay policy. Drives the avatar's mouth
 * with a synthetic animation so the interviewer still visibly talks.
 */
function speakWithBrowser(
  text: string,
  emotion: string,
  onMouth: (value: number) => void
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    const rateByEmotion: Record<string, number> = {
      neutral: 1, encouraging: 0.98, impressed: 0.95,
      thoughtful: 0.9, concerned: 0.95, happy: 1.05,
    };
    const pitchByEmotion: Record<string, number> = {
      neutral: 1, encouraging: 1.03, impressed: 1.06,
      thoughtful: 0.97, concerned: 0.95, happy: 1.08,
    };
    utterance.rate = rateByEmotion[emotion] ?? 1;
    utterance.pitch = pitchByEmotion[emotion] ?? 1;

    const voices = synth.getVoices();
    const preferred =
      voices.find(
        (v) =>
          v.lang.toLowerCase().startsWith('en') &&
          /female|ava|jenny|zira|samantha|aria/i.test(v.name)
      ) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
      voices[0];
    if (preferred) utterance.voice = preferred;

    let finished = false;
    let frame = 0;
    let speaking = false;
    const start = Date.now();

    const tick = () => {
      if (!speaking) return;
      const t = (Date.now() - start) / 1000;
      const value = 0.28 + Math.abs(Math.sin(t * 11)) * 0.45 + Math.random() * 0.08;
      onMouth(Math.min(1, value));
      frame = requestAnimationFrame(tick);
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      speaking = false;
      if (frame) cancelAnimationFrame(frame);
      onMouth(0);
      resolve();
    };

    utterance.onend = finish;
    utterance.onerror = finish;

    // Safety net: never hang the conversation if the speech engine stalls.
    const maxMs = Math.min(60000, 3000 + text.length * 70);
    window.setTimeout(finish, maxMs);

    try {
      synth.cancel();
      synth.speak(utterance);
      speaking = true;
      frame = requestAnimationFrame(tick);
    } catch {
      finish();
    }
  });
}

export type ConversationPhase = 'idle' | 'speaking' | 'listening' | 'transcribing' | 'processing';

export interface ConversationLoopState {
  phase: ConversationPhase;
  emotion: string;
  currentText: string;
  lastReaction: string;
  turns: ConversationalTurn[];
  error: string | null;
  isMuted: boolean;
  mouthOpen: number;
  retryable: boolean;
  liveCaption: string;
  autoSubmit: boolean;
}

export interface UseConversationLoopReturn extends ConversationLoopState {
  startConversation: (openingText: string) => Promise<void>;
  submitAnswer: (answer: string) => Promise<void>;
  stopAndSubmit: () => Promise<void>;
  retryRecording: () => Promise<void>;
  toggleMute: () => void;
  stopLoop: () => void;
  setPhase: (p: ConversationPhase) => void;
  setAutoSubmit: (enabled: boolean) => void;
}

export function useConversationLoop(
  question: string,
  history: Array<{ role: string; content: string }>,
  topic?: string,
  followUpCount?: number,
  onResult?: (turn: ConversationalTurn) => void,
  onDone?: () => void,
  onEntry?: (entry: Omit<TranscriptEntry, 'timestamp'>) => void
): UseConversationLoopReturn {
  const [state, setState] = useState<ConversationLoopState>({
    phase: 'idle',
    emotion: 'neutral',
    currentText: '',
    lastReaction: '',
    turns: [],
    error: null,
    isMuted: false,
    mouthOpen: 0,
    retryable: false,
    liveCaption: '',
    autoSubmit: true,
  });

  const stoppedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const recordedBlobRef = useRef<Blob | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const submittingRef = useRef(false);
  const submitStartedAtRef = useRef(0);
  const epochRef = useRef(0);
  const onEntryRef = useRef(onEntry);
  onEntryRef.current = onEntry;
  const analyzerRef = useRef<SpeechAnalyzer | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const listeningForAutoRef = useRef(false);
  const autoSubmitRef = useRef(true);
  const submitFnRef = useRef<() => void>(() => {});

  const update = useCallback((patch: Partial<ConversationLoopState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  // Keep the auto-submit ref in sync with its state flag
  autoSubmitRef.current = state.autoSubmit;

  // Create the Web Speech analyzer once for real-time captions + silence detection
  useEffect(() => {
    const analyzer = new SpeechAnalyzer();
    analyzer.onTranscript((text) => {
      const trimmed = text.trim();
      update({ liveCaption: trimmed });
      listeningForAutoRef.current = stateRef.current.phase === 'listening' && autoSubmitRef.current;
      if (!listeningForAutoRef.current) return;
      if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = window.setTimeout(() => {
        if (stateRef.current.phase === 'listening' && autoSubmitRef.current) {
          submitFnRef.current();
        }
      }, SILENCE_TIMEOUT_MS);
    });
    analyzerRef.current = analyzer;
    return () => {
      try {
        analyzer.stop();
      } catch {
        /* noop */
      }
      analyzerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Play audio with amplitude-based lip-sync, falling back to the browser's
  // built-in speech synthesis when server TTS or playback is unavailable.
  const speakWithLipSync = useCallback(
    async (text: string, emotion: string) => {
      const epoch = epochRef.current;
      update({ phase: 'speaking', emotion, currentText: text });

      const result = await speakWithEmotion(text, emotion).catch(() => null);
      if (epoch !== epochRef.current || stoppedRef.current) return;

      // No server audio -> speak with the browser so the interviewer still talks.
      if (!result || result.fallback || !result.audio) {
        await speakWithBrowser(text, emotion, (value) => update({ mouthOpen: value }));
        if (epoch === epochRef.current) update({ mouthOpen: 0 });
        return;
      }

      const audioData = result.audio;
      const amplitudeData = result.amplitude || [];

      // Decode audio
      const byteString = atob(audioData);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([ab], { type: result.audioFormat || 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      if (activeAudioRef.current) {
        try {
          activeAudioRef.current.pause();
        } catch {
          /* noop */
        }
      }
      const audio = new Audio(url);
      activeAudioRef.current = audio;

      // Amplitude-based lip-sync
      let animFrame = 0;
      const startTime = Date.now();

      const animateMouth = () => {
        if (stoppedRef.current || audio.paused) {
          update({ mouthOpen: 0 });
          return;
        }
        const elapsed = Date.now() - startTime;
        if (amplitudeData.length > 0) {
          // Find the amplitude at current time
          let amp = 0;
          for (let i = 0; i < amplitudeData.length; i++) {
            if (amplitudeData[i].time <= elapsed) {
              amp = amplitudeData[i].amplitude;
            } else {
              break;
            }
          }
          // Smooth the amplitude for natural movement
          const smoothed = amp * 0.7 + (stateRef.current.mouthOpen || 0) * 0.3;
          update({ mouthOpen: Math.min(1, smoothed) });
        } else {
          // Fallback: random subtle movement
          update({ mouthOpen: 0.15 + Math.sin(elapsed * 0.01) * 0.1 });
        }
        animFrame = requestAnimationFrame(animateMouth);
      };

      let played = false;
      try {
        await audio.play();
        played = true;
        animFrame = requestAnimationFrame(animateMouth);
      } catch {
        played = false;
      }

      if (!played) {
        // Autoplay blocked (no user gesture yet) -> browser voice fallback.
        URL.revokeObjectURL(url);
        if (activeAudioRef.current === audio) activeAudioRef.current = null;
        await speakWithBrowser(text, emotion, (value) => update({ mouthOpen: value }));
        if (epoch === epochRef.current) update({ mouthOpen: 0 });
        return;
      }

      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          if (activeAudioRef.current === audio) activeAudioRef.current = null;
          cancelAnimationFrame(animFrame);
          update({ mouthOpen: 0 });
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.onended = finish;
        audio.onerror = finish;
        audio.onpause = finish;
      });
    },
    [update]
  );

  // Real-time captions via Web Speech API (silence auto-submit handled in the
  // persistent transcript callback registered in the init effect).
  const startLiveCaption = useCallback(() => {
    try {
      analyzerRef.current?.start();
    } catch {
      /* already started */
    }
  }, []);

  const stopLiveCaption = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    try {
      analyzerRef.current?.stop();
    } catch {
      /* not started */
    }
  }, []);

  const startListening = useCallback(async () => {
    update({ phase: 'listening', currentText: '', liveCaption: '' });
    recordedBlobRef.current = null;
    try {
      await startRecording((blob) => {
        recordedBlobRef.current = blob;
      });
      startLiveCaption();
    } catch {
      update({ error: 'Microphone access denied', phase: 'idle' });
    }
  }, [update, startLiveCaption]);

  const submitAnswer = useCallback(
    async (answer: string) => {
      if (!answer.trim()) return;

      const turn: ConversationalTurn = {
        question,
        answer,
        timestamp: Date.now(),
      };

      update({ phase: 'processing', currentText: '' });

      const epoch = epochRef.current;

      try {
        let spoken = '';
        let emotion = 'neutral';
        let done = false;
        let nextQuestion = '';

        // Stream sentences from Groq
        const stream = converseStream({
          question,
          answer,
          history,
          topic,
          followUpCount,
        });

        for await (const event of stream) {
          if (stoppedRef.current || epoch !== epochRef.current) break;

          if (event.type === 'sentence' && event.text) {
            spoken += event.text.trim() + ' ';
          } else if (event.type === 'done') {
            emotion = event.emotion || 'neutral';
            done = event.done || false;
            nextQuestion = event.nextQuestion || '';
          }
        }

        if (epoch !== epochRef.current || stoppedRef.current) return;

        spoken = spoken.trim();
        turn.reaction = spoken;
        turn.emotion = emotion;

        update({
          emotion,
          lastReaction: spoken,
          turns: [...stateRef.current.turns, turn],
        });

        onResult?.(turn);
        if (spoken) {
          onEntryRef.current?.({ speaker: 'interviewer', text: spoken });
        }

        if (done) {
          const closing = spoken || 'Thank you for your time. The interview is complete.';
          await speakWithLipSync(closing, emotion);
          if (epoch !== epochRef.current || stoppedRef.current) return;
          onDone?.();
          return;
        }

        // Speak the reaction and the next question as a single continuous voice
        if (nextQuestion) {
          onEntryRef.current?.({ speaker: 'interviewer', text: nextQuestion });
        }
        const combined = [spoken, nextQuestion].filter(Boolean).join(' ');
        if (combined) {
          await speakWithLipSync(combined, 'neutral');
        }

        if (epoch === epochRef.current && !stoppedRef.current) {
          await startListening();
        }
      } catch {
        if (epoch === epochRef.current && !stoppedRef.current) {
          update({ error: 'Failed to get response', phase: 'idle' });
        }
      }
    },
    [question, history, topic, followUpCount, update, speakWithLipSync, startListening, onResult, onDone]
  );

  const startConversation = useCallback(
    async (openingText: string) => {
      epochRef.current += 1;
      stoppedRef.current = false;
      update({ phase: 'speaking', emotion: 'neutral', currentText: openingText, error: null, turns: [] });
      onEntryRef.current?.({ speaker: 'interviewer', text: openingText });
      await speakWithLipSync(openingText, 'neutral');
      if (!stoppedRef.current) {
        await startListening();
      }
    },
    [speakWithLipSync, startListening, update]
  );

  const toggleMute = useCallback(() => {
    setState((prev) => ({ ...prev, isMuted: !prev.isMuted }));
  }, []);

  const stopAndSubmit = useCallback(async () => {
    if (submittingRef.current) {
      // Break a stale lock left over from a hung submit (e.g. skipped mid-speech)
      if (Date.now() - submitStartedAtRef.current > 30000) {
        submittingRef.current = false;
      } else {
        return;
      }
    }
    submittingRef.current = true;
    submitStartedAtRef.current = Date.now();
    stopLiveCaption();
    update({ liveCaption: '' });
    try {
      stopRecording();

      // Wait for the MediaRecorder onstop handler to deliver the final blob
      const capturedBlob = await new Promise<Blob | null>((resolve) => {
        const start = Date.now();
        const tick = () => {
          if (recordedBlobRef.current) {
            resolve(recordedBlobRef.current);
            return;
          }
          if (Date.now() - start > 3000) {
            resolve(null);
            return;
          }
          setTimeout(tick, 50);
        };
        tick();
      });

      if (!capturedBlob) {
        console.error('[STAGE 1] No audio blob captured after stop');
        // Offer a retry instead of silently dropping the turn
        update({ error: 'No audio captured', phase: 'idle', retryable: true });
        return;
      }
      console.log(`[STAGE 1->2] Captured blob: ${capturedBlob.size} B type=${capturedBlob.type}`);

      update({ phase: 'transcribing' });
      let text = '';
      let failed = false;
      try {
        console.log('[STAGE 3] Sending to Whisper...');
        const res = await transcribeAudio(capturedBlob);
        console.log('[STAGE 3] Whisper result:', res);
        if (res.success && res.transcript) {
          text = res.transcript;
          console.log(`[STAGE 4] Transcribed text: "${text}"`);
        } else {
          failed = true;
          console.error('Transcription failed:', res.error || 'no transcript');
          update({ error: res.error || 'Transcription failed', phase: 'idle' });
        }
      } catch (err) {
        failed = true;
        console.error('Transcription request error:', err);
        update({ error: 'Could not transcribe audio', phase: 'idle' });
      }

      if (failed || !text.trim()) {
        // Offer a retry instead of silently dropping the turn
        console.warn('[STAGE 4] No transcript produced — offering retry');
        update({ error: 'Could not transcribe your answer', phase: 'idle', retryable: true });
        return;
      }

      // Optimistically log the candidate answer immediately so the UI feels responsive
      console.log('[STAGE 4] Emitting candidate transcript entry + submitting answer');
      onEntryRef.current?.({ speaker: 'candidate', text, failed: false });

      await submitAnswer(text.trim());
    } finally {
      submittingRef.current = false;
    }
  }, [update, submitAnswer, stopLiveCaption]);

  const retryRecording = useCallback(async () => {
    update({ error: null, phase: 'listening', retryable: false, liveCaption: '' });
    recordedBlobRef.current = null;
    try {
      await startRecording((blob) => {
        recordedBlobRef.current = blob;
      });
      startLiveCaption();
    } catch {
      update({ error: 'Microphone access denied', phase: 'idle', retryable: true });
    }
  }, [update, startLiveCaption]);

  const stopLoop = useCallback(() => {
    stoppedRef.current = true;
    epochRef.current += 1;
    stopRecording();
    stopLiveCaption();
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    update({ phase: 'idle', mouthOpen: 0, liveCaption: '' });
  }, [update, stopLiveCaption]);

  // Bind the silence auto-submit trigger to the real submit function
  submitFnRef.current = stopAndSubmit;

  return {
    ...state,
    startConversation,
    submitAnswer,
    stopAndSubmit,
    retryRecording,
    toggleMute,
    stopLoop,
    setPhase: (p: ConversationPhase) => update({ phase: p }),
    setAutoSubmit: (enabled: boolean) => {
      autoSubmitRef.current = enabled;
      setState((prev) => ({ ...prev, autoSubmit: enabled }));
    },
  };
}
