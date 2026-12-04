import {
  KEY_ROLES,
  type AuditEntry,
  type KeyRole,
  type PrivateKeyFile,
  type StaffEnrollment,
  type StaffMe,
  type StaffMember,
} from '@legalpuente/schema';
import { AdminApiError } from '../api';
import { KeyFileError, type SessionKeys } from '../keys';
import { assertListed, PasskeyError, type VerifiedMember } from '../passkey';
import { SessionLockedError } from '../session';
import type { FileKey } from './fileKeys';

export type Support = 'ok' | 'unsupported' | 'unknown';

/**
 * What the unlock screen offers: a browser that cannot derive keys from a passkey; setting up a passkey; waiting for
 * someone to grant access to the cases; or the everyday one-prompt unlock.
 */
export type UnlockView = 'unsupported' | 'enroll' | 'waiting' | 'unlock';

export function unlockView(me: Pick<StaffMe, 'enrollment' | 'grants'>, support: Support): UnlockView {
  if (support === 'unsupported') return 'unsupported';
  if (!me.enrollment) return 'enroll';
  // The identity key alone opens nothing: names are only useful next to the cases.
  return me.grants.some((g) => g.role === 'testimony') ? 'unlock' : 'waiting';
}

/** Maps a failed action to a message code; null when there is nothing to say (the portal was locked meanwhile). */
export function actionError(error: unknown): string | null {
  if (error instanceof SessionLockedError) return null;
  if (error instanceof PasskeyError) return error.code === 'no_prf' ? 'unsupported' : error.code;
  if (error instanceof KeyFileError) return error.message;
  if (error instanceof AdminApiError) return error.code;
  return 'unreachable';
}

export type SelfCheck = { state: 'unverified' } | { state: 'verified'; member: VerifiedMember } | { state: 'mismatch' };

/**
 * The member's own key as far as this tab knows: unverified until their passkey opened it here; a mismatch when the
 * server now lists another key for them. Only a verified member may be shown as their code or sealed to.
 */
export function selfCheck(
  verified: VerifiedMember | null,
  email: string,
  listed: Pick<StaffEnrollment, 'kid' | 'publicJwk'> | null,
): SelfCheck {
  if (!verified || verified.email !== email) return { state: 'unverified' };
  if (!listed) return { state: 'verified', member: verified };
  try {
    assertListed(verified, listed);
    return { state: 'verified', member: verified };
  } catch {
    return { state: 'mismatch' };
  }
}

/**
 * Whom a self-grant is sealed to: the verified member, never the server's copy. Null when this tab has not verified
 * the member yet (open the key with the passkey first); throws PasskeyError('mismatch') when the server lists
 * another key.
 */
export function selfGrantRecipient(
  verified: VerifiedMember | null,
  email: string,
  listed: Pick<StaffEnrollment, 'kid' | 'publicJwk'> | null,
): VerifiedMember | null {
  const check = selfCheck(verified, email, listed);
  if (check.state === 'mismatch') throw new PasskeyError('mismatch');
  return check.state === 'verified' ? check.member : null;
}

/** One key per role from the chosen files (the last file wins), testimony first. */
export function pickKeys(keys: readonly PrivateKeyFile[]): PrivateKeyFile[] {
  const byRole = new Map<KeyRole, PrivateKeyFile>();
  for (const key of keys) byRole.set(key.role, key);
  return KEY_ROLES.flatMap((role) => byRole.get(role) ?? []);
}

/** File-loaded keys still open in this session, split by whether they reached the passkey. */
export function fileKeyNotice(loaded: readonly FileKey[], keys: SessionKeys): { unsaved: FileKey[]; saved: FileKey[] } {
  const open = loaded.filter((f) => keys[f.role]?.kid === f.kid);
  return { unsaved: open.filter((f) => !f.saved), saved: open.filter((f) => f.saved) };
}

export interface RoleControl {
  role: KeyRole;
  held: StaffMember['roles'][number] | null;
  /** Granting seals the key in this session to the member, so it needs that key open. */
  canGrant: boolean;
}

export function roleControls(member: Pick<StaffMember, 'roles'>, keys: SessionKeys): RoleControl[] {
  return KEY_ROLES.map((role) => {
    const held = member.roles.find((r) => r.role === role) ?? null;
    return { role, held, canGrant: !held && Boolean(keys[role]) };
  });
}

/** Members still waiting for access first, then by email. */
export function sortMembers<T extends Pick<StaffMember, 'email' | 'roles'>>(members: readonly T[]): T[] {
  return [...members].sort((a, b) => Number(a.roles.length > 0) - Number(b.roles.length > 0) || a.email.localeCompare(b.email));
}

const ACCESS_ACTIONS: Partial<Record<AuditEntry['action'], true>> = {
  enroll_passkey: true,
  grant_key: true,
  revoke_key: true,
  remove_member: true,
};

/** Recent passkey and access changes, newest first. */
export function accessEvents(entries: readonly AuditEntry[], limit = 12): AuditEntry[] {
  return entries
    .filter((e) => ACCESS_ACTIONS[e.action] && e.subject)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

/** 'berta@x.org:identity' → the member and the key the change was about. */
export function parseSubject(subject: string): { email: string; role: KeyRole | null } {
  const at = subject.lastIndexOf(':');
  const suffix = at === -1 ? '' : subject.slice(at + 1);
  return (KEY_ROLES as readonly string[]).includes(suffix)
    ? { email: subject.slice(0, at), role: suffix as KeyRole }
    : { email: subject, role: null };
}
