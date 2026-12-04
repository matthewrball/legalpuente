import type { PrivateKeyFile, StaffMe } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useId, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { adminApi } from '../api';
import { isRecoveryKit, openRecoveryKit, readKeyFile } from '../keys';
import { enrollPasskey, passkeySupport, sealGrant, unlockWithPasskey, type VerifiedMember } from '../passkey';
import { format } from '../route';
import { useAdmin, useStrings } from '../store';
import { fileKeys } from './fileKeys';
import { actionError, pickKeys, selfCheck, unlockView, type SelfCheck, type Support } from './logic';
import { verifiedSelf } from './self';
import { S } from './strings';
import { useLoad, useMemberCodes } from './useLoad';
import { useVerifiedMember, verifiedMember } from './verifiedMember';
import './unlock.css';

const loadStatus = async (): Promise<{ me: StaffMe; support: Support }> => {
  const [me, support] = await Promise.all([adminApi.staffMe(), passkeySupport()]);
  return { me, support };
};

/**
 * Shown after the Access sign-in while no testimony key is open: set up a passkey, wait for access, or unlock. One
 * coupon on the desk: the everyday action on the sheet, the rarer paths on the stub below the perforation.
 * `recovery` (only at #/recovery) adds restoring the keys from the organization's recovery kit; staff never need
 * a key file otherwise.
 */
export function UnlockScreen({ recovery = false }: { recovery?: boolean }) {
  const s = useStrings(S);
  const [status, reload] = useLoad(loadStatus);
  return (
    <main className="ws-page unlock-page">
      <div className="unlock-gate">
        <article className="unlock-sheet" aria-labelledby="unlock-title" aria-busy={status.phase === 'loading'}>
          {status.phase === 'error' ? (
            <Sheet
              body={
                <div className="unlock-notice" role="alert">
                  <p>
                    <Icon name="alert" small />
                    <span>{s.loadError}</span>
                  </p>
                  <button type="button" className="btn btn-line unlock-small" onClick={reload}>
                    <Icon name="refresh" small />
                    {s.retry}
                  </button>
                </div>
              }
            />
          ) : status.value ? (
            <Ready me={status.value.me} support={status.value.support} reload={reload} recovery={recovery} />
          ) : (
            <Sheet
              body={
                <>
                  <p className="help unlock-checking" role="status">
                    {s.loading}
                  </p>
                  <div className="unlock-primary unlock-placeholder" aria-hidden="true" />
                </>
              }
            />
          )}
        </article>
      </div>
    </main>
  );
}

/** The coupon: title and the one thing to do on the sheet; secondary paths, the memory note and the library on the stub. */
function Sheet({ stamp, body, stub }: { stamp?: ReactNode; body: ReactNode; stub?: ReactNode }) {
  const s = useStrings(S);
  return (
    <>
      <div className="unlock-body">
        <header className="unlock-head">
          <span className="unlock-seal" aria-hidden="true">
            <Icon name="lock" />
          </span>
          <h1 id="unlock-title" className="unlock-title">
            {s.title}
          </h1>
          {stamp}
        </header>
        {body}
      </div>
      <div className="perf unlock-perf" aria-hidden="true" />
      <div className="unlock-stub">
        {stub}
        <p className="unlock-memory">
          <Icon name="clock" small />
          <span>{s.memoryNote}</span>
        </p>
        <a className="unlock-library" href={format({ view: 'library' })}>
          <Icon name="book" small />
          {s.library}
        </a>
      </div>
    </>
  );
}

type Busy = 'unlock' | 'enroll' | 'setup' | 'verify' | null;

function Ready({ me, support, reload, recovery }: { me: StaffMe; support: Support; reload: () => Promise<void>; recovery: boolean }) {
  const { unlock } = useAdmin();
  const s = useStrings(S);
  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [identitySaved, setIdentitySaved] = useState(false);
  const [redo, setRedo] = useState(false);
  const view = unlockView(me, support);
  const enrollment = me.enrollment;
  const self = selfCheck(useVerifiedMember(me.email), me.email, enrollment);
  // The server lists another key than the one the passkey opens: nothing here may be trusted, and setting up
  // again would not fix it.
  const mismatch = self.state === 'mismatch' || notice === 'mismatch';

  const attempt = async (kind: Exclude<Busy, null>, action: () => Promise<void>) => {
    setBusy(kind);
    setNotice(null);
    setIdentitySaved(false);
    try {
      await action();
    } catch (error) {
      setNotice(actionError(error));
    } finally {
      setBusy(null);
    }
  };

  const unlockNow = () =>
    attempt('unlock', async () => {
      if (!enrollment) return;
      let opened: PrivateKeyFile[] = [];
      await unlock(async () => {
        const result = await unlockWithPasskey(me.email, enrollment, me.grants);
        verifiedMember.set(result.member);
        opened = result.keys;
        // Without the testimony key nothing opens; do not leave an identity key behind on this screen.
        return opened.some((k) => k.role === 'testimony') ? opened : [];
      });
      if (!opened.some((k) => k.role === 'testimony')) setNotice('stale');
    });

  const enroll = () =>
    attempt('enroll', async () => {
      setRedo(false);
      const created = await enrollPasskey(me.email);
      await adminApi.enroll(created.enrollment);
      verifiedMember.set(created.member);
      fileKeys.set([]);
      await reload();
    });

  const verify = () =>
    attempt('verify', async () => {
      if (enrollment) await verifiedSelf(me.email, enrollment);
    });

  /** Recovery: seals each key (from the kit or key files) to this member's own verified key, then opens the cases. */
  const setup = (files: File[], passphrase: string) =>
    attempt('setup', async () => {
      if (!enrollment || !files.length) return;
      // Already verified (the picker only shows then); never the server's copy of the enrollment.
      const recipient = await verifiedSelf(me.email, enrollment);
      const opened = await Promise.all(
        files.map(async (file) => {
          const text = await file.text();
          return isRecoveryKit(text) ? openRecoveryKit(text, passphrase) : [await readKeyFile(file)];
        }),
      );
      const keys = pickKeys(opened.flat());
      const grantSelf = async (key: PrivateKeyFile) => adminApi.grant(me.email, key.role, await sealGrant(recipient, key));
      if (!keys.some((k) => k.role === 'testimony')) {
        // Only the identity key: save it, and keep waiting for the testimony key.
        await Promise.all(keys.map(grantSelf));
        await reload();
        setIdentitySaved(true);
        return;
      }
      // The file opens the cases even if saving fails; the top bar then says why, or offers to save again.
      const results = await Promise.allSettled(keys.map(grantSelf));
      await unlock(async () => keys);
      fileKeys.set(
        keys.map((k, i) => {
          const result = results[i]!;
          return {
            role: k.role,
            kid: k.kid,
            saved: result.status === 'fulfilled',
            refused: result.status === 'rejected' && actionError(result.reason) === 'not_a_holder',
          };
        }),
      );
    });

  if (view === 'unsupported') {
    return (
      <Sheet
        body={
          <div className="unlock-notice" role="alert">
            <p>
              <Icon name="alert" small />
              <span>{s.unsupported}</span>
            </p>
          </div>
        }
      />
    );
  }

  if (view === 'enroll') {
    return (
      <Sheet
        body={
          <>
            <div className="unlock-lines">
              {s.enrollBody.map((line) => (
                <p key={line} className="help">
                  {line}
                </p>
              ))}
            </div>
            <button type="button" className="btn unlock-primary" onClick={enroll} disabled={busy !== null} aria-busy={busy === 'enroll'}>
              <Icon name="key" small />
              {busy === 'enroll' ? s.enrolling : s.enroll}
            </button>
            <Notice code={notice} email={me.email} />
          </>
        }
      />
    );
  }

  const fileSetup = recovery ? (
    <SetupFromFile
      summary={s.recoverySummary}
      open
      verified={self.state === 'verified'}
      busy={busy}
      onVerify={verify}
      onFiles={setup}
    />
  ) : null;
  const redoControl = (
    <Redo
      open={redo}
      warn={me.grants.length > 0}
      busy={busy}
      onAsk={() => (me.grants.length > 0 ? setRedo(true) : void enroll())}
      onCancel={() => setRedo(false)}
      onConfirm={enroll}
    />
  );
  const saved = identitySaved ? (
    <p className="unlock-ok" role="status">
      <Icon name="check" small />
      {s.identitySaved}
    </p>
  ) : null;

  if (view === 'waiting') {
    return (
      <Sheet
        stamp={mismatch ? null : <span className="stamp unlock-stamp">{s.waitingStamp}</span>}
        body={
          <>
            {mismatch ? <MismatchAlert /> : null}
            <p className="unlock-lead">{s.waitingTitle}</p>
            <dl className="unlock-fields">
              <div className="unlock-field">
                <dt className="help">{s.waitingTell}</dt>
                <dd className="unlock-email carbon">{me.email}</dd>
              </div>
              {mismatch ? null : <MyCode self={self} busy={busy} onVerify={verify} />}
            </dl>
            <Notice code={notice} email={me.email} onRedo={() => setRedo(true)} />
            {saved}
          </>
        }
        stub={
          mismatch ? null : (
            <>
              {fileSetup}
              {redoControl}
            </>
          )
        }
      />
    );
  }

  return (
    <Sheet
      body={
        <>
          {mismatch ? <MismatchAlert /> : null}
          <div className="unlock-go">
            {/* Focused on arrival: the everyday path is one Enter (or click) and the passkey prompt. */}
            <button
              type="button"
              className="btn unlock-primary"
              onClick={unlockNow}
              disabled={busy !== null}
              aria-busy={busy === 'unlock'}
              aria-describedby="unlock-help"
              autoFocus={!mismatch}
            >
              <Icon name={busy === 'unlock' ? 'clock' : 'key'} small />
              {busy === 'unlock' ? s.unlocking : s.unlock}
            </button>
            <p id="unlock-help" className="help">
              {s.unlockHelp}
            </p>
          </div>
          <Notice code={notice} email={me.email} onRedo={() => setRedo(true)} />
          {saved}
        </>
      }
      stub={
        mismatch ? null : (
          <>
            <dl className="unlock-fields">
              <MyCode self={self} busy={busy} onVerify={verify} />
            </dl>
            {fileSetup}
            {redoControl}
          </>
        )
      }
    />
  );
}

function MismatchAlert() {
  const s = useStrings(S);
  return (
    <div className="unlock-notice unlock-mismatch" role="alert">
      <p>
        <Icon name="shield" small />
        <span>{s.notice.mismatch}</span>
      </p>
    </div>
  );
}

function Notice({ code, email, onRedo }: { code: string | null; email: string; onRedo?: () => void }) {
  const s = useStrings(S);
  // A mismatch has its own alert, without the re-setup offer.
  if (!code || code === 'mismatch') return null;
  if (code === 'cancelled') {
    return (
      <p className="help unlock-cancelled" role="status">
        {s.notice.cancelled}
      </p>
    );
  }
  return (
    <div className="unlock-notice" role="alert">
      <p>
        <Icon name="alert" small />
        <span>{s.notice[code] ?? s.notice.error}</span>
      </p>
      {code === 'stale' ? <p className="unlock-email carbon">{email}</p> : null}
      {code === 'wrong_passkey' && onRedo ? (
        <button type="button" className="btn btn-line unlock-small" onClick={onRedo}>
          <Icon name="refresh" small />
          {s.redoAsk}
        </button>
      ) : null}
    </div>
  );
}

/** The member's own code, only ever from the key their passkey opened in this tab. */
function MyCode({ self, busy, onVerify }: { self: SelfCheck; busy: Busy; onVerify: () => void }) {
  const s = useStrings(S);
  return (
    <div className="unlock-field">
      {/* Until verified the link names itself; the label only introduces the code. */}
      <dt className={self.state === 'verified' ? 'help' : 'sr-only'}>{s.myCode}</dt>
      <dd>
        {self.state === 'verified' ? (
          <VerifiedCode member={self.member} />
        ) : (
          <button type="button" className="unlock-link" onClick={onVerify} disabled={busy !== null}>
            <Icon name="eye" small />
            {busy === 'verify' ? s.verifying : s.showCode}
          </button>
        )}
      </dd>
    </div>
  );
}

function VerifiedCode({ member }: { member: VerifiedMember }) {
  const s = useStrings(S);
  const members = useMemo(() => [member], [member]);
  const code = useMemberCodes(members)(member);
  return (
    <>
      <span className="num carbon unlock-code-value">{code ?? '…'}</span>
      <span className="help unlock-code-help">{s.myCodeHelp}</span>
    </>
  );
}

function SetupFromFile({
  summary,
  open,
  verified,
  busy,
  onVerify,
  onFiles,
}: {
  summary: string;
  open: boolean;
  verified: boolean;
  busy: Busy;
  onVerify: () => void;
  onFiles: (files: File[], passphrase: string) => void;
}) {
  const s = useStrings(S);
  const input = useRef<HTMLInputElement>(null);
  const [passphrase, setPassphrase] = useState('');
  const passphraseId = useId();
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    onFiles(files, passphrase);
  };
  return (
    <details className="unlock-setup" open={open || undefined}>
      <summary>
        <Icon name="file" small />
        <span>{summary}</span>
        <Icon name="chevron" small />
      </summary>
      <div className="unlock-setup-body">
        <p className="help">{s.setupBody}</p>
        {verified ? (
          <>
            <label className="label" htmlFor={passphraseId}>
              {s.passphrase}
            </label>
            <input
              id={passphraseId}
              type="password"
              className="field unlock-passphrase"
              autoComplete="off"
              spellCheck={false}
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
            />
            <input
              ref={input}
              type="file"
              multiple
              accept=".json,.lpkit,application/json"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={onChange}
            />
            <button type="button" className="btn btn-line unlock-small" onClick={() => input.current?.click()} disabled={busy !== null}>
              <Icon name="paperclip" small />
              {busy === 'setup' ? s.setupSaving : s.setupPick}
            </button>
          </>
        ) : (
          <>
            {/* Confirm the member key first, in its own click: a passkey prompt needs a fresh user gesture. */}
            <p className="help">{s.verifyNote}</p>
            <button type="button" className="btn btn-line unlock-small" onClick={onVerify} disabled={busy !== null}>
              <Icon name="shield" small />
              {busy === 'verify' ? s.verifying : s.setupVerify}
            </button>
          </>
        )}
      </div>
    </details>
  );
}

function Redo({
  open,
  warn,
  busy,
  onAsk,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  warn: boolean;
  busy: Busy;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const s = useStrings(S);
  if (!open || !warn) {
    return (
      <button type="button" className="unlock-link" onClick={onAsk} disabled={busy !== null}>
        <Icon name="refresh" small />
        {busy === 'enroll' ? s.enrolling : s.redoAsk}
      </button>
    );
  }
  return (
    <div
      className="unlock-confirm"
      role="group"
      aria-label={s.redoAsk}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <p className="help">{s.redoWarn}</p>
      <div className="unlock-confirm-actions">
        <button type="button" className="btn btn-line unlock-small unlock-danger" onClick={onConfirm} disabled={busy !== null}>
          {busy === 'enroll' ? s.enrolling : s.redoConfirm}
        </button>
        <button type="button" className="btn btn-quiet unlock-small" onClick={onCancel} autoFocus>
          {s.cancel}
        </button>
      </div>
    </div>
  );
}
