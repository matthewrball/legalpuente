import { Icon } from '@legalpuente/ui/Icon';
import { useId, useRef, useState, type ChangeEvent } from 'react';
import { KeyFileError } from './keys';
import { format, useRoute } from './route';
import { useAdmin, useStrings } from './store';

const S = {
  es: {
    team: 'Equipo',
    language: 'Idioma',
    lock: 'Bloquear',
    lockLabel: 'Bloquear: olvida las llaves y los casos abiertos en esta pestaña',
    testimonyKey: 'Llave de testimonios',
    identityKey: 'Llave de identidad',
    loadIdentity: 'Cargar llave de identidad',
    checking: 'Comprobando acceso…',
    deniedTitle: 'Sin acceso',
    denied: {
      access_not_configured:
        'El acceso del equipo todavía no está configurado. Quien administra la cuenta debe activar Cloudflare Access para este portal (docs/admin.md).',
      unauthenticated: 'Su sesión no está autorizada. Vuelva a entrar con el correo que el equipo registró.',
      unreachable: 'No se pudo conectar con el servidor. Revise su conexión e inténtelo de nuevo.',
    } as Record<string, string>,
    retry: 'Reintentar',
    keyTitle: 'Abrir los casos',
    keyBody:
      'Los relatos llegan cifrados. Para leerlos, cargue el archivo de la llave de testimonios (.private.jwk.json). La llave se queda solo en la memoria de esta pestaña: se borra al cerrarla, al bloquear o tras 15 minutos sin actividad.',
    keyPick: 'Elegir archivo de llave',
    keyIdentityNote:
      'La llave de identidad (nombres, firmas y datos de contacto) se carga aparte, solo cuando haga falta. Cada vez que se revela una identidad queda registrado.',
    keyErrors: {
      not_a_key_file: 'Ese archivo no es una llave de LegalPuente.',
      unusable_key: 'La llave está dañada o incompleta.',
      wrong_role: 'Ese archivo es la llave de identidad. Primero cargue la de testimonios.',
    } as Record<string, string>,
    identityErrors: {
      wrong_role: 'Ese archivo es la llave de testimonios, no la de identidad.',
      not_a_key_file: 'Ese archivo no es una llave de LegalPuente.',
      unusable_key: 'La llave está dañada o incompleta.',
    } as Record<string, string>,
    sections: 'Secciones del portal',
    cases: 'Casos',
    library: 'Biblioteca',
    keyLibrary: 'Consultar la biblioteca documental sin abrir casos',
  },
  en: {
    team: 'Team',
    language: 'Language',
    lock: 'Lock',
    lockLabel: 'Lock: forgets the keys and the cases opened in this tab',
    testimonyKey: 'Testimony key',
    identityKey: 'Identity key',
    loadIdentity: 'Load identity key',
    checking: 'Checking access…',
    deniedTitle: 'No access',
    denied: {
      access_not_configured:
        'Team access is not configured yet. Whoever manages the account must turn on Cloudflare Access for this portal (docs/admin.md).',
      unauthenticated: 'Your session is not authorized. Sign in again with the email the team registered.',
      unreachable: 'Could not reach the server. Check your connection and try again.',
    } as Record<string, string>,
    retry: 'Try again',
    keyTitle: 'Open the cases',
    keyBody:
      'Accounts arrive encrypted. To read them, load the testimony key file (.private.jwk.json). The key stays only in this tab’s memory: it is erased when you close the tab, lock, or after 15 minutes without activity.',
    keyPick: 'Choose key file',
    keyIdentityNote:
      'The identity key (names, signatures and contact details) is loaded separately, only when needed. Every identity reveal is logged.',
    keyErrors: {
      not_a_key_file: 'That file is not a LegalPuente key.',
      unusable_key: 'The key is damaged or incomplete.',
      wrong_role: 'That file is the identity key. Load the testimony key first.',
    } as Record<string, string>,
    identityErrors: {
      wrong_role: 'That file is the testimony key, not the identity key.',
      not_a_key_file: 'That file is not a LegalPuente key.',
      unusable_key: 'The key is damaged or incomplete.',
    } as Record<string, string>,
    sections: 'Portal sections',
    cases: 'Cases',
    library: 'Library',
    keyLibrary: 'Search the documentary library without opening cases',
  },
};

export function TopBar() {
  const { locale, setLocale, session, keys, lock } = useAdmin();
  const s = useStrings(S);
  const [route] = useRoute();
  const [keyError, setKeyError] = useState<string | null>(null);
  const inLibrary = route.view === 'library';
  return (
    <header className="admin-top">
      <span className="wordmark">
        LegalPuente <span className="caps admin-team">{s.team}</span>
      </span>
      {keys.testimony || inLibrary ? (
        <nav className="admin-nav" aria-label={s.sections}>
          <a href={format({ view: 'queue', code: null })} aria-current={inLibrary ? undefined : 'page'}>
            {s.cases}
          </a>
          <a href={format({ view: 'library' })} aria-current={inLibrary ? 'page' : undefined}>
            {s.library}
          </a>
        </nav>
      ) : null}
      {keys.testimony ? (
        <div className="admin-keys">
          <span className="key-chip" data-loaded="true" title={keys.testimony.kid}>
            <Icon name="key" small />
            {s.testimonyKey}
          </span>
          {keys.identity ? (
            <span className="key-chip" data-loaded="true" title={keys.identity.kid}>
              <Icon name="key" small />
              {s.identityKey}
            </span>
          ) : (
            <KeyPicker label={s.loadIdentity} role="identity" className="key-chip key-chip-add" onError={setKeyError} />
          )}
          {keyError && !keys.identity ? (
            <span className="key-error" role="alert">
              {s.identityErrors[keyError] ?? s.identityErrors.not_a_key_file}
            </span>
          ) : null}
        </div>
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
      {keys.testimony ? (
        <button type="button" className="btn btn-ghost admin-lock" onClick={lock} aria-label={s.lockLabel}>
          <Icon name="lock" small />
          {s.lock}
        </button>
      ) : null}
    </header>
  );
}

/** File input styled as a button. Loads a key; with `role`, refuses a key of the other role. */
function KeyPicker({
  label,
  role,
  className,
  onError,
}: {
  label: string;
  role: 'testimony' | 'identity';
  className: string;
  onError?: (code: string) => void;
}) {
  const { loadKey } = useAdmin();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const onChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      await loadKey(file, role);
    } catch (error) {
      onError?.(error instanceof KeyFileError ? error.message : 'not_a_key_file');
    }
  };
  return (
    <>
      <input ref={input} id={id} type="file" accept=".json,application/json" className="sr-only" onChange={onChange} />
      <button type="button" className={className} onClick={() => input.current?.click()}>
        <Icon name="key" small />
        {label}
      </button>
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

export function KeyScreen() {
  const s = useStrings(S);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="admin">
      <TopBar />
      <div className="admin-gate">
        <article className="coupon coupon-body gate-card">
          <h1 className="title-sm">{s.keyTitle}</h1>
          <p className="help">{s.keyBody}</p>
          <KeyPicker label={s.keyPick} role="testimony" className="btn btn-line gate-pick" onError={setError} />
          {error ? (
            <p className="gate-error" role="alert">
              {s.keyErrors[error] ?? s.keyErrors.not_a_key_file}
            </p>
          ) : null}
          <p className="help gate-note">{s.keyIdentityNote}</p>
          <a className="gate-link" href={format({ view: 'library' })}>
            <Icon name="search" small />
            {s.keyLibrary}
          </a>
        </article>
      </div>
    </div>
  );
}
