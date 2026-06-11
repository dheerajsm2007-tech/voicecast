import { useRef, useState, useCallback } from 'react';

const SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 1600; // 100 ms at 16 kHz

function float32ToPcm16(float32) {
  const pcm = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return pcm;
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function useMicrophone() {
  const [isCapturing, setIsCapturing] = useState(false);
  const [volume, setVolume] = useState(0);
  const [error, setError] = useState(null);

  const streamRef = useRef(null);
  const ctxRef = useRef(null);
  const accRef = useRef([]);
  const onChunkRef = useRef(null);

  const processFloat32 = useCallback((samples) => {
    // Accumulate
    for (let i = 0; i < samples.length; i++) accRef.current.push(samples[i]);

    // Emit complete 100 ms chunks
    while (accRef.current.length >= CHUNK_SAMPLES) {
      const chunk = new Float32Array(accRef.current.splice(0, CHUNK_SAMPLES));
      onChunkRef.current?.(toBase64(float32ToPcm16(chunk).buffer));
    }

    // RMS volume (normalised to 0–1 with soft gain)
    let sum = 0;
    for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    setVolume(Math.min(1, Math.sqrt(sum / samples.length) * 10));
  }, []);

  const start = useCallback(async (onAudioChunk) => {
    onChunkRef.current = onAudioChunk;
    accRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;

      const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);

      // Try AudioWorklet first; fall back to (deprecated) ScriptProcessor
      let useWorklet = false;
      try {
        await ctx.audioWorklet.addModule('/audio-processor.js');
        const node = new AudioWorkletNode(ctx, 'audio-processor');
        node.port.onmessage = (e) => processFloat32(e.data.audioData);
        source.connect(node);
        useWorklet = true;
      } catch {
        // ScriptProcessor fallback for browsers/envs where AudioWorklet fails
        const bufSize = 4096;
        const sp = ctx.createScriptProcessor(bufSize, 1, 1);
        const sink = ctx.createGain();
        sink.gain.value = 0; // mute — we only want the callback
        sp.onaudioprocess = (e) => processFloat32(e.inputBuffer.getChannelData(0));
        source.connect(sp);
        sp.connect(sink);
        sink.connect(ctx.destination);
      }

      setIsCapturing(true);
      setError(null);
    } catch (err) {
      const msg = err.name === 'NotAllowedError' ? 'mic_denied' : err.message;
      setError(msg);
      throw err;
    }
  }, [processFloat32]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    ctxRef.current?.close();
    streamRef.current = null;
    ctxRef.current = null;
    accRef.current = [];
    setIsCapturing(false);
    setVolume(0);
  }, []);

  return { isCapturing, volume, error, start, stop };
}
