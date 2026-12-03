import { IDENTITY_SHEET, tr } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useState } from 'react';
import type { OpenedCase } from '../model';
import type { RevealedIdentity } from '../session';
import { useAdmin, useStrings } from '../store';
import { AnswerView } from './Answers';
import { formatDateTime } from './format';
import { S } from './strings';

export function ConsentPanel({ item }: { item: OpenedCase }) {
  const { locale, keys, session, revealIdentity } = useAdmin();
  const s = useStrings(S);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [revealed, setRevealed] = useState<RevealedIdentity | null>(null);

  // A locked session drops the identity key: forget anything revealed with it.
  if (revealed && !keys.identity) setRevealed(null);

  const reveal = async () => {
    setBusy(true);
    setError(false);
    try {
      setRevealed(await revealIdentity(item.code));
      setConfirming(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const consent = revealed?.signature.consent ?? item.testimony.consent;
  const email = session.state === 'ready' ? session.email : '';
  const contact = revealed?.identity?.contact;
  const handles = contact ? (['email', 'signal', 'whatsapp'] as const).filter((k) => contact[k]) : [];

  return (
    <section className="case-block" aria-labelledby="case-consent" id="case-sec-consent">
      <h2 id="case-consent" className="case-h2">
        {s.consent}
      </h2>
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
            const granted = consent[c.id];
            return (
              <tr key={c.id}>
                <td>{tr(c.label, locale)}</td>
                <td className="case-yn">
                  <span className="case-yes-no" data-granted={granted === true}>
                    {granted === true ? <Icon name="check" small /> : null}
                    {granted === true ? s.granted : s.denied}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="case-signature">
        <span className="caps ink-2">{s.signature}</span>
        {revealed ? (
          <span className="carbon">
            {s.signedBy(revealed.signature.name, formatDateTime(revealed.signature.signedAt, locale))}
          </span>
        ) : (
          <span>
            <Icon name="lock" small /> {s.signedHidden}
          </span>
        )}
      </div>

      {!item.record.hasIdentity ? <p className="case-muted">{s.noIdentity}</p> : null}

      {revealed ? (
        <div className="case-identity">
          {revealed.identity ? (
            <>
              <h3 className="caps ink-2">{s.identitySheet}</h3>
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
              <h3 className="caps ink-2">{s.contactHandles}</h3>
              {handles.length ? (
                <dl className="case-identity-list">
                  {handles.map((k) => (
                    <div key={k}>
                      <dt>{k === 'email' ? (locale === 'es' ? 'Correo' : 'Email') : k === 'signal' ? 'Signal' : 'WhatsApp'}</dt>
                      <dd className="carbon">{contact![k]}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="case-muted">{s.noHandles}</p>
              )}
            </>
          ) : null}
          <button type="button" className="btn btn-line" onClick={() => setRevealed(null)}>
            <Icon name="eye" small />
            {s.hide}
          </button>
        </div>
      ) : !keys.identity ? (
        <p className="case-note">
          <Icon name="key" small />
          {s.revealNeedsKey}
        </p>
      ) : confirming ? (
        <div className="case-composer" role="group" aria-labelledby="case-reveal-title">
          <p id="case-reveal-title" className="case-composer-title">
            {s.revealConfirmTitle}
          </p>
          <p>{s.revealConfirm(email)}</p>
          {error ? (
            <p className="case-error" role="alert">
              {s.revealError}
            </p>
          ) : null}
          <div className="case-composer-actions">
            <button type="button" className="btn btn-line" onClick={reveal} disabled={busy} autoFocus>
              {busy ? s.revealing : s.revealGo}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setConfirming(false)} disabled={busy}>
              {s.cancel}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-line" onClick={() => setConfirming(true)}>
          <Icon name="user" small />
          {s.reveal}
        </button>
      )}
    </section>
  );
}
