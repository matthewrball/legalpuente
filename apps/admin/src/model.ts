/**
 * Cases as the portal sees them after opening the sealed boxes in the browser. Shared by the queue, the case
 * view and the draft case file.
 */
import {
  CaseWorkPayloadSchema,
  INSTRUMENTS,
  openJson,
  TestimonyPayloadSchema,
  VIOLATION_CATEGORIES,
  type AdminCase,
  type CaseWorkPayload,
  type Instrument,
  type PrivateKeyFile,
  type TestimonyPayload,
  type ViolationCategory,
} from '@legalpuente/schema';

export interface OpenedCase {
  code: string;
  record: AdminCase;
  testimony: TestimonyPayload;
  work: CaseWorkPayload;
  instrument: Instrument;
  category: ViolationCategory | undefined;
}

/** A case the loaded testimony key cannot open (sealed to another key) or whose payload is malformed. */
export interface UnreadableCase {
  code: string;
  record: AdminCase;
  reason: 'other_key' | 'invalid';
}

export const EMPTY_WORK: CaseWorkPayload = { staffAnswers: {}, notes: '', groups: [] };

export async function openCase(record: AdminCase, key: PrivateKeyFile): Promise<OpenedCase | UnreadableCase> {
  if (record.testimony.kid !== key.kid) return { code: record.caseCode, record, reason: 'other_key' };
  try {
    const testimony = TestimonyPayloadSchema.parse(await openJson(key.jwk, record.testimony));
    const work = record.work ? CaseWorkPayloadSchema.parse(await openJson(key.jwk, record.work)) : EMPTY_WORK;
    return {
      code: record.caseCode,
      record,
      testimony,
      work,
      instrument: INSTRUMENTS[testimony.instrumentId],
      category: VIOLATION_CATEGORIES.find((c) => c.id === testimony.categoryId),
    };
  } catch {
    return { code: record.caseCode, record, reason: 'invalid' };
  }
}

export const isOpened = (c: OpenedCase | UnreadableCase): c is OpenedCase => 'testimony' in c;
