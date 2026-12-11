# Emotion model

`emotion-ferplus-8.onnx` is the FER+ emotion classifier used by
`app/services/emotion_detector.py` (via `onnxruntime`).

- Input: `Input3`, shape `1 x 1 x 64 x 64`, float32 grayscale face crop
- Output: 8 scores in the order
  `neutral, happy, surprise, sad, angry, disgust, fear, contempt`
- Size: ~35 MB

The file is **not committed** (see `.gitignore`) to keep the repository small.
If it is missing, the AI service downloads it automatically on the first
emotion request from:

https://github.com/onnx/models/raw/main/validated/vision/body_analysis/emotion_ferplus/model/emotion-ferplus-8.onnx

To prefetch it manually:

```powershell
cd ai-service
venv\Scripts\python.exe -c "from app.services.emotion_detector import _get_session; _get_session()"
```

If the model is unavailable, emotion feedback degrades gracefully to a
smile-based heuristic (happy / neutral) instead of failing.
