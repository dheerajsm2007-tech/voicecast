export function LiveBadge({ visible }) {
  if (!visible) return null;
  return (
    <div className="live-badge" aria-live="polite" aria-label="Session live">
      <span className="live-dot" aria-hidden="true" />
      LIVE
    </div>
  );
}
