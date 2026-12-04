import {
  EvidenceUploadReceiptSchema,
  SubmissionReceiptSchema,
  type ConfirmationCheck,
  type Submission,
  type SubmissionReceipt,
} from '@legalpuente/schema';
import { API_URL } from './config';

/** Client for the ingestion API (docs/api/openapi.yaml). */
export interface IntakeApi {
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

export const api: IntakeApi = new HttpApi(API_URL);
