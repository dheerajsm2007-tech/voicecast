import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'models/gemini-3.1-flash-live-preview';
const PORT = parseInt(process.env.PORT || '3001', 10);
const MAX_QUEUE = 50;

process.on('uncaughtException', (err) => console.error('Uncaught exception:', err.message));
process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));

const LANGUAGE_NAMES = {
  es: 'Spanish',
  ta: 'Tamil',
  de: 'German',
  ja: 'Japanese',
  fr: 'French',
  hi: 'Hindi',
  zh: 'Chinese (Mandarin)',
  ar: 'Arabic',
  ko: 'Korean',
  pt: 'Portuguese',
};

function geminiWsUrl() {
  return `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${GEMINI_API_KEY}`;
}

function makeSystemPrompt(langCode) {
  const langName = LANGUAGE_NAMES[langCode] || langCode;
  return (
    `You are a real-time speech translator. The user will speak in any language. ` +
    `Listen carefully and respond by speaking only the translation into ${langName}. ` +
    `Do not add any greetings, explanations, or commentary — speak only the translated words.`
  );
}

function makeSetupMessage(langCode) {
  return {
    setup: {
      model: GEMINI_MODEL,
      generationConfig: {
        responseModalities: ['AUDIO'],
      },
      systemInstruction: {
        parts: [{ text: makeSystemPrompt(langCode) }],
      },
      realtimeInputConfig: {
        automaticActivityDetection: {
          disabled: false,
          silenceDurationMs: 500,
        },
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    },
  };
}

wss.on('connection', (clientWs) => {
  let geminiWs = null;
  let setupComplete = false;
  let audioQueue = [];
  let inputBuffer = '';
  let outputBuffer = '';
  let audioSentSinceTurn = false;
  let currentLanguage = 'es';

  function sendClient(obj) {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(obj));
    }
  }

  function sendAudioToGemini(base64Data) {
    if (!geminiWs || geminiWs.readyState !== WebSocket.OPEN) return;
    audioSentSinceTurn = true;
    geminiWs.send(
      JSON.stringify({
        realtimeInput: {
          audio: {
            data: base64Data,
            mimeType: 'audio/pcm;rate=16000',
          },
        },
      })
    );
  }

  function flushQueue() {
    while (audioQueue.length > 0) {
      sendAudioToGemini(audioQueue.shift());
    }
  }

  function flushTranslation() {
    const original = inputBuffer.trim();
    const translated = outputBuffer.trim();
    if (original || translated) {
      sendClient({
        type: 'translation',
        original,
        translated,
        language: currentLanguage,
        timestamp: new Date().toISOString(),
      });
    } else if (audioSentSinceTurn) {
      sendClient({ type: 'unclear', timestamp: new Date().toISOString() });
    }
    inputBuffer = '';
    outputBuffer = '';
    audioSentSinceTurn = false;
  }

  function openGeminiSession(langCode) {
    currentLanguage = langCode;
    setupComplete = false;
    audioQueue = [];
    inputBuffer = '';
    outputBuffer = '';
    audioSentSinceTurn = false;

    if (geminiWs) {
      const prev = geminiWs;
      geminiWs = null;
      prev.removeAllListeners();
      prev.on('error', () => {});
      try { prev.close(1000); } catch {}
    }

    if (!GEMINI_API_KEY) {
      sendClient({ type: 'error', message: 'GEMINI_API_KEY is not set on the server.' });
      return;
    }

    const gWs = new WebSocket(geminiWsUrl());
    geminiWs = gWs;

    gWs.on('open', () => {
      gWs.send(JSON.stringify(makeSetupMessage(langCode)));
    });

    gWs.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }

      // Session ready
      if (msg.setupComplete !== undefined) {
        setupComplete = true;
        sendClient({ type: 'ready' });
        flushQueue();
        return;
      }

      // Transcription + audio output
      if (msg.serverContent) {
        const sc = msg.serverContent;

        if (sc.inputTranscription?.text) {
          inputBuffer += sc.inputTranscription.text;
          sendClient({ type: 'live', kind: 'original', text: sc.inputTranscription.text });
        }

        if (sc.outputTranscription?.text) {
          outputBuffer += sc.outputTranscription.text;
          sendClient({ type: 'live', kind: 'translated', text: sc.outputTranscription.text });
        }

        if (sc.modelTurn?.parts) {
          for (const part of sc.modelTurn.parts) {
            if (part.inlineData?.data) {
              sendClient({ type: 'audio_out', data: part.inlineData.data });
            }
          }
        }

        if (sc.turnComplete || sc.generationComplete) {
          flushTranslation();
        }
      }
    });

    gWs.on('error', (err) => {
      if (geminiWs === gWs) {
        sendClient({ type: 'error', message: `Gemini connection error: ${err.message}` });
      }
    });

    gWs.on('close', (code, reason) => {
      if (geminiWs === gWs) {
        geminiWs = null;
        setupComplete = false;
        if (code !== 1000) {
          const msg = reason?.toString() || `Gemini session closed (code ${code})`;
          sendClient({ type: 'error', message: msg });
        }
      }
    });
  }

  // ── Client message handler ──────────────────────────────────────────────────
  clientWs.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    switch (msg.type) {
      case 'start':
        openGeminiSession(msg.language || 'es');
        break;

      case 'audio':
        if (!geminiWs || geminiWs.readyState !== WebSocket.OPEN) return;
        if (!setupComplete) {
          if (audioQueue.length < MAX_QUEUE) audioQueue.push(msg.data);
          return;
        }
        sendAudioToGemini(msg.data);
        break;

      case 'changeLanguage':
        openGeminiSession(msg.language || currentLanguage);
        break;

      case 'stop':
        if (geminiWs) {
          const g = geminiWs;
          geminiWs = null;
          g.removeAllListeners();
          g.on('error', () => {});
          try { g.close(1000); } catch {}
        }
        setupComplete = false;
        audioQueue = [];
        inputBuffer = '';
        outputBuffer = '';
        audioSentSinceTurn = false;
        sendClient({ type: 'stopped' });
        break;
    }
  });

  clientWs.on('close', () => {
    if (geminiWs) {
      const g = geminiWs;
      geminiWs = null;
      g.removeAllListeners();
      g.on('error', () => {});
      try { g.close(1000); } catch {}
    }
  });
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, model: GEMINI_MODEL, apiKeySet: !!GEMINI_API_KEY });
});

server.listen(PORT, () => {
  console.log(`\n🎙  Speech Translator backend — http://localhost:${PORT}`);
  if (!GEMINI_API_KEY) {
    console.warn('⚠   GEMINI_API_KEY not set — copy .env.example to .env and add your key.\n');
  } else {
    console.log(`✓  Gemini model: ${GEMINI_MODEL}\n`);
  }
});
