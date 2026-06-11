# VOICECAST — Real-time Speech Translation

Speak any language → see instant translations, powered by the **Gemini Live API**.

```
Browser mic → Node.js backend (WS) → Gemini Live API → translations stream back
```

---

## 1. Get a free Gemini API key

1. Go to **https://aistudio.google.com**
2. Sign in with a Google account
3. Click **Get API key** → **Create API key in new project**
4. Copy the key — it starts with `AIza…`

The free tier includes generous quota for the Live API. No credit card required.

---

## 2. Install & run

### Prerequisites
- **Node.js 18+** (this project was built with v24)
- A Gemini API key (see step 1 above)

### Backend

```bash
cd backend
cp .env.example .env          # then open .env and paste your key
npm install
npm run dev                   # starts on http://localhost:3001
```

### Frontend (separate terminal)

```bash
cd frontend
npm install
npm run dev                   # starts on http://localhost:5173
```

Open **http://localhost:5173** in Chrome or Edge (recommended for AudioWorklet support).

---

## 3. Using the app

1. Select your **target language** from the pill row
2. Click **Go Live** — grant microphone permission when prompted
3. Speak naturally in any language
4. Translation cards stream in **newest-first**, showing:
   - The large translated text
   - The original transcript (in muted text below)
   - Language badge and timestamp
5. Click **Stop** or switch language mid-session — it reconnects seamlessly

---

## 4. Architecture

```
frontend/
  public/
    audio-processor.js      AudioWorklet processor (runs in audio thread)
  src/
    hooks/
      useMicrophone.js      getUserMedia → 16-bit PCM → base64 chunks (100 ms)
      useTranslatorWS.js    WebSocket lifecycle + message routing
    components/
      WaveformVisualizer    35-bar live waveform (rAF-driven, voice-reactive)
      LanguagePicker        Horizontal pill chips (10 languages)
      TranslationCard       Fade-up card with badge + timestamp
      LiveBadge             Blinking LIVE indicator in header
    App.jsx                 Main composition + state

backend/
  server.js                 Express + ws + Gemini Live WS proxy
  .env.example
```

**Security:** The `GEMINI_API_KEY` never leaves the backend. The frontend only talks to `ws://localhost:3001`.

**Audio flow:** `AudioContext` at 16 kHz → AudioWorklet accumulates 1,600 samples (100 ms) → converts Float32 to 16-bit PCM → base64 → WebSocket → backend forwards to Gemini as `audio/pcm;rate=16000`.

---

## 5. Environment variables

| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | *(required)* | Your key from aistudio.google.com |
| `PORT` | `3001` | Backend port |
| `GEMINI_MODEL` | `models/gemini-2.0-flash-live-001` | Gemini Live model ID |

---

## 6. Troubleshooting

### "Microphone access was denied"
- Click the lock icon in the browser address bar and set **Microphone → Allow**
- On Windows, also check **Settings → Privacy → Microphone → Allow apps**

### "Cannot connect to backend on port 3001"
- Make sure the backend is running: `cd backend && npm run dev`
- Check the terminal for startup errors (missing API key, port conflict)
- If port 3001 is taken, set `PORT=3002` in `.env` **and** update the `WS_URL` constant at the top of `frontend/src/hooks/useTranslatorWS.js`

### "Gemini connection error: …"
- Verify your API key is correct and not expired in `backend/.env`
- Check your network — the backend needs outbound `wss://` access to `generativelanguage.googleapis.com`
- Free-tier rate limits: if you hit them, wait a minute and try again

### Model deprecated / "model not found"
The Gemini Live model roster changes. If `gemini-2.0-flash-live-001` is deprecated:
1. Visit **https://ai.google.dev/gemini-api/docs/models** and find a current Live API model
2. Update `GEMINI_MODEL=models/<new-model-id>` in `backend/.env`
3. Restart the backend

### "AudioWorklet: could not load" in browser console
The worklet falls back to `ScriptProcessor` automatically. If you see choppy audio or no translations, try Chrome instead of Firefox/Safari, as AudioWorklet support is most reliable there.

### Translations not appearing
- Speak clearly and pause briefly between sentences (~0.5 s silence triggers end-of-turn detection)
- Check the backend terminal for `Gemini error:` messages
- The system prompt instructs the model to output `ORIGINAL: …` / `TRANSLATED: …` — if the model deviates, try switching to a different Live model via `GEMINI_MODEL`
