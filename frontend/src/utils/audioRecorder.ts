let mediaRecorder: MediaRecorder | null = null;
let audioChunks: Blob[] = [];
let activeStream: MediaStream | null = null;

export function isAudioRecordingSupported(): boolean {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

export async function startRecording(onData: (blob: Blob) => void): Promise<void> {
  if (!isAudioRecordingSupported()) {
    throw new Error('Audio recording is not supported in this browser');
  }

  console.log('[audioRecorder] Requesting microphone...');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      sampleRate: 16000,
    },
  });

  activeStream = stream;
  audioChunks = [];
  console.log('[audioRecorder] Microphone granted, tracks:', stream.getAudioTracks().length);

  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : 'audio/mp4';

  mediaRecorder = new MediaRecorder(stream, { mimeType });
  console.log('[audioRecorder] MediaRecorder mimeType:', mediaRecorder.mimeType || mimeType);

  mediaRecorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      audioChunks.push(event.data);
      const total = audioChunks.reduce((s, c) => s + c.size, 0);
      console.log(`[audioRecorder] chunk ${event.data.size} B, total so far ${(total / 1024).toFixed(1)} KB`);
    }
  };

  mediaRecorder.onstop = () => {
    const blob = new Blob(audioChunks, { type: mimeType });
    const total = blob.size;
    console.log(`[audioRecorder] Recording STOPPED -> final blob ${total} B (${(total / 1024).toFixed(1)} KB, type=${blob.type}), ${audioChunks.length} chunks`);
    audioChunks = [];
    onData(blob);
    stream.getTracks().forEach((track) => track.stop());
    activeStream = null;
    mediaRecorder = null;
  };

  mediaRecorder.start(250);
  console.log(`[audioRecorder] Recording STARTED (state=${mediaRecorder.state})`);
}

export function stopRecording(): void {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

export function cancelRecording(): void {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.onstop = null;
    mediaRecorder.stop();
  }
  audioChunks = [];
  if (activeStream) {
    activeStream.getTracks().forEach((track) => track.stop());
    activeStream = null;
  }
  mediaRecorder = null;
}

export function getActiveStream(): MediaStream | null {
  return activeStream;
}

// --- Continuous dictation (standard-mode mic to answer box) ---
//
// Keeps one microphone stream alive and hands the caller complete,
// independently-decodable audio segments. Each segment is transcribed (e.g.
// via the backend Whisper service) and appended to the answer while recording
// continues, so everything the user says ends up in the answer block.

export const DICTATION_SEGMENT_MS = 4000;

let dictRotationOn = false;
let dictRecorder: MediaRecorder | null = null;
let dictChunks: Blob[] = [];
let dictSegmentMs = DICTATION_SEGMENT_MS;
let dictOnSegment: ((blob: Blob) => void) | null = null;
let dictTimer: number | null = null;

function pickMimeType(): string {
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return 'audio/webm;codecs=opus';
  if (MediaRecorder.isTypeSupported('audio/webm')) return 'audio/webm';
  return 'audio/mp4';
}

function armDictRecorder() {
  if (!dictRotationOn || !activeStream) return;
  dictChunks = [];
  const mimeType = pickMimeType();
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(activeStream, { mimeType });
  } catch {
    return;
  }
  dictRecorder = rec;
  rec.ondataavailable = (event) => {
    if (event.data.size > 0) dictChunks.push(event.data);
  };
  rec.onstop = () => {
    const blob = new Blob(dictChunks, { type: mimeType });
    dictChunks = [];
    if (dictRotationOn) {
      dictOnSegment?.(blob);
      armDictRecorder();
    }
  };
  try {
    rec.start(250);
  } catch {
    dictRecorder = null;
    window.setTimeout(() => {
      if (dictRotationOn && !dictRecorder) armDictRecorder();
    }, 300);
    return;
  }
  dictTimer = window.setTimeout(() => {
    if (dictRotationOn && dictRecorder && dictRecorder.state !== 'inactive') {
      dictRecorder.stop();
    }
  }, dictSegmentMs);
}

export async function startContinuousDictation(
  onSegment: (blob: Blob) => void,
  segmentMs: number = DICTATION_SEGMENT_MS
): Promise<void> {
  if (!isAudioRecordingSupported()) {
    throw new Error('Audio recording is not supported in this browser');
  }
  if (dictRotationOn) {
    await stopContinuousDictation();
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 16000 },
  });
  activeStream = stream;
  dictRotationOn = true;
  dictOnSegment = onSegment;
  dictSegmentMs = segmentMs;
  armDictRecorder();
}

export function stopContinuousDictation(): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (dictTimer) {
      window.clearTimeout(dictTimer);
      dictTimer = null;
    }
    dictRotationOn = false;
    const rec = dictRecorder;
    const cleanup = () => {
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
        activeStream = null;
      }
      dictRecorder = null;
      dictOnSegment = null;
    };
    if (!rec || rec.state === 'inactive') {
      cleanup();
      resolve(null);
      return;
    }
    rec.onstop = () => {
      const blob = new Blob(dictChunks, { type: rec.mimeType || pickMimeType() });
      dictChunks = [];
      cleanup();
      resolve(blob.size > 0 ? blob : null);
    };
    rec.stop();
  });
}
