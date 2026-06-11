import { useRef, useState, useCallback } from 'react';

const WS_URL = 'ws://localhost:3001';

export function useTranslatorWS({ onTranslation, onError, onReady, onStopped, onUnclear, onLive, onAudioOut }) {
  const wsRef = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | connecting | ready | error

  const _send = (obj) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(obj));
    }
  };

  const connect = useCallback(
    (language) => {
      // Tear down any existing connection
      if (wsRef.current) {
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        try { wsRef.current.close(); } catch {}
        wsRef.current = null;
      }

      setStatus('connecting');

      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'start', language }));
      };

      ws.onmessage = (e) => {
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }

        switch (msg.type) {
          case 'ready':
            setStatus('ready');
            onReady?.();
            break;
          case 'translation':
            onTranslation?.(msg);
            break;
          case 'unclear':
            onUnclear?.(msg);
            break;
          case 'live':
            onLive?.(msg);
            break;
          case 'audio_out':
            onAudioOut?.(msg);
            break;
          case 'error':
            setStatus('error');
            onError?.(msg.message);
            break;
          case 'stopped':
            setStatus('idle');
            onStopped?.();
            break;
        }
      };

      ws.onerror = () => {
        setStatus('error');
        onError?.('Cannot connect to backend on port 3001 — is the server running?');
      };

      ws.onclose = (e) => {
        if (wsRef.current === ws) wsRef.current = null;
        // Don't change status here; onerror / 'stopped' msg handle it
        if (e.code !== 1000 && status !== 'idle') {
          setStatus('idle');
        }
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onTranslation, onError, onReady, onStopped]
  );

  const sendAudio = useCallback((base64) => {
    _send({ type: 'audio', data: base64 });
  }, []);

  const changeLanguage = useCallback((language) => {
    _send({ type: 'changeLanguage', language });
    setStatus('connecting');
  }, []);

  const stop = useCallback(() => {
    _send({ type: 'stop' });
    if (wsRef.current) {
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      wsRef.current.onclose = null;
      try { wsRef.current.close(1000); } catch {}
      wsRef.current = null;
    }
    setStatus('idle');
  }, []);

  return { status, connect, sendAudio, changeLanguage, stop };
}
