import { IDENTITY_SHEET, tr } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useRef, useState } from 'react';
import type { OpenedCase } from '../model';
import type { RevealedIdentity } from '../session';
import { useAdmin, useStrings } from '../store';
import { AnswerView } from './Answers';
import { formatDateTime } from './format';
import { CHANNEL_LABEL, S } from './strings';

export interface IdentityReveal {
  revealed: RevealedIdentity | null;
  confirming: boolean;
  busy: boolean;
  error: boolean;
  ask(): void;
  cancel(): void;
  reveal(): Promise<void>;
  hide(): void;
}

/**
 * The identity reveal for one case, shared by the stub rail and the Consentimiento tab. Revealing asks first,
 * because the server records who opened the identity; locking the session forgets what was revealed.
 */
export function useIdentityReveal(item: OpenedCase, onRevealed: () => void): IdentityReveal {
  const { keys, revealIdentity } = useAdmin();
  const [revealed, setRevealed] = useState<RevealedIdentity | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  if (revealed && !keys.identity) setRevealed(null);

  return {
    revealed,
    confirming,
    busy,
    error,
    ask: () => {
      setError(false);
      setConfirming(true);
    },
    cancel: () => setConfirming(false),
    reveal: async () => {
      setBusy(true);
      setError(false);
      try {
        setRevealed(await revealIdentity(item.code));
        setConfirming(false);
        onRevealed();
      } catch {
        setError(true);
      } finally {
        setBusy(false);
      }
    },
    hide: () => setRevealed(null),
  };
}

/** Modal confirmation before an audited identity reveal. */
export function RevealDialog({ identity }: { identity: IdentityReveal }) {
  const { session } = useAdmin();
  const s = useStrings(S);
  const ref = useRef<HTMLDialogElement>(null);
  const email = session.state === 'ready' ? session.email : '';

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (identity.confirming && !dialog.open) dialog.showModal();
    if (!identity.confirming && dialog.open) dialog.close();
  }, [identity.confirming]);

  return (
    <dialog
      ref={ref}
      className="case-dialog"
      aria-labelledby="case-reveal-title"
      aria-describedby="case-reveal-body"
      onCancel={(e) => {
        if (identity.busy) e.preventDefault();
      }}
      onClose={identity.cancel}
    >
      <div className="case-dialog-icon" aria-hidden="true">
        <Icon name="eye" />
      </div>
      <h2 id="case-reveal-title" className="case-dialog-title">
        {s.revealConfirmTitle}
      </h2>
      <p id="case-reveal-body" className="case-dialog-body">
        {s.revealConfirm(email)}
      </p>
      {identity.error ? (
        <p className="case-error" role="alert">
          <Icon name="alert" small />
          {s.revealError}
        </p>
      ) : null}
      <div className="case-dialog-actions">
        <button type="button" className="btn btn-quiet" onClick={identity.cancel} disabled={identity.busy} autoFocus>
          {s.cancel}
        </button>
        <button type="button" className="btn case-btn-strong" onClick={() => void identity.reveal()} disabled={identity.busy} aria-busy={identity.busy}>
          <Icon name="eye" small />
          {identity.busy ? s.revealing : s.revealGo}
        </button>
      </div>
    </dialog>
  );
}

/** Rail block: is there an identity, and the way to reveal it. */
export function IdentityBlock({ item, identity, onShow }: { item: OpenedCase; identity: IdentityReveal; onShow(): void }) {
  const { keys } = useAdmin();
  const s = useStrings(S);
  if (!item.record.hasIdentity) return <p className="rail-muted">{s.noIdentity}</p>;
  if (identity.revealed)
    return (
      <div className="rail-stack">
        <p className="rail-line rail-line-carbon">
          <Icon name="eye" small />
          {s.identityRevealed}
        </p>
        <div className="rail-actions">
          <button type="button" className="btn btn-line case-btn-sm" onClick={onShow}>
            {s.seeIdentity}
          </button>
          <button type="button" className="btn btn-quiet case-btn-sm" onClick={identity.hide}>
            {s.hide}
          </button>
        </div>
      </div>
    );
  return (
    <div className="rail-stack">
      <p className="rail-line">
        <Icon name="lock" small />
        {s.hasIdentity}
      </p>
      {keys.identity ? (
        <button type="button" className="btn btn-line case-btn-sm" onClick={identity.ask}>
          <Icon name="user" small />
          {s.reveal}
        </button>
      ) : (
        <p className="rail-hint">
          <Icon name="key" small />
          {s.revealNeedsKey}
        </p>
      )}
    </div>
  );
}

export function ConsentPanel({ item, identity }: { item: OpenedCase; identity: IdentityReveal }) {
  const { locale, keys } = useAdmin();
  const s = useStrings(S);
  const { revealed } = identity;
  const consent = revealed?.signature.consent ?? item.testimony.consent;
  const contact = revealed?.identity?.contact;
  const handles = contact ? (['email', 'signal', 'whatsapp', 'sms'] as const).filter((k) => contact[k]) : [];

  return (
    <section className="case-panel" aria-labelledby="case-consent">
      <h2 id="case-consent" className="case-h2">
        {s.consent}
      </h2>

      <div className="case-signature">
        <span className="caps ink-2">{s.signature}</span>
        {revealed ? (
          <span className="carbon">{s.signedBy(revealed.signature.name, formatDateTime(revealed.signature.signedAt, locale))}</span>
        ) : (
          <span className="case-signature-hidden">
            <Icon name="lock" small />
            {s.signedHidden}
          </span>
        )}
      </div>

      {!item.record.hasIdentity ? (
        <p className="case-empty-note">
          <Icon name="user" small />
          {s.noIdentity}
        </p>
      ) : revealed ? (
        <div className="case-identity">
          {revealed.identity ? (
            <>
              <h3 className="case-h3">{s.identitySheet}</h3>
              <dl className="case-identity-list">
                {IDENTITY_SHEET.map((q) => (
                  <div key={q.id}>
                    <dt>{tr(q.prompt, locale)}</dt>
                    <dd>
                      <AnswerView question={q} answer={revealed.identity!.answers[q.id]} locale={locale} />
                    </dd>
                  </div>
                ))}
              </dl>
              <h3 className="case-h3">{s.contactHandles}</h3>
              {handles.length ? (
                <dl className="case-identity-list">
                  {handles.map((k) => (
                    <div key={k}>
                      <dt>{CHANNEL_LABEL[locale][k]}</dt>
                      <dd className="carbon">{contact![k]}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="case-muted">{s.noHandles}</p>
              )}
            </>
          ) : null}
          <button type="button" className="btn btn-line case-btn-sm" onClick={identity.hide}>
            <Icon name="eye" small />
            {s.hide}
          </button>
        </div>
      ) : keys.identity ? (
        <button type="button" className="btn btn-line case-btn-sm" onClick={identity.ask}>
          <Icon name="user" small />
          {s.reveal}
        </button>
      ) : (
        <p className="case-note">
          <Icon name="key" small />
          {s.revealNeedsKey}
        </p>
      )}
      <table className="case-table case-consent">
        <thead>
          <tr>
            <th scope="col">{s.consentItem}</th>
            <th scope="col" className="case-yn">
              <span className="sr-only">{s.granted}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {item.instrument.consent.map((c) => {
            const granted = consent[c.id] === true;
            return (
              <tr key={c.id}>
                <td>{tr(c.label, locale)}</td>
                <td className="case-yn">
                  <span className="case-yes-no" data-granted={granted}>
                    <Icon name={granted ? 'check' : 'close'} small />
                    {granted ? s.granted : s.denied}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
