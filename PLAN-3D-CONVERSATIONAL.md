# Plan: 3D Conversational Interview Mode

## Executive Summary

This plan adds a **Conversational Mode** to the Smart Interview Platform where a 3D avatar interviewer conducts a natural dialogue: the avatar speaks a question, the candidate answers by voice, the system transcribes the speech, an LLM evaluates the answer and decides the next question (including follow-ups), and the cycle repeats. A primitive Three.js 3D avatar replaces the current SVG/Rive avatar in this mode, using morph targets for lip-sync and expression.

**Key architectural decisions:**
- **STT:** faster-whisper running locally (model: `base`), no API keys
- **LLM:** Ollama/Mistral at `127.0.0.1:11434` (existing)
- **TTS:** edge-tts (existing, extended with emotion parameter)
- **3D Avatar:** Primitive Three.js geometry (sphere head + capsule body + morph targets for visemes and expressions), no external GLB
- **Mode:** Separate "Conversational" toggle in InterviewSetup, coexisting with "Standard" mode
- **Scoring:** Each conversational turn is scored by the LLM; final aggregate at end

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React + Vite)                     │
│                                                                     │
│  InterviewSetup.tsx                                                 │
│    └─ mode toggle: [Standard] [Conversational]                      │
│                                                                     │
│  Interview.tsx (conversational branch)                              │
│    └─ useConversationLoop hook                                       │
│         │                                                           │
│         ├─► InterviewerAvatar3D.tsx (R3F)                           │
│         │     ├─ Sphere head + morph targets (7 visemes)            │
│         │     ├─ Capsule body + sphere eyes                         │
│         │     ├─ Expression blendtargets (smile, browRaise, think)  │
│         │     ├─ Idle: breathing + blinking                          │
│         │     ├─ Listening: head tilt                                │
│         │     └─ Speaking: mouth morph + head movement              │
│         │                                                           │
│         ├─► AudioRecorder utility (MediaRecorder API)               │
│         │     └─ Captures mic → sends to /transcribe                │
│         │                                                           │
│         └─► Conversation state machine:                             │
│               speak → listen → transcribe → converse → speak        │
│                                                                     │
│  api/ai.ts (extended with transcribe + converse)                    │
│  types/index.ts (new types)                                         │
│  config.ts (new 3D avatar config)                                   │
└───────────────────────┬─────────────────────────────────────────────┘
                        │ HTTP
                        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                   BACKEND (Node.js/Express :5000)                    │
│                                                                     │
│  aiService.js (extended)                                            │
│    ├─ transcribe(audioBlob) → POST /api/ai/transcribe               │
│    └─ converse(payload)    → POST /api/ai/converse                  │
│                                                                     │
│  interviewRoutes.js (extended)                                      │
│    └─ POST /:id/complete handles conversational answers             │
└───────────────────────┬─────────────────────────────────────────────┘
                        │ HTTP
                        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                  AI SERVICE (FastAPI/Python :8000)                   │
│                                                                     │
│  NEW whisper_service.py                                             │
│    └─ faster-whisper STT (model="base", CPU)                        │
│                                                                     │
│  NEW conversation_service.py                                        │
│    └─ Ollama/Mistral reasoning                                      │
│        Input: (resume, history, currentQ, answer, planned, done)    │
│        Output: { reaction, nextQuestion, emotion, isFollowUp, done }│
│                                                                     │
│  NEW routers: transcribe.py, converse.py                           │
│  EXTENDED: speak.py (emotion param → pitch/rate adjustment)        │
│                                                                     │
│  Ollama (:11434) ──────────────────────────────────────────┐       │
│  faster-whisper (local) ─────────────────────────────┐     │       │
└───────────────────────────────────────────────────────┼─────┼───────┘
                                                        │     │
                                                        ▼     ▼
                                                    Local   Ollama
                                                    Model   Server
                                                    (base)  :11434
```

---

## File-by-File Changes

### Phase 1: Backend — AI Service (Python/FastAPI)

#### 1.1 `ai-service/requirements.txt` — ADD dependency
```
faster-whisper==1.1.0
```
> Note: `faster-whisper` pulls in `ctranslate2` and `tokenizers`. On Windows with Python 3.12, this is tested and working. No GPU required — runs on CPU with the `base` model (~150MB download on first use).

#### 1.2 `ai-service/app/config.py` — EXTEND
Add environment variables for Ollama URL and Whisper model:
```python
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434/api/generate")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "mistral")
WHISPER_MODEL_SIZE = os.getenv("WHISPER_MODEL_SIZE", "base")  # tiny|base|small
```

#### 1.3 `ai-service/app/services/whisper_service.py` — NEW FILE
Faster-whisper STT service.

```python
"""Speech-to-text service using faster-whisper (runs locally, no API keys)."""

from faster_whisper import WhisperModel
import io
import numpy as np

_model = None

def _get_model():
    global _model
    if _model is None:
        from ..config import WHISPER_MODEL_SIZE
        _model = WhisperModel(WHISPER_MODEL_SIZE, device="cpu", compute_type="int8")
    return _model

async def transcribe_audio(audio_bytes: bytes, mime_type: str = "audio/webm") -> dict:
    """Transcribe audio bytes to text.
    
    Returns:
        {"transcript": str, "confidence": float, "language": str}
    """
    model = _get_model()
    
    # faster-whisper expects a file-like object or numpy array
    # For webm/ogg, we need to decode first using pydub or ffmpeg
    # For wav/mp3, faster-whisper handles directly via file path
    import tempfile, os
    
    # Write to temp file with appropriate extension
    ext_map = {
        "audio/webm": ".webm",
        "audio/ogg": ".ogg",
        "audio/wav": ".wav",
        "audio/mp3": ".mp3",
        "audio/mpeg": ".mp3",
    }
    ext = ext_map.get(mime_type, ".webm")
    
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp_path = tmp.name
    
    try:
        segments, info = model.transcribe(
            tmp_path,
            language="en",
            beam_size=5,
            vad_filter=True,
        )
        
        transcript_parts = []
        total_prob = 0.0
        segment_count = 0
        
        for segment in segments:
            transcript_parts.append(segment.text.strip())
            total_prob += segment.avg_logprob
            segment_count += 1
        
        transcript = " ".join(transcript_parts).strip()
        # Convert avg_log_prob to 0-1 confidence (typical range: -2.0 to 0.0)
        confidence = max(0.0, min(1.0, 1.0 + (total_prob / max(segment_count, 1)) / 2.0))
        
        return {
            "transcript": transcript,
            "confidence": round(confidence, 3),
            "language": info.language,
        }
    finally:
        os.unlink(tmp_path)
```

**Key design decisions:**
- Model loaded lazily on first call, cached in module global
- `int8` compute type for CPU — fast and low memory
- VAD filter enabled to skip silence
- Temp file approach for cross-format support
- Confidence derived from average log probability

#### 1.4 `ai-service/app/services/conversation_service.py` — NEW FILE
Ollama-powered conversational reasoning engine.

```python
"""Conversational interview reasoning using Ollama (Mistral).

Given the resume, conversation history, current question, and candidate answer,
generates a reaction, next question, emotion label, and whether it's a follow-up.
"""

import json
import httpx
from ..config import OLLAMA_URL, OLLAMA_MODEL

SYSTEM_PROMPT = """You are a professional, friendly technical interviewer conducting a live interview. You are evaluating a candidate based on their resume and answers.

Given the conversation context below, perform these tasks:
1. React BRIEFLY to the candidate's last answer (1-2 sentences, positive/constructive tone).
2. Decide the next question to ask.
3. Determine the emotion your reaction conveys.
4. Decide if this should be a follow-up to the current topic or a new question.

Return ONLY a valid JSON object (no markdown fences, no preamble):
{
  "reaction": "<1-2 sentence reaction to their answer>",
  "nextQuestion": "<your next interview question>",
  "emotion": "<one of: neutral, encouraging, impressed, thoughtful, concerned, happy>",
  "isFollowUp": <true|false>,
  "done": <true|false>
}

Rules:
- If the candidate gave a great answer, give brief praise then move to a new topic.
- If the answer was incomplete or unclear, ask a follow-up to dig deeper.
- Maximum 2 follow-ups on the same topic before moving on.
- If all planned topics are covered, set "done": true.
- Questions should be behavioral or technical based on resume skills.
- Keep reactions concise and professional.
- The "emotion" is the emotion YOUR reaction conveys to the candidate.
- Never reveal you are an AI. Act as a human interviewer."""


def _build_prompt(
    resume_text: str,
    conversation_history: list[dict],
    current_question: str,
    candidate_answer: str,
    planned_questions: list[str],
    questions_answered: int,
) -> str:
    """Build the user prompt for the conversation LLM."""
    
    # Summarize resume (truncated to keep prompt manageable)
    resume_summary = resume_text[:2000] if resume_text else "No resume provided."
    
    # Format conversation history (last 10 turns max to control context)
    history_str = ""
    recent = conversation_history[-10:] if len(conversation_history) > 10 else conversation_history
    for turn in recent:
        role = turn.get("role", "unknown")
        text = turn.get("text", "")
        history_str += f"{role}: {text}\n"
    
    # Remaining planned questions
    remaining = planned_questions[questions_answered:] if questions_answered < len(planned_questions) else []
    remaining_str = "\n".join(f"  - {q}" for q in remaining[:5]) if remaining else "  (generate appropriate questions based on resume)"
    
    return f"""RESUME SUMMARY:
{resume_summary}

CONVERSATION SO FAR:
{history_str if history_str else "(start of interview)"}

CURRENT QUESTION: {current_question}
CANDIDATE'S ANSWER: {candidate_answer}

REMAINING PLANNED TOPICS:
{remaining_str}

QUESTIONS ANSWERED SO FAR: {questions_answered}

Generate your reaction, next question, and metadata as specified."""


async def converse(
    resume_text: str,
    conversation_history: list[dict],
    current_question: str,
    candidate_answer: str,
    planned_questions: list[str],
    questions_answered: int,
) -> dict:
    """Generate conversational response using Ollama.
    
    Returns:
        {
            "reaction": str,
            "nextQuestion": str,
            "emotion": str,
            "isFollowUp": bool,
            "done": bool
        }
    """
    user_prompt = _build_prompt(
        resume_text, conversation_history, current_question,
        candidate_answer, planned_questions, questions_answered,
    )
    
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "prompt": user_prompt,
                "system": SYSTEM_PROMPT,
                "stream": False,
                "options": {
                    "temperature": 0.4,
                    "num_predict": 512,
                },
            },
        )
        resp.raise_for_status()
        data = resp.json()
    
    raw = data.get("response", "")
    cleaned = raw.replace("```json", "").replace("```", "").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}") + 1
    if start == -1 or end == 0:
        # Fallback if LLM returns malformed output
        return {
            "reaction": "Thank you for that answer.",
            "nextQuestion": planned_questions[questions_answered] if questions_answered < len(planned_questions) else "Tell me about a challenging project you've worked on.",
            "emotion": "neutral",
            "isFollowUp": False,
            "done": questions_answered >= len(planned_questions),
        }
    
    json_str = cleaned[start:end]
    result = json.loads(json_str)
    
    # Validate required fields
    return {
        "reaction": result.get("reaction", "Thank you for your answer."),
        "nextQuestion": result.get("nextQuestion", "Can you tell me more about your experience?"),
        "emotion": result.get("emotion", "neutral"),
        "isFollowUp": result.get("isFollowUp", False),
        "done": result.get("done", False),
    }
```

**Key design decisions:**
- Conversation history limited to last 10 turns to control Ollama context window
- Resume text truncated to 2000 chars in prompt
- Temperature 0.4 for focused but natural responses
- Max 512 tokens per response to keep latency low (~2-5s on local Mistral)
- Graceful fallback if LLM returns malformed JSON
- `done` flag allows the conversation to end naturally when topics are exhausted

#### 1.5 `ai-service/app/routers/transcribe.py` — NEW FILE
```python
"""STT endpoint: accepts audio file upload, returns transcript."""

from fastapi import APIRouter, File, UploadFile
from ..services.whisper_service import transcribe_audio

router = APIRouter()

@router.post("/api/ai/transcribe")
async def transcribe(file: UploadFile = File(...)):
    try:
        audio_bytes = await file.read()
        if len(audio_bytes) == 0:
            return {"success": False, "error": "EMPTY_AUDIO", "message": "No audio data received."}
        
        mime_type = file.content_type or "audio/webm"
        result = await transcribe_audio(audio_bytes, mime_type)
        
        return {
            "success": True,
            "transcript": result["transcript"],
            "confidence": result["confidence"],
            "language": result["language"],
        }
    except Exception as err:
        print("Transcription failed:", err)
        return {
            "success": False,
            "error": "STT_FAILED",
            "message": "Speech recognition is temporarily unavailable.",
        }
```

#### 1.6 `ai-service/app/routers/converse.py` — NEW FILE
```python
"""Conversational reasoning endpoint."""

from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional
from ..services.conversation_service import converse as do_converse

router = APIRouter()

class ConversationTurn(BaseModel):
    role: str  # "interviewer" | "candidate"
    text: str

class ConverseRequest(BaseModel):
    resume: str = ""
    conversationHistory: List[ConversationTurn] = []
    currentQuestion: str
    candidateAnswer: str
    plannedQuestions: List[str] = []
    questionsAnswered: int = 0

@router.post("/api/ai/converse")
async def converse_endpoint(body: ConverseRequest):
    try:
        history = [{"role": t.role, "text": t.text} for t in body.conversationHistory]
        
        result = await do_converse(
            resume_text=body.resume,
            conversation_history=history,
            current_question=body.currentQuestion,
            candidate_answer=body.candidateAnswer,
            planned_questions=body.plannedQuestions,
            questions_answered=body.questionsAnswered,
        )
        
        return {"success": True, **result}
    except Exception as err:
        print("Converse failed:", err)
        return {
            "success": False,
            "error": "CONVERSE_FAILED",
            "message": "Conversation engine is temporarily unavailable.",
            "reaction": "Thank you for that answer.",
            "nextQuestion": "Can you tell me about a challenging project you've worked on?",
            "emotion": "neutral",
            "isFollowUp": False,
            "done": False,
        }
```

#### 1.7 `ai-service/app/routers/speak.py` — EXTEND
Add `emotion` parameter to adjust TTS pitch/rate.

Changes to `SpeakRequest`:
```python
class SpeakRequest(BaseModel):
    text: str
    voice: str = "en-US-AvaNeural"
    emotion: str = "neutral"  # NEW: neutral|encouraging|impressed|thoughtful|concerned|happy
```

Changes to endpoint handler — pass emotion to `generate_speech`:
```python
result = await generate_speech(body.text, body.voice, emotion=body.emotion)
```

#### 1.8 `ai-service/app/services/tts_service.py` — EXTEND
Add emotion-based pitch/rate adjustment.

Add to `generate_speech` signature:
```python
async def generate_speech(text: str, voice: str = "en-US-AvaNeural", emotion: str = "neutral") -> dict:
```

Before the `edge_tts.Communicate` call, apply emotion modifiers:
```python
# Emotion → voice parameter adjustments
EMOTION_ADJUSTMENTS = {
    "neutral":      {"rate": "+0%",   "pitch": "+0Hz"},
    "encouraging":  {"rate": "-5%",   "pitch": "+2Hz"},
    "impressed":    {"rate": "-8%",   "pitch": "+5Hz"},
    "thoughtful":   {"rate": "-12%",  "pitch": "-2Hz"},
    "concerned":    {"rate": "-5%",   "pitch": "-3Hz"},
    "happy":        {"rate": "+5%",   "pitch": "+4Hz"},
}

adjust = EMOTION_ADJUSTMENTS.get(emotion, EMOTION_ADJUSTMENTS["neutral"])
communicate = edge_tts.Communicate(text, voice, rate=adjust["rate"], pitch=adjust["pitch"])
```

#### 1.9 `ai-service/app/main.py` — EXTEND
Add new routers:
```python
from .routers import ..., transcribe, converse

app.include_router(transcribe.router)
app.include_router(converse.router)
```

---

### Phase 2: Backend — Node.js/Express

#### 2.1 `backend/src/services/aiService.js` — EXTEND
Add two new proxy methods:

```javascript
transcribe(audioBuffer, mimeType) {
    const form = new FormData();
    form.append('file', new Blob([audioBuffer], { type: mimeType }), 'audio.webm');
    return callAI('/transcribe', {
      body: form,
      timeout: 30000,
    });
  },

converse(payload) {
    return callAI('/converse', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      timeout: 60000,
    });
  },
```

Note: `callAI` uses `fetch` with `FormData` — the `Blob` constructor is available in Node 18+. The existing backend uses `node-fetch` polyfill via Express; verify Node version ≥ 18.

#### 2.2 `backend/src/controllers/interviewController.js` — EXTEND
Add a `converseAction` controller method that forwards to `aiService.converse()`.

#### 2.3 `backend/src/routes/interviewRoutes.js` — EXTEND
Add route:
```javascript
router.post('/action/converse', protect, converseAction);
```

---

### Phase 3: Frontend — New Components & Types

#### 3.1 `frontend/src/types/index.ts` — EXTEND
Add new types at the end of the file:

```typescript
/** A single turn in a conversational interview */
export interface ConversationalTurn {
  role: 'interviewer' | 'candidate';
  text: string;
}

/** Response from POST /api/ai/converse */
export interface ConversationResponse {
  success: boolean;
  reaction: string;
  nextQuestion: string;
  emotion: string;
  isFollowUp: boolean;
  done: boolean;
  error?: string;
  message?: string;
}

/** Response from POST /api/ai/transcribe */
export interface TranscribeResponse {
  success: boolean;
  transcript: string;
  confidence: number;
  language: string;
  error?: string;
  message?: string;
}

/** 3D avatar configuration */
export interface Avatar3DConfig {
  enabled: boolean;
  headRadius: number;
  bodyHeight: number;
  bodyRadius: number;
  eyeRadius: number;
  skinColor: string;
  shirtColor: string;
  hairColor: string;
}
```

#### 3.2 `frontend/src/config.ts` — EXTEND
```typescript
export const config = {
  // ... existing fields ...
  
  // 3D avatar config
  avatar3D: {
    enabled: true,
    headRadius: 0.45,
    bodyHeight: 1.2,
    bodyRadius: 0.35,
    eyeRadius: 0.06,
    skinColor: '#FDDCB5',
    shirtColor: '#7C3AED',
    hairColor: '#3D2B1F',
  },
};
```

#### 3.3 `frontend/src/api/ai.ts` — EXTEND
Add two new functions:

```typescript
import type { ConversationResponse, TranscribeResponse } from '../types';

export async function transcribeAudio(audioBlob: Blob): Promise<TranscribeResponse> {
  const form = new FormData();
  form.append('file', audioBlob, 'audio.webm');
  const { data } = await ai.post<TranscribeResponse>('/transcribe', form, {
    timeout: 30000,
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export interface ConversePayload {
  resume: string;
  conversationHistory: Array<{ role: string; text: string }>;
  currentQuestion: string;
  candidateAnswer: string;
  plannedQuestions: string[];
  questionsAnswered: number;
}

export async function converse(payload: ConversePayload): Promise<ConversationResponse> {
  const { data } = await ai.post<ConversationResponse>('/converse', payload, {
    timeout: 60000,
  });
  return data;
}
```

Update `speak` to accept emotion:
```typescript
export async function speak(text: string, emotion: string = 'neutral'): Promise<SpeakResult> {
  const { data } = await ai.post<SpeakResult>('/speak', { text, emotion }, { timeout: 30000 });
  return data;
}
```

#### 3.4 `frontend/src/utils/audioRecorder.ts` — NEW FILE
Utility for capturing microphone audio via MediaRecorder API.

```typescript
/**
 * Records microphone audio and returns a Blob when stopped.
 * Uses MediaRecorder API (supported in Chrome/Edge/Firefox).
 */

export interface AudioRecorderHandle {
  start: () => void;
  stop: () => Promise<Blob>;
  isRecording: () => boolean;
}

export function createAudioRecorder(): AudioRecorderHandle {
  let mediaRecorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let stream: MediaStream | null = null;

  return {
    start() {
      chunks = [];
      // MediaRecorder will be initialized async
    },
    async startRecording() {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm',
      });
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mediaRecorder.start(250); // collect data every 250ms
    },
    stop(): Promise<Blob> {
      return new Promise((resolve, reject) => {
        if (!mediaRecorder || mediaRecorder.state === 'inactive') {
          reject(new Error('Not recording'));
          return;
        }
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'audio/webm' });
          chunks = [];
          stream?.getTracks().forEach(t => t.stop());
          resolve(blob);
        };
        mediaRecorder.stop();
      });
    },
    isRecording() {
      return mediaRecorder?.state === 'recording';
    },
  };
}
```

Simplified interface — the hook will manage the lifecycle.

#### 3.5 `frontend/src/components/InterviewerAvatar3D.tsx` — NEW FILE
Three.js/R3F primitive 3D avatar component.

**Geometry specification:**
```
Head:       SphereGeometry(0.45, 32, 32) at y=1.8
Body:       CapsuleGeometry(0.35, 1.0, 8, 16) at y=0.8
Left Eye:   SphereGeometry(0.06, 16, 16) at (-0.15, 1.9, 0.38)
Right Eye:  SphereGeometry(0.06, 16, 16) at (0.15, 1.9, 0.38)
Pupils:     SphereGeometry(0.03, 12, 12) at eyes + z=0.04
Mouth:      BoxGeometry(0.15, 0.02, 0.01) at (0, 1.6, 0.43)
            → morphTargetInfluences[0-6] drive 7 viseme shapes
Neck:       CylinderGeometry(0.12, 0.15, 0.2) at y=1.55
```

**Morph targets for mouth (7 visemes):**
- Shape 0 (closed): default, flat line
- Shape 1 (neutral): slight open
- Shape 2 (slight-open): mouth opens wider vertically
- Shape 3 (open): wide vertical opening
- Shape 4 (wide): horizontal stretch
- Shape 5 (round): circular opening
- Shape 6 (wide-round): large circular opening

Implementation: Use `BufferGeometry` morphAttributes on the mouth mesh. Each morph target is a position attribute offset from the base geometry.

**Expression blend targets (3):**
- `smile`: mouth corners up, eyes slightly squint
- `browRaise`: eyebrows (thin box meshes above eyes) move up
- `thinking`: eyes look up-right, one brow raised

Driven by emotion label from conversation response.

**Idle animation:**
- Breathing: body scale oscillates `1.0 → 1.02 → 1.0` on sine wave (period ~3s)
- Blinking: eye scale.y goes `1 → 0.1 → 1` for 150ms, random 2-6s interval
- Subtle head rotation: small random Y-axis drift

**Listening state:**
- Head tilts 5° to the side (z-rotation)
- Slight forward lean (x-rotation -3°)
- Attentive expression (browRaise active)

**Speaking state:**
- Mouth morph targets driven by viseme timeline (same logic as SVG fallback)
- Slight head nod (periodic y-rotation ±2°)
- Encouraging expression based on emotion

Full component (~250 lines):
```tsx
import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, useMemo, useCallback, useEffect, useState } from 'react';
import * as THREE from 'three';
import { config } from '../config';

type AvatarState = 'idle' | 'speaking' | 'listening' | 'loading';
type EmotionLabel = 'neutral' | 'encouraging' | 'impressed' | 'thoughtful' | 'concerned' | 'happy';

interface Props {
  state: AvatarState;
  audioUrl: string | null;
  visemes: Array<{ time: number; shape: number }>;
  emotion?: EmotionLabel;
  onSpeechEnd?: () => void;
  muted?: boolean;
}

// ... (see full implementation in Phase 3 detail section below)
```

**Component structure:**
```
InterviewerAvatar3D (wrapper)
  └─ Canvas (R3F)
       └─ AvatarScene
            ├─ ambientLight + directionalLight
            ├─ Head (Sphere + morphed mouth + eyes + pupils + brows)
            ├─ Body (Capsule)
            ├─ Neck (Cylinder)
            └─ useFrame loop: breathing, blinking, lip-sync, head movement
```

#### 3.6 `frontend/src/hooks/useConversationLoop.ts` — NEW FILE
Orchestrates the speak → listen → transcribe → converse → speak cycle.

```typescript
import { useState, useRef, useCallback, useEffect } from 'react';
import { speak, transcribeAudio, converse, type ConversePayload } from '../api/ai';
import { createAudioRecorder } from '../utils/audioRecorder';
import type { ConversationalTurn, ConversationResponse } from '../types';

interface UseConversationLoopOptions {
  resumeText: string;
  plannedQuestions: string[];
  initialQuestion: string;
  onEmotion?: (emotion: string) => void;
  onReaction?: (reaction: string) => void;
  onComplete?: (turns: ConversationalTurn[], scores: number[]) => void;
}

interface UseConversationLoopReturn {
  avatarState: 'idle' | 'speaking' | 'listening' | 'loading';
  avatarAudioUrl: string | null;
  avatarVisemes: Array<{ time: number; shape: number }>;
  avatarEmotion: string;
  currentQuestion: string;
  isRecording: boolean;
  liveTranscript: string;
  reaction: string;
  turns: ConversationalTurn[];
  turnScores: number[];
  isComplete: boolean;
  startLoop: () => void;
  skipTurn: () => void;
  toggleMute: () => void;
  muted: boolean;
  error: string;
}

export function useConversationLoop(
  options: UseConversationLoopOptions
): UseConversationLoopReturn {
  // ... implementation detailed below
}
```

**State machine:**
```
IDLE → SPEAKING (avatar speaks question via TTS)
     → LISTENING (candidate speaks, mic recording)
     → TRANSCRIBING (send audio to /transcribe)
     → PROCESSING (send to /converse for next question)
     → SPEAKING (avatar speaks reaction + next question)
     → ... (repeat until done=true)
```

**Timeout handling:**
- Recording timeout: 45 seconds max per answer
- If no speech detected for 10 seconds → show prompt "Please speak or type your answer"
- If 45s elapsed with no transcript → treat as skip, move to next question

**Key implementation details:**
```typescript
const RECORDING_TIMEOUT_MS = 45000;
const SILENCE_TIMEOUT_MS = 10000;

const startListening = useCallback(async () => {
  setAvatarState('listening');
  const recorder = createAudioRecorder();
  recorderRef.current = recorder;
  
  const timeoutId = setTimeout(async () => {
    // Timeout: stop and process whatever we have
    if (recorder.isRecording()) {
      const blob = await recorder.stop();
      await processAudio(blob);
    }
  }, RECORDING_TIMEOUT_MS);
  
  await recorder.startRecording();
  setRecording(true);
  timeoutRef.current = timeoutId;
}, []);
```

#### 3.7 `frontend/src/pages/Interview.tsx` — EXTEND
Add conversational mode branch.

The existing Interview page is for Standard mode. For Conversational mode, we create a clean branch at the top of the component:

```typescript
// At the top of InterviewPage, after loading interview data:
const isConversational = interview?.interviewMode === 'conversational';

if (isConversational) {
  return <ConversationalInterview interview={interview} />;
}
```

New `ConversationalInterview` component (can be in the same file or extracted):

```typescript
function ConversationalInterview({ interview }: { interview: Interview }) {
  const [turns, setTurns] = useState<ConversationalTurn[]>([]);
  const [turnScores, setTurnScores] = useState<number[]>([]);
  const [currentReaction, setCurrentReaction] = useState('');
  
  const plannedQuestions = useMemo(() => 
    interview.questions.map(q => q.text), [interview]);
  
  const loop = useConversationLoop({
    resumeText: JSON.stringify(interview.resume || ''),
    plannedQuestions,
    initialQuestion: plannedQuestions[0] || 'Tell me about yourself.',
    onEmotion: (e) => { /* update emotion tracking */ },
    onReaction: (r) => setCurrentReaction(r),
    onComplete: async (finalTurns, scores) => {
      // Submit interview completion
      await completeInterview(interview._id, {
        answers: finalTurns
          .filter(t => t.role === 'candidate')
          .map((t, i) => ({
            question: plannedQuestions[i] || '',
            answer: t.text,
            scores: { relevance: scores[i] || 70, communication: 70, technical: 70 },
            emotion: 'unknown',
          })),
        duration: /* elapsed seconds */,
        interviewMode: 'conversational',
        conversationTurns: finalTurns,
      });
      navigate(`/result/${interview._id}`);
    },
  });
  
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      {/* Header with turn counter */}
      {/* 3D Avatar */}
      <InterviewerAvatar3D
        state={loop.avatarState}
        audioUrl={loop.avatarAudioUrl}
        visemes={loop.avatarVisemes}
        emotion={loop.avatarEmotion as any}
        onSpeechEnd={() => {/* handled by hook */}}
        muted={loop.muted}
      />
      {/* Reaction display */}
      {/* Live transcript */}
      {/* Controls: mute, skip, end */}
    </div>
  );
}
```

#### 3.8 `frontend/src/pages/InterviewSetup.tsx` — EXTEND
Add interview mode toggle.

After the "Interview type" section, add:

```typescript
const [interviewMode, setInterviewMode] = useState<'standard' | 'conversational'>('standard');

// ... in the JSX, after TYPES grid:
<div>
  <p className="mb-2 text-sm font-semibold text-gray-700 dark:text-dark-muted">Interview mode</p>
  <div className="grid gap-3 sm:grid-cols-2">
    <button
      onClick={() => setInterviewMode('standard')}
      className={`rounded-xl border-2 p-4 text-left transition-all duration-150 ${
        interviewMode === 'standard'
          ? 'border-brand-600 bg-white shadow-card dark:bg-dark-card'
          : 'border-light-border bg-white hover:border-brand-300 dark:border-dark-border dark:bg-dark-card'
      }`}
    >
      <p className="text-sm font-bold text-gray-900 dark:text-dark-text">Standard</p>
      <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted/70">
        Type or speak answers. Fixed question flow with optional follow-ups.
      </p>
    </button>
    <button
      onClick={() => setInterviewMode('conversational')}
      className={`rounded-xl border-2 p-4 text-left transition-all duration-150 ${
        interviewMode === 'conversational'
          ? 'border-brand-600 bg-white shadow-card dark:bg-dark-card'
          : 'border-light-border bg-white hover:border-brand-300 dark:border-dark-border dark:bg-dark-card'
      }`}
    >
      <p className="text-sm font-bold text-gray-900 dark:text-dark-text">Conversational</p>
      <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted/70">
        Natural voice conversation with a 3D avatar interviewer.
      </p>
    </button>
  </div>
</div>
```

Update `createInterviewWith` call to include mode:
```typescript
const res = await createInterviewWith(count, type, type !== 'behavioral' ? language : '', interviewMode);
```

Update `createInterviewWith` in `api/interviews.ts` to accept and forward `interviewMode`.

#### 3.9 `frontend/src/api/interviews.ts` — EXTEND
Add `interviewMode` parameter to `createInterviewWith`:

```typescript
export async function createInterviewWith(
  count: number,
  type: string,
  language: string = '',
  interviewMode: 'standard' | 'conversational' = 'standard',
) {
  const { data } = await api.post('/interviews', {
    questionCount: count,
    interviewType: type,
    language,
    interviewMode,
  });
  return data;
}
```

#### 3.10 `frontend/package.json` — ADD dependencies
```json
{
  "three": "^0.170.0",
  "@react-three/fiber": "^8.17.0",
  "@react-three/drei": "^9.114.0",
  "@types/three": "^0.170.0"
}
```

---

## New Dependencies

### Frontend npm packages
| Package | Version | Purpose |
|---------|---------|---------|
| `three` | ^0.170.0 | Three.js 3D library |
| `@react-three/fiber` | ^8.17.0 | React renderer for Three.js |
| `@react-three/drei` | ^9.114.0 | Useful R3F helpers (OrbitControls, etc.) |
| `@types/three` | ^0.170.0 | TypeScript types for Three.js |

Install command:
```bash
cd frontend && npm install three @react-three/fiber @react-three/drei @types/three
```

### Backend Python packages
| Package | Version | Purpose |
|---------|---------|---------|
| `faster-whisper` | ^1.1.0 | Local STT (CTranslate2 Whisper) |

Install command:
```bash
cd ai-service && venv\Scripts\activate && pip install faster-whisper==1.1.0
```

First run will download the `base` model (~150MB) to `~/.cache/huggingface/hub/`.

### Backend Node.js packages
None required — existing `fetch`/`FormData` in Node 18+ handles file uploads.

---

## New Environment Variables

### `ai-service/.env` (or system env)
```env
# Ollama configuration (currently hardcoded in resume_analyzer.py / resume_extractor.py)
OLLAMA_URL=http://127.0.0.1:11434/api/generate
OLLAMA_MODEL=mistral

# Whisper STT model size: tiny (39MB) | base (150MB) | small (461MB)
# base recommended: good accuracy, ~1-3s latency on CPU
WHISPER_MODEL_SIZE=base
```

### `frontend/.env`
```env
# 3D avatar mode (true = use 3D, false = use SVG/Rive fallback)
VITE_AVATAR_3D_ENABLED=true
```

### `backend/.env`
```env
# Already exists:
AI_SERVICE_URL=http://127.0.0.1:8000
```

**Migration note:** The hardcoded `OLLAMA_URL = "http://127.0.0.1:11434/api/generate"` in `resume_analyzer.py:8` and `resume_extractor.py:10` should be updated to import from `config.py`:
```python
from ..config import OLLAMA_URL, OLLAMA_MODEL
```
This is a low-risk refactor — just replace the module-level constants with imports.

---

## API Contracts

### `POST /api/ai/transcribe`

**Request:**
```
Content-Type: multipart/form-data

file: <audio binary blob> (webm, ogg, wav, mp3)
```

**Response (200):**
```json
{
  "success": true,
  "transcript": "I worked on a React project where I implemented...",
  "confidence": 0.87,
  "language": "en"
}
```

**Error Response:**
```json
{
  "success": false,
  "error": "STT_FAILED",
  "message": "Speech recognition is temporarily unavailable."
}
```

---

### `POST /api/ai/converse`

**Request:**
```json
{
  "resume": "John Doe - Software Engineer with 5 years experience in React...",
  "conversationHistory": [
    { "role": "interviewer", "text": "Tell me about a challenging project you worked on." },
    { "role": "candidate", "text": "I built a real-time dashboard using WebSockets..." }
  ],
  "currentQuestion": "Tell me about a challenging project you worked on.",
  "candidateAnswer": "I built a real-time dashboard using WebSockets and React. The main challenge was handling concurrent updates from 500+ users.",
  "plannedQuestions": [
    "Tell me about a challenging project.",
    "How do you handle tight deadlines?",
    "Describe your experience with system design.",
    "How do you approach code reviews?",
    "Tell me about a time you disagreed with a teammate."
  ],
  "questionsAnswered": 1
}
```

**Response (200):**
```json
{
  "success": true,
  "reaction": "Great choice — real-time systems are tricky. How did you handle the WebSocket connection management at that scale?",
  "nextQuestion": "How did you handle the WebSocket connection management at that scale?",
  "emotion": "impressed",
  "isFollowUp": true,
  "done": false
}
```

**Error Response:**
```json
{
  "success": false,
  "error": "CONVERSE_FAILED",
  "message": "Conversation engine is temporarily unavailable.",
  "reaction": "Thank you for that answer.",
  "nextQuestion": "Can you tell me about a challenging project you've worked on?",
  "emotion": "neutral",
  "isFollowUp": false,
  "done": false
}
```

---

### `POST /api/ai/speak` (extended)

**Request:**
```json
{
  "text": "That's a great answer! How did you handle the scale?",
  "voice": "en-US-AvaNeural",
  "emotion": "impressed"
}
```

**Response (200):** Same as current, no schema change.
```json
{
  "success": true,
  "audio": "<base64 mp3>",
  "audioFormat": "mp3",
  "visemes": [{"time": 100.0, "shape": 3}, ...],
  "durationMs": 3200
}
```

---

## Implementation Phases

### Phase 1: Backend AI Service (Python) — Estimated: 2-3 hours

| Step | Task | Files | Depends On |
|------|------|-------|------------|
| 1.1 | Add `faster-whisper` to requirements.txt | `requirements.txt` | — |
| 1.2 | Install faster-whisper in venv | CLI | 1.1 |
| 1.3 | Add OLLAMA_URL/WHISPER_MODEL_SIZE to config.py | `config.py` | — |
| 1.4 | Create whisper_service.py | `services/whisper_service.py` | 1.2, 1.3 |
| 1.5 | Create conversation_service.py | `services/conversation_service.py` | 1.3 |
| 1.6 | Create transcribe.py router | `routers/transcribe.py` | 1.4 |
| 1.7 | Create converse.py router | `routers/converse.py` | 1.5 |
| 1.8 | Extend speak.py with emotion param | `routers/speak.py`, `services/tts_service.py` | — |
| 1.9 | Register new routers in main.py | `main.py` | 1.6, 1.7 |
| 1.10 | Migrate hardcoded OLLAMA_URL in resume_analyzer.py, resume_extractor.py | `services/resume_analyzer.py`, `services/resume_extractor.py` | 1.3 |
| 1.11 | Test all endpoints with curl/Postman | — | 1.9 |

### Phase 2: Backend Node.js — Estimated: 1 hour

| Step | Task | Files | Depends On |
|------|------|-------|------------|
| 2.1 | Add transcribe() and converse() to aiService.js | `services/aiService.js` | Phase 1 |
| 2.2 | Add converseAction controller | `controllers/interviewController.js` | 2.1 |
| 2.3 | Add route for /action/converse | `routes/interviewRoutes.js` | 2.2 |
| 2.4 | Extend createInterview to accept interviewMode | `controllers/interviewController.js`, `models/` | — |
| 2.5 | Test proxy endpoints | — | 2.3 |

### Phase 3: Frontend Types & Config — Estimated: 0.5 hours

| Step | Task | Files | Depends On |
|------|------|-------|------------|
| 3.1 | Add new TypeScript types | `types/index.ts` | — |
| 3.2 | Add avatar3D config | `config.ts` | — |
| 3.3 | Extend ai.ts with transcribe/converse/speak(emotion) | `api/ai.ts` | 3.1 |
| 3.4 | Extend interviews.ts with interviewMode | `api/interviews.ts` | 3.1 |

### Phase 4: Frontend AudioRecorder & Hook — Estimated: 2-3 hours

| Step | Task | Files | Depends On |
|------|------|-------|------------|
| 4.1 | Install Three.js packages | CLI | — |
| 4.2 | Create audioRecorder utility | `utils/audioRecorder.ts` | — |
| 4.3 | Create useConversationLoop hook | `hooks/useConversationLoop.ts` | 3.3, 4.2 |

### Phase 5: Frontend 3D Avatar — Estimated: 3-4 hours

| Step | Task | Files | Depends On |
|------|------|-------|------------|
| 5.1 | Create InterviewerAvatar3D component | `components/InterviewerAvatar3D.tsx` | 4.1 |
| 5.2 | Implement geometry + morph targets | (within 5.1) | 5.1 |
| 5.3 | Implement idle animation (breathing, blinking) | (within 5.1) | 5.2 |
| 5.4 | Implement lip-sync driven by visemes | (within 5.1) | 5.2 |
| 5.5 | Implement expression system | (within 5.1) | 5.2 |
| 5.6 | Implement state-driven behavior | (within 5.1) | 5.3-5.5 |

### Phase 6: Frontend Integration — Estimated: 2-3 hours

| Step | Task | Files | Depends On |
|------|------|-------|------------|
| 6.1 | Add ConversationalInterview component | `pages/Interview.tsx` | 4.3, 5.6 |
| 6.2 | Add mode branch in InterviewPage | `pages/Interview.tsx` | 6.1 |
| 6.3 | Add mode toggle in InterviewSetup | `pages/InterviewSetup.tsx` | 3.4 |
| 6.4 | End-to-end flow test | — | All |

### Phase 7: Polish & Fallbacks — Estimated: 1-2 hours

| Step | Task | Files | Depends On |
|------|------|-------|------------|
| 7.1 | Add typed answer fallback for mic failure | `pages/Interview.tsx` | 6.2 |
| 7.2 | Add "thinking" animation during LLM processing | `components/InterviewerAvatar3D.tsx` | 5.6 |
| 7.3 | Handle network errors gracefully | All | 6.4 |
| 7.4 | Add score computation for conversational turns | `pages/Interview.tsx` | 6.1 |
| 7.5 | Update result page for conversational mode | `pages/Result.tsx` | 7.4 |

**Total estimated effort: 12-16 hours**

---

## Risk Assessment & Fallback Strategies

### Risk 1: faster-whisper installation fails on Windows
**Likelihood:** Medium
**Impact:** High — no STT
**Mitigation:**
- `faster-whisper` wheels are available for Windows on PyPI
- Fallback: Use `whisper` (OpenAI's original) which also has Windows wheels
- Last resort: Fall back to browser-native Web Speech API (already working in Standard mode) — transcribe on frontend, send transcript instead of audio

### Risk 2: Ollama latency too high for conversational feel
**Likelihood:** Medium
**Impact:** Medium — unnatural pauses
**Mitigation:**
- `num_predict: 512` caps response length
- Temperature 0.4 keeps responses focused
- Show "thinking" animation on avatar during processing
- If >10s, show "Thinking..." text to user
- Cache: if same question pattern, reuse recent response

### Risk 3: Morph target animation looks uncanny
**Likelihood:** Low-Medium
**Impact:** Medium
**Mitigation:**
- Primitive geometry is intentionally stylized (not realistic)
- Keep morph target transitions smooth with lerp interpolation
- Reduce morph intensity if needed
- SVG fallback always available (existing InterviewerAvatar)

### Risk 4: MediaRecorder not supported in browser
**Likelihood:** Low
**Impact:** High — no voice input
**Mitigation:**
- MediaRecorder is supported in Chrome 47+, Edge 79+, Firefox 25+
- Show clear message: "Voice conversation requires Chrome or Edge"
- Provide typed answer fallback: text input appears alongside 3D avatar

### Risk 5: Audio format incompatibility between MediaRecorder and faster-whisper
**Likelihood:** Low-Medium
**Impact:** Medium
**Mitigation:**
- Request `audio/webm;codecs=opus` (most common, well-supported)
- faster-whisper handles webm via ffmpeg (bundled with ctranslate2)
- Test with webm, ogg, wav formats
- If webm fails, try recording as wav (larger but universal)

### Risk 6: Conversation goes off-track (LLM hallucination, irrelevant questions)
**Likelihood:** Low
**Impact:** Medium
**Mitigation:**
- `plannedQuestions` provides guardrails — LLM should follow them
- `maxFollowUps: 2` prevents endless loops on one topic
- `done: true` from LLM or reaching question count ends conversation
- System prompt constrains behavior

### Risk 7: faster-whisper model download fails (no internet)
**Likelihood:** Low
**Impact:** High
**Mitigation:**
- Model is downloaded once and cached locally (~150MB for base)
- Document the cache path: `~/.cache/huggingface/hub/`
- Include model download in setup script
- Fallback: browser Web Speech API

---

## Testing Checklist

### Backend (AI Service)
- [ ] `POST /api/ai/transcribe` with webm audio → returns transcript
- [ ] `POST /api/ai/transcribe` with empty file → returns error
- [ ] `POST /api/ai/transcribe` with wav audio → returns transcript
- [ ] `POST /api/ai/converse` with valid payload → returns reaction + nextQuestion
- [ ] `POST /api/ai/converse` with empty history → starts fresh conversation
- [ ] `POST /api/ai/converse` when Ollama is down → returns fallback response
- [ ] `POST /api/ai/speak` with `emotion: "impressed"` → different pitch than neutral
- [ ] `POST /api/ai/speak` with `emotion: "thoughtful"` → slower rate
- [ ] Whisper model loads correctly on first call (cold start ~5s, warm <1s)
- [ ] Ollama URL configurable via env var (verify old hardcoded path no longer used)

### Backend (Node.js)
- [ ] `POST /api/interviews/action/converse` proxied correctly
- [ ] `POST /api/interviews/action/converse` requires auth token
- [ ] `POST /api/interviews` accepts `interviewMode` field
- [ ] Interview model stores `interviewMode`

### Frontend — Types & Config
- [ ] TypeScript compiles without errors (`npm run typecheck`)
- [ ] `config.avatar3D` loads from env

### Frontend — AudioRecorder
- [ ] `createAudioRecorder.startRecording()` requests mic permission
- [ ] `createAudioRecorder.stop()` returns audio/webm Blob
- [ ] Handles mic permission denied gracefully
- [ ] Handles multiple start/stop cycles without memory leaks

### Frontend — useConversationLoop
- [ ] Full cycle works: speak → listen → transcribe → converse → speak
- [ ] Timed out after 45s of silence → moves to next question
- [ ] `done: true` from converse → ends interview
- [ ] Error in transcribe → shows error, allows retry or skip
- [ ] Error in converse → uses fallback question, continues
- [ ] `skipTurn()` works at any point in the cycle
- [ ] Mute toggle stops avatar audio but continues loop
- [ ] Conversation history accumulates correctly

### Frontend — InterviewerAvatar3D
- [ ] Renders in R3F Canvas without errors
- [ ] Idle state: breathing animation visible (body scale oscillation)
- [ ] Idle state: random blinking occurs
- [ ] Speaking state: mouth morphs follow viseme timeline
- [ ] Speaking state: head nods slightly
- [ ] Listening state: head tilts, brow raises
- [ ] Expression changes when emotion prop changes
- [ ] Cleanup: no WebGL context leaks on unmount
- [ ] Performance: 60fps on mid-range hardware (GTX 1060 / integrated)

### Frontend — Interview Setup
- [ ] Mode toggle appears between Standard and Conversational
- [ ] Selecting Conversational passes mode to API
- [ ] Coding type disabled when Conversational selected (voice-only)
- [ ] "Conversational" description mentions 3D avatar

### Frontend — Interview Page
- [ ] Conversational mode renders 3D avatar instead of SVG
- [ ] Conversational mode shows live transcript
- [ ] Conversational mode shows reaction text
- [ ] Conversational mode auto-advances through turns
- [ ] Conversational mode submits correctly on completion
- [ ] Result page shows conversational interview data

### Integration (End-to-End)
- [ ] Full conversational interview from start to finish
- [ ] Avatar speaks → candidate answers → avatar reacts → next question
- [ ] 5-question conversational interview completes in ~5-8 minutes
- [ ] Scores are computed and visible on result page
- [ ] Conversation history persisted in interview record
- [ ] Standard mode still works unchanged
- [ ] Can switch between modes without breaking anything

### Edge Cases
- [ ] Candidate speaks for 45 seconds straight → timeout handled
- [ ] Candidate says nothing for entire interview → skipped gracefully
- [ ] Network drops mid-conversation → error shown, can retry
- [ ] Ollama crashes mid-conversation → fallback responses used
- [ ] Browser tab loses focus → recording continues or pauses gracefully
- [ ] Multiple rapid clicks on skip → debounced, no duplicate turns
