import { BrandMark } from '@legalpuente/ui/BrandMark';
import { Icon, type IconName } from '@legalpuente/ui/Icon';
import type { ReactNode } from 'react';
import { STATUS_LABEL } from './case/strings';
import { caseView, SIDEBAR_VIEWS, useCaseView, viewCounts, type CaseView } from './queue/views';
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
    noIdentityKey: 'Identidades cerradas',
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
    caseViews: 'Vistas de casos',
    openCases: 'Abrir los casos',
    ask: 'Preguntar',
    library: 'Biblioteca',
    view: { all: 'Todos', urgent: 'Urgentes' } as Record<string, string>,
  },
  en: {
    team: 'Team',
    language: 'Language',
    lock: 'Lock',
    lockLabel: 'Lock: forgets the keys and the cases opened in this tab',
    keys: 'Open keys',
    testimonyKey: 'Cases',
    identityKey: 'Identities',
    noIdentityKey: 'Identities closed',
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
    caseViews: 'Case views',
    openCases: 'Open the cases',
    ask: 'Ask',
    library: 'Library',
    view: { all: 'All', urgent: 'Urgent' } as Record<string, string>,
  },
};

/** Label for a sidebar case view, shared with the queue header. */
export function useViewLabel(): (view: CaseView) => string {
  const { locale } = useAdmin();
  const s = useStrings(S);
  return (view) => s.view[view] ?? STATUS_LABEL[locale][view as keyof (typeof STATUS_LABEL)['es']];
}

/**
 * The portal frame: the navy carrier as a sidebar (sections, case views with counts, open keys, language, Bloquear)
 * and the work area beside it. Every signed-in screen renders inside it.
 */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="ws">
      <Sidebar />
      <div className="ws-main">
        <KeyFileBanner />
        {children}
      </div>
    </div>
  );
}

function Sidebar() {
  const { session, keys, lock, cases } = useAdmin();
  const s = useStrings(S);
  const label = useViewLabel();
  const [route, navigate] = useRoute();
  const view = useCaseView();
  const unlocked = Boolean(keys.testimony);
  const section =
    route.view === 'ask' ? 'ask' : route.view === 'library' ? 'library' : route.view === 'team' ? 'team' : 'cases';
  const counts = viewCounts(cases);

  const openView = (next: CaseView) => {
    caseView.set(next);
    if (route.view !== 'queue') navigate({ view: 'queue', code: null });
  };

  return (
    <nav className="side" aria-label={s.sections}>
      <a className="side-brand" href={format({ view: 'queue', code: null })}>
        <BrandMark className="side-mark" />
        <span className="side-wordmark">LegalPuente</span>
        <span className="caps side-team">{s.team}</span>
      </a>
      <LanguageSwitch />

      <ul className="side-nav">
        <li>
          <NavLink href={format({ view: 'queue', code: null })} icon="inbox" current={section === 'cases'} label={unlocked ? s.cases : s.openCases}>
            {unlocked ? <span className="side-count num">{cases.length}</span> : <Icon name="lock" small />}
          </NavLink>
          {unlocked ? (
            <ul className="side-views" aria-label={s.caseViews}>
              {SIDEBAR_VIEWS.map((v) => (
                <li key={v}>
                  <button
                    type="button"
                    className="side-view"
                    aria-current={section === 'cases' && view === v ? 'true' : undefined}
                    data-urgent={v === 'urgent' && counts.urgent > 0 ? 'true' : undefined}
                    onClick={() => openView(v)}
                  >
                    {v === 'urgent' ? <Icon name="flag" small /> : <span className="side-view-dot" aria-hidden="true" />}
                    <span className="side-label">{label(v)}</span>
                    <span className="side-count num">{counts[v]}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </li>
        <li>
          <NavLink href={format({ view: 'ask' })} icon="chat" current={section === 'ask'} label={s.ask}>
            {unlocked ? null : <Icon name="lock" small />}
          </NavLink>
        </li>
        <li>
          <NavLink href={format({ view: 'library' })} icon="book" current={section === 'library'} label={s.library} />
        </li>
        {unlocked ? (
          <li>
            <NavLink href={format({ view: 'team' })} icon="users" current={section === 'team'} label={s.team} />
          </li>
        ) : null}
      </ul>

      <div className="side-foot">
        {unlocked ? (
          <ul className="side-keys" aria-label={s.keys}>
            <li data-open="true">
              <Icon name="key" small />
              {s.testimonyKey}
            </li>
            <li data-open={keys.identity ? 'true' : 'false'}>
              <Icon name={keys.identity ? 'key' : 'lock'} small />
              {keys.identity ? s.identityKey : s.noIdentityKey}
            </li>
          </ul>
        ) : null}
        {session.state === 'ready' ? (
          <p className="side-email" title={session.email}>
            {session.email}
          </p>
        ) : null}
        {unlocked ? (
          <button type="button" className="btn btn-ghost side-lock" onClick={lock} aria-label={s.lockLabel}>
            <Icon name="lock" small />
            <span className="side-label">{s.lock}</span>
          </button>
        ) : null}
      </div>
    </nav>
  );
}

/**
 * Español | English, at the top of the sidebar and on the access gate: one click switches every screen, and the
 * choice is remembered on this computer. Each option is labelled in its own language so either reader finds it.
 */
export function LanguageSwitch() {
  const { locale, setLocale } = useAdmin();
  const s = useStrings(S);
  return (
    <div className="lang side-lang" role="group" aria-label={s.language}>
      <button type="button" lang="es" aria-pressed={locale === 'es'} onClick={() => setLocale('es')} title="Ver el portal en español">
        <span className="side-lang-long">Español</span>
        <span className="side-lang-short" aria-hidden="true">
          ES
        </span>
      </button>
      <button type="button" lang="en" aria-pressed={locale === 'en'} onClick={() => setLocale('en')} title="View the portal in English">
        <span className="side-lang-long">English</span>
        <span className="side-lang-short" aria-hidden="true">
          EN
        </span>
      </button>
    </div>
  );
}

function NavLink({ href, icon, current, label, children }: { href: string; icon: IconName; current: boolean; label: string; children?: ReactNode }) {
  return (
    <a className="side-link" href={href} aria-current={current ? 'page' : undefined} title={label}>
      <Icon name={icon} small />
      <span className="side-label">{label}</span>
      {children}
    </a>
  );
}

export function AccessScreen() {
  const { session } = useAdmin();
  const s = useStrings(S);
  return (
    <div className="admin-gate">
      <LanguageSwitch />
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
