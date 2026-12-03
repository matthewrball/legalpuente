import {
  SCHEMA_VERSION,
  SubmissionSchema,
  sealBytes,
  sealJson,
  type ConsentSignaturePayload,
  type EvidenceItem,
  type SubmissionReceipt,
} from '@legalpuente/schema';
import { api } from './api';
import { ORG_KEY } from './config';
import { instrumentFor, type Draft } from './draft';

export interface SubmitProgress {
  phase: 'encrypting' | 'uploading' | 'sending';
  done: number;
  total: number;
}

/**
 * Seal identity and evidence to the organization key, upload evidence, then send the submission.
 * `readEvidence` returns the plaintext bytes kept in the vault.
 */
export async function submitDraft(
  draft: Draft,
  secret: string,
  push: PushSubscriptionJSON | undefined,
  readEvidence: (id: string) => Promise<Uint8Array<ArrayBuffer>>,
  onProgress: (p: SubmitProgress) => void,
): Promise<SubmissionReceipt> {
  const instrument = instrumentFor(draft);
  const total = draft.evidence.length;

  const evidence: EvidenceItem[] = [];
  for (const [i, item] of draft.evidence.entries()) {
    onProgress({ phase: 'uploading', done: i, total });
    const { header, ciphertext } = await sealBytes(ORG_KEY, await readEvidence(item.id));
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
    });
  }

  onProgress({ phase: 'encrypting', done: total, total });
  const signature = draft.consentSignature;
  if (!signature?.signedAt) throw new Error('consent was not signed');
  const consentPayload: ConsentSignaturePayload = {
    method: 'typed_name',
    name: signature.name,
    signedAt: signature.signedAt,
    instrumentId: instrument.id,
    instrumentVersion: instrument.version,
    locale: draft.locale,
    consent: draft.consent,
  };
  const consentSignature = await sealJson(ORG_KEY, consentPayload);
  const hasContact = Object.values(draft.identity.contact).some((v) => v && v.trim());
  const identity = draft.shareIdentity || hasContact ? await sealJson(ORG_KEY, draft.identity) : null;

  onProgress({ phase: 'sending', done: total, total });
  const submission = SubmissionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    clientSubmissionId: draft.id,
    instrumentId: instrument.id,
    instrumentVersion: instrument.version,
    categoryId: draft.categoryId,
    locale: draft.locale,
    startedAt: draft.startedAt,
    submittedAt: new Date().toISOString(),
    consent: draft.consent,
    consentSignature,
    consentSignedAt: signature.signedAt,
    answers: draft.answers,
    identity,
    evidence,
    contactChannels: draft.contactChannels,
    push: push?.endpoint && push.keys ? { endpoint: push.endpoint, keys: push.keys } : undefined,
    statusSecret: secret,
    urgent: draft.urgent === true,
  });
  return api.submit(submission);
}
