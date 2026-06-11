import { useRef, useCallback } from 'react';

const SAMPLE_RATE = 24000;

function base64ToPcmFloat32(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const pcm16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) float32[i] = pcm16[i] / 32768;
  return float32;
}

export function useAudioPlayer() {
  const ctxRef = useRef(null);
  const nextTimeRef = useRef(0);

  const ensureCtx = useCallback(() => {
    if (!ctxRef.current || ctxRef.current.state === 'closed') {
      ctxRef.current = new AudioContext({ sampleRate: SAMPLE_RATE });
      nextTimeRef.current = 0;
    }
    if (ctxRef.current.state === 'suspended') ctxRef.current.resume();
    return ctxRef.current;
  }, []);

  const play = useCallback((base64) => {
    const ctx = ensureCtx();
    const samples = base64ToPcmFloat32(base64);
    if (!samples.length) return;

    const buf = ctx.createBuffer(1, samples.length, SAMPLE_RATE);
    buf.copyToChannel(samples, 0);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);

    const start = Math.max(ctx.currentTime, nextTimeRef.current);
    src.start(start);
    nextTimeRef.current = start + buf.duration;
  }, [ensureCtx]);

  const stop = useCallback(() => {
    nextTimeRef.current = 0;
    if (ctxRef.current && ctxRef.current.state !== 'closed') {
      ctxRef.current.close();
      ctxRef.current = null;
    }
  }, []);

  return { play, stop };
}
