/** Test fixtures: decrypted cases built on the real instruments. */
import { INSTRUMENTS, VIOLATION_CATEGORIES, type Answers, type InstrumentId } from '@legalpuente/schema';
import { EMPTY_WORK, type OpenedCase } from './model';

const BOX = { alg: 'ECDH-ES-P256+HKDF-SHA256+A256GCM', kid: 'k', epk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' }, iv: 'i', ct: 'c' } as const;

export function makeCase(
  code: string,
  instrumentId: InstrumentId,
  answers: Answers,
  extra: { groups?: string[]; urgent?: boolean; receivedAt?: string; status?: OpenedCase['record']['status'] } = {},
): OpenedCase {
  const instrument = INSTRUMENTS[instrumentId];
  const ids = new Set(instrument.sections.flatMap((s) => s.questions.map((q) => q.id)));
  for (const id of Object.keys(answers)) if (!ids.has(id)) throw new Error(`fixture uses unknown question ${id}`);
  const category = VIOLATION_CATEGORIES.find((c) => c.instrument === instrumentId);
  return {
    code,
    record: {
      caseCode: code,
      receivedAt: extra.receivedAt ?? '2026-11-01T10:00:00.000Z',
      status: extra.status ?? 'received',
      statusUpdatedAt: '2026-11-01T10:00:00.000Z',
      testimony: BOX,
      work: null,
      workUpdatedAt: null,
      workUpdatedBy: null,
      hasIdentity: false,
      evidence: [],
      appendsTo: null,
      additions: [],
    },
    testimony: {
      instrumentId,
      instrumentVersion: instrument.version,
      categoryId: category?.id ?? 'unsure',
      locale: 'es',
      startedAt: '2026-11-01T09:00:00.000Z',
      consent: {},
      answers,
      urgent: extra.urgent ?? false,
      contactChannels: [],
      evidence: [],
    },
    work: { ...EMPTY_WORK, groups: extra.groups ?? [] },
    instrument,
    category,
  };
}

export const text = (t: string) => ({ kind: 'text', text: t }) as const;
