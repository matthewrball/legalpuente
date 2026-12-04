import type { KeyRole, Locale, StaffMember } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useMemo, useState } from 'react';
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

  const ask = (next: Pending | null) => {
    setPending(next);
    setChecked(false);
    setError(null);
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

  return (
    <main className="team">
      <article className="coupon coupon-body team-card" aria-busy={staff.phase === 'loading'}>
        <div className="team-head">
          <h1 className="title-sm">{t.title}</h1>
          <button type="button" className="btn btn-quiet" onClick={() => void Promise.all([reloadStaff(), reloadAudit()])}>
            <Icon name="refresh" small />
            {t.refresh}
          </button>
        </div>
        <p className="help">{t.lead}</p>
        <p className="team-note">
          <Icon name="shield" small />
          <span>{t.revokeNote}</span>
        </p>
        {keys.identity ? null : <p className="help">{t.grantNeedsKey(roleLabel.identity)}</p>}

        {staff.phase === 'error' ? (
          <div className="team-load-error" role="alert">
            <p className="gate-error">{t.loadError}</p>
            <button type="button" className="btn btn-line" onClick={() => void reloadStaff()}>
              <Icon name="refresh" small />
              {t.retry}
            </button>
          </div>
        ) : null}
        {!staff.value && staff.phase === 'loading' ? (
          <p className="help" role="status">
            {t.loading}
          </p>
        ) : null}
        {staff.value && !members.length ? <p className="help">{t.empty}</p> : null}

        {members.length ? (
          <ul className="team-list">
            {members.map((member) => {
              const code = member.email === me ? (own.state === 'verified' ? codeOf(own.member) : undefined) : codeOf(member);
              const self = member.email === me;
              const waiting = member.roles.length === 0;
              const open = pending && ('target' in pending ? pending.target.email : pending.email) === member.email ? pending : null;
              const working = busy === member.email;
              const targetCode = open?.kind === 'grant' ? codeOf(open.target) : undefined;
              return (
                <li key={member.email} className="team-member" data-waiting={waiting || undefined}>
                  <div className="team-who">
                    <p className="team-email">
                      <Icon name="user" small />
                      <span>{member.email}</span>
                      {self ? <span className="chip">{t.you}</span> : null}
                      {waiting ? <span className="team-waiting">{t.waiting}</span> : null}
                    </p>
                    <p className="help">{t.enrolled(day(member.enrolledAt, locale))}</p>
                    {self && mismatch ? (
                      <p className="unlock-notice team-mismatch" role="alert">
                        <Icon name="alert" small />
                        <span>{t.mismatch}</span>
                      </p>
                    ) : self && own.state !== 'verified' ? (
                      <button type="button" className="unlock-redo team-show-code" onClick={() => void showMyCode()} disabled={working}>
                        {t.showCode}
                      </button>
                    ) : (
                      <p className="team-code">
                        <span className="caps ink-2">{t.code}</span>
                        <span className="num carbon">{code ?? '…'}</span>
                      </p>
                    )}
                  </div>

                  <ul className="team-roles" aria-label={member.email}>
                    {roleControls(member, keys).map(({ role, held, canGrant }) => (
                      <li key={role} className="team-role">
                        {held ? (
                          <>
                            <span className="chip team-role-chip">
                              <Icon name="key" small />
                              {roleLabel[role]}
                            </span>
                            <span className="help">{t.grantedBy(held.grantedBy, day(held.grantedAt, locale))}</span>
                            <button
                              type="button"
                              className="btn btn-quiet team-small"
                              disabled={working}
                              aria-expanded={open?.kind === 'revoke' && open.role === role}
                              onClick={() => ask({ kind: 'revoke', role, email: member.email })}
                            >
                              {t.revoke}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-line team-small"
                            disabled={!canGrant || working || mismatch}
                            title={canGrant ? undefined : t.grantNeedsKey(roleLabel[role])}
                            aria-expanded={self ? undefined : open?.kind === 'grant' && open.role === role}
                            onClick={() => {
                              // Granting yourself needs no out-of-band check: it seals to your own passkey.
                              if (self) void grant(member, role);
                              else ask({ kind: 'grant', role, target: member });
                            }}
                          >
                            <Icon name="plus" small />
                            {t.grant(roleLabel[role])}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {self && !mismatch && own.state !== 'verified' && roleControls(member, keys).some((c) => c.canGrant) ? (
                    <p className="help">{t.verifyNote}</p>
                  ) : null}

                  {open?.kind === 'grant' ? (
                    <div className="team-confirm" role="group" aria-label={t.grant(roleLabel[open.role])}>
                      <p>{targetCode ? t.confirmGrant(open.target.email, targetCode) : t.codePending}</p>
                      <label className="team-check">
                        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} autoFocus />
                        {t.confirmChecked}
                      </label>
                      <div className="team-confirm-actions">
                        <button
                          type="button"
                          className="btn btn-line"
                          disabled={!checked || !targetCode || working}
                          onClick={() => void grant(open.target, open.role)}
                        >
                          <Icon name="check" small />
                          {t.confirmGrantGo}
                        </button>
                        <button type="button" className="btn btn-quiet" onClick={() => ask(null)}>
                          {t.cancel}
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {open?.kind === 'revoke' ? (
                    <div className="team-confirm" role="group" aria-label={t.revoke}>
                      <p>{t.revokeAsk(roleLabel[open.role], open.email)}</p>
                      <div className="team-confirm-actions">
                        <button
                          type="button"
                          className="btn btn-line"
                          disabled={working}
                          onClick={() => void run(open.email, () => adminApi.revoke(open.email, open.role))}
                        >
                          {t.revokeGo}
                        </button>
                        <button type="button" className="btn btn-quiet" onClick={() => ask(null)} autoFocus>
                          {t.cancel}
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {open?.kind === 'remove' ? (
                    <div className="team-confirm" role="group" aria-label={t.remove}>
                      <p>{t.removeAsk(open.email)}</p>
                      <div className="team-confirm-actions">
                        <button
                          type="button"
                          className="btn btn-line team-danger"
                          disabled={working}
                          onClick={() => void run(open.email, () => adminApi.removeMember(open.email))}
                        >
                          <Icon name="trash" small />
                          {t.removeGo}
                        </button>
                        <button type="button" className="btn btn-quiet" onClick={() => ask(null)} autoFocus>
                          {t.cancel}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="team-remove"
                      disabled={working}
                      onClick={() => ask({ kind: 'remove', email: member.email })}
                    >
                      <Icon name="trash" small />
                      {t.remove}
                    </button>
                  )}
                  {error?.email === member.email && error.code !== 'mismatch' ? (
                    <p className="gate-error team-error" role="alert">
                      <Icon name="alert" small />
                      <span>{self && error.code === 'not_a_holder' ? t.notAuthorized : (t.errors[error.code] ?? t.errors.error)}</span>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </article>

      <section className="coupon coupon-body team-card" aria-labelledby="team-activity">
        <h2 id="team-activity" className="team-h2">
          {t.activity}
        </h2>
        {audit.phase === 'error' ? (
          <p className="gate-error" role="alert">
            {t.activityError}
          </p>
        ) : audit.value && !events.length ? (
          <p className="help">{t.activityEmpty}</p>
        ) : events.length ? (
          <div className="team-table-wrap">
            <table className="team-table">
              <thead>
                <tr>
                  <th scope="col">{t.when}</th>
                  <th scope="col">{t.who}</th>
                  <th scope="col">{t.what}</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e, i) => {
                  const subject = parseSubject(e.subject ?? '');
                  return (
                    <tr key={`${e.at}-${i}`}>
                      <td className="num carbon">{formatDateTime(e.at, locale)}</td>
                      <td>{e.actor}</td>
                      <td>
                        {AUDIT_LABEL[locale][e.action]}: {subject.email}
                        {subject.role ? ` · ${roleLabel[subject.role]}` : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </main>
  );
}
