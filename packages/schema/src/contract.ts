/**
 * Wire contract between the PWA and the ingestion API. The OpenAPI document in docs/api/openapi.yaml
 * mirrors these schemas; when they disagree, this file wins and the YAML is fixed.
 */
import { z } from 'zod';
import { LOCALES } from './i18n';
import { INSTRUMENT_IDS } from './instrument';

export const SCHEMA_VERSION = 1;

const base64url = z.string().regex(/^[A-Za-z0-9_-]*$/);
const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Absent from `answers` = skipped. */
export const AnswerSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('text'),
    text: z.string().max(100_000),
    /** Produced by on-device dictation (the person may have edited it). */
    dictated: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal('date'),
    /** Exact date, when known. */
    exact: isoDate.optional(),
    /** Approximate date or period in the person's words ("abril de 2018"). */
    approx: z.string().max(500).optional(),
  }),
  z.object({ kind: z.literal('number'), value: z.number() }),
  z.object({
    kind: z.literal('choice'),
    values: z.array(z.string()).min(1),
    /** Free text for choices with `specify: true`, keyed by choice value. */
    specify: z.record(z.string(), z.string().max(5_000)).optional(),
  }),
  z.object({
    kind: z.literal('table'),
    rows: z.array(z.record(z.string(), z.string().max(5_000))).max(200),
  }),
  /** The person chose an explicit non-answer. Distinct from skipping. */
  z.object({
    kind: z.literal('declined'),
    reason: z.enum(['dont_know', 'dont_remember', 'prefer_not']),
  }),
]);
export type Answer = z.infer<typeof AnswerSchema>;
export type Answers = Record<string, Answer>;

/** Ephemeral-static ECDH P-256 + HKDF-SHA256 + AES-256-GCM. See docs/security.md. */
export const SEALED_ALG = 'ECDH-ES-P256+HKDF-SHA256+A256GCM' as const;

export const SealedHeaderSchema = z.object({
  alg: z.literal(SEALED_ALG),
  /** Id of the organization key the data is sealed to. */
  kid: z.string().min(1),
  /** Ephemeral public key. */
  epk: z.object({ kty: z.literal('EC'), crv: z.literal('P-256'), x: base64url, y: base64url }),
  iv: base64url,
});
export type SealedHeader = z.infer<typeof SealedHeaderSchema>;

export const SealedBoxSchema = SealedHeaderSchema.extend({
  /** Ciphertext with the GCM tag appended. */
  ct: base64url,
});
export type SealedBox = z.infer<typeof SealedBoxSchema>;

/** Plaintext of `Submission.identity` once opened: Annex D answers plus contact handles. */
export const IdentityPayloadSchema = z.object({
  answers: z.record(z.string(), AnswerSchema),
  contact: z
    .object({
      email: z.string().max(320).optional(),
      signal: z.string().max(100).optional(),
      whatsapp: z.string().max(100).optional(),
    })
    .default({}),
});
export type IdentityPayload = z.infer<typeof IdentityPayloadSchema>;

/**
 * Plaintext of `Submission.consentSignature` once opened: the typed name and exactly what it was signed for.
 * Replaces the paper form's "Forma del consentimiento / Firma" fields; method is always a typed name.
 */
export const ConsentSignaturePayloadSchema = z.object({
  method: z.literal('typed_name'),
  name: z.string().min(3).max(200),
  signedAt: z.iso.datetime(),
  instrumentId: z.enum(INSTRUMENT_IDS),
  instrumentVersion: z.string(),
  locale: z.enum(LOCALES),
  /** Consent item id → granted, as shown when the person signed. */
  consent: z.record(z.string(), z.boolean()),
});
export type ConsentSignaturePayload = z.infer<typeof ConsentSignaturePayloadSchema>;

export const EVIDENCE_KINDS = ['image', 'video', 'audio', 'document', 'other'] as const;

export const EvidenceItemSchema = z.object({
  id: z.uuid(),
  /** Returned by POST /v1/evidence for the encrypted bytes. */
  uploadId: z.string().min(1),
  /** Header needed to decrypt the uploaded ciphertext. */
  cipher: SealedHeaderSchema,
  kind: z.enum(EVIDENCE_KINDS),
  mimeType: z.string().max(200),
  /** Plaintext size in bytes, after metadata removal. */
  size: z.number().int().nonnegative(),
  /** SHA-256 of the plaintext that was encrypted (after metadata removal). */
  sha256: sha256Hex,
  /** SHA-256 of the file exactly as selected on the device, before metadata removal. */
  originalSha256: sha256Hex,
  /** True when location/device metadata was removed on the device. */
  metadataStripped: z.boolean(),
  description: z.string().max(5_000).optional(),
  /** File's own last-modified time as reported by the device. */
  fileModifiedAt: z.iso.datetime().optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const CONTACT_CHANNELS = ['in_app', 'push', 'email', 'signal', 'whatsapp'] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

export const PushSubscriptionSchema = z.object({
  endpoint: z.url(),
  keys: z.object({ p256dh: base64url, auth: base64url }),
});

export const SubmissionSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  /** Idempotency key. Retrying a submission with the same id must return the same receipt. */
  clientSubmissionId: z.uuid(),
  instrumentId: z.enum(INSTRUMENT_IDS),
  instrumentVersion: z.string(),
  /** Entry choice from VIOLATION_CATEGORIES. */
  categoryId: z.string(),
  locale: z.enum(LOCALES),
  startedAt: z.iso.datetime(),
  submittedAt: z.iso.datetime(),
  /** Consent item id → granted. Items the person did not answer are absent. */
  consent: z.record(z.string(), z.boolean()),
  /** Sealed ConsentSignaturePayload. Always present: the person signs consent before answering. */
  consentSignature: SealedBoxSchema,
  /** When the consent was signed (also inside the sealed payload), for review without decrypting. */
  consentSignedAt: z.iso.datetime(),
  /** Question id → answer. Skipped questions are absent. */
  answers: z.record(z.string(), AnswerSchema),
  /** Sealed IdentityPayload, or null when the person stayed anonymous. */
  identity: SealedBoxSchema.nullable(),
  evidence: z.array(EvidenceItemSchema).max(50),
  /** How the person wants to hear back. Handles for email/Signal/WhatsApp live inside `identity`. */
  contactChannels: z.array(z.enum(CONTACT_CHANNELS)),
  push: PushSubscriptionSchema.optional(),
  /**
   * Secret phrase chosen on the device, sent once over TLS. The API must store only a slow hash
   * (argon2id) and compare in constant time on status checks.
   */
  statusSecret: z.string().min(16).max(200),
  /** The person said their life or safety is in danger right now (prioritize review). */
  urgent: z.boolean(),
});
export type Submission = z.infer<typeof SubmissionSchema>;

export const SubmissionReceiptSchema = z.object({
  caseCode: z.string().regex(/^LP-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/),
  receivedAt: z.iso.datetime(),
});
export type SubmissionReceipt = z.infer<typeof SubmissionReceiptSchema>;

export const EvidenceUploadReceiptSchema = z.object({ uploadId: z.string().min(1) });

export const CASE_STATUSES = [
  'received',
  'in_review',
  'needs_information',
  'accepted',
  'report_in_preparation',
  'report_published',
  'closed',
] as const;
export type CaseStatusValue = (typeof CASE_STATUSES)[number];

export const CaseStatusSchema = z.object({
  caseCode: z.string(),
  status: z.enum(CASE_STATUSES),
  updatedAt: z.iso.datetime(),
  /** Messages from the organization to the person. Never include identifying details. */
  messages: z.array(z.object({ at: z.iso.datetime(), body: z.string() })),
});
export type CaseStatus = z.infer<typeof CaseStatusSchema>;

/** Public key the PWA seals identity and evidence to. Served at GET /v1/keys/current. */
export const OrgPublicKeySchema = z.object({
  kid: z.string().min(1),
  jwk: z.object({ kty: z.literal('EC'), crv: z.literal('P-256'), x: base64url, y: base64url }),
});
export type OrgPublicKey = z.infer<typeof OrgPublicKeySchema>;
