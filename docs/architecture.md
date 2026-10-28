# Architecture

```
                         ┌──────────────────────────────────────────────┐
                         │               Browser (React)               │
                         │           http://127.0.0.1:5173             │
                         └───────┬─────────────────────────┬──────────┘
                                 │                         │
                    REST (Axios) │                         │ REST (Axios)
                                 ▼                         ▼
                  ┌──────────────────────┐   ┌──────────────────────────┐
                  │   Express backend    │   │  FastAPI AI service      │
                  │   http://127.0.0.1:5000   │  http://127.0.0.1:8000      │
                  │                      │   │                          │
                  │  JWT auth            │   │  /parse-resume  (PyMuPDF)│
                  │  resume storage      │   │  /generate-questions     │
                  │  interview CRUD      │   │    (spaCy + bank)        │
                  │  score calculation   │   │  /analyze-answer (spaCy) │
                  │  fallback question/  │   │  /emotion (MediaPipe +   │
                  │    feedback banks    │   │    DeepFace)             │
                  │                      │   │  /generate-feedback      │
                  └──────────┬───────────┘   └──────────────────────────┘
                             │
                    Mongoose / MongoDB
                             ▼
                  ┌──────────────────────┐
                  │   MongoDB            │
                  │   mongodb://127.0.0.1:27017  │
                  │   db: smart_interview │
                  └──────────────────────┘
```

## How a request flows

### Resume upload

1. Frontend uploads the PDF to `POST /api/resume/upload` (Express, Multer).
2. Express replies `202` immediately ("Parsing...").
3. Express forwards the buffer to FastAPI `POST /api/ai/parse-resume`.
4. FastAPI extracts text (PyMuPDF) and parses name/email/phone/skills/education/projects/
   experience (regex + spaCy).
5. Express stores the parsed data on the user document and deletes the temp file.
6. Frontend polls `GET /api/resume` until `parsed` appears.

### Question generation

1. Frontend calls `POST /api/interviews` with `{count}`.
2. If the user has parsed resume data, Express calls FastAPI `POST /api/ai/generate-questions`.
3. If FastAPI is unreachable or returns nothing, Express uses the built-in fallback question
   bank (mixed Technical / Resume-Based / HR questions).

### Live interview (answer + emotion)

- Answer: frontend calls FastAPI `POST /api/ai/analyze-answer` directly with the question and
  answer; it receives `{relevance, communication, technical}`. If the AI service is down, the
  frontend estimates scores locally so the flow never breaks.
- Emotion: the frontend captures a webcam frame every ~3 s, base64-encodes it, and sends it to
  FastAPI `POST /api/ai/emotion`. MediaPipe FaceMesh computes face/eye-gaze; DeepFace (with
  `detector_backend="opencv"`, `enforce_detection=False`) computes the emotion. If no face or no
  DeepFace, a graceful fallback response is returned.

### Completion

1. Frontend posts `POST /api/interviews/:id/complete` with the answers, duration and emotion /
   eye-contact summaries.
2. Express computes:
   - `communication`, `technical` = averages of the per-answer scores
   - `emotion` = `60 + 35*happyRatio - 55*negativeRatio` (clamped 0-100)
   - `confidence` = `goodRatio*35 + emotion*0.25 + communication*0.2 + completeness*20`
   - `overall` = average of the four dimensions
3. Express calls FastAPI `POST /api/ai/generate-feedback`; on failure it uses the built-in
   fallback feedback generator.
4. Feedback is saved to the `feedbacks` collection and returned with the completed interview.

## Service boundaries

| Responsibility | Owned by |
|----------------|----------|
| UI, routing, charts, webcam capture | Frontend |
| Auth, persistence, business rules, scoring | Backend |
| NLP / CV heavy lifting | AI service |
| Data storage | MongoDB |

## Why three services?

The project intentionally separates the *fast, real-time* AI work (answer analysis, emotion)
into a dedicated Python service (port 8000) that the browser calls directly, while the Node
backend (port 5000) owns authentication, persistence and scoring. This keeps each service simple,
matches the assignment's three-tier requirement, and lets either AI service or backend fail
without taking the whole app down (fallbacks are built in).
