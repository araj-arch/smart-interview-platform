"""Emotion + face analysis service.

This service is intentionally ISOLATED so that a failure in DeepFace or
MediaPipe can never crash the whole FastAPI application:

  - If no face is found            -> {"success": false, "faceDetected": false}
  - If DeepFace fails              -> {"success": false, "emotion": "unknown",
                                       "message": "Emotion detection temporarily unavailable"}
  - If MediaPipe fails             -> {"success": false, "faceDetected": false}

The interview always continues even when this service fails.
"""

import base64
import cv2
import numpy as np

# ---------------------------------------------------------------------------
# MediaPipe face mesh (lazy singleton)
# ---------------------------------------------------------------------------
_face_mesh = None
_FACE_MESH_ERROR = None


def _get_face_mesh():
    global _face_mesh, _FACE_MESH_ERROR
    if _face_mesh is not None:
        return _face_mesh, None
    if _FACE_MESH_ERROR is not None:
        return None, _FACE_MESH_ERROR
    try:
        import mediapipe as mp

        _face_mesh = mp.solutions.face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.5,
        )
        return _face_mesh, None
    except Exception as err:  # pragma: no cover - defensive
        _FACE_MESH_ERROR = str(err)
        return None, _FACE_MESH_ERROR


# ---------------------------------------------------------------------------
# DeepFace (lazy singleton with graceful failure state)
# ---------------------------------------------------------------------------
_deepface_available = None  # None = not tested yet, True/False after first attempt
_DeepFace = None


def _get_deepface():
    global _deepface_available, _DeepFace
    if _deepface_available is True:
        return _DeepFace
    if _deepface_available is False:
        return None
    try:
        from deepface import DeepFace

        _DeepFace = DeepFace
        _deepface_available = True
        return _DeepFace
    except Exception as err:  # pragma: no cover - defensive
        print("DeepFace failed to initialize:", err)
        _deepface_available = False
        return None


def _analyze_emotion_deepface(rgb_image):
    """Run DeepFace emotion analysis. Never raises; returns dict or None."""
    df = _get_deepface()
    if df is None:
        return None
    try:
        # detector_backend='opencv' avoids extra model downloads and keeps
        # emotion analysis fast on CPU.
        result = df.analyze(
            img_path=rgb_image,
            actions=["emotion"],
            enforce_detection=False,
            detector_backend="opencv",
            silent=True,
        )
        if isinstance(result, list):
            result = result[0] if result else None
        if not result:
            return None
        return {
            "emotion": str(result.get("dominant_emotion", "unknown")).lower(),
            "confidence": float(result.get("emotion", {}).get(result.get("dominant_emotion", ""), 0) or 0),
        }
    except Exception as err:
        print("DeepFace analysis failed:", err)
        _deepface_available = False
        return None


# ---------------------------------------------------------------------------
# Gaze / face direction estimation (approximate, heuristic)
# ---------------------------------------------------------------------------
def _estimate_face_metrics(landmarks, w, h):
    """Estimate face direction + basic eye contact from MediaPipe landmarks.

    Returns a dict with:
      faceDirection   center / left / right / up / down
      eyeContact      "good" | "needs_improvement"
      gazeHorizontal  -1..1
      gazeVertical    -1..1
    """
    xs = [lm.x for lm in landmarks]
    ys = [lm.y for lm in landmarks]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    box_w = max(max_x - min_x, 1e-6)
    box_h = max(max_y - min_y, 1e-6)
    box_cx = (min_x + max_x) / 2
    box_cy = (min_y + max_y) / 2

    nose = landmarks[1]
    gaze_h = (nose.x - box_cx) / (box_w / 2)
    gaze_v = (nose.y - box_cy) / (box_h / 2)

    direction = "center"
    if abs(gaze_h) < 0.12 and abs(gaze_v) < 0.15:
        direction = "center"
    elif abs(gaze_v) > abs(gaze_h) * 1.3 and abs(gaze_v) >= 0.15:
        direction = "up" if gaze_v < 0 else "down"
    else:
        direction = "left" if gaze_h < 0 else "right"

    eye_contact = "good" if abs(gaze_h) <= 0.2 and abs(gaze_v) <= 0.22 else "needs_improvement"

    return {
        "faceDirection": direction,
        "eyeContact": eye_contact,
        "gazeHorizontal": round(float(np.clip(gaze_h, -1, 1)), 3),
        "gazeVertical": round(float(np.clip(gaze_v, -1, 1)), 3),
    }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------
def decode_image(base64_str):
    """Decode a base64 image (with or without a data-url prefix) to BGR numpy array."""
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


def analyze_frame(base64_str):
    """Analyze one webcam frame.

    Returns a dict with success flag. Always returns without raising.
    """
    img = decode_image(base64_str)
    if img is None:
        return {"success": False, "faceDetected": False, "message": "Could not decode image"}

    h, w = img.shape[:2]
    face_mesh, mesh_error = _get_face_mesh()

    if face_mesh is None:
        return {
            "success": False,
            "faceDetected": False,
            "message": "Face analysis is temporarily unavailable",
        }

    try:
        results = face_mesh.process(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    except Exception as err:
        print("MediaPipe processing failed:", err)
        return {"success": False, "faceDetected": False, "message": "Face analysis error"}

    if not results or not results.multi_face_landmarks:
        return {"success": False, "faceDetected": False, "message": "No face detected"}

    landmarks = results.multi_face_landmarks[0].landmark
    metrics = _estimate_face_metrics(landmarks, w, h)

    emotion = None
    try:
        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        emotion = _analyze_emotion_deepface(rgb)
    except Exception as err:
        print("Emotion analysis failed:", err)

    if emotion is None:
        return {
            "success": False,
            "faceDetected": True,
            "emotion": "unknown",
            "confidence": 0,
            "message": "Emotion detection temporarily unavailable",
            "faceDirection": metrics["faceDirection"],
            "eyeContact": metrics["eyeContact"],
            "gazeHorizontal": metrics["gazeHorizontal"],
            "gazeVertical": metrics["gazeVertical"],
        }

    return {
        "success": True,
        "faceDetected": True,
        "emotion": emotion["emotion"],
        "confidence": round(emotion["confidence"], 4),
        "faceDirection": metrics["faceDirection"],
        "eyeContact": metrics["eyeContact"],
        "gazeHorizontal": metrics["gazeHorizontal"],
        "gazeVertical": metrics["gazeVertical"],
        "message": "ok",
    }
