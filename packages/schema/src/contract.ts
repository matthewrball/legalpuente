/**
 * Wire contract between the PWA and the ingestion API. The OpenAPI document in docs/api/openapi.yaml
 * mirrors these schemas; when they disagree, this file wins and the YAML is fixed.
 */
import { z } from 'zod';
import { LOCALES } from './i18n';
import { INSTRUMENT_IDS } from './instrument';

export const SCHEMA_VERSION = 3;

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
    /** A voice recording answers this question and still awaits transcription; `text` may be ''. */
    transcriptPending: z.boolean().optional(),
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
      sms: z.string().max(100).optional(),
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
  /** Present when the file is a voice recording made in the app to answer a question. */
  recording: z
    .object({
      questionId: z.string().max(200),
      /** Sub-field of the answer (e.g. a table column) the recording speaks to. */
      field: z.string().max(200).optional(),
      durationMs: z.number().int().nonnegative(),
      /** Transcribed on the device, or waiting for transcription on a staff computer. */
      transcription: z.enum(['on_device', 'pending']),
    })
    .optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

/**
 * `in_app` (check status with code + phrase) and `push` were retired with the in-app status check; the PWA no
 * longer offers them, and they stay in the enum only so testimonies sealed before still open.
 */
export const CONTACT_CHANNELS = ['in_app', 'push', 'email', 'signal', 'whatsapp', 'sms'] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

/** Evidence files per submission. Each dictated answer adds an audio file, hence the headroom. */
export const MAX_EVIDENCE_ITEMS = 200;

/**
 * Plaintext of `Submission.testimony` once opened with the organization's testimony key: everything the person
 * told us except who they are. Nothing in here travels or rests unencrypted.
 */
export const TestimonyPayloadSchema = z.object({
  instrumentId: z.enum(INSTRUMENT_IDS),
  instrumentVersion: z.string(),
  /** Entry choice from VIOLATION_CATEGORIES. */
  categoryId: z.string(),
  locale: z.enum(LOCALES),
  startedAt: z.iso.datetime(),
  /** Consent item id → granted (the signed copy is in `consentSignature`). */
  consent: z.record(z.string(), z.boolean()),
  /** Question id → answer. Skipped questions are absent. */
  answers: z.record(z.string(), AnswerSchema),
  /** The person said their life or safety is in danger right now. Admin sorts by this after decrypting. */
  urgent: z.boolean(),
  /** How the person wants to hear back. Handles for email/Signal/WhatsApp/SMS live inside `identity`. */
  contactChannels: z.array(z.enum(CONTACT_CHANNELS)),
  evidence: z.array(EvidenceItemSchema).max(MAX_EVIDENCE_ITEMS),
});
export type TestimonyPayload = z.infer<typeof TestimonyPayloadSchema>;

/**
 * Confirmation number: 16 Crockford base-32 characters (80 bits) in groups of four, made on the device with a
 * CSPRNG. It is the only thing that authorizes adding information to a case later, so it is shown once after
 * sending and the API stores only its SHA-256 (80 random bits need no slow hash).
 */
export const CONFIRMATION_NUMBER = /^[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/;
const confirmationNumber = z.string().regex(CONFIRMATION_NUMBER);

/**
 * What the API receives, at POST /v1/submissions (a new case) or POST /v1/additions (information added to a case
 * already sent). Only what the server needs to operate is in the clear: an idempotency key, upload ids to link
 * sealed evidence blobs, and the confirmation number (hashed before storage).
 * `.strict()`: any extra plaintext field is rejected, so a client bug cannot leak testimony unnoticed.
 */
export const SubmissionSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    /** Idempotency key. Retrying a submission with the same id must return the same receipt. */
    clientSubmissionId: z.uuid(),
    submittedAt: z.iso.datetime(),
    /** Sealed TestimonyPayload, to the testimony key. */
    testimony: SealedBoxSchema,
    /** Sealed ConsentSignaturePayload, to the identity key. Always present: consent is signed before answering. */
    consentSignature: SealedBoxSchema,
    /** Sealed IdentityPayload, to the identity key, or null when the person left no further details. */
    identity: SealedBoxSchema.nullable(),
    /** Upload ids of the sealed evidence files referenced inside the testimony. */
    evidenceUploadIds: z.array(z.string().min(1)).max(MAX_EVIDENCE_ITEMS),
    /**
     * New case: the number made on the device for it. Addition: the number of the case it adds to, which
     * authorizes the addition. Sent over TLS; the API keeps only a hash.
     */
    confirmationNumber,
  })
  .strict();
export type Submission = z.infer<typeof SubmissionSchema>;

/** Body of POST /v1/additions/check: does this number open a case for additions? Nothing else is revealed. */
export const ConfirmationCheckSchema = z.object({ confirmationNumber }).strict();
export type ConfirmationCheck = z.infer<typeof ConfirmationCheckSchema>;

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

/** One organization public key. */
export const OrgPublicKeySchema = z.object({
  kid: z.string().min(1),
  jwk: z.object({ kty: z.literal('EC'), crv: z.literal('P-256'), x: base64url, y: base64url }),
});
export type OrgPublicKey = z.infer<typeof OrgPublicKeySchema>;

/**
 * Two keys so identities stay apart from testimony: reviewers and the AI pipeline hold only the testimony key;
 * the identity key (consent signatures, identity sheets) is held by fewer people. Served at GET /v1/keys/current.
 */
export const OrgKeysSchema = z.object({
  /** Seals the testimony payload and evidence files. */
  testimony: OrgPublicKeySchema,
  /** Seals the consent signature and the identity sheet. */
  identity: OrgPublicKeySchema,
});
export type OrgKeys = z.infer<typeof OrgKeysSchema>;
