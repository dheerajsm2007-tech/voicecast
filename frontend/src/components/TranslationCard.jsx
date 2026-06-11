const LANG_LABELS = {
  es: 'ES', ta: 'TA', de: 'DE', ja: 'JA',
  fr: 'FR', hi: 'HI', zh: 'ZH', ar: 'AR',
  ko: 'KO', pt: 'PT',
};

const LANG_NAMES = {
  es: 'Spanish', ta: 'Tamil', de: 'German', ja: 'Japanese',
  fr: 'French', hi: 'Hindi', zh: 'Chinese', ar: 'Arabic',
  ko: 'Korean', pt: 'Portuguese',
};

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

export function TranslationCard({ translation }) {
  const { type, original, translated, language, timestamp } = translation;
  const time = formatTime(timestamp);

  if (type === 'session') {
    return (
      <div className="session-divider" role="separator">
        <span className="session-divider-line" />
        <span className="session-divider-label">
          Session · {LANG_NAMES[language] ?? language} · {time}
        </span>
        <span className="session-divider-line" />
      </div>
    );
  }

  if (type === 'unclear') {
    return (
      <article className="card card--unclear" role="alert">
        <div className="card-header">
          <span className="card-badge card-badge--unclear">Not Heard</span>
          <time className="card-time" dateTime={timestamp}>{time}</time>
        </div>
        <p className="card-unclear-text">
          Audio wasn't captured clearly — please speak again
        </p>
      </article>
    );
  }

  return (
    <article className="card" aria-label={`Translation: ${translated}`}>
      <div className="card-header">
        <span className="card-badge">{LANG_LABELS[language] ?? language.toUpperCase()}</span>
        <time className="card-time" dateTime={timestamp}>{time}</time>
      </div>
      <p className="card-translated">{translated || '—'}</p>
      {original && <p className="card-original">{original}</p>}
    </article>
  );
}
