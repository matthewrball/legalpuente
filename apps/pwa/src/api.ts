import {
  CaseStatusSchema,
  EvidenceUploadReceiptSchema,
  SubmissionReceiptSchema,
  type CaseStatus,
  type Submission,
  type SubmissionReceipt,
} from '@legalpuente/schema';
import { createStore, get, set } from 'idb-keyval';
import { API_URL } from './config';

/** Client for the ingestion API (docs/api/openapi.yaml). */
export interface IntakeApi {
  readonly mode: 'http' | 'demo';
  /** Upload already-encrypted evidence bytes; returns the upload id referenced by the submission. */
  uploadEvidence(ciphertext: Uint8Array<ArrayBuffer>): Promise<string>;
  submit(submission: Submission): Promise<SubmissionReceipt>;
  /** Resolves null when the code is unknown or the phrase does not match (indistinguishable on purpose). */
  status(caseCode: string, secret: string): Promise<CaseStatus | null>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

class HttpApi implements IntakeApi {
  readonly mode = 'http';
  constructor(private readonly base: string) {}

  private async request(path: string, init: RequestInit): Promise<Response> {
    const res = await fetch(`${this.base}${path}`, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok && res.status !== 404) throw new ApiError(res.status, `${init.method ?? 'GET'} ${path} → ${res.status}`);
    return res;
  }

  async uploadEvidence(ciphertext: Uint8Array<ArrayBuffer>): Promise<string> {
    const res = await this.request('/v1/evidence', {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: ciphertext,
    });
    return EvidenceUploadReceiptSchema.parse(await res.json()).uploadId;
  }

  async submit(submission: Submission): Promise<SubmissionReceipt> {
    const res = await this.request('/v1/submissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(submission),
    });
    return SubmissionReceiptSchema.parse(await res.json());
  }

  async status(caseCode: string, secret: string): Promise<CaseStatus | null> {
    const res = await this.request(`/v1/cases/${encodeURIComponent(caseCode)}/status`, {
      method: 'GET',
      headers: { 'x-case-secret': secret },
    });
    if (res.status === 404) return null;
    return CaseStatusSchema.parse(await res.json());
  }
}

/**
 * Demo mode for testing on a phone before the backend exists. Keeps only the case code, a hash of the
 * phrase and the receipt time on this device; the testimony itself is discarded after submit.
 */
class DemoApi implements IntakeApi {
  readonly mode = 'demo';
  private readonly store = createStore('legalpuente-demo', 'cases');

  async uploadEvidence(): Promise<string> {
    return crypto.randomUUID();
  }

  async submit(submission: Submission): Promise<SubmissionReceipt> {
    const caseCode = newCaseCode();
    const receivedAt = new Date().toISOString();
    await set(caseCode, { secretHash: await hashSecret(submission.statusSecret), receivedAt }, this.store);
    return { caseCode, receivedAt };
  }

  async status(caseCode: string, secret: string): Promise<CaseStatus | null> {
    const record = await get<{ secretHash: string; receivedAt: string }>(caseCode, this.store);
    if (!record || record.secretHash !== (await hashSecret(secret))) return null;
    return { caseCode, status: 'received', updatedAt: record.receivedAt, messages: [] };
  }
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function newCaseCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const chars = Array.from(bytes, (b) => CROCKFORD[b & 31]).join('');
  return `LP-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

async function hashSecret(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const api: IntakeApi = API_URL === null ? new DemoApi() : new HttpApi(API_URL);
