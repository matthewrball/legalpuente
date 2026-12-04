import { openBytes, openJson, type OrgKeys, type Submission, type TestimonyPayload } from '@legalpuente/schema';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { newDraft, type Draft } from './draft';
import { EvidenceConsentError, RecordingConsentError, submitDraft, UnfinishedRecordingError } from './submit';

const keys = vi.hoisted(() => ({ public: null as OrgKeys | null }));
const sent = vi.hoisted(() => ({ submissions: [] as Submission[], additions: [] as Submission[], uploads: [] as Uint8Array[] }));

vi.mock('./config', () => ({
  get ORG_KEYS() {
    return keys.public;
  },
}));
vi.mock('./api', () => ({
  api: {
    mode: 'http',
    async uploadEvidence(bytes: Uint8Array) {
      sent.uploads.push(bytes);
      return `up-${sent.uploads.length}`;
    },
    async submit(submission: Submission) {
      sent.submissions.push(submission);
      return { caseCode: 'LP-0000-0000', receivedAt: new Date().toISOString() };
    },
    async addTo(submission: Submission) {
      sent.additions.push(submission);
      return { caseCode: 'LP-0000-0001', receivedAt: new Date().toISOString() };
    },
  },
}));

const MARK = {
  answer: 'MARCA-RESPUESTA-detenido en El Chipote',
  signer: 'Nombre Firmante Ficticio',
  identity: 'MARCA-IDENTIDAD-cedula',
  description: 'MARCA-DESCRIPCION-foto de la celda',
  file: 'MARCA-ARCHIVO-bytes',
};

const privateKeys: Record<'testimony' | 'identity', JsonWebKey> = { testimony: {}, identity: {} };

beforeAll(async () => {
  const pub: Partial<OrgKeys> = {};
  for (const role of ['testimony', 'identity'] as const) {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
    pub[role] = { kid: `test-${role}`, jwk: { kty: 'EC', crv: 'P-256', x: jwk.x!, y: jwk.y! } };
    privateKeys[role] = await crypto.subtle.exportKey('jwk', pair.privateKey);
  }
  keys.public = pub as OrgKeys;
});

beforeEach(() => {
  sent.submissions.length = 0;
  sent.uploads.length = 0;
  sent.additions.length = 0;
});

function signedDraft(): Draft {
  const draft = newDraft('unsure', 'es');
  return {
    ...draft,
    consent: { internal_use: true, receive_evidence: true },
    consentSignature: { name: MARK.signer, signedAt: new Date().toISOString() },
    urgent: true,
    answers: { 'general.D.1': { kind: 'text', text: MARK.answer } },
    shareIdentity: true,
    identity: { answers: { 'identity.id_document': { kind: 'text', text: MARK.identity } }, contact: {} },
    evidence: [
      {
        id: crypto.randomUUID(),
        name: 'celda.jpg',
        kind: 'image',
        mimeType: 'image/jpeg',
        size: MARK.file.length,
        sha256: 'a'.repeat(64),
        originalSha256: 'b'.repeat(64),
        metadataStripped: true,
        description: MARK.description,
      },
    ],
  };
}

const fileBytes = () => Promise.resolve(new TextEncoder().encode(MARK.file));

describe('submitDraft', () => {
  it('sends nothing the person said or who they are in the clear', async () => {
    await submitDraft(signedDraft(), fileBytes, () => {});
    const wire = JSON.stringify(sent.submissions[0]);
    for (const mark of Object.values(MARK)) expect(wire).not.toContain(mark);
    expect(new TextDecoder().decode(sent.uploads[0])).not.toContain(MARK.file);
  });

  it('keeps testimony and identity readable only with their own keys', async () => {
    await submitDraft(signedDraft(), fileBytes, () => {});
    const submission = sent.submissions[0]!;

    const testimony = await openJson<TestimonyPayload>(privateKeys.testimony, submission.testimony);
    expect(testimony.answers['general.D.1']).toEqual({ kind: 'text', text: MARK.answer });
    expect(testimony.urgent).toBe(true);
    expect(testimony.evidence[0]?.description).toBe(MARK.description);
    const file = await openBytes(privateKeys.testimony, testimony.evidence[0]!.cipher, sent.uploads[0]! as Uint8Array<ArrayBuffer>);
    expect(new TextDecoder().decode(file)).toBe(MARK.file);

    const signature = await openJson<{ name: string }>(privateKeys.identity, submission.consentSignature);
    expect(signature.name).toBe(MARK.signer);

    await expect(openJson(privateKeys.testimony, submission.consentSignature)).rejects.toThrow();
    await expect(openJson(privateKeys.testimony, submission.identity!)).rejects.toThrow();
    await expect(openJson(privateKeys.identity, submission.testimony)).rejects.toThrow();
  });

  it('refuses to send a testimony whose consent was never signed', async () => {
    const draft = { ...signedDraft(), consentSignature: { name: MARK.signer, signedAt: null } };
    await expect(submitDraft(draft, fileBytes, () => {})).rejects.toThrow(/consent/);
    expect(sent.submissions).toHaveLength(0);
    expect(sent.uploads).toHaveLength(0);
  });

  it('uploads nothing when consent to receive evidence was revoked after files were attached', async () => {
    const revoked = signedDraft();
    revoked.consent = { ...revoked.consent, receive_evidence: false };
    await expect(submitDraft(revoked, fileBytes, () => {})).rejects.toBeInstanceOf(
      EvidenceConsentError,
    );
    const unanswered = signedDraft();
    unanswered.consent = { internal_use: true };
    await expect(submitDraft(unanswered, fileBytes, () => {})).rejects.toBeInstanceOf(
      EvidenceConsentError,
    );
    expect(sent.uploads).toHaveLength(0);
    expect(sent.submissions).toHaveLength(0);
  });

  it('still sends a testimony without files when evidence consent is No', async () => {
    const draft = { ...signedDraft(), evidence: [], consent: { internal_use: true, receive_evidence: false } };
    await submitDraft(draft, fileBytes, () => {});
    expect(sent.uploads).toHaveLength(0);
    expect(sent.submissions).toHaveLength(1);
  });

  it('sends no recording bytes after the person withdraws consent to keep audio, even with evidence still allowed', async () => {
    const recorded = signedDraft();
    recorded.consent = { ...recorded.consent, record_audio: true };
    recorded.evidence = [
      {
        id: crypto.randomUUID(),
        name: 'Grabación D.1.webm',
        kind: 'audio',
        mimeType: 'audio/webm',
        size: MARK.file.length,
        sha256: 'c'.repeat(64),
        originalSha256: 'c'.repeat(64),
        metadataStripped: false,
        recording: { questionId: 'general.D.1', durationMs: 4000, transcription: 'on_device' },
      },
    ];
    const withdrawn = { ...recorded, consent: { ...recorded.consent, record_audio: false } };
    await expect(submitDraft(withdrawn, fileBytes, () => {})).rejects.toBeInstanceOf(RecordingConsentError);
    expect(sent.uploads).toHaveLength(0);
    expect(sent.submissions).toHaveLength(0);

    // With consent in place the recording travels sealed, like any evidence.
    await submitDraft(recorded, fileBytes, () => {});
    expect(sent.uploads).toHaveLength(1);
  });

  it('sends nothing while a recording is still unfinished, so the wipe after sending cannot destroy it', async () => {
    const draft: Draft = {
      ...signedDraft(),
      evidence: [],
      consent: { internal_use: true, receive_evidence: true, record_audio: true },
      recordings: [
        {
          id: crypto.randomUUID(),
          name: 'Grabación D.1 (1).webm',
          mimeType: 'audio/webm',
          startedAt: new Date().toISOString(),
          chunks: 2,
          questionId: 'general.D.1',
          durationMs: 8000,
          transcription: 'pending',
        },
      ],
    };
    await expect(submitDraft(draft, fileBytes, () => {})).rejects.toBeInstanceOf(UnfinishedRecordingError);
    expect(sent.uploads).toHaveLength(0);
    expect(sent.submissions).toHaveLength(0);
  });

  it('sends a new case under the number made for it, and an addition under the original case’s number', async () => {
    const draft = signedDraft();
    await submitDraft(draft, fileBytes, () => {});
    expect(sent.submissions[0]!.confirmationNumber).toBe(draft.confirmationNumber);

    const addition = { ...signedDraft(), confirmationNumber: draft.confirmationNumber, addition: true as const };
    await submitDraft(addition, fileBytes, () => {});
    expect(sent.submissions).toHaveLength(1);
    expect(sent.additions).toHaveLength(1);
    expect(sent.additions[0]!.confirmationNumber).toBe(draft.confirmationNumber);
  });
});
