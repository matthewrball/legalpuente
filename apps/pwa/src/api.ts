import {
  EvidenceUploadReceiptSchema,
  SubmissionReceiptSchema,
  type ConfirmationCheck,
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
  /** A new case, under the confirmation number made for it on this device. */
  submit(submission: Submission): Promise<SubmissionReceipt>;
  /**
   * Information added to a case already sent; `submission.confirmationNumber` is that case's. Throws
   * ApiError 404 when the number opens no case, 429 while too many wrong numbers have been tried.
   */
  addTo(submission: Submission): Promise<SubmissionReceipt>;
  /** True when the number opens a case for additions. Throws ApiError 429 while rate-limited. */
  checkConfirmation(confirmationNumber: string): Promise<boolean>;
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
    if (!res.ok) throw new ApiError(res.status, `${init.method ?? 'GET'} ${path} → ${res.status}`);
    return res;
  }

  private post(path: string, body: unknown): Promise<Response> {
    return this.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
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
    return SubmissionReceiptSchema.parse(await (await this.post('/v1/submissions', submission)).json());
  }

  async addTo(submission: Submission): Promise<SubmissionReceipt> {
    return SubmissionReceiptSchema.parse(await (await this.post('/v1/additions', submission)).json());
  }

  async checkConfirmation(confirmationNumber: string): Promise<boolean> {
    try {
      await this.post('/v1/additions/check', { confirmationNumber } satisfies ConfirmationCheck);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return false;
      throw error;
    }
  }
}

/**
 * Demo mode for testing on a phone before the backend exists. Keeps only a hash of each confirmation number
 * and the receipt time on this device; the testimony itself is discarded after submit.
 */
class DemoApi implements IntakeApi {
  readonly mode = 'demo';
  private readonly store = createStore('legalpuente-demo', 'confirmations');

  async uploadEvidence(): Promise<string> {
    return crypto.randomUUID();
  }

  async submit(submission: Submission): Promise<SubmissionReceipt> {
    const receivedAt = new Date().toISOString();
    await set(await sha256(submission.confirmationNumber), receivedAt, this.store);
    return { caseCode: newCaseCode(), receivedAt };
  }

  async addTo(submission: Submission): Promise<SubmissionReceipt> {
    if (!(await this.checkConfirmation(submission.confirmationNumber))) throw new ApiError(404, 'demo: unknown number');
    return { caseCode: newCaseCode(), receivedAt: new Date().toISOString() };
  }

  async checkConfirmation(confirmationNumber: string): Promise<boolean> {
    return (await get(await sha256(confirmationNumber), this.store)) !== undefined;
  }
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function newCaseCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const chars = Array.from(bytes, (b) => CROCKFORD[b & 31]).join('');
  return `LP-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const api: IntakeApi = API_URL === null ? new DemoApi() : new HttpApi(API_URL);
