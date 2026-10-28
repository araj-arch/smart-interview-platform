# Smart Interview Preparation Platform

A college mini project that helps students practice for technical interviews with AI-powered
feedback. Upload your resume, answer resume-based questions, and get scored on your answers,
emotion and eye contact - all running **locally on Windows** with no cloud APIs and no Docker
required.

![Architecture](docs/architecture.md)

## Features

- **Resume-based questions** - Upload a PDF resume. A FastAPI service (spaCy + PyMuPDF) extracts
  your skills, projects and experience, and generates interview questions around them.
- **AI answer analysis** - Every answer is scored for *relevance*, *communication* and
  *technical* depth using a local spaCy NLP pipeline.
- **Emotion & eye-contact tracking** - The webcam feed is analyzed live with MediaPipe (face
  landmarks / gaze) and DeepFace (emotion). If the camera or AI service is unavailable, the app
  degrades gracefully instead of breaking.
- **Overall interview score** - Communication, confidence, technical and emotion scores are
  combined into an overall score (0-100).
- **Detailed feedback** - After each interview you get strengths, weaknesses and actionable
  suggestions.
- **Dashboard & history** - Track your average, highest and latest scores over time with
  charts (Chart.js).
- **Demo mode** - Optional "Try the demo" buttons that log in with a demo account so evaluators
  can try the app without creating an account.

## Project structure

```
smart-interview-platform/
├── frontend/      # React + TypeScript + Vite + Tailwind CSS (port 5173)
├── backend/       # Node.js + Express + MongoDB (port 5000)
├── ai-service/    # Python + FastAPI + spaCy + MediaPipe + DeepFace (port 8000)
├── docs/          # Additional documentation
└── uploads/       # Temporary resume uploads (auto-cleaned)
```

Three processes talk to each other:

```
Browser (React :5173)
   ├── API calls ───────────────► Express backend (:5000) ──► MongoDB (:27017)
   └── Direct AI calls ────────► FastAPI AI service (:8000)
```

The frontend calls the FastAPI service **directly** for the two real-time features (answer
analysis and emotion detection). The Express backend calls FastAPI for resume parsing, question
generation and final feedback. If the AI service is offline, the backend falls back to a built-in
question bank and feedback generator so the app still works.

## Tech stack

| Layer      | Technology |
|------------|-----------|
| Frontend   | React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, Axios, Chart.js, React Webcam |
| Backend    | Node.js 20 LTS, Express 4, Mongoose 8, JWT, bcryptjs, Multer, Helmet |
| AI service | Python 3.12, FastAPI, Uvicorn, spaCy 3.8, PyMuPDF, MediaPipe 0.10, DeepFace 0.0.93, TensorFlow 2.18 |
| Database   | MongoDB Community Edition (local) |

## Requirements

- Windows 10 or 11 (64-bit)
- [Python 3.12](https://www.python.org/downloads/) (check with `python --version`)
- [Node.js 20 LTS](https://nodejs.org/en/download) or newer (check with `node --version`)
- [MongoDB Community Edition](https://www.mongodb.com/try/download/community) running on `127.0.0.1:27017`

> Everything is designed to be installed with stable, pinned versions. Follow
> **[SETUP-WINDOWS.md](SETUP-WINDOWS.md)** for the complete, tested step-by-step guide
> including troubleshooting for the Python/CV packages.

## Quick start

### 1. Start MongoDB

Install MongoDB Community Edition and make sure the `MongoDB` service is running, or run:

```
"C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --dbpath C:\data\db
```

### 2. Backend (port 5000)

```bash
cd backend
copy .env.example .env      # then edit JWT_SECRET if you want
npm install
npm run dev
```

### 3. AI service (port 8000)

```bash
cd ai-service
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

> First run downloads the spaCy English model (setup in `requirements.txt`) and the DeepFace
> emotion model weights (downloaded automatically on first emotion analysis). Internet is only
> needed for these one-time downloads.

### 4. Frontend (port 5173)

```bash
cd frontend
copy .env.example .env      # demo mode is enabled by default
npm install
npm run dev
```

Open **http://127.0.0.1:5173** and either create an account or click **Try the demo**.

## Environment variables

### frontend/.env

| Variable            | Default                          | Description |
|---------------------|----------------------------------|-------------|
| `VITE_API_URL`      | `http://127.0.0.1:5000/api`      | Express backend base URL |
| `VITE_AI_URL`       | `http://127.0.0.1:8000/api/ai`   | FastAPI AI service base URL |
| `VITE_DEMO_MODE`    | `true`                           | Shows "Try the demo" buttons |
| `VITE_DEMO_EMAIL`   | `demo@example.com`               | Demo account email (auto-created) |
| `VITE_DEMO_PASSWORD`| `DemoPass123!`                   | Demo account password |

### backend/.env

| Variable           | Default                                        | Description |
|--------------------|------------------------------------------------|-------------|
| `PORT`             | `5000`                                         | Backend port |
| `MONGO_URI`        | `mongodb://127.0.0.1:27017/smart_interview`    | MongoDB connection string |
| `JWT_SECRET`       | `dev_secret_change_me`                         | JWT signing secret (change in production) |
| `AI_SERVICE_URL`   | `http://127.0.0.1:8000`                        | FastAPI base URL |

### ai-service/.env

| Variable   | Default | Description      |
|------------|---------|------------------|
| `AI_PORT`  | `8000`  | FastAPI port (used only if you run via `main.py`) |

## API endpoints

### Express backend (`/api`)

| Method | Endpoint                  | Auth | Description |
|--------|---------------------------|------|-------------|
| GET    | `/health`                 | No   | Health check |
| POST   | `/auth/signup`            | No   | Create account `{name, email, password}` |
| POST   | `/auth/login`             | No   | Log in `{email, password}` → `{token, user}` |
| GET    | `/auth/me`                | Yes  | Current user |
| POST   | `/resume/upload`          | Yes  | Upload PDF resume (multipart field `resume`, ≤ 5 MB) |
| GET    | `/resume`                 | Yes  | Current resume + parsed data |
| POST   | `/interviews`             | Yes  | Create interview `{count: 5\|10\|15}` |
| GET    | `/interviews`             | Yes  | List interviews (history) |
| GET    | `/interviews/:id`         | Yes  | Interview detail + feedback |
| POST   | `/interviews/:id/complete`| Yes  | Submit answers + emotion/eye-contact summaries |
| GET    | `/dashboard`              | Yes  | Statistics + score history |

### FastAPI AI service (`/api/ai`)

| Method | Endpoint               | Description |
|--------|------------------------|-------------|
| GET    | `/health`              | Health check |
| POST   | `/parse-resume`        | Parse a PDF resume (multipart field `file`) |
| POST   | `/generate-questions`  | Generate questions from resume data `{resume, count}` |
| POST   | `/analyze-answer`      | Score an answer `{question, answer}` |
| POST   | `/emotion`             | Analyze a base64 image `{image}` |
| POST   | `/generate-feedback`   | Build strengths/weaknesses/suggestions |

## Database structure

MongoDB database `smart_interview` with three collections:

- **users** - `name`, `email`, `password` (bcrypt-hashed), `resume` (file + parsed data)
- **interviews** - `userId`, `questions[]`, `answers[]`, `scores` (communication, confidence,
  technical, emotion, overall), `emotionSummary`, `eyeContactSummary`, `status`
  (`in_progress`/`completed`), `date`, `duration`
- **feedbacks** - `interviewId`, dimension scores, `strengths[]`, `weaknesses[]`,
  `suggestions[]`

## Demo mode

With `VITE_DEMO_MODE=true`:

- The landing and login pages show a **Try the demo** button.
- Clicking it signs in with `VITE_DEMO_EMAIL` / `VITE_DEMO_PASSWORD`. The account is created
  automatically the first time it is used.
- A **DEMO MODE** badge appears in the top navigation.
- If the user has no resume, the interview uses a general question bank, so the app is fully
  explorable without uploading anything.

## Troubleshooting (short version)

See **[SETUP-WINDOWS.md](SETUP-WINDOWS.md)** for detailed fixes. Common issues:

- **Port already in use** - `127.0.0.1:5000`, `8000` or `5173`. Close the process using the port.
- **MongoDB connection error** - make sure MongoDB is installed and running on `27017`.
- **Emotion shows "unavailable"** - the DeepFace model weights download once on first use;
  you need internet for that first call. The app continues to work without emotion scores.
- **`pip install` fails on OpenCV/MediaPipe** - install the **64-bit** version of Python 3.12
  and run the commands exactly as shown in SETUP-WINDOWS.md.

## Limitations & future scope

- Emotion detection runs on a low-frequency snapshot (every ~3 s) to keep CPU/GPU usage low.
- Answers are scored by heuristics on top of spaCy; this is a college-project-grade analysis,
  not a replacement for human interviewers.
- DeepFace downloads model weights once (requires internet on first run).
- Possible future work: speech-to-text for verbal answers, a video playback of the interview,
  more question categories, and adaptive difficulty.

## License

MIT - free to use for academic purposes.
