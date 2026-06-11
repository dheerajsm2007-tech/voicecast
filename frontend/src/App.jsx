import { useState, useCallback, useEffect } from 'react';
import { useMicrophone } from './hooks/useMicrophone';
import { useTranslatorWS } from './hooks/useTranslatorWS';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { LanguagePicker } from './components/LanguagePicker';
import { WaveformVisualizer } from './components/WaveformVisualizer';
import { TranslationCard } from './components/TranslationCard';
import { LiveBadge } from './components/LiveBadge';
import { LivePanel } from './components/LivePanel';
import './App.css';

const HISTORY_KEY = 'voicecast_history';
const MAX_HISTORY = 200;

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}

const LANGUAGES = [
  { code: 'es', flag: '🇪🇸', native: 'Español',   name: 'Spanish'    },
  { code: 'ta', flag: '🇮🇳', native: 'தமிழ்',     name: 'Tamil'      },
  { code: 'de', flag: '🇩🇪', native: 'Deutsch',    name: 'German'     },
  { code: 'ja', flag: '🇯🇵', native: '日本語',      name: 'Japanese'   },
  { code: 'fr', flag: '🇫🇷', native: 'Français',   name: 'French'     },
  { code: 'hi', flag: '🇮🇳', native: 'हिन्दी',     name: 'Hindi'      },
  { code: 'zh', flag: '🇨🇳', native: '中文',        name: 'Chinese'    },
  { code: 'ar', flag: '🇸🇦', native: 'العربية',    name: 'Arabic'     },
  { code: 'ko', flag: '🇰🇷', native: '한국어',      name: 'Korean'     },
  { code: 'pt', flag: '🇧🇷', native: 'Português',  name: 'Portuguese' },
];

export default function App() {
  const [language, setLanguage]         = useState('es');
  const [isLive, setIsLive]             = useState(false);
  const [translations, setTranslations] = useState(loadHistory);
  const [appError, setAppError]         = useState(null);
  const [liveText, setLiveText]         = useState({ original: '', translated: '' });

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(translations)); } catch {}
  }, [translations]);

  const { isCapturing, volume, start: startMic, stop: stopMic } = useMicrophone();
  const { play: playAudio, stop: stopAudio } = useAudioPlayer();

  const handleTranslation = useCallback((msg) => {
    setTranslations((prev) => [msg, ...prev].slice(0, MAX_HISTORY));
  }, []);

  const handleUnclear = useCallback((msg) => {
    setTranslations((prev) => [
      { type: 'unclear', timestamp: msg.timestamp || new Date().toISOString() },
      ...prev,
    ].slice(0, MAX_HISTORY));
  }, []);

  const handleReady = useCallback(() => {
    setIsLive(true);
    setAppError(null);
  }, []);

  const handleStopped = useCallback(() => {
    setIsLive(false);
    stopMic();
    stopAudio();
  }, [stopMic, stopAudio]);

  const handleAudioOut = useCallback((msg) => {
    playAudio(msg.data);
  }, [playAudio]);

  const handleLive = useCallback((msg) => {
    setLiveText((prev) => ({
      ...prev,
      [msg.kind]: prev[msg.kind] ? prev[msg.kind] + ' ' + msg.text : msg.text,
    }));
  }, []);

  const handleError = useCallback((message) => {
    setAppError(message);
    setIsLive(false);
    stopMic();
  }, [stopMic]);

  const { status, connect, sendAudio, changeLanguage, stop: stopWs } = useTranslatorWS({
    onTranslation: handleTranslation,
    onReady:       handleReady,
    onStopped:     handleStopped,
    onError:       handleError,
    onUnclear:     handleUnclear,
    onLive:        handleLive,
    onAudioOut:    handleAudioOut,
  });

  const isConnecting = status === 'connecting';

  function clearHistory() {
    setTranslations([]);
  }

  async function handleGoLive() {
    setAppError(null);
    setLiveText({ original: '', translated: '' });
    setTranslations((prev) => [
      { type: 'session', language, timestamp: new Date().toISOString() },
      ...prev,
    ].slice(0, MAX_HISTORY));
    connect(language);
    try {
      await startMic(sendAudio);
    } catch (err) {
      const msg =
        err.name === 'NotAllowedError'
          ? 'Microphone access was denied. Enable it in your browser permissions and try again.'
          : `Microphone error: ${err.message}`;
      setAppError(msg);
      stopWs();
    }
  }

  function handleStop() {
    stopWs();
    stopMic();
    stopAudio();
    setIsLive(false);
    setLiveText({ original: '', translated: '' });
  }

  function handleLanguageChange(code) {
    setLanguage(code);
    if (isLive || isConnecting) changeLanguage(code);
  }

  return (
    <div className="app">
      {/* ── Header ─────────────────────────────────────── */}
      <header className="header">
        <div className="header-brand">
          <span className="header-logo">VOICECAST</span>
          <span className="header-tagline">Real-time Speech Translation</span>
        </div>
        <LiveBadge visible={isLive} />
      </header>

      <main className="main">
        {/* ── Hero: waveform + controls ───────────────── */}
        <section className="hero" aria-label="Recording controls">
          <WaveformVisualizer volume={isCapturing ? volume : 0} isLive={isLive} />

          <button
            className={`go-btn${isLive ? ' go-btn--live' : ''}${isConnecting ? ' go-btn--connecting' : ''}`}
            onClick={isLive ? handleStop : handleGoLive}
            disabled={isConnecting}
            aria-label={isLive ? 'Stop translation' : 'Start translation'}
          >
            {isConnecting ? (
              <>
                <span className="btn-icon btn-icon--spin" aria-hidden="true">⟳</span>
                Connecting…
              </>
            ) : isLive ? (
              <>
                <span className="btn-icon" aria-hidden="true">■</span>
                Stop
              </>
            ) : (
              <>
                <span className="btn-icon" aria-hidden="true">▶</span>
                Go Live
              </>
            )}
          </button>

          <LanguagePicker
            languages={LANGUAGES}
            selected={language}
            onChange={handleLanguageChange}
          />
        </section>

        {/* ── Live transcription panel ────────────────── */}
        <LivePanel
          isLive={isLive}
          original={liveText.original}
          translated={liveText.translated}
        />

        {/* ── Error banner ────────────────────────────── */}
        {appError && (
          <div className="error-banner" role="alert">
            <span className="error-icon" aria-hidden="true">⚠</span>
            <span>{appError}</span>
          </div>
        )}

        {/* ── Translation feed ────────────────────────── */}
        <section className="feed" aria-label="Translation feed" aria-live="polite">
          {translations.length > 0 && (
            <div className="feed-header">
              <span className="feed-title">History</span>
              <button className="clear-btn" onClick={clearHistory} aria-label="Clear history">
                Clear
              </button>
            </div>
          )}
          {translations.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true">🎙</div>
              <p className="empty-title">Ready to translate</p>
              <p className="empty-hint">
                Pick a language above, then hit <strong>Go Live</strong> and start speaking.
                <br />
                Translations stream in here in real time.
              </p>
            </div>
          ) : (
            translations.map((t, idx) => (
              <TranslationCard key={`${t.timestamp}-${idx}`} translation={t} />
            ))
          )}
        </section>
      </main>
    </div>
  );
}
