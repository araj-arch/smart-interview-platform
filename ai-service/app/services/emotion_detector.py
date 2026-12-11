"""Emotion + face analysis service (no TensorFlow required).

Why this is written the way it is
---------------------------------
The original implementation used MediaPipe (face mesh) and DeepFace (emotion).
Both import TensorFlow at runtime, and TensorFlow's native DLL can be blocked
by a Windows Application Control policy, which made *every* frame fail with
"Face analysis is temporarily unavailable".

This version uses only OpenCV + onnxruntime:

  - Face / eye / smile detection : OpenCV Haar cascades (bundled with opencv)
  - Emotion classification       : a small FER+ ONNX model (64x64 grayscale)

Nothing here raises: if a dependency or the model is missing the detector
degrades to a smile-based heuristic, and the interview always continues.

Result contract (consumed by the frontend and the interview summary):
  {
    "success": bool,
    "faceDetected": bool,
    "emotion": "neutral" | "happy" | "sad" | "angry" | "fear" |
               "disgust" | "surprise" | "contempt" | "unknown",
    "confidence": 0..100   (engagement/confidence percentage shown in the UI),
    "faceDirection": "center" | "left" | "right" | "up" | "down",
    "eyeContact": "good" | "needs_improvement",
    "gazeHorizontal": -1..1,
    "gazeVertical": -1..1,
    "message": str
  }
"""

import base64
import os
import threading

import cv2
import numpy as np

# ---------------------------------------------------------------------------
# Model + labels
# ---------------------------------------------------------------------------

_MODEL_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "models",
    "emotion-ferplus-8.onnx",
)

_MODEL_URL = (
    "https://github.com/onnx/models/raw/main/validated/vision/"
    "body_analysis/emotion_ferplus/model/emotion-ferplus-8.onnx"
)

# FER+ output order, mapped to the vocabulary the backend scores use
# (computeEmotionScore expects happy / sad / angry / fear / disgust).
_FER_LABELS = [
    "neutral", "happy", "surprise", "sad",
    "angry", "disgust", "fear", "contempt",
]

# ---------------------------------------------------------------------------
# Lazy singletons
# ---------------------------------------------------------------------------

_lock = threading.Lock()

_cascades = None
_cascades_error = None

_session = None
_session_loaded = False
_model_download_attempted = False


def _load_cascades():
    """Load the Haar cascades once. Returns (dict, error)."""
    global _cascades, _cascades_error
    if _cascades is not None:
        return _cascades, None
    if _cascades_error is not None:
        return None, _cascades_error
    try:
        base = cv2.data.haarcascades
        face = cv2.CascadeClassifier(os.path.join(base, "haarcascade_frontalface_default.xml"))
        eye = cv2.CascadeClassifier(os.path.join(base, "haarcascade_eye.xml"))
        smile = cv2.CascadeClassifier(os.path.join(base, "haarcascade_smile.xml"))
        if face.empty():
            raise RuntimeError("haarcascade_frontalface_default.xml failed to load")
        _cascades = {"face": face, "eye": eye, "smile": smile}
        return _cascades, None
    except Exception as err:  # pragma: no cover - defensive
        _cascades_error = str(err)
        print("OpenCV cascades failed to load:", err)
        return None, _cascades_error


def _download_model():
    """Fetch the ONNX model once if it is missing. Never raises."""
    global _model_download_attempted
    if _model_download_attempted:
        return
    _model_download_attempted = True
    try:
        if os.path.exists(_MODEL_PATH) and os.path.getsize(_MODEL_PATH) > 1_000_000:
            return
        os.makedirs(os.path.dirname(_MODEL_PATH), exist_ok=True)
        import httpx

        tmp = _MODEL_PATH + ".part"
        print("Downloading FER+ emotion model...")
        with httpx.stream("GET", _MODEL_URL, follow_redirects=True, timeout=180.0) as resp:
            resp.raise_for_status()
            with open(tmp, "wb") as fh:
                for chunk in resp.iter_bytes():
                    fh.write(chunk)
        os.replace(tmp, _MODEL_PATH)
        print("Emotion model ready:", _MODEL_PATH)
    except Exception as err:  # pragma: no cover - defensive
        print("Could not download emotion model:", err)


def _get_session():
    """Load the ONNX inference session once. Returns None when unavailable."""
    global _session, _session_loaded
    if _session_loaded:
        return _session
    with _lock:
        if _session_loaded:
            return _session
        _session_loaded = True
        try:
            if not os.path.exists(_MODEL_PATH):
                _download_model()
            if not os.path.exists(_MODEL_PATH):
                return None
            import onnxruntime as ort

            opts = ort.SessionOptions()
            opts.intra_op_num_threads = 1
            opts.inter_op_num_threads = 1
            opts.log_severity_level = 3
            _session = ort.InferenceSession(
                _MODEL_PATH, sess_options=opts, providers=["CPUExecutionProvider"]
            )
        except Exception as err:  # pragma: no cover - defensive
            print("Emotion ONNX model unavailable:", err)
            _session = None
        return _session


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def decode_image(base64_str):
    """Decode a base64 image (with or without a data-url prefix) to BGR ndarray."""
    if not base64_str:
        return None
    if base64_str.startswith("data:"):
        base64_str = base64_str.split(",", 1)[-1]
    try:
        raw = base64.b64decode(base64_str)
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
        return img
    except Exception:
        return None


def _softmax(logits):
    shifted = logits - np.max(logits)
    exp = np.exp(shifted)
    total = exp.sum()
    return exp / total if total else exp


def _classify_emotion(face_gray):
    """Return (label, probability 0..1) from the FER+ model, or (None, 0)."""
    session = _get_session()
    if session is None:
        return None, 0.0
    try:
        face = cv2.resize(face_gray, (64, 64), interpolation=cv2.INTER_AREA)
        tensor = face.astype(np.float32).reshape(1, 1, 64, 64)
        outputs = session.run(None, {"Input3": tensor})
        scores = np.asarray(outputs[0]).reshape(-1)
        if scores.size != len(_FER_LABELS):
            return None, 0.0
        # Some exports return probabilities, others logits.
        if scores.min() < 0 or abs(float(scores.sum()) - 1.0) > 0.02:
            scores = _softmax(scores)
        index = int(np.argmax(scores))
        return _FER_LABELS[index], float(scores[index])
    except Exception as err:  # pragma: no cover - defensive
        print("Emotion inference failed:", err)
        return None, 0.0


def _largest(boxes):
    best = None
    for (x, y, w, h) in boxes:
        if best is None or w * h > best[2] * best[3]:
            best = (x, y, w, h)
    return best


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def analyze_frame(base64_str):
    """Analyze one webcam frame. Always returns a dict, never raises."""
    img = decode_image(base64_str)
    if img is None:
        return {
            "success": False,
            "faceDetected": False,
            "emotion": "unknown",
            "confidence": 0,
            "message": "Could not decode image",
        }

    cascades, cascade_error = _load_cascades()
    if cascades is None:
        return {
            "success": False,
            "faceDetected": False,
            "emotion": "unknown",
            "confidence": 0,
            "message": "Face analysis is unavailable",
        }

    frame_h, frame_w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gray = cv2.equalizeHist(gray)

    # Downscale large frames for speed, then map the box back.
    scale = 1.0
    work = gray
    if frame_w > 640:
        scale = 640.0 / frame_w
        work = cv2.resize(gray, (640, int(frame_h * scale)), interpolation=cv2.INTER_AREA)

    faces = cascades["face"].detectMultiScale(
        work, scaleFactor=1.1, minNeighbors=5, minSize=(60, 60)
    )
    face = _largest([tuple(int(v / scale) for v in box) for box in faces]) if len(faces) else None

    if face is None:
        return {
            "success": False,
            "faceDetected": False,
            "emotion": "unknown",
            "confidence": 0,
            "message": "No face detected",
        }

    x, y, w, h = face
    x = max(0, x)
    y = max(0, y)
    roi = gray[y:y + h, x:x + w]
    if roi.size == 0:
        return {
            "success": False,
            "faceDetected": False,
            "emotion": "unknown",
            "confidence": 0,
            "message": "No face detected",
        }

    # --- eyes (upper 60% of the face) -------------------------------------
    upper = roi[: max(1, int(h * 0.6)), :]
    eyes = cascades["eye"].detectMultiScale(
        upper, scaleFactor=1.1, minNeighbors=6, minSize=(max(12, w // 12), max(12, w // 12))
    )
    eye_count = len(eyes)

    # --- smile (lower half) ----------------------------------------------
    lower = roi[int(h * 0.55):, :]
    smiles = cascades["smile"].detectMultiScale(
        lower, scaleFactor=1.7, minNeighbors=20, minSize=(max(20, w // 5), max(20, w // 5))
    )
    smiling = len(smiles) > 0

    # --- emotion ----------------------------------------------------------
    emotion, probability = _classify_emotion(roi)
    if emotion is None:
        # Degraded mode: no model -> smile heuristic so feedback still moves.
        emotion = "happy" if smiling else "neutral"
        probability = 0.55 if smiling else 0.4
    elif smiling and emotion == "neutral" and probability < 0.75:
        emotion = "happy"
        probability = max(probability, 0.6)

    # --- head position / gaze approximation ------------------------------
    cx = (x + w / 2) / frame_w
    cy = (y + h / 2) / frame_h
    gaze_h = float(np.clip((cx - 0.5) * 2, -1, 1))
    gaze_v = float(np.clip((cy - 0.5) * 2, -1, 1))

    if abs(gaze_h) < 0.18 and abs(gaze_v) < 0.22:
        direction = "center"
    elif abs(gaze_v) > abs(gaze_h) * 1.3 and abs(gaze_v) >= 0.2:
        direction = "up" if gaze_v < 0 else "down"
    else:
        direction = "left" if gaze_h < 0 else "right"

    eye_contact = (
        "good"
        if eye_count >= 1 and abs(gaze_h) <= 0.28 and abs(gaze_v) <= 0.32
        else "needs_improvement"
    )

    # --- confidence / engagement percentage (0-100) -----------------------
    centered = max(0.0, 1.0 - (abs(gaze_h) + abs(gaze_v)))
    eyes_score = min(eye_count, 2) / 2.0
    confidence = (0.45 * probability + 0.30 * eyes_score + 0.25 * centered) * 100
    confidence = int(round(max(0.0, min(100.0, confidence))))

    return {
        "success": True,
        "faceDetected": True,
        "emotion": emotion,
        "confidence": confidence,
        "faceDirection": direction,
        "eyeContact": eye_contact,
        "gazeHorizontal": round(gaze_h, 3),
        "gazeVertical": round(gaze_v, 3),
        "message": "ok",
    }
