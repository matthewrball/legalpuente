import type { StaffMe } from '@legalpuente/schema';
import { AdminApiError, adminApi } from '../api';
import { openMember, type VerifiedMember } from '../passkey';
import { selfGrantRecipient } from './logic';
import { verifiedMember } from './verifiedMember';

/**
 * The member's own verified key: this tab's, or one passkey prompt to open it. Self-grants are sealed only to this
 * and the member's own code comes only from it. Throws PasskeyError('mismatch') when the server lists another key.
 */
export async function verifiedSelf(email: string, enrollment?: StaffMe['enrollment']): Promise<VerifiedMember> {
  const listed = enrollment === undefined ? (await adminApi.staffMe()).enrollment : enrollment;
  if (!listed) throw new AdminApiError(404, 'not_enrolled');
  const known = selfGrantRecipient(verifiedMember.get(), email, listed);
  if (known) return known;
  const { member } = await openMember(email, listed);
  verifiedMember.set(member);
  return member;
}
