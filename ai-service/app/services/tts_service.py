"""Text-to-speech service using edge-tts (Microsoft Edge free TTS).

Generates audio + estimated viseme timeline for lip-sync.
No API keys required.

WordBoundary events are not reliably available from edge-tts,
so we estimate viseme timing by distributing words across the
sentence duration proportional to their character count.
"""

import base64
import edge_tts

# Map common English phonemes/letters to viseme shapes (0-6)
# 0=closed, 1=neutral, 2=slight-open, 3=open, 4=wide, 5=round, 6=wide-round
_VOWEL_VISEMES = {
    "a": 3, "e": 2, "i": 4, "o": 5, "u": 6,
    "ä": 3, "ö": 5, "ü": 6, "á": 3, "é": 2, "í": 4, "ó": 5, "ú": 6,
}

_CONSONANT_VISEMES = {
    "b": 1, "p": 1, "m": 1,
    "f": 2, "v": 2,
    "t": 2, "d": 2, "n": 2,
    "s": 2, "z": 2,
    "sh": 2, "zh": 2,
    "k": 2, "g": 2,
    "w": 6, "wh": 6,
    "r": 3, "l": 3,
    "y": 4,
    "j": 2, "ch": 2,
}

_DEFAULT_VISEME = 1


def _word_to_visemes(word: str) -> list[int]:
    """Convert a word to a sequence of viseme shapes."""
    word = word.lower().strip()
    if not word:
        return [_DEFAULT_VISEME]

    visemes = []
    i = 0
    while i < len(word):
        if i + 1 < len(word):
            bigram = word[i : i + 2]
            if bigram in _CONSONANT_VISEMES:
                visemes.append(_CONSONANT_VISEMES[bigram])
                i += 2
                continue
        char = word[i]
        if char in _VOWEL_VISEMES:
            visemes.append(_VOWEL_VISEMES[char])
        elif char in _CONSONANT_VISEMES:
            visemes.append(_CONSONANT_VISEMES[char])
        elif char.isalpha():
            visemes.append(_DEFAULT_VISEME)
        i += 1

    return visemes if visemes else [_DEFAULT_VISEME]


def _estimate_visemes(text: str, total_duration_ms: int) -> list[dict]:
    """Build a viseme timeline by distributing words across the duration."""
    import re
    words = re.findall(r"[a-zA-Z']+", text)
    if not words:
        return [{"time": 0.0, "shape": 1}]

    # Total alpha characters across all words (for proportional timing)
    total_chars = sum(len(w) for w in words)
    if total_chars == 0:
        return [{"time": 0.0, "shape": 1}]

    # Leave a small padding at start and end
    usable_ms = max(total_duration_ms - 200, 100)
    current_ms = 100.0  # start 100ms in

    visemes = []
    for word in words:
        word_visemes = _word_to_visemes(word)
        word_ms = (len(word) / total_chars) * usable_ms
        per_shape_ms = word_ms / max(len(word_visemes), 1)

        for shape in word_visemes:
            visemes.append({
                "time": round(current_ms, 1),
                "shape": shape,
            })
            current_ms += per_shape_ms

    return visemes


_EMOTION_VOICE_MAP = {
    "encouraging": "en-US-AvaNeural",
    "impressed": "en-US-AvaNeural",
    "happy": "en-US-AvaNeural",
    "thoughtful": "en-US-GuyNeural",
    "concerned": "en-US-GuyNeural",
    "neutral": "en-US-AvaNeural",
}

# SSML prosody adjustments per emotion (rate, pitch)
_EMOTION_PROSODY = {
    "encouraging": {"rate": "+5%", "pitch": "+2Hz"},
    "impressed": {"rate": "+0%", "pitch": "+4Hz"},
    "happy": {"rate": "+5%", "pitch": "+3Hz"},
    "thoughtful": {"rate": "-5%", "pitch": "-1Hz"},
    "concerned": {"rate": "-3%", "pitch": "-2Hz"},
    "neutral": {"rate": "+0%", "pitch": "+0Hz"},
}


async def generate_speech(text: str, voice: str = "en-US-AvaNeural", emotion: str = "neutral") -> dict:
    """Generate speech audio and viseme timeline.

    Args:
        text: The text to speak.
        voice: Edge-TTS voice name. Overridden by emotion if a mapping exists.
        emotion: Emotion label that adjusts voice selection and prosody.

    Returns:
        {
            "audio_bytes": bytes,
            "visemes": [{"time": float, "shape": int}],
            "duration_ms": int,
        }
    """
    effective_voice = _EMOTION_VOICE_MAP.get(emotion, voice)
    prosody = _EMOTION_PROSODY.get(emotion, _EMOTION_PROSODY["neutral"])

    communicate = edge_tts.Communicate(text, effective_voice, rate=prosody["rate"], pitch=prosody["pitch"])

    audio_chunks = []
    total_duration_ns = 0

    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_chunks.append(chunk["data"])
        elif chunk["type"] == "SentenceBoundary":
            total_duration_ns += chunk.get("duration", 0)

    audio_bytes = b"".join(audio_chunks)

    # Convert sentence duration from 100ns units to ms
    duration_ms = int(total_duration_ns / 10000) if total_duration_ns else max(len(text) * 80, 1000)

    # Build viseme timeline from text analysis
    visemes = _estimate_visemes(text, duration_ms)

    return {
        "audio_bytes": audio_bytes,
        "visemes": visemes,
        "duration_ms": duration_ms,
    }
