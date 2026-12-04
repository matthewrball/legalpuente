import { describe, expect, it } from 'vitest';
import { cleanWindowText, isSilent, SAMPLE_RATE, splitWindows } from './audio';

/** A tone with silent gaps at the given seconds, so cuts have somewhere quiet to land. */
function speech(seconds: number, quietAt: readonly number[] = []): Float32Array {
  const pcm = new Float32Array(seconds * SAMPLE_RATE);
  for (let i = 0; i < pcm.length; i++) pcm[i] = 0.3 * Math.sin(i / 7);
  for (const at of quietAt) pcm.fill(0, at * SAMPLE_RATE, (at + 0.3) * SAMPLE_RATE);
  return pcm;
}

describe('splitWindows', () => {
  it('keeps a short recording whole', () => {
    expect(splitWindows(speech(12))).toEqual([[0, 12 * SAMPLE_RATE]]);
  });

  it('covers a long recording with contiguous windows under Whisper’s 30 s, cut at the quiet moments', () => {
    const pcm = speech(65, [25, 50]);
    const windows = splitWindows(pcm);
    expect(windows[0]![0]).toBe(0);
    expect(windows.at(-1)![1]).toBe(pcm.length);
    for (const [i, [start, end]] of windows.entries()) {
      expect(end - start).toBeLessThanOrEqual(28 * SAMPLE_RATE);
      if (i > 0) expect(start).toBe(windows[i - 1]![1]);
    }
    // Each cut lands inside a silent gap, not mid-word.
    for (const [, end] of windows.slice(0, -1)) expect(pcm[end]).toBe(0);
  });

  it('still cuts a recording with no pause at all', () => {
    const windows = splitWindows(speech(90));
    expect(windows.every(([start, end]) => end - start <= 28 * SAMPLE_RATE)).toBe(true);
    expect(windows.at(-1)![1]).toBe(90 * SAMPLE_RATE);
  });
});

describe('isSilent / cleanWindowText', () => {
  it('skips silence and the credits Whisper invents on it', () => {
    expect(isSilent(new Float32Array(SAMPLE_RATE))).toBe(true);
    expect(isSilent(speech(1))).toBe(false);
    expect(cleanWindowText(' Subtítulos realizados por la comunidad de Amara.org ')).toBe('');
    expect(cleanWindowText('  Me   llevaron\na El Chipote. ')).toBe('Me llevaron a El Chipote.');
  });
});
