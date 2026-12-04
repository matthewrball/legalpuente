import { describe, expect, it } from 'vitest';
import { chunkId, finalizeRecording, MissingEvidenceError, type OpenRecording } from './evidence';

const open: OpenRecording = {
  id: 'rec-1',
  name: 'Grabación B.6 (1).webm',
  mimeType: 'audio/webm',
  startedAt: '2026-12-03T10:00:00.000Z',
  chunks: 3,
  questionId: 'general.B.6',
  durationMs: 12_000,
  transcription: 'pending',
};

const chunk = (i: number) => new Uint8Array(Array.from({ length: 4 + i }, (_, j) => 10 * (i + 1) + j));

/** The vault: each put/remove is one storage transaction, like idb-keyval. `failOnce` makes one read fail. */
function vault(entries: [string, Uint8Array<ArrayBuffer>][]) {
  const store = new Map(entries);
  const failOnce = new Set<string>();
  return {
    store,
    failOnce,
    io: {
      read: async (id: string) => {
        if (failOnce.delete(id)) throw new DOMException('The transaction was aborted.', 'AbortError');
        const bytes = store.get(id);
        if (!bytes) throw new MissingEvidenceError(id);
        return bytes;
      },
      put: async (id: string, bytes: Uint8Array<ArrayBuffer>) => void store.set(id, bytes),
      remove: async (id: string) => void store.delete(id),
    },
  };
}

const whole = () => new Uint8Array([...chunk(0), ...chunk(1), ...chunk(2)]);

describe('finalizeRecording', () => {
  it('joins every chunk into one evidence file and removes the chunks', async () => {
    const { store, io } = vault([0, 1, 2].map((i) => [chunkId(open.id, i), chunk(i)]));
    const item = await finalizeRecording(open, io);
    expect(store.get(open.id)).toEqual(whole());
    expect(item?.size).toBe(whole().byteLength);
    expect([...store.keys()]).toEqual([open.id]);
  });

  it('recovers the whole recording, byte for byte, after a reload cut off the chunk deletion', async () => {
    // State left by a finalize that joined the file, deleted chunk 0, then the page was killed.
    const { store, io } = vault([
      [open.id, whole()],
      [chunkId(open.id, 1), chunk(1)],
      [chunkId(open.id, 2), chunk(2)],
    ]);
    const item = await finalizeRecording(open, io);
    expect(store.get(open.id)).toEqual(whole());
    expect(item?.size).toBe(whole().byteLength);
    expect([...store.keys()]).toEqual([open.id]);
  });

  it('keeps what was saved when a chunk write never finished', async () => {
    const { store, io } = vault([
      [chunkId(open.id, 0), chunk(0)],
      [chunkId(open.id, 2), chunk(2)],
    ]);
    await finalizeRecording(open, io);
    expect(store.get(open.id)).toEqual(new Uint8Array([...chunk(0), ...chunk(2)]));
  });

  it('changes nothing when a chunk cannot be read, and recovers everything on the next attempt', async () => {
    const { store, failOnce, io } = vault([0, 1, 2].map((i) => [chunkId(open.id, i), chunk(i)]));
    const before = new Map(store);
    failOnce.add(chunkId(open.id, 1));
    await expect(finalizeRecording(open, io)).rejects.toThrow();
    expect(store).toEqual(before);

    const item = await finalizeRecording(open, io);
    expect(store.get(open.id)).toEqual(whole());
    expect(item?.size).toBe(whole().byteLength);
    expect([...store.keys()]).toEqual([open.id]);
  });
});
