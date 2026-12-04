import { useApp, useStrings } from '../store';
import { BrandMark } from '@legalpuente/ui/BrandMark';
import { Icon } from '@legalpuente/ui/Icon';

const S = {
  es: { exit: 'Salir', exitLabel: 'Salir ahora: cierra esta pantalla al instante', language: 'Idioma' },
  en: { exit: 'Exit', exitLabel: 'Exit now: leaves this screen immediately', language: 'Language' },
};

export function TopBar() {
  const { locale, setLocale, quickExit } = useApp();
  const s = useStrings(S);
  return (
    <header className="topbar">
      <span className="wordmark">
        <BrandMark />
        LegalPuente
      </span>
      <div className="lang" role="group" aria-label={s.language}>
        <button type="button" lang="es" aria-pressed={locale === 'es'} onClick={() => setLocale('es')}>
          ES
        </button>
        <button type="button" lang="en" aria-pressed={locale === 'en'} onClick={() => setLocale('en')}>
          EN
        </button>
      </div>
      <button type="button" className="exit" onClick={quickExit} aria-label={s.exitLabel}>
        <Icon name="exit" />
        {s.exit}
      </button>
    </header>
  );
}
