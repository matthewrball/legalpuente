import {
  AdminCaseListSchema,
  AdminIdentitySchema,
  AdminMeSchema,
  AuditListSchema,
  StaffListSchema,
  StaffMeSchema,
  type AdminCase,
  type AuditEntry,
  type CaseStatusValue,
  type KeyRole,
  type SealedBox,
  type StaffEnrollment,
  type StaffMe,
  type StaffMember,
} from '@legalpuente/schema';

/** Client for the admin API (packages/server/src/admin.ts), same origin, behind Cloudflare Access. */
export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`admin API ${status} ${code}`);
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`/api${path}`, { ...init, credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new AdminApiError(res.status, body.error ?? 'error');
  }
  return res;
}

const json = async <T,>(schema: { parse(value: unknown): T }, res: Response): Promise<T> => schema.parse(await res.json());

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export const adminApi = {
  me: async () => (await json(AdminMeSchema, await request('/me'))).email,
  cases: async (): Promise<AdminCase[]> => (await json(AdminCaseListSchema, await request('/cases'))).cases,
  /** Audited on the server. */
  identity: async (code: string) => json(AdminIdentitySchema, await request(`/cases/${encodeURIComponent(code)}/identity`)),
  /** Sealed evidence bytes. Audited on the server. */
  evidence: async (uploadId: string) => new Uint8Array(await (await request(`/evidence/${encodeURIComponent(uploadId)}`)).arrayBuffer()),
  saveWork: async (code: string, work: SealedBox) => {
    await request(`/cases/${encodeURIComponent(code)}/work`, send('PUT', { work }));
  },
  setStatus: async (code: string, status: CaseStatusValue, message?: string) => {
    await request(`/cases/${encodeURIComponent(code)}/status`, send('POST', { status, message }));
  },
  audit: async (code?: string): Promise<AuditEntry[]> =>
    (await json(AuditListSchema, await request(code ? `/audit?case=${encodeURIComponent(code)}` : '/audit'))).entries,
  /** This staff member's passkey enrollment and the organization keys sealed to it. */
  staffMe: async (): Promise<StaffMe> => json(StaffMeSchema, await request('/staff/me')),
  /** Enrolls (or replaces) this member's passkey; the server then drops their grants. */
  enroll: async (enrollment: StaffEnrollment) => {
    await request('/staff/me', send('PUT', enrollment));
  },
  staff: async (): Promise<StaffMember[]> => (await json(StaffListSchema, await request('/staff'))).members,
  grant: async (email: string, role: KeyRole, sealed: SealedBox) => {
    await request(`/staff/${encodeURIComponent(email)}/grants/${role}`, send('PUT', { sealed }));
  },
  revoke: async (email: string, role: KeyRole) => {
    await request(`/staff/${encodeURIComponent(email)}/grants/${role}`, { method: 'DELETE' });
  },
  removeMember: async (email: string) => {
    await request(`/staff/${encodeURIComponent(email)}`, { method: 'DELETE' });
  },
};
