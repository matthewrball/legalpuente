/** Whisper's input: 16 kHz mono PCM, at most 30 s per pass. */
export const SAMPLE_RATE = 16_000;
/** Longest window sent to Whisper, under its 30 s limit. */
const WINDOW_SECONDS = 28;
/** The cut is placed at the quietest 100 ms of a window's last seconds, so words are not split. */
const CUT_SEARCH_SECONDS = 6;
/** Below this peak a window is silence, on which Whisper invents text ("Subtítulos realizados por…"). */
const SILENCE_PEAK = 0.02;
const HALLUCINATION = /amara\.org|subt[ií]tulos (realizados|por)|gracias por ver/i;

/**
 * Decodes a recording (WebM/Opus, MP4/AAC, WAV…) with the browser's own decoder, resampled to 16 kHz and mixed down
 * to mono. Nothing leaves the page.
 */
export async function decodeToPcm(blob: Blob): Promise<Float32Array<ArrayBuffer>> {
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const buffer = await context.decodeAudioData(await blob.arrayBuffer());
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0).slice();
  const pcm = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < pcm.length; i++) pcm[i]! += channel[i]! / buffer.numberOfChannels;
  }
  return pcm;
}

/**
 * Cuts PCM into consecutive windows of at most 28 s, each ending at the quietest 100 ms of its last 6 s (the last
 * one at the end). Returns [start, end) sample offsets that cover the whole input.
 */
export function splitWindows(pcm: Float32Array, rate = SAMPLE_RATE): [number, number][] {
  const max = WINDOW_SECONDS * rate;
  const search = CUT_SEARCH_SECONDS * rate;
  const frame = Math.round(rate / 10);
  const step = Math.round(frame / 2);
  const windows: [number, number][] = [];
  let start = 0;
  while (pcm.length - start > max) {
    let cut = start + max;
    let quietest = Infinity;
    for (let at = start + max - frame; at >= start + max - search; at -= step) {
      let energy = 0;
      for (let i = at; i < at + frame; i++) energy += pcm[i]! * pcm[i]!;
      if (energy < quietest) {
        quietest = energy;
        cut = at + step;
      }
    }
    windows.push([start, cut]);
    start = cut;
  }
  if (pcm.length > start) windows.push([start, pcm.length]);
  return windows;
}

export function isSilent(window: Float32Array): boolean {
  for (let i = 0; i < window.length; i++) if (Math.abs(window[i]!) >= SILENCE_PEAK) return false;
  return true;
}

/** Whisper's text for one window, without the credits it invents on near-silence. */
export function cleanWindowText(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return HALLUCINATION.test(clean) ? '' : clean;
}
