import type { PrivateKeyFile, StaffMe } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { adminApi } from '../api';
import { readKeyFile } from '../keys';
import { enrollPasskey, passkeySupport, sealGrant, unlockWithPasskey, type VerifiedMember } from '../passkey';
import { format } from '../route';
import { TopBar } from '../shell';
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

/** Shown after the Access sign-in while no testimony key is open: set up a passkey, wait for access, or unlock. */
export function UnlockScreen() {
  const s = useStrings(S);
  const [status, reload] = useLoad(loadStatus);
  return (
    <div className="admin">
      <TopBar />
      <div className="admin-gate">
        <article className="coupon coupon-body gate-card" aria-busy={status.phase === 'loading'}>
          <h1 className="title-sm">{s.title}</h1>
          {status.phase === 'error' ? (
            <>
              <p className="gate-error" role="alert">
                {s.loadError}
              </p>
              <button type="button" className="btn btn-line gate-pick" onClick={reload}>
                <Icon name="refresh" small />
                {s.retry}
              </button>
            </>
          ) : status.value ? (
            <Ready me={status.value.me} support={status.value.support} reload={reload} />
          ) : (
            <p className="help" role="status">
              {s.loading}
            </p>
          )}
          <p className="help gate-note">{s.memoryNote}</p>
          <a className="gate-link" href={format({ view: 'library' })}>
            <Icon name="search" small />
            {s.library}
          </a>
        </article>
      </div>
    </div>
  );
}

type Busy = 'unlock' | 'enroll' | 'setup' | 'verify' | null;

function Ready({ me, support, reload }: { me: StaffMe; support: Support; reload: () => Promise<void> }) {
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

  /** First setup: seals each key file to this member's own verified key, then opens the cases with it. */
  const setup = (files: File[]) =>
    attempt('setup', async () => {
      if (!enrollment || !files.length) return;
      // Already verified (the picker only shows then); never the server's copy of the enrollment.
      const recipient = await verifiedSelf(me.email, enrollment);
      const keys = pickKeys(await Promise.all(files.map(readKeyFile)));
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

  if (view === 'unsupported') return <p className="help">{s.unsupported}</p>;

  if (view === 'enroll') {
    return (
      <>
        {s.enrollBody.map((line) => (
          <p key={line} className="help">
            {line}
          </p>
        ))}
        <button type="button" className="btn unlock-primary" onClick={enroll} disabled={busy !== null}>
          <Icon name="key" small />
          {busy === 'enroll' ? s.enrolling : s.enroll}
        </button>
        <Notice code={notice} email={me.email} />
      </>
    );
  }

  return (
    <>
      {mismatch ? <MismatchAlert /> : null}
      {view === 'unlock' ? (
        <div className="unlock-go">
          <button type="button" className="btn unlock-primary" onClick={unlockNow} disabled={busy !== null}>
            <Icon name="lock" small />
            {busy === 'unlock' ? s.unlocking : s.unlock}
          </button>
          <p className="help">{s.unlockHelp}</p>
        </div>
      ) : (
        <div className="unlock-waiting">
          <p className="unlock-lead">{s.waitingTitle}</p>
          <p className="help">{s.waitingTell}</p>
          <p className="unlock-email carbon">{me.email}</p>
        </div>
      )}
      <Notice code={notice} email={me.email} onRedo={() => setRedo(true)} />
      {identitySaved ? (
        <p className="unlock-ok" role="status">
          <Icon name="check" small />
          {s.identitySaved}
        </p>
      ) : null}
      {mismatch ? null : (
        <>
          <MyCode self={self} busy={busy} onVerify={verify} />
          <SetupFromFile
            summary={view === 'unlock' ? s.setupSummaryUnlock : s.setupSummaryWaiting}
            open={view === 'waiting' && identitySaved}
            verified={self.state === 'verified'}
            busy={busy}
            onVerify={verify}
            onFiles={setup}
          />
          <Redo
            open={redo}
            warn={me.grants.length > 0}
            busy={busy}
            onAsk={() => (me.grants.length > 0 ? setRedo(true) : void enroll())}
            onCancel={() => setRedo(false)}
            onConfirm={enroll}
          />
        </>
      )}
    </>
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
      <p className="help" role="status">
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
        <button type="button" className="btn btn-line" onClick={onRedo}>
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
  if (self.state !== 'verified') {
    return (
      <button type="button" className="unlock-redo" onClick={onVerify} disabled={busy !== null}>
        {busy === 'verify' ? s.verifying : s.showCode}
      </button>
    );
  }
  return <VerifiedCode member={self.member} />;
}

function VerifiedCode({ member }: { member: VerifiedMember }) {
  const s = useStrings(S);
  const members = useMemo(() => [member], [member]);
  const code = useMemberCodes(members)(member);
  return (
    <div className="unlock-code">
      <p>
        <span className="help">{s.myCode}</span> <span className="num carbon unlock-code-value">{code ?? '…'}</span>
      </p>
      <p className="help">{s.myCodeHelp}</p>
    </div>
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
  onFiles: (files: File[]) => void;
}) {
  const s = useStrings(S);
  const input = useRef<HTMLInputElement>(null);
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    onFiles(files);
  };
  return (
    <details className="unlock-setup" open={open || undefined}>
      <summary>{summary}</summary>
      <p className="help">{s.setupBody}</p>
      {verified ? (
        <>
          <input
            ref={input}
            type="file"
            multiple
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={onChange}
          />
          <button type="button" className="btn btn-line" onClick={() => input.current?.click()} disabled={busy !== null}>
            <Icon name="key" small />
            {busy === 'setup' ? s.setupSaving : s.setupPick}
          </button>
        </>
      ) : (
        <>
          {/* Confirm the member key first, in its own click: a passkey prompt needs a fresh user gesture. */}
          <p className="help">{s.verifyNote}</p>
          <button type="button" className="btn btn-line" onClick={onVerify} disabled={busy !== null}>
            <Icon name="shield" small />
            {busy === 'verify' ? s.verifying : s.setupVerify}
          </button>
        </>
      )}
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
      <button type="button" className="unlock-redo" onClick={onAsk} disabled={busy !== null}>
        {busy === 'enroll' ? s.enrolling : s.redoAsk}
      </button>
    );
  }
  return (
    <div className="unlock-confirm" role="group" aria-label={s.redoAsk}>
      <p className="help">{s.redoWarn}</p>
      <div className="unlock-confirm-actions">
        <button type="button" className="btn btn-line" onClick={onConfirm} disabled={busy !== null}>
          {busy === 'enroll' ? s.enrolling : s.redoConfirm}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel} autoFocus>
          {s.cancel}
        </button>
      </div>
    </div>
  );
}
