# Smart Interview Preparation Platform - Windows Setup Guide

Complete, tested setup guide for Windows 10/11. Everything below was verified together, so
follow the order as written and use the pinned versions exactly.

## Step 1 - Install Python 3.12 (64-bit)

1. Download from <https://www.python.org/downloads/> (choose **Python 3.12.x**).
2. Run the installer.
3. **IMPORTANT:** check **"Add python.exe to PATH"** at the bottom of the first screen.
4. Click *Install Now*.
5. Verify:

```
python --version
python -m pip --version
```

Both must print. If `python` is not found, restart your terminal (or log off/on) so PATH is
refreshed.

## Step 2 - Install Node.js 20 LTS (or newer)

1. Download from <https://nodejs.org/en/download/> (choose **LTS**, version 20.x or newer).
2. Run the installer with default options.
3. Verify:

```
node --version
npm --version
```

> The project targets Node 20 LTS, but newer Node 22/24 also work.

## Step 3 - Install MongoDB Community Edition

1. Download the MSI from <https://www.mongodb.com/try/download/community>.
2. Run the installer with default options (keep "Install MongoDB as a Service" checked).
3. After install, start the service if it is not running:

```
net start MongoDB
```

Or open **Services** (`Win + R` → `services.msc`) → find **MongoDB Server (MongoDB)** →
**Start**.

4. Verify the database responds:

```
"C:\Program Files\MongoDB\Server\8.3\bin\mongosh.exe" --eval "db.runCommand({ping:1})"
```

Or, if MongoDB Shell (mongosh) is installed on your PATH:

```
mongosh --eval "db.runCommand({ping:1})"
```

You should see `{ ok: 1 }`.

> MongoDB Shell (mongosh) is **not bundled** with the MongoDB installer since version 6.0.
> Install it separately from <https://www.mongodb.com/try/download/shell> (choose the Windows
> x64 MSI) if you want to run mongosh commands like the checks below.

> If you do not want MongoDB as a service, run it manually instead:
>
> ```
> mkdir C:\data\db
> "C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --dbpath C:\data\db
> ```

## Step 4 - Get the project

Place the `smart-interview-platform` folder somewhere easy to reach, e.g.
`C:\Users\<you>\Documents\smart-interview-platform`.

You should see three folders: `frontend`, `backend`, `ai-service`.

## Step 5 - Start MongoDB (if running manually)

If you did not install it as a service, keep the `mongod` window from Step 3 open in a terminal.

## Step 6 - Set up the AI service (FastAPI, port 8000)

Open a terminal in the `ai-service` folder:

```
cd ai-service
python -m venv venv
venv\Scripts\activate
```

Your prompt should now start with `(venv)`.

Install the pinned dependencies (this takes a few minutes):

```
pip install -r requirements.txt
```

The file pins every package to a tested version. This includes spaCy's English model (downloaded
from GitHub during install).

> If this command fails, see the troubleshooting section at the bottom of this guide.

Create the environment file:

```
copy .env.example .env
```

Start the AI service:

```
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Verify it is up (in another terminal):

```
curl http://127.0.0.1:8000/api/ai/health
```

Expected: `{"success": true, "message": "AI service is running", ...}`

## Step 7 - Set up the backend (Express, port 5000)

Open a second terminal in the `backend` folder:

```
cd backend
copy .env.example .env
npm install
npm run dev
```

You should see `MongoDB connected` and `Server running on port 5000`.

Verify:

```
curl http://127.0.0.1:5000/api/health
```

Expected: `{"success": true, "message": "API is running", ...}`

## Step 8 - Set up the frontend (Vite, port 5173)

Open a third terminal in the `frontend` folder:

```
cd frontend
copy .env.example .env
npm install
npm run dev
```

You should see something like `Local: http://127.0.0.1:5173/`.

## Step 9 - Open the app

Open **http://127.0.0.1:5173** in Chrome/Edge.

You should now have **three terminals running** at the same time:

| Terminal | What runs        | URL               |
|----------|------------------|-------------------|
| 1        | AI service       | http://127.0.0.1:8000 |
| 2        | Backend          | http://127.0.0.1:5000 |
| 3        | Frontend (Vite)  | http://127.0.0.1:5173 |

## Step 10 - Create an account or use the demo

- Click **Sign up**, enter a name, email and password (at least 6 characters).
- OR click **Try the demo** (if demo mode is enabled - it is by default) which logs you in with
  `demo@example.com` / `DemoPass123!` and creates the account automatically on first use.

## Step 11 - Upload a resume (optional)

On the **Resume** page, upload a PDF (≤ 5 MB). After parsing, the extracted information is
shown. Interview questions will then be generated around your skills and projects.

If you do not upload a resume, interviews use a built-in general question bank.

## Step 12 - Take an interview

1. Click **New Interview**, pick **5 / 10 / 15** questions, and start.
2. **Allow camera access** when the browser asks. Emotion and eye-contact tracking use the
   webcam. If you deny it, the interview still works, just without emotion scores.
3. Type (and speak!) your answer for each question, then click **Save & next question**.
4. On the last question click **Finish interview**.

## Step 13 - View your result

You are taken to the **Result** page with:

- Overall score + dimension scores (communication, confidence, technical, emotion)
- Radar chart of your scores
- Strengths, weaknesses and suggestions
- Emotion breakdown and the per-question answer breakdown

The **Dashboard** shows your average / highest / latest scores and a progress chart. The
**History** page lists every interview.

## Step 14 - Stop the app

Press `Ctrl + C` in each terminal window to stop the frontend, backend and AI service.

## Step 15 - Useful checks

- **Is the AI service up?** `curl http://127.0.0.1:8000/api/ai/health`
- **Is the backend up?** `curl http://127.0.0.1:5000/api/health`
- **Is MongoDB up?** `mongosh --eval "db.runCommand({ping:1})"`
- **Demo account exists?** Try logging in with `demo@example.com` / `DemoPass123!`.

---

# Troubleshooting

### `pip` not found or `python` opens the Microsoft Store

- You installed 32-bit Python, or Python is not on PATH.
- Reinstall **64-bit Python 3.12** and check **"Add python.exe to PATH"**.
- Restart the terminal.

### `pip install -r requirements.txt` fails on NumPy / OpenCV / MediaPipe

The most common cause is 32-bit Python, or pip picking an incompatible pre-release.

1. Make sure you have 64-bit Python 3.12: `python -c "import struct; print(struct.calcsize('P') * 8)"` → `64`.
2. Make sure the venv was created *after* installing 64-bit Python:
   ```
   rm -rf venv            # Windows: rmdir /s venv
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   ```

### Error like `No matching distribution found for opencv-contrib-python==4.11.0.86`

- Update pip first: `python -m pip install --upgrade pip`
- Then retry the install.

### MediaPipe / OpenCV conflict (`module 'cv2' has no attribute ...`)

The requirements pin `opencv-python` and `opencv-contrib-python` to the **same** version
(4.11.0.86) so they coexist. Do not `pip install opencv-python` or `pip install mediapipe`
separately afterwards - reinstall from the requirements file:

```
pip install -r requirements.txt --upgrade
```

### Error: `You have tensorflow 2.18.0 and this requires tf-keras package`

This is expected on a broken install - the requirements file already includes
`tf-keras==2.18.0`. Reinstall cleanly:

```
pip install -r requirements.txt
```

### DeepFace / TensorFlow crashes with a DLL error (`cudart64...` / `_tensorflow`)

- This project uses the **CPU** build of TensorFlow; the wheel from `requirements.txt` needs no
  CUDA/GPU.
- If you previously had GPU packages installed, recreate the venv and install from the
  requirements file only.

### Emotion detection always shows "unavailable" or "unknown"

- **First run:** DeepFace downloads its model weights once from GitHub
  (`C:\Users\<you>\.deepface\weights\`). You need internet for that single download.
- **No face detected:** sit in a well-lit room and face the camera.
- **Camera denied:** the app disables emotion tracking but keeps working.

### MongoDB connection error on backend startup (`MongoDB connection error`)

- MongoDB is not running. Start the service: `net start MongoDB`, or run `mongod` manually
  (Step 3).
- Wrong port: `MONGO_URI` in `backend/.env` should be `mongodb://127.0.0.1:27017/smart_interview`.

### Port already in use (`EADDRINUSE`, or FastAPI says address in use)

One of the services is already running, or the port is taken by another program.

- Backend: port `5000` - change `PORT` in `backend/.env`.
- AI service: port `8000` - change the `--port` in the uvicorn command and
  `AI_SERVICE_URL`/`VITE_AI_URL` to match.
- Frontend: port `5173` - change `server.port` in `frontend/vite.config.ts`.

To free a port:

```
netstat -ano | findstr :5000
taskkill /PID <pid> /F
```

### Frontend shows errors in the console about CORS or fetch

- Make sure all three services are running (Steps 6-8).
- Make sure `VITE_API_URL` and `VITE_AI_URL` in `frontend/.env` point at `127.0.0.1` (not
  `localhost` - on some Windows setups `localhost` resolves to IPv6 and causes issues).
- The AI service already allows all CORS origins for local development.

### Answers get scored but emotion is always "unknown"

The answer analysis calls the AI service directly; if you disabled the camera, emotion is
intentionally skipped. Enable the camera to get emotion scores.

### I want to reset the database

Delete the data and let the app recreate it:

```
mongosh smart_interview --eval "db.dropDatabase()"
```

### I want to reset / change the demo account

Edit `VITE_DEMO_EMAIL` / `VITE_DEMO_PASSWORD` in `frontend/.env`, then restart the frontend
(`Ctrl + C` and `npm run dev` again). The account is created automatically on first use.
