import type { KeyRole, Locale, StaffMember } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { Fragment, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { adminApi } from '../api';
import { formatDateTime } from '../case/format';
import { AUDIT_LABEL } from '../case/strings';
import { sealGrant } from '../passkey';
import { useAdmin, useStrings } from '../store';
import { accessEvents, actionError, parseSubject, roleControls, selfCheck, sortMembers } from './logic';
import { verifiedSelf } from './self';
import { ROLE_LABEL, TEAM } from './strings';
import { useLoad, useMemberCodes } from './useLoad';
import { useVerifiedMember } from './verifiedMember';
import './unlock.css';

const day = (iso: string, locale: Locale) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso));

/** A confirm open under one member. A grant keeps the exact key and code that were shown, and seals to that. */
type Pending =
  | { kind: 'grant'; role: KeyRole; target: StaffMember }
  | { kind: 'revoke'; role: KeyRole; email: string }
  | { kind: 'remove'; email: string };

const loadAudit = () => adminApi.audit();
const COLUMNS = 5;
const NEEDS_KEY_ID = 'team-needs-key';
const MISMATCH_ID = 'team-mismatch';

/** Who has set up a passkey, which keys each can open, and the access changes behind that. */
export function TeamView() {
  const { session, keys, locale } = useAdmin();
  const t = useStrings(TEAM);
  const roleLabel = ROLE_LABEL[locale];
  const [staff, reloadStaff] = useLoad(adminApi.staff);
  const [audit, reloadAudit] = useLoad(loadAudit);
  const members = useMemo(() => sortMembers(staff.value ?? []), [staff.value]);
  const [pending, setPending] = useState<Pending | null>(null);
  const me = session.state === 'ready' ? session.email : '';
  const verified = useVerifiedMember(me);
  // Your own code comes only from the key your passkey opened in this tab, never from the server's listing.
  const own = selfCheck(verified, me, members.find((m) => m.email === me) ?? null);
  const [mismatchSeen, setMismatchSeen] = useState(false);
  // The server lists another key for you than the one your passkey opens: no grant from here can be trusted.
  const mismatch = own.state === 'mismatch' || mismatchSeen;
  // The confirm seals to the key it showed, even if a reload brought a different one.
  const keyed = useMemo(
    () => [...members, ...(pending?.kind === 'grant' ? [pending.target] : []), ...(verified ? [verified] : [])],
    [members, pending, verified],
  );
  const codeOf = useMemberCodes(keyed);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ email: string; code: string } | null>(null);
  // The control that opened the confirm, so cancelling puts focus back where it was.
  const opener = useRef<HTMLElement | null>(null);

  const ask = (next: Pending | null) => {
    if (next) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPending(next);
    setChecked(false);
    setError(null);
  };
  const cancel = () => {
    ask(null);
    opener.current?.focus();
  };
  const onConfirmKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') cancel();
  };

  const run = async (email: string, action: () => Promise<void>) => {
    setBusy(email);
    setError(null);
    try {
      await action();
      setPending(null);
    } catch (e) {
      const code = actionError(e) ?? 'error';
      if (code === 'mismatch') setMismatchSeen(true);
      setError({ email, code });
      // The member's key changed under the confirm: the code shown no longer applies.
      if (code === 'not_enrolled' || code === 'wrong_recipient') setPending(null);
    } finally {
      setBusy(null);
      await Promise.all([reloadStaff(), reloadAudit()]);
    }
  };

  const grant = (target: StaffMember, role: KeyRole) =>
    run(target.email, async () => {
      const key = keys[role];
      if (!key) return;
      // Your own row: seal only to the key your passkey opens (one prompt if not yet in this tab).
      const recipient = target.email === me ? await verifiedSelf(me) : target;
      await adminApi.grant(target.email, role, await sealGrant(recipient, key));
    });

  const showMyCode = () =>
    run(me, async () => {
      await verifiedSelf(me);
    });

  const events = accessEvents(audit.value ?? []);
  const waiting = members.filter((m) => m.roles.length === 0);
  const groups = waiting.length
    ? [
        { id: 'waiting', label: t.waiting, rows: waiting },
        { id: 'active', label: t.withAccess, rows: members.filter((m) => m.roles.length > 0) },
      ].filter((g) => g.rows.length)
    : [{ id: 'active', label: null, rows: members }];
  const refreshing = staff.phase === 'loading' && staff.value !== null;

  const memberRows = (member: StaffMember) => {
    const self = member.email === me;
    const code = self ? (own.state === 'verified' ? codeOf(own.member) : undefined) : codeOf(member);
    const isWaiting = member.roles.length === 0;
    const open = pending && ('target' in pending ? pending.target.email : pending.email) === member.email ? pending : null;
    const working = busy === member.email;
    const targetCode = open?.kind === 'grant' ? codeOf(open.target) : undefined;
    const controls = roleControls(member, keys);
    const rowError = error?.email === member.email && error.code !== 'mismatch' ? error.code : null;
    // Sub-rows (alerts, confirms, errors) share the member row's tint.
    const tone = { 'data-waiting': isWaiting || undefined, 'data-open': open ? true : undefined };
    return (
      <Fragment key={member.email}>
        <tr className="team-row" data-waiting={isWaiting || undefined} data-open={open ? true : undefined} aria-busy={working || undefined}>
          <th scope="row" className="team-person">
            <span className="team-person-in">
              <span className="team-avatar" aria-hidden="true">
                {member.email.slice(0, 1).toUpperCase()}
              </span>
              <span className="team-person-text">
                <span className="team-email">{member.email}</span>
                <span className="team-tags">
                  {self ? <span className="chip team-you">{t.you}</span> : null}
                </span>
              </span>
            </span>
          </th>
          <td className="team-cell" data-label={t.enrolledCol}>
            <time className="num" dateTime={member.enrolledAt}>
              {day(member.enrolledAt, locale)}
            </time>
          </td>
          <td className="team-cell" data-label={t.code}>
            {self && mismatch ? (
              <span className="team-code-bad">
                <Icon name="alert" small />—
              </span>
            ) : self && own.state !== 'verified' ? (
              <button type="button" className="team-link" onClick={() => void showMyCode()} disabled={working}>
                <Icon name="eye" small />
                {t.showCode}
              </button>
            ) : (
              <span className="num carbon team-code">{code ?? '…'}</span>
            )}
          </td>
          <td className="team-cell" data-label={t.access}>
            <ul className="team-roles" aria-label={`${t.access}: ${member.email}`}>
              {controls.map(({ role, held, canGrant }) => (
                <li key={role} className="team-role">
                  {held ? (
                    <>
                      <span className="chip team-role-chip">
                        <Icon name="key" small />
                        {roleLabel[role]}
                        <button
                          type="button"
                          className="team-chip-x"
                          disabled={working}
                          aria-label={t.revokeLabel(roleLabel[role])}
                          title={t.revokeLabel(roleLabel[role])}
                          aria-expanded={open?.kind === 'revoke' && open.role === role}
                          onClick={() => ask({ kind: 'revoke', role, email: member.email })}
                        >
                          <Icon name="close" small />
                        </button>
                      </span>
                      <span className="team-meta">
                        {t.grantedBy(held.grantedBy, day(held.grantedAt, locale))}
                      </span>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-line team-small team-grant"
                      disabled={!canGrant || working || mismatch}
                      title={canGrant ? (mismatch ? t.mismatch : undefined) : t.grantNeedsKey(roleLabel[role])}
                      aria-describedby={!canGrant ? NEEDS_KEY_ID : mismatch ? MISMATCH_ID : undefined}
                      aria-expanded={self ? undefined : open?.kind === 'grant' && open.role === role}
                      onClick={() => {
                        // Granting yourself needs no out-of-band check: it seals to your own passkey.
                        if (self) void grant(member, role);
                        else ask({ kind: 'grant', role, target: member });
                      }}
                    >
                      <Icon name={canGrant ? 'plus' : 'lock'} small />
                      {t.grant(roleLabel[role])}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {self && !mismatch && own.state !== 'verified' && controls.some((c) => c.canGrant) ? (
              <p className="team-meta">{t.verifyNote}</p>
            ) : null}
          </td>
          <td className="team-cell team-actions">
            <button
              type="button"
              className="team-icon-btn team-remove"
              disabled={working}
              aria-label={`${t.remove}: ${member.email}`}
              title={t.remove}
              aria-expanded={open?.kind === 'remove'}
              onClick={() => ask({ kind: 'remove', email: member.email })}
            >
              <Icon name="trash" small />
              <span className="team-remove-text">{t.remove}</span>
            </button>
          </td>
        </tr>

        {self && mismatch ? (
          <tr className="team-sub" {...tone}>
            <td colSpan={COLUMNS}>
              <p id={MISMATCH_ID} className="team-alert team-alert-strong" role="alert">
                <Icon name="shield" small />
                <span>{t.mismatch}</span>
              </p>
            </td>
          </tr>
        ) : null}

        {open ? (
          <tr className="team-sub" {...tone}>
            <td colSpan={COLUMNS}>
              {open.kind === 'grant' ? (
                <div className="team-confirm" role="group" aria-label={t.grant(roleLabel[open.role])} onKeyDown={onConfirmKey}>
                  <div className="team-confirm-text">
                    {targetCode ? (
                      <>
                        <p>{t.confirmGrant(open.target.email)}</p>
                        <p className="num carbon team-confirm-code">{targetCode}</p>
                      </>
                    ) : (
                      <p className="help" role="status">
                        {t.codePending}
                      </p>
                    )}
                  </div>
                  <div className="team-confirm-side">
                    <label className="team-check">
                      <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} autoFocus />
                      {t.confirmChecked}
                    </label>
                    <div className="team-confirm-actions">
                      <button
                        type="button"
                        className="btn team-small team-go"
                        disabled={!checked || !targetCode || working || mismatch}
                        onClick={() => void grant(open.target, open.role)}
                      >
                        <Icon name="check" small />
                        {t.confirmGrantGo}
                      </button>
                      <button type="button" className="btn btn-quiet team-small" onClick={cancel}>
                        {t.cancel}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className="team-confirm"
                  data-tone="danger"
                  role="group"
                  aria-label={open.kind === 'revoke' ? t.revokeLabel(roleLabel[open.role]) : t.remove}
                  onKeyDown={onConfirmKey}
                >
                  <div className="team-confirm-text">
                    <p>{open.kind === 'revoke' ? t.revokeAsk(roleLabel[open.role], open.email) : t.removeAsk(open.email)}</p>
                  </div>
                  <div className="team-confirm-actions">
                    <button
                      type="button"
                      className="btn btn-line team-small team-danger"
                      disabled={working}
                      onClick={() =>
                        void run(open.email, () =>
                          open.kind === 'revoke' ? adminApi.revoke(open.email, open.role) : adminApi.removeMember(open.email),
                        )
                      }
                    >
                      <Icon name={open.kind === 'revoke' ? 'close' : 'trash'} small />
                      {open.kind === 'revoke' ? t.revokeGo : t.removeGo}
                    </button>
                    <button type="button" className="btn btn-quiet team-small" onClick={cancel} autoFocus>
                      {t.cancel}
                    </button>
                  </div>
                </div>
              )}
            </td>
          </tr>
        ) : null}

        {rowError ? (
          <tr className="team-sub" {...tone}>
            <td colSpan={COLUMNS}>
              <p className="team-alert" role="alert">
                <Icon name="alert" small />
                <span>{self && rowError === 'not_a_holder' ? t.notAuthorized : (t.errors[rowError] ?? t.errors.error)}</span>
              </p>
            </td>
          </tr>
        ) : null}
      </Fragment>
    );
  };

  return (
    <main className="ws-page">
      <div className="team" aria-busy={staff.phase === 'loading'}>
        <header className="team-head">
          <div className="team-head-text">
            <h1 className="team-title">{t.title}</h1>
            <p className="help team-lead">{t.lead}</p>
          </div>
          <div className="team-head-side">
            {staff.value ? <p className="num team-count">{t.count(members.length, waiting.length)}</p> : null}
            <button
              type="button"
              className="btn btn-quiet team-small"
              onClick={() => void Promise.all([reloadStaff(), reloadAudit()])}
              aria-busy={refreshing}
            >
              <Icon name="refresh" small />
              {t.refresh}
            </button>
          </div>
        </header>

        <section className="team-sheet" aria-label={t.title}>
          {keys.identity ? null : (
            <p id={NEEDS_KEY_ID} className="team-needs">
              <Icon name="lock" small />
              <span>{t.grantNeedsKey(roleLabel.identity)}</span>
            </p>
          )}
          {staff.phase === 'error' ? (
            <div className="team-state" role="alert">
              <p className="team-alert">
                <Icon name="alert" small />
                <span>{t.loadError}</span>
              </p>
              <button type="button" className="btn btn-line team-small" onClick={() => void reloadStaff()}>
                <Icon name="refresh" small />
                {t.retry}
              </button>
            </div>
          ) : null}
          {!staff.value && staff.phase === 'loading' ? (
            <p className="help team-state" role="status">
              {t.loading}
            </p>
          ) : null}
          {staff.value && !members.length ? <p className="help team-state">{t.empty}</p> : null}

          {members.length ? (
            <table className="team-table team-members">
              <thead>
                <tr>
                  <th scope="col">{t.person}</th>
                  <th scope="col">{t.enrolledCol}</th>
                  <th scope="col">{t.code}</th>
                  <th scope="col">{t.access}</th>
                  <th scope="col">
                    <span className="sr-only">{t.actions}</span>
                  </th>
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.id} data-group={group.id}>
                  {group.label ? (
                    <tr className="team-group">
                      <th scope="colgroup" colSpan={COLUMNS}>
                        <span className="caps">{group.label}</span>
                        <span className="num team-group-count">{group.rows.length}</span>
                      </th>
                    </tr>
                  ) : null}
                  {group.rows.map(memberRows)}
                </tbody>
              ))}
            </table>
          ) : null}
        </section>

        <p className="team-note">
          <Icon name="shield" small />
          <span>{t.revokeNote}</span>
        </p>

        <section className="team-activity" aria-labelledby="team-activity">
          <h2 id="team-activity" className="team-h2">
            {t.activity}
          </h2>
          <div className="team-sheet">
            {audit.phase === 'error' ? (
              <p className="team-alert team-state" role="alert">
                <Icon name="alert" small />
                <span>{t.activityError}</span>
              </p>
            ) : audit.value && !events.length ? (
              <p className="help team-state">{t.activityEmpty}</p>
            ) : events.length ? (
              <div className="team-table-wrap">
                <table className="team-table team-log">
                  <thead>
                    <tr>
                      <th scope="col">{t.when}</th>
                      <th scope="col">{t.who}</th>
                      <th scope="col">{t.what}</th>
                      <th scope="col">{t.whom}</th>
                      <th scope="col">{t.key}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((e, i) => {
                      const subject = parseSubject(e.subject ?? '');
                      return (
                        <tr key={`${e.at}-${i}`}>
                          <td className="num carbon team-when">{formatDateTime(e.at, locale)}</td>
                          <td>{e.actor}</td>
                          <td>{AUDIT_LABEL[locale][e.action]}</td>
                          <td>{subject.email}</td>
                          <td>{subject.role ? <span className="chip team-log-role">{roleLabel[subject.role]}</span> : null}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="help team-state" role="status">
                {t.loading}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
