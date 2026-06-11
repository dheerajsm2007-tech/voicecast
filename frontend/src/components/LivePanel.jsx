export function LivePanel({ isLive, original, translated }) {
  if (!isLive && !original && !translated) return null;

  return (
    <div className="live-panel">
      <div className="live-panel-header">
        <span className="live-panel-title">Live Transcription</span>
        {isLive && <span className="live-panel-dot" aria-hidden="true" />}
      </div>

      {translated ? (
        <p className="live-panel-translated">{translated}</p>
      ) : isLive ? (
        <p className="live-panel-placeholder">Listening…</p>
      ) : null}

      {original && (
        <p className="live-panel-original">{original}</p>
      )}
    </div>
  );
}
