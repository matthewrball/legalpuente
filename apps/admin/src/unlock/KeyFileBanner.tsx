import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useState } from 'react';
import { adminApi } from '../api';
import { sealGrant } from '../passkey';
import { useAdmin, useStrings } from '../store';
import { fileKeys, useFileKeys } from './fileKeys';
import { fileKeyNotice } from './logic';
import { BANNER, ROLE_LABEL } from './strings';
import './unlock.css';

/**
 * Under the top bar after first setup: confirms that a key opened from a file is now saved to the passkey (so the
 * file is no longer needed), or offers to save it if that failed.
 */
export function KeyFileBanner() {
  const { keys, locale } = useAdmin();
  const b = useStrings(BANNER);
  const loaded = useFileKeys();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { unsaved, saved } = fileKeyNotice(loaded, keys);

  // Locking forgets the keys; the notice goes with them.
  const anyKey = Boolean(keys.testimony || keys.identity);
  useEffect(() => {
    if (!anyKey && fileKeys.get().length) fileKeys.set([]);
  }, [anyKey]);

  if (!unsaved.length && !saved.length) return null;

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const me = await adminApi.staffMe();
      const enrollment = me.enrollment;
      if (!enrollment) throw new Error('not_enrolled');
      const results = await Promise.allSettled(
        unsaved.map(async (f) => {
          const key = keys[f.role];
          if (key?.kid !== f.kid) throw new Error('locked');
          await adminApi.grant(me.email, f.role, await sealGrant(enrollment, key));
        }),
      );
      const done = new Set(unsaved.filter((_, i) => results[i]!.status === 'fulfilled'));
      fileKeys.set(fileKeys.get().map((f) => (done.has(f) ? { ...f, saved: true } : f)));
      setFailed(done.size < unsaved.length);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (unsaved.length) {
    const roles = unsaved.map((f) => ROLE_LABEL[locale][f.role]).join(', ');
    return (
      <div className="key-banner" role="status">
        <Icon name="key" small />
        <p>
          {b.unsaved(roles)}
          {failed ? ` ${b.failed}` : null}
        </p>
        <button type="button" className="btn btn-primary key-banner-btn" onClick={save} disabled={busy}>
          {busy ? b.saving : b.save}
        </button>
      </div>
    );
  }
  return (
    <div className="key-banner" role="status">
      <Icon name="check" small />
      <p>{b.saved}</p>
      <button
        type="button"
        className="btn btn-ghost key-banner-btn"
        onClick={() => fileKeys.set(fileKeys.get().filter((f) => !saved.includes(f)))}
      >
        {b.dismiss}
      </button>
    </div>
  );
}
