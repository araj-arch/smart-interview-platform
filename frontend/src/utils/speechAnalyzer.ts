export interface VoiceMetrics {
  transcript: string;
  wpm: number;
  fillerCount: number;
  detectedFillers: string[];
  speakingTimeMs: number;
}

const FILLER_WORDS = [
  'um', 'uh', 'erm', 'ah',
  'like', 'you know', 'basically', 'actually',
  'right', 'so', 'i mean', 'kind of', 'kinda',
  'sort of', 'sorta', 'literally', 'honestly',
  'anyway', 'well', 'stuff', 'things',
];

const FILLER_REGEX = new RegExp(
  `\\b(${FILLER_WORDS.map((w) => w.replace(/\s+/g, '\\s+')).join('|')})\\b`,
  'gi'
);

export function countFillers(text: string): { count: number; detected: string[] } {
  const matches = text.match(FILLER_REGEX) || [];
  const detected = [...new Set(matches.map((m) => m.toLowerCase()))];
  return { count: matches.length, detected };
}

export function calcWpm(wordCount: number, elapsedMs: number): number {
  if (elapsedMs <= 0) return 0;
  const minutes = elapsedMs / 60000;
  return Math.round(wordCount / minutes);
}

export class SpeechAnalyzer {
  private recognition: SpeechRecognition | null = null;
  private transcript = '';
  private startTime = 0;
  private active = false;
  private listeners: Array<(transcript: string) => void> = [];
  private errorListeners: Array<(error: string) => void> = [];
  private supported = false;

  constructor() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      this.recognition = new SR();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = 'en-US';
      this.supported = true;

      this.recognition.onresult = (event: SpeechRecognitionEvent) => {
        let final = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += t;
          } else {
            interim += t;
          }
        }
        if (final) this.transcript += final;
        this.notify(this.transcript + (interim ? ' ' + interim : ''));
      };

      this.recognition.onend = () => {
        // Browsers stop recognition on silence/time limits. Restart while the
        // user intentionally keeps the mic on (preserving what was already
        // transcribed) so nothing they say is missed.
        if (this.active && this.recognition) {
          this.start(false);
        }
      };

      this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        const fatal = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'];
        if (fatal.includes(event.error)) {
          this.active = false;
          for (const fn of this.errorListeners) fn(event.error);
        }
      };
    }
  }

  get isSupported() {
    return this.supported;
  }

  get isActive() {
    return this.active;
  }

  start(resetTranscript = true) {
    if (!this.recognition) return;
    if (resetTranscript) {
      this.transcript = '';
      this.startTime = Date.now();
    }
    this.active = true;
    try {
      this.recognition.start();
    } catch {
      // already started / still stopping
    }
  }

  stop(): VoiceMetrics {
    this.active = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // already stopped
      }
    }
    const elapsed = Date.now() - this.startTime;
    const words = this.transcript.trim().split(/\s+/).filter(Boolean);
    const wpm = calcWpm(words.length, elapsed);
    const { count, detected } = countFillers(this.transcript);
    const result = {
      transcript: this.transcript.trim(),
      wpm,
      fillerCount: count,
      detectedFillers: detected,
      speakingTimeMs: elapsed,
    };
    this.transcript = '';
    this.startTime = Date.now();
    return result;
  }

  onTranscript(fn: (text: string) => void) {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  onError(fn: (error: string) => void) {
    this.errorListeners.push(fn);
    return () => {
      this.errorListeners = this.errorListeners.filter((l) => l !== fn);
    };
  }

  private notify(text: string) {
    for (const fn of this.listeners) fn(text);
  }
}
