/**
 * Contract between the admin portal and the admin API. Everything a person told us stays sealed on the server;
 * the portal opens it in the staff member's browser with private keys loaded for the session only.
 */
import { z } from 'zod';
import { AnswerSchema, CASE_STATUSES, SealedBoxSchema } from './contract';

const isoDateTime = z.iso.datetime();

/** One case as listed to staff. Identity material is fetched separately (and audited). */
export const AdminCaseSchema = z.object({
  caseCode: z.string(),
  receivedAt: isoDateTime,
  status: z.enum(CASE_STATUSES),
  statusUpdatedAt: isoDateTime,
  /** Sealed TestimonyPayload (testimony key). */
  testimony: SealedBoxSchema,
  /** Sealed CaseWorkPayload (testimony key), written by staff; null until someone saves work. */
  work: SealedBoxSchema.nullable(),
  workUpdatedAt: isoDateTime.nullable(),
  workUpdatedBy: z.string().nullable(),
  hasIdentity: z.boolean(),
  evidence: z.array(z.object({ uploadId: z.string(), size: z.number().int().nonnegative() })),
  /**
   * Case code of the case this one adds to, when the person sent it later with that case's confirmation number;
   * null for an original case.
   */
  appendsTo: z.string().nullable(),
  /** Case codes of the additions the person sent to this case, oldest first. Empty for an addition itself. */
  additions: z.array(z.string()),
});
export type AdminCase = z.infer<typeof AdminCaseSchema>;

export const AdminCaseListSchema = z.object({ cases: z.array(AdminCaseSchema) });

/** Identity-key material for one case. Fetching it is recorded in the audit log. */
export const AdminIdentitySchema = z.object({
  consentSignature: SealedBoxSchema,
  identity: SealedBoxSchema.nullable(),
});

/**
 * A voice recording transcribed by staff: Whisper run in the staff member's browser and then reviewed, or typed by
 * hand while listening. Audio and text never leave that browser except inside the sealed case work.
 */
export const STAFF_TRANSCRIPT_ENGINES = ['whisper_local', 'manual'] as const;
export const StaffTranscriptSchema = z.object({
  text: z.string().max(100_000),
  /** Email of the staff member who saved it. */
  by: z.string(),
  at: isoDateTime,
  engine: z.enum(STAFF_TRANSCRIPT_ENGINES),
});
export type StaffTranscript = z.infer<typeof StaffTranscriptSchema>;

/**
 * Staff work on a case, sealed in the browser to the testimony key before it is saved, so the server never
 * holds interviewer observations, notes or groupings in the clear.
 */
export const CaseWorkPayloadSchema = z.object({
  /** Staff-only instrument questions (interview control data, interviewer observations, routing). */
  staffAnswers: z.record(z.string(), AnswerSchema).default({}),
  /** Free-form case notes; the approval or rejection reason goes here. */
  notes: z.string().max(20_000).default(''),
  /** Organization-defined groups (e.g. "El Chipote, 2018"), used to cluster related cases. */
  groups: z.array(z.string().min(1).max(120)).max(30).default([]),
  /** Reviewed transcripts of the person's voice recordings, by evidence `uploadId`. Absent from work saved before. */
  transcripts: z.record(z.string(), StaffTranscriptSchema).optional(),
});
export type CaseWorkPayload = z.infer<typeof CaseWorkPayloadSchema>;

export const SaveWorkRequestSchema = z.object({ work: SealedBoxSchema });

/** Status is staff bookkeeping only: nothing reaches the person since the in-app status check was removed. */
export const SetStatusRequestSchema = z.object({ status: z.enum(CASE_STATUSES) });

export const AUDIT_ACTIONS = [
  'list_cases',
  'reveal_identity',
  'download_evidence',
  'save_work',
  'set_status',
  'enroll_passkey',
  'grant_key',
  'revoke_key',
  'remove_member',
  'register_ots_batch',
  'upgrade_ots_batch',
  'download_ots_proof',
] as const;

export const AuditEntrySchema = z.object({
  at: isoDateTime,
  actor: z.string(),
  action: z.enum(AUDIT_ACTIONS),
  caseCode: z.string().nullable(),
  /** The staff member an access change was about. */
  subject: z.string().nullable(),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const AuditListSchema = z.object({ entries: z.array(AuditEntrySchema) });

export const AdminMeSchema = z.object({ email: z.string() });

/** A private key file written by `pnpm keys:generate`. */
export const PrivateKeyFileSchema = z.object({
  kid: z.string(),
  role: z.enum(['testimony', 'identity']),
  jwk: z.object({ kty: z.literal('EC'), crv: z.literal('P-256'), x: z.string(), y: z.string(), d: z.string() }).loose(),
});
export type PrivateKeyFile = z.infer<typeof PrivateKeyFileSchema>;

export const KEY_ROLES = ['testimony', 'identity'] as const;
export type KeyRole = (typeof KEY_ROLES)[number];

const b64url = z.string().regex(/^[A-Za-z0-9_-]+$/);

/**
 * A staff member's passkey. The member key pair is generated in the browser; its private half is encrypted with a
 * key derived from the passkey's PRF output, so only that passkey (Touch ID, Face ID, a security key) can open it.
 * The server stores this blob and the public half, never anything that opens the organization's keys.
 */
export const StaffEnrollmentSchema = z
  .object({
    credentialId: b64url,
    /** Salt passed to the passkey's PRF on every unlock. */
    prfSalt: b64url,
    /** Recipient id used when organization keys are sealed to this member. */
    kid: z.string().regex(/^member-[0-9a-f]{16}$/),
    publicJwk: z.object({ kty: z.literal('EC'), crv: z.literal('P-256'), x: b64url, y: b64url }),
    /** Member private key (JWK JSON), AES-256-GCM under the PRF-derived key. */
    wrappedKey: z.object({ iv: b64url, ct: b64url }),
  })
  .strict();
export type StaffEnrollment = z.infer<typeof StaffEnrollmentSchema>;

/** An organization private key (PrivateKeyFile JSON) sealed to one member's public key by someone who holds it. */
export const StaffGrantSchema = z.object({
  role: z.enum(KEY_ROLES),
  sealed: SealedBoxSchema,
  grantedBy: z.string(),
  grantedAt: isoDateTime,
});
export type StaffGrant = z.infer<typeof StaffGrantSchema>;

export const StaffMeSchema = z.object({
  email: z.string(),
  enrollment: StaffEnrollmentSchema.extend({ enrolledAt: isoDateTime }).nullable(),
  grants: z.array(StaffGrantSchema),
});
export type StaffMe = z.infer<typeof StaffMeSchema>;

export const StaffMemberSchema = z.object({
  email: z.string(),
  enrolledAt: isoDateTime,
  kid: z.string(),
  publicJwk: StaffEnrollmentSchema.shape.publicJwk,
  roles: z.array(z.object({ role: z.enum(KEY_ROLES), grantedBy: z.string(), grantedAt: isoDateTime })),
});
export type StaffMember = z.infer<typeof StaffMemberSchema>;

export const StaffListSchema = z.object({ members: z.array(StaffMemberSchema) });

export const GrantRequestSchema = z.object({ sealed: SealedBoxSchema }).strict();
