export function LanguagePicker({ languages, selected, onChange }) {
  return (
    <div className="lang-picker" role="radiogroup" aria-label="Target language">
      {languages.map((lang) => {
        const isActive = lang.code === selected;
        return (
          <button
            key={lang.code}
            role="radio"
            aria-checked={isActive}
            className={`lang-chip${isActive ? ' lang-chip--active' : ''}`}
            onClick={() => onChange(lang.code)}
            title={lang.name}
          >
            <span className="lang-flag" aria-hidden="true">{lang.flag}</span>
            <span className="lang-native">{lang.native}</span>
          </button>
        );
      })}
    </div>
  );
}
