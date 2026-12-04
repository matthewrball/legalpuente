import { describe, expect, it } from 'vitest';
import { CaseWorkPayloadSchema, openJson, sealJson, type OrgPublicKey } from '../src';

describe('CaseWorkPayloadSchema', () => {
  it('still opens work sealed before transcripts existed, and keeps saved transcripts through a seal', async () => {
    expect(CaseWorkPayloadSchema.parse({ staffAnswers: {}, notes: 'Nota', groups: [] })).toEqual({ staffAnswers: {}, notes: 'Nota', groups: [] });

    const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
    const recipient: OrgPublicKey = { kid: 'test-testimony', jwk: { kty: 'EC', crv: 'P-256', x: pub.x!, y: pub.y! } };
    const work = {
      staffAnswers: {},
      notes: '',
      groups: [],
      transcripts: { 'upload-1': { text: 'Me llevaron a El Chipote.', by: 'staff@example.org', at: '2026-12-03T18:00:00.000Z', engine: 'whisper_local' } },
    };
    const box = await sealJson(recipient, work);
    expect(box.ct).not.toContain('Chipote');
    expect(CaseWorkPayloadSchema.parse(await openJson(await crypto.subtle.exportKey('jwk', pair.privateKey), box))).toEqual(work);

    const bad = { ...work, transcripts: { 'upload-1': { ...work.transcripts['upload-1'], engine: 'cloud_api' } } };
    expect(CaseWorkPayloadSchema.safeParse(bad).success).toBe(false);
  });
});
