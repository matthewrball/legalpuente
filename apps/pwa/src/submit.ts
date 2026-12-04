import {
  COMMON_CONSENT,
  SCHEMA_VERSION,
  SubmissionSchema,
  sealBytes,
  sealJson,
  type ConsentSignaturePayload,
  type EvidenceItem,
  type SubmissionReceipt,
  type TestimonyPayload,
} from '@legalpuente/schema';
import { api } from './api';
import { ORG_KEYS } from './config';
import { instrumentFor, type Draft } from './draft';
import { recordingsAllowed } from './evidence';

export interface SubmitProgress {
  phase: 'encrypting' | 'uploading' | 'sending';
  done: number;
  total: number;
}

/** The person has evidence in the draft but did not authorize the organization to receive it. */
export class EvidenceConsentError extends Error {
  constructor() {
    super('evidence attached without consent to receive evidence');
  }
}

/** The draft holds voice recordings, but the person no longer agrees to keep audio recordings (or evidence). */
export class RecordingConsentError extends Error {
  constructor() {
    super('voice recordings attached without consent to keep audio');
  }
}

/**
 * A voice recording was cut short (crash, reload, storage error) and has not been joined into a file yet. Sending
 * now would leave it behind, and the phone erases everything after sending: recover it or discard it first.
 */
export class UnfinishedRecordingError extends Error {
  constructor() {
    super('a voice recording is not finished yet');
  }
}

export const hasUnfinishedRecordings = (draft: Pick<Draft, 'recordings'>): boolean => (draft.recordings ?? []).length > 0;

/** Evidence may leave the phone only with an explicit "Sí" to receiving evidence. */
export function evidenceAllowed(draft: Pick<Draft, 'consent'>): boolean {
  return draft.consent[COMMON_CONSENT.receiveEvidence.id] === true;
}

export const hasRecordings = (draft: Pick<Draft, 'evidence'>): boolean => draft.evidence.some((item) => item.recording !== undefined);

/**
 * Seal everything on the device, upload the sealed evidence, then send the submission: a new case, or an
 * addition to a case already sent when `draft.addition` is set (authorized by `draft.confirmationNumber`).
 * Testimony and evidence are sealed to the testimony key; the consent signature and identity sheet to the
 * identity key. Only routing data the server needs stays in the clear (see SubmissionSchema).
 * `readEvidence` returns the plaintext bytes kept in the vault.
 */
export async function submitDraft(
  draft: Draft,
  readEvidence: (id: string) => Promise<Uint8Array<ArrayBuffer>>,
  onProgress: (p: SubmitProgress) => void,
): Promise<SubmissionReceipt> {
  // Checked before any network call: nothing is uploaded or sent unless consent allows it, as it stands now.
  if (draft.evidence.length > 0 && !evidenceAllowed(draft)) throw new EvidenceConsentError();
  if (hasRecordings(draft) && !recordingsAllowed(draft.consent)) throw new RecordingConsentError();
  if (hasUnfinishedRecordings(draft)) throw new UnfinishedRecordingError();
  const signature = draft.consentSignature;
  if (!signature?.signedAt) throw new Error('consent was not signed');
  const instrument = instrumentFor(draft);
  const total = draft.evidence.length;

  const evidence: EvidenceItem[] = [];
  for (const [i, item] of draft.evidence.entries()) {
    onProgress({ phase: 'uploading', done: i, total });
    const { header, ciphertext } = await sealBytes(ORG_KEYS.testimony, await readEvidence(item.id));
    const uploadId = await api.uploadEvidence(ciphertext);
    evidence.push({
      id: item.id,
      uploadId,
      cipher: header,
      kind: item.kind,
      mimeType: item.mimeType,
      size: item.size,
      sha256: item.sha256,
      originalSha256: item.originalSha256,
      metadataStripped: item.metadataStripped,
      description: item.description,
      fileModifiedAt: item.fileModifiedAt,
      recording: item.recording,
    });
  }

  onProgress({ phase: 'encrypting', done: total, total });
  const testimony: TestimonyPayload = {
    instrumentId: instrument.id,
    instrumentVersion: instrument.version,
    categoryId: draft.categoryId,
    locale: draft.locale,
    startedAt: draft.startedAt,
    consent: draft.consent,
    answers: draft.answers,
    urgent: draft.urgent === true,
    contactChannels: draft.contactChannels,
    evidence,
  };
  const consentPayload: ConsentSignaturePayload = {
    method: 'typed_name',
    name: signature.name,
    signedAt: signature.signedAt,
    instrumentId: instrument.id,
    instrumentVersion: instrument.version,
    locale: draft.locale,
    consent: draft.consent,
  };
  const hasContact = Object.values(draft.identity.contact).some((v) => v && v.trim());

  const submission = SubmissionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    clientSubmissionId: draft.id,
    submittedAt: new Date().toISOString(),
    testimony: await sealJson(ORG_KEYS.testimony, testimony),
    consentSignature: await sealJson(ORG_KEYS.identity, consentPayload),
    identity: draft.shareIdentity || hasContact ? await sealJson(ORG_KEYS.identity, draft.identity) : null,
    evidenceUploadIds: evidence.map((e) => e.uploadId),
    confirmationNumber: draft.confirmationNumber,
  });

  onProgress({ phase: 'sending', done: total, total });
  return draft.addition ? api.addTo(submission) : api.submit(submission);
}
