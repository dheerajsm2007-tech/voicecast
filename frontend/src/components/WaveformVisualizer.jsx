import { useRef, useEffect } from 'react';

const BAR_COUNT = 35;

export function WaveformVisualizer({ volume, isLive }) {
  const barsRef = useRef([]);
  const rafRef = useRef(null);
  // Use a ref so the rAF closure always reads the latest props without restart
  const stateRef = useRef({ volume, isLive });
  stateRef.current = { volume, isLive };

  useEffect(() => {
    // Pre-compute per-bar parameters once
    const phases = Float32Array.from({ length: BAR_COUNT }, (_, i) =>
      (i / BAR_COUNT) * Math.PI * 2
    );
    const freqs = Float32Array.from({ length: BAR_COUNT }, (_, i) =>
      0.55 + (i % 7) * 0.12
    );

    let t = 0;

    const tick = () => {
      t += 0.016;
      const { volume: vol, isLive: live } = stateRef.current;

      for (let i = 0; i < BAR_COUNT; i++) {
        const bar = barsRef.current[i];
        if (!bar) continue;
        const ph = phases[i];
        const fr = freqs[i];

        let h;
        if (live && vol > 0.004) {
          // Voice-reactive: modulate amplitude with per-bar sine variation
          const variation = 0.35 + 0.65 * Math.abs(Math.sin(t * fr * 3.5 + ph));
          h = Math.min(1, 0.04 + vol * variation);
        } else {
          // Idle: gentle low-amplitude breathing wave
          h = 0.04 + 0.035 * (0.5 + 0.5 * Math.sin(t * fr + ph));
        }

        bar.style.transform = `scaleY(${h.toFixed(3)})`;
        bar.style.opacity = live ? String((0.35 + 0.65 * h).toFixed(3)) : '0.35';
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []); // single loop — reads live state via stateRef

  return (
    <div className="waveform" aria-hidden="true">
      {Array.from({ length: BAR_COUNT }, (_, i) => (
        <div
          key={i}
          className={`waveform-bar${isLive ? ' waveform-bar--live' : ''}`}
          ref={(el) => { barsRef.current[i] = el; }}
        />
      ))}
    </div>
  );
}
