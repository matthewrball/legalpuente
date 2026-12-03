import { EVIDENCE_KINDS, sha256Hex } from '@legalpuente/schema';

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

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
