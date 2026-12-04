import { Icon } from '@legalpuente/ui/Icon';
import { format, useRoute } from './route';
import { useAdmin, useStrings } from './store';
import { KeyFileBanner } from './unlock/KeyFileBanner';

const S = {
  es: {
    team: 'Equipo',
    language: 'Idioma',
    lock: 'Bloquear',
    lockLabel: 'Bloquear: olvida las llaves y los casos abiertos en esta pestaña',
    keys: 'Llaves abiertas',
    testimonyKey: 'Casos',
    identityKey: 'Identidades',
    checking: 'Comprobando acceso…',
    deniedTitle: 'Sin acceso',
    denied: {
      access_not_configured:
        'El acceso del equipo todavía no está configurado. Quien administra la cuenta debe activar Cloudflare Access para este portal (docs/admin.md).',
      unauthenticated: 'Su sesión no está autorizada. Vuelva a entrar con el correo que el equipo registró.',
      unreachable: 'No se pudo conectar con el servidor. Revise su conexión e inténtelo de nuevo.',
    } as Record<string, string>,
    retry: 'Reintentar',
    sections: 'Secciones del portal',
    cases: 'Casos',
    library: 'Biblioteca',
  },
  en: {
    team: 'Team',
    language: 'Language',
    lock: 'Lock',
    lockLabel: 'Lock: forgets the keys and the cases opened in this tab',
    keys: 'Open keys',
    testimonyKey: 'Cases',
    identityKey: 'Identities',
    checking: 'Checking access…',
    deniedTitle: 'No access',
    denied: {
      access_not_configured:
        'Team access is not configured yet. Whoever manages the account must turn on Cloudflare Access for this portal (docs/admin.md).',
      unauthenticated: 'Your session is not authorized. Sign in again with the email the team registered.',
      unreachable: 'Could not reach the server. Check your connection and try again.',
    } as Record<string, string>,
    retry: 'Try again',
    sections: 'Portal sections',
    cases: 'Cases',
    library: 'Library',
  },
};

export function TopBar() {
  const { locale, setLocale, session, keys, lock } = useAdmin();
  const s = useStrings(S);
  const [route] = useRoute();
  const unlocked = Boolean(keys.testimony);
  const current = (view: 'cases' | 'library' | 'team') => {
    const on = route.view === 'library' ? 'library' : route.view === 'team' ? 'team' : 'cases';
    return on === view ? ('page' as const) : undefined;
  };
  return (
    <>
      <header className="admin-top">
        <span className="wordmark">
          LegalPuente <span className="caps admin-team">{s.team}</span>
        </span>
        {unlocked || route.view === 'library' ? (
          <nav className="admin-nav" aria-label={s.sections}>
            <a href={format({ view: 'queue', code: null })} aria-current={current('cases')}>
              {s.cases}
            </a>
            <a href={format({ view: 'library' })} aria-current={current('library')}>
              {s.library}
            </a>
            {unlocked ? (
              <a href={format({ view: 'team' })} aria-current={current('team')}>
                {s.team}
              </a>
            ) : null}
          </nav>
        ) : null}
        {unlocked ? (
          <ul className="admin-keys" aria-label={s.keys}>
            <li className="key-chip" data-loaded="true">
              <Icon name="key" small />
              {s.testimonyKey}
            </li>
            {keys.identity ? (
              <li className="key-chip" data-loaded="true">
                <Icon name="key" small />
                {s.identityKey}
              </li>
            ) : null}
          </ul>
        ) : null}
        {session.state === 'ready' ? <span className="admin-email">{session.email}</span> : null}
        <div className="lang" role="group" aria-label={s.language}>
          <button type="button" lang="es" aria-pressed={locale === 'es'} onClick={() => setLocale('es')}>
            ES
          </button>
          <button type="button" lang="en" aria-pressed={locale === 'en'} onClick={() => setLocale('en')}>
            EN
          </button>
        </div>
        {unlocked ? (
          <button type="button" className="btn btn-ghost admin-lock" onClick={lock} aria-label={s.lockLabel}>
            <Icon name="lock" small />
            {s.lock}
          </button>
        ) : null}
      </header>
      <KeyFileBanner />
    </>
  );
}

export function AccessScreen() {
  const { session } = useAdmin();
  const s = useStrings(S);
  return (
    <div className="admin admin-gate">
      <article className="coupon coupon-body gate-card">
        {session.state === 'denied' ? (
          <>
            <h1 className="title-sm">{s.deniedTitle}</h1>
            <p className="help">{s.denied[session.reason] ?? s.denied.unreachable}</p>
            <button type="button" className="btn btn-line" onClick={() => location.reload()}>
              <Icon name="refresh" small />
              {s.retry}
            </button>
          </>
        ) : (
          <p className="help" role="status">
            {s.checking}
          </p>
        )}
      </article>
    </div>
  );
}
