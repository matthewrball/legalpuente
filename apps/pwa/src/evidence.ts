import { COMMON_CONSENT, EVIDENCE_KINDS, sha256Hex, type EvidenceItem } from '@legalpuente/schema';

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/**
 * Nothing is stored under this id. Any other read error (IndexedDB, decryption) is a failure, not an absence:
 * code that cleans up must stop and leave the bytes for a retry.
 */
export class MissingEvidenceError extends Error {
  constructor(id: string) {
    super(`missing evidence ${id}`);
  }
}

/** Reads `id`, or null when nothing is stored there; rethrows real read failures. */
async function readIfStored(read: (id: string) => Promise<Uint8Array<ArrayBuffer>>, id: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    return await read(id);
  } catch (error) {
    if (error instanceof MissingEvidenceError) return null;
    throw error;
  }
}

/** How a voice recording made in the app relates to the answers. Sent with the evidence item. */
export type RecordingInfo = NonNullable<EvidenceItem['recording']>;

/** Evidence kept in the draft. The bytes live encrypted in the vault under `id`. */
export interface DraftEvidence {
  id: string;
  name: string;
  kind: EvidenceKind;
  mimeType: string;
  size: number;
  sha256: string;
  originalSha256: string;
  metadataStripped: boolean;
  fileModifiedAt?: string;
  description?: string;
  /** Set when this file is a voice recording made with dictation. */
  recording?: RecordingInfo;
}

/**
 * A voice recording still in progress, or interrupted (crash, reload, auto-lock). Its audio sits in the vault as
 * encrypted chunks `chunkId(id, 0..chunks-1)`, so nothing already said is lost; `finalizeRecording` joins them
 * into one evidence file.
 */
export interface OpenRecording extends RecordingInfo {
  id: string;
  /** File name shown in the evidence list ("Grabación B.6 (1).webm"). */
  name: string;
  mimeType: string;
  startedAt: string;
  /** Chunks saved so far. */
  chunks: number;
}

export const chunkId = (recordingId: string, index: number) => `${recordingId}.part${index}`;

/**
 * Voice recordings are kept only with both consents: to keep audio recordings, and to receive evidence (recordings
 * travel as evidence files). Otherwise dictation keeps the text only.
 */
export function recordingsAllowed(consent: Record<string, boolean>): boolean {
  return consent[COMMON_CONSENT.recordAudio.id] === true && consent[COMMON_CONSENT.receiveEvidence.id] === true;
}

/**
 * Join a recording's chunks into one evidence file and delete the chunks. Chunks that cannot be read (a write cut
 * short by a crash) are skipped, so whatever was saved survives.
 *
 * Crash-safe: the joined file is written in one storage transaction, so if it exists it is complete. An earlier
 * attempt got that far and was cut off while deleting chunks; it is used as is and never rebuilt from the chunks
 * that are left, which would drop the ones already deleted.
 */
export async function finalizeRecording(
  open: OpenRecording,
  io: {
    read: (id: string) => Promise<Uint8Array<ArrayBuffer>>;
    put: (id: string, bytes: Uint8Array<ArrayBuffer>) => Promise<void>;
    remove: (id: string) => Promise<void>;
  },
): Promise<DraftEvidence | null> {
  // A failed read (not a missing blob) throws before anything is written or deleted, so the chunks and the
  // draft entry stay as they are and the next attempt starts again from the same bytes.
  let bytes = await readIfStored(io.read, open.id);
  if (!bytes || bytes.byteLength === 0) {
    const parts: Uint8Array<ArrayBuffer>[] = [];
    for (let i = 0; i < open.chunks; i++) {
      const part = await readIfStored(io.read, chunkId(open.id, i));
      if (part) parts.push(part);
    }
    bytes = null;
    if (parts.length > 0) {
      bytes = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
      let offset = 0;
      for (const part of parts) {
        bytes.set(part, offset);
        offset += part.byteLength;
      }
      await io.put(open.id, bytes);
    }
  }
  const size = bytes?.byteLength ?? 0;
  let item: DraftEvidence | null = null;
  if (bytes && size > 0) {
    const sha256 = await sha256Hex(bytes);
    item = {
      id: open.id,
      name: open.name,
      kind: 'audio',
      mimeType: open.mimeType,
      size,
      sha256,
      originalSha256: sha256,
      metadataStripped: false,
      fileModifiedAt: open.startedAt,
      recording: {
        questionId: open.questionId,
        ...(open.field ? { field: open.field } : {}),
        durationMs: open.durationMs,
        transcription: open.transcription,
      },
    };
  }
  for (let i = 0; i < open.chunks; i++) await io.remove(chunkId(open.id, i)).catch(() => undefined);
  return item;
}

export function evidenceKind(mimeType: string): EvidenceKind {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (/pdf|msword|officedocument|text\/|rtf|opendocument/.test(mimeType)) return 'document';
  return 'other';
}

/**
 * Re-encode images to drop EXIF/XMP (GPS, device model, capture time). Video, audio and documents cannot be
 * cleaned in the browser yet: they are kept as-is and flagged so the UI can warn the person.
 */
export async function prepareEvidence(
  file: File,
  stripMetadata: boolean,
): Promise<{ meta: Omit<DraftEvidence, 'id' | 'description'>; bytes: Uint8Array<ArrayBuffer> }> {
  const original = new Uint8Array(await file.arrayBuffer());
  const originalSha256 = await sha256Hex(original);
  const mimeType = file.type || 'application/octet-stream';
  const kind = evidenceKind(mimeType);

  let bytes = original;
  let outType = mimeType;
  let metadataStripped = false;
  if (stripMetadata && kind === 'image') {
    const cleaned = await reencodeImage(file).catch(() => null);
    if (cleaned) {
      bytes = new Uint8Array(await cleaned.arrayBuffer());
      outType = cleaned.type;
      metadataStripped = true;
    }
  }

  return {
    bytes,
    meta: {
      name: file.name,
      kind,
      mimeType: outType,
      size: bytes.byteLength,
      sha256: bytes === original ? originalSha256 : await sha256Hex(bytes),
      originalSha256,
      metadataStripped,
      fileModifiedAt: file.lastModified ? new Date(file.lastModified).toISOString() : undefined,
    },
  };
}

async function reencodeImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
      return await canvas.convertToBlob({ type, quality: 0.92 });
    }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    const { promise, resolve, reject } = Promise.withResolvers<Blob>();
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), type, 0.92);
    return await promise;
  } finally {
    bitmap.close();
  }
}
