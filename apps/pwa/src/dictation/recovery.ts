// Recordings cut short by a crash, a reload or the auto-lock are still in the vault as encrypted chunks. When the
// draft is open again, each one is joined into an evidence file and marked for staff transcription, because the
// on-device transcript may stop before the audio does.
import { chunkId, finalizeRecording, type OpenRecording } from '../evidence';
import type { Draft } from '../draft';

/** Recordings this page is making right now; recovery leaves them alone. */
export const activeRecordings = new Set<string>();

/** Ids of recordings recovered in this page load, so the field can say so. */
export const recoveredRecordings = new Set<string>();

let running = false;

export interface RecoveryIo {
  read: (id: string) => Promise<Uint8Array<ArrayBuffer>>;
  put: (id: string, bytes: Uint8Array<ArrayBuffer>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  updateDraft: (change: (draft: Draft) => Draft) => void;
}

export async function recoverRecordings(open: readonly OpenRecording[], io: RecoveryIo): Promise<void> {
  if (running) return;
  running = true;
  try {
    for (const entry of open) {
      if (activeRecordings.has(entry.id)) continue;
      let item;
      try {
        item = await finalizeRecording({ ...entry, transcription: 'pending' }, io);
      } catch {
        // A read failed (storage or decryption): nothing was changed. The entry stays for the next attempt.
        continue;
      }
      if (item) recoveredRecordings.add(item.id);
      io.updateDraft((d) => {
        const recordings = (d.recordings ?? []).filter((r) => r.id !== entry.id);
        const answers = { ...d.answers };
        const answer = answers[entry.questionId];
        // A recording of the main text answer: flag it so staff know audio waits for transcription.
        if (item && !entry.field && (answer === undefined || answer.kind === 'text')) {
          answers[entry.questionId] = { kind: 'text', text: answer?.text ?? '', dictated: true, transcriptPending: true };
        }
        return { ...d, recordings, answers, evidence: item ? [...d.evidence, item] : d.evidence };
      });
    }
  } finally {
    running = false;
  }
}

/** Delete the chunks of a recording that is being thrown away. */
export async function dropChunks(entry: Pick<OpenRecording, 'id' | 'chunks'>, remove: (id: string) => Promise<void>) {
  for (let i = 0; i < entry.chunks; i++) await remove(chunkId(entry.id, i)).catch(() => undefined);
}
