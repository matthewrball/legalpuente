import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useState } from 'react';
import { adminApi } from '../api';
import { sealGrant } from '../passkey';
import { useAdmin, useStrings } from '../store';
import { fileKeys, useFileKeys, type FileKey } from './fileKeys';
import { actionError, fileKeyNotice } from './logic';
import { verifiedSelf } from './self';
import { BANNER, ROLE_LABEL } from './strings';
import { useVerifiedMember } from './verifiedMember';
import './unlock.css';

/**
 * At the top of the work area after first setup: confirms that a key opened from a file is now saved to the passkey
 * (so the file is no longer needed), says the account may not save it, or offers to save it again if that failed.
 */
export function KeyFileBanner() {
  const { keys, locale, session } = useAdmin();
  const b = useStrings(BANNER);
  const loaded = useFileKeys();
  const verified = useVerifiedMember(session.state === 'ready' ? session.email : '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<'failed' | 'mismatch' | null>(null);
  const { unsaved, saved } = fileKeyNotice(loaded, keys);
  const retry = unsaved.filter((f) => !f.refused);
  const refused = unsaved.filter((f) => f.refused);

  // Locking forgets the keys; the notice goes with them.
  const anyKey = Boolean(keys.testimony || keys.identity);
  useEffect(() => {
    if (!anyKey && fileKeys.get().length) fileKeys.set([]);
  }, [anyKey]);

  if (!unsaved.length && !saved.length) return null;

  const dismiss = (gone: readonly FileKey[]) => fileKeys.set(fileKeys.get().filter((f) => !gone.includes(f)));

  const save = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const me = await adminApi.staffMe();
      // Sealed only to the key this member's passkey opens, never to the server's copy of it.
      const recipient = await verifiedSelf(me.email, me.enrollment);
      const results = await Promise.allSettled(
        retry.map(async (f) => {
          const key = keys[f.role];
          if (key?.kid !== f.kid) throw new Error('locked');
          await adminApi.grant(me.email, f.role, await sealGrant(recipient, key));
        }),
      );
      const outcome = new Map(retry.map((f, i) => [f, results[i]!]));
      fileKeys.set(
        fileKeys.get().map((f) => {
          const result = outcome.get(f);
          if (!result) return f;
          return result.status === 'fulfilled'
            ? { ...f, saved: true }
            : { ...f, refused: actionError(result.reason) === 'not_a_holder' };
        }),
      );
      if (results.some((r) => r.status === 'rejected' && actionError(r.reason) !== 'not_a_holder')) setFailure('failed');
    } catch (error) {
      setFailure(actionError(error) === 'mismatch' ? 'mismatch' : 'failed');
    } finally {
      setBusy(false);
    }
  };

  if (failure === 'mismatch') {
    return (
      <div className="key-banner" data-tone="alert" role="alert">
        <span className="key-banner-mark" aria-hidden="true">
          <Icon name="shield" small />
        </span>
        <p>{b.mismatch}</p>
      </div>
    );
  }
  if (retry.length) {
    const roles = retry.map((f) => ROLE_LABEL[locale][f.role]).join(', ');
    return (
      <div className="key-banner" data-tone={failure ? 'alert' : 'carbon'} role="status">
        <span className="key-banner-mark" aria-hidden="true">
          <Icon name="key" small />
        </span>
        <p>
          <strong>{b.unsaved(roles)}</strong>
          {verified ? null : ` ${b.verifyNote}`}
          {failure ? ` ${b.failed}` : null}
        </p>
        <button type="button" className="btn key-banner-btn key-banner-go" onClick={save} disabled={busy} aria-busy={busy}>
          <Icon name="key" small />
          {busy ? b.saving : b.save}
        </button>
      </div>
    );
  }
  if (refused.length) {
    return (
      <div className="key-banner" data-tone="warn" role="status">
        <span className="key-banner-mark" aria-hidden="true">
          <Icon name="alert" small />
        </span>
        <p>{b.notAuthorized}</p>
        <button type="button" className="btn btn-quiet key-banner-btn" onClick={() => dismiss(refused)}>
          {b.dismiss}
        </button>
      </div>
    );
  }
  return (
    <div className="key-banner" data-tone="ok" role="status">
      <span className="key-banner-mark" aria-hidden="true">
        <Icon name="check" small />
      </span>
      <p>{b.saved}</p>
      <button type="button" className="btn btn-quiet key-banner-btn" onClick={() => dismiss(saved)}>
        {b.dismiss}
      </button>
    </div>
  );
}
