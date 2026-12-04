// One dictation "take": open the microphone, keep the audio (when allowed) as encrypted chunks in the vault, and
// transcribe on the device with the engine chosen by capability.ts. Text reaches the field phrase by phrase, so a
// crash keeps both what was transcribed (in the draft) and what was said (in the chunks). See README.md.
import { useCallback, useEffect, useRef, useState } from 'react';
import { chunkId, finalizeRecording, type OpenRecording } from '../evidence';
import { useApp } from '../store';
import type { Capability } from './capability';
import { RECORDING_MB_PER_MINUTE, recordingMimeType } from './capability';
import { activeRecordings, dropChunks } from './recovery';
import { LocalSpeech, giveUpLocalSpeech, installLocalSpeech, type SpeechFailure } from './speech';
import { WhisperStream } from './whisper';

export type DictationPhase = 'idle' | 'preparing' | 'recording' | 'paused' | 'finishing';

export type DictationErrorCode =
  | 'mic-denied'
  | 'mic-unavailable'
  | 'install-failed'
  | 'model-load-failed'
  | 'save-failed'
  | 'engine-failed';

/** Something the person should know that is not a failure of the take. */
export type DictationNotice =
  /** The app went to the background: recording paused so nothing is captured unseen. */
  | 'auto-paused'
  /** The microphone stopped (another app took it, or permission was revoked): what was said is kept. */
  | 'mic-lost'
  /** On-device transcription stopped partway; the rest is marked for staff. */
  | 'transcription-stopped'
  /** Storage is nearly full; recording stopped to keep what was saved. */
  | 'storage-full';

export interface DictationTarget {
  questionId: string;
  /** Sub-field (table cell, "Otro" note) the dictation fills; absent for the main answer. */
  field?: string;
  /** Short human label for the recording's file name ("B.6", "D.cronologia hecho 2 descripción"). */
  label: string;
}

export interface TakeResult {
  /** Evidence id of the kept recording, or null when only text was kept. */
  recordingId: string | null;
  /** Text this take added to the field. */
  text: string;
  /** 'pending': some of what was said has no transcript yet (staff will transcribe the recording). */
  transcription: 'on_device' | 'pending';
}

export interface StartOptions {
  capability: Capability;
  keepAudio: boolean;
  locale: 'es' | 'en';
}

interface Session {
  gen: number;
  stream: MediaStream;
  recorder: MediaRecorder | null;
  recording: OpenRecording | null;
  chunkCount: number;
  saves: Promise<void>;
  speech: LocalSpeech | null;
  speechLang: string | null;
  whisper: WhisperStream | null;
  text: string;
  /** Some speech has no transcript (no engine, engine failed, or Whisper fell behind). */
  untranscribed: boolean;
  startedAt: number;
  elapsedBefore: number;
  wakeLock: WakeLockSentinel | null;
  ending: boolean;
}

const TIMESLICE_MS = 4000;

function micError(err: unknown): DictationErrorCode {
  const name = err instanceof DOMException ? err.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'mic-denied' : 'mic-unavailable';
}

async function requestWakeLock(): Promise<WakeLockSentinel | null> {
  try {
    return (await navigator.wakeLock?.request('screen')) ?? null;
  } catch {
    return null;
  }
}

export interface Dictation {
  phase: DictationPhase;
  /** Recorded time of the current take (pauses excluded). */
  elapsedMs: number;
  /** Phrase being heard right now (on-device speech engine only). */
  interim: string;
  /** Text added by the current take so far. */
  takeText: string;
  /** Download while preparing: 0..1 for the Whisper model, 'unknown' for a language pack (no progress events). */
  download: number | 'unknown' | null;
  /** Whisper windows still being transcribed after the person stopped talking. */
  waiting: number;
  notice: DictationNotice | null;
  error: DictationErrorCode | null;
  keepingAudio: boolean;
  start(options: StartOptions): Promise<void>;
  /** Stop preparing (a slow download): nothing was recorded yet. */
  cancel(): void;
  pause(notice?: DictationNotice): void;
  resume(): void;
  stop(notice?: DictationNotice): Promise<void>;
  /** Throw the current take away: its audio and the text it added. */
  discard(): Promise<void>;
}

/**
 * `onSegment` appends transcribed text to the field. `onTakeEnd` runs once per take that was not discarded;
 * `onDiscard` receives the text the discarded take had added.
 */
export function useDictation(
  target: DictationTarget,
  handlers: {
    onSegment: (text: string) => void;
    onTakeStart: (pending: boolean) => void;
    onTakeEnd: (result: TakeResult) => void;
    onDiscard: (text: string) => void;
  },
): Dictation {
  const app = useApp();
  const latest = useRef({ app, target, handlers });
  useEffect(() => {
    latest.current = { app, target, handlers };
  });

  const [phase, setPhaseState] = useState<DictationPhase>('idle');
  const [elapsedMs, setElapsed] = useState(0);
  const [interim, setInterim] = useState('');
  const [takeText, setTakeText] = useState('');
  const [download, setDownload] = useState<number | 'unknown' | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [notice, setNotice] = useState<DictationNotice | null>(null);
  const [error, setError] = useState<DictationErrorCode | null>(null);
  const [keepingAudio, setKeepingAudio] = useState(false);

  const phaseRef = useRef<DictationPhase>('idle');
  const session = useRef<Session | null>(null);
  const generation = useRef(0);
  const setPhase = useCallback((next: DictationPhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const elapsedNow = (s: Session) =>
    s.elapsedBefore + (phaseRef.current === 'recording' ? Date.now() - s.startedAt : 0);

  // Tick the visible timer while recording.
  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = window.setInterval(() => {
      const s = session.current;
      if (s) setElapsed(elapsedNow(s));
    }, 500);
    return () => window.clearInterval(timer);
  }, [phase]);

  const appendSegment = useCallback((s: Session, text: string) => {
    s.text = s.text ? `${s.text} ${text}` : text;
    if (session.current === s) setTakeText(s.text);
    latest.current.handlers.onSegment(text);
  }, []);

  const startSpeech = useCallback(
    (s: Session) => {
      if (!s.speechLang) return;
      const speech = new LocalSpeech(
        s.speechLang,
        s.stream.getAudioTracks()[0] ?? null,
        (text) => appendSegment(s, text),
        (text) => session.current === s && setInterim(text),
        (failure: SpeechFailure) => {
          s.speech = null;
          s.untranscribed = true;
          if (failure === 'mic') void stopRef.current('mic-lost');
          else if (!s.recorder) void stopRef.current('transcription-stopped');
          else setNotice('transcription-stopped');
        },
      );
      s.speech = speech;
      speech.start();
    },
    [appendSegment],
  );

  const releaseStream = (s: Session) => {
    for (const track of s.stream.getTracks()) {
      track.onended = null;
      track.stop();
    }
    void s.wakeLock?.release().catch(() => undefined);
    s.wakeLock = null;
  };

  const saveChunk = (s: Session, blob: Blob) => {
    const rec = s.recording;
    if (!rec || blob.size === 0) return;
    s.saves = s.saves.then(async () => {
      const index = s.chunkCount;
      try {
        await latest.current.app.putEvidence(chunkId(rec.id, index), new Uint8Array(await blob.arrayBuffer()));
      } catch {
        // Quota exceeded or the vault went away: keep what was saved and stop.
        if (!s.ending) void stopRef.current('storage-full');
        return;
      }
      s.chunkCount = index + 1;
      const durationMs = Math.round(elapsedNow(s));
      latest.current.app.updateDraft((d) => ({
        ...d,
        recordings: (d.recordings ?? []).map((r) => (r.id === rec.id ? { ...r, chunks: index + 1, durationMs } : r)),
      }));
    });
  };

  const stop = useCallback(
    async (why?: DictationNotice) => {
      const s = session.current;
      if (!s || s.ending || (phaseRef.current !== 'recording' && phaseRef.current !== 'paused')) return;
      s.ending = true;
      const durationMs = Math.round(elapsedNow(s));
      setElapsed(durationMs);
      if (why) setNotice(why);
      setPhase('finishing');
      setInterim('');

      // 1. Stop capturing; collect the recorder's last chunk.
      if (s.recorder && s.recorder.state !== 'inactive') {
        const { promise, resolve } = Promise.withResolvers<void>();
        s.recorder.addEventListener('stop', () => resolve(), { once: true });
        s.recorder.stop();
        await Promise.race([promise, new Promise((r) => setTimeout(r, 3000))]);
      }
      const speechDone = s.speech?.stop() ?? Promise.resolve();
      const whisperDone = s.whisper?.finish() ?? Promise.resolve(true);
      releaseStream(s);

      // 2. Let transcription finish (Whisper may still have windows queued) and the chunks land.
      const [, complete] = await Promise.all([speechDone, whisperDone]);
      if (!complete) s.untranscribed = true;
      await s.saves;

      // 3. Join the chunks into one evidence file.
      let recordingId: string | null = null;
      const transcription = s.untranscribed ? 'pending' : 'on_device';
      const { app: a } = latest.current;
      if (s.recording) {
        const open: OpenRecording = { ...s.recording, chunks: s.chunkCount, durationMs, transcription };
        let item = null;
        try {
          item = await finalizeRecording(open, { read: a.readEvidence, put: a.putEvidence, remove: a.removeEvidence });
        } catch {
          setError('save-failed');
        }
        // Still listed in `recordings` if finalizing failed, so recovery tries again next time.
        latest.current.app.updateDraft((d) => ({
          ...d,
          recordings: item ? (d.recordings ?? []).filter((r) => r.id !== open.id) : d.recordings,
          evidence: item ? [...d.evidence, item] : d.evidence,
        }));
        recordingId = item?.id ?? null;
        activeRecordings.delete(open.id);
      }
      if (session.current === s) session.current = null;
      latest.current.handlers.onTakeEnd({ recordingId, text: s.text, transcription });
      setWaiting(0);
      if (generation.current === s.gen) setPhase('idle');
    },
    [setPhase],
  );
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  const pause = useCallback(
    (why?: DictationNotice) => {
      const s = session.current;
      if (!s || phaseRef.current !== 'recording') return;
      s.elapsedBefore = elapsedNow(s);
      setElapsed(s.elapsedBefore);
      if (s.recorder?.state === 'recording') {
        s.recorder.pause();
        // Make sure everything said so far is on disk while paused.
        s.recorder.requestData();
      }
      void s.speech?.stop();
      s.speech = null;
      s.whisper?.pause();
      setInterim('');
      void s.wakeLock?.release().catch(() => undefined);
      s.wakeLock = null;
      setNotice(why ?? null);
      setPhase('paused');
    },
    [setPhase],
  );

  const resume = useCallback(() => {
    const s = session.current;
    if (!s || phaseRef.current !== 'paused') return;
    if (s.stream.getAudioTracks().every((t) => t.readyState === 'ended')) return void stop('mic-lost');
    s.startedAt = Date.now();
    if (s.recorder?.state === 'paused') s.recorder.resume();
    s.whisper?.resume();
    if (s.speechLang) startSpeech(s);
    void requestWakeLock().then((lock) => (s.wakeLock = lock));
    setNotice(null);
    setPhase('recording');
  }, [setPhase, startSpeech, stop]);

  const start = useCallback(
    async ({ capability, keepAudio, locale }: StartOptions) => {
      if (phaseRef.current !== 'idle') return;
      const gen = ++generation.current;
      setError(null);
      setNotice(null);
      setTakeText('');
      setInterim('');
      setElapsed(0);
      setWaiting(0);
      setDownload(null);
      setPhase('preparing');
      const stale = () => gen !== generation.current;
      const fail = (code: DictationErrorCode) => {
        if (stale()) return;
        setError(code);
        setPhase('idle');
      };

      // The language-pack install needs the tap's user activation, so it is the very first call.
      let speechLang: string | null = null;
      if (capability.engine === 'speech' && capability.speechLang) {
        speechLang = capability.speechLang;
        if (capability.speechInstall) {
          setDownload('unknown');
          const installed = await installLocalSpeech(speechLang);
          if (stale()) return;
          if (!installed) return fail('install-failed');
          setDownload(null);
        }
      }

      let whisper: WhisperStream | null = null;
      let s: Session | null = null;
      if (capability.engine === 'whisper' && capability.whisperModel) {
        whisper = new WhisperStream(
          capability.whisperModel,
          locale,
          (text) => s && appendSegment(s, text),
          (p) => {
            if (s && p.incomplete) s.untranscribed = true;
            setWaiting(p.waiting);
          },
        );
        if (capability.whisperDownloadMB) setDownload(0);
        try {
          await whisper.load((fraction) => !stale() && setDownload(fraction));
        } catch {
          whisper.abort();
          return fail('model-load-failed');
        }
        if (stale()) return whisper.abort();
        setDownload(null);
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (err) {
        whisper?.abort();
        return fail(micError(err));
      }
      if (stale()) {
        whisper?.abort();
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      const mimeType = keepAudio ? recordingMimeType() : null;
      s = {
        gen,
        stream,
        recorder: null,
        recording: null,
        chunkCount: 0,
        saves: Promise.resolve(),
        speech: null,
        speechLang,
        whisper,
        text: '',
        untranscribed: capability.engine === 'none',
        startedAt: Date.now(),
        elapsedBefore: 0,
        wakeLock: null,
        ending: false,
      };
      const current = s;

      if (mimeType) {
        const { app: a, target: t } = latest.current;
        const draft = a.draft;
        const n =
          (draft?.evidence.filter((e) => e.recording?.questionId === t.questionId && e.recording.field === t.field).length ??
            0) + 1;
        const recording: OpenRecording = {
          id: crypto.randomUUID(),
          name: `${locale === 'es' ? 'Grabación' : 'Recording'} ${t.label} (${n}).${mimeType.includes('mp4') ? 'm4a' : 'webm'}`,
          mimeType: mimeType.split(';')[0]!,
          startedAt: new Date().toISOString(),
          chunks: 0,
          questionId: t.questionId,
          ...(t.field ? { field: t.field } : {}),
          durationMs: 0,
          transcription: capability.engine === 'none' ? 'pending' : 'on_device',
        };
        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
        } catch {
          recorder = new MediaRecorder(stream);
        }
        recorder.ondataavailable = (event) => saveChunk(current, event.data);
        current.recorder = recorder;
        current.recording = recording;
        activeRecordings.add(recording.id);
        a.updateDraft((d) => ({ ...d, recordings: [...(d.recordings ?? []), recording] }));
      }
      setKeepingAudio(current.recorder !== null);

      try {
        if (whisper) await whisper.attach(stream);
      } catch {
        whisper?.abort();
        current.whisper = null;
        current.untranscribed = true;
        if (!current.recorder) {
          releaseStream(current);
          return fail('engine-failed');
        }
        setNotice('transcription-stopped');
      }
      if (stale()) return;

      // Mic revoked or taken by another app: keep what was said so far.
      for (const track of stream.getAudioTracks()) track.onended = () => void stopRef.current('mic-lost');
      session.current = current;
      current.recorder?.start(TIMESLICE_MS);
      if (speechLang) startSpeech(current);
      current.startedAt = Date.now();
      void requestWakeLock().then((lock) => (current.wakeLock = lock));
      latest.current.handlers.onTakeStart(current.untranscribed);
      setPhase('recording');
    },
    [appendSegment, setPhase, startSpeech],
  );

  const cancel = useCallback(() => {
    if (phaseRef.current !== 'preparing') return;
    generation.current++;
    if (download === 'unknown') giveUpLocalSpeech();
    setDownload(null);
    setPhase('idle');
  }, [download, setPhase]);

  const discard = useCallback(async () => {
    const s = session.current;
    if (!s) return;
    generation.current++;
    session.current = null;
    s.ending = true;
    s.speech?.abort();
    s.whisper?.abort();
    if (s.recorder && s.recorder.state !== 'inactive') {
      s.recorder.ondataavailable = null;
      s.recorder.stop();
    }
    releaseStream(s);
    await s.saves;
    const { app: a, handlers: h } = latest.current;
    if (s.recording) {
      const rec = s.recording;
      await dropChunks({ id: rec.id, chunks: s.chunkCount }, a.removeEvidence);
      a.updateDraft((d) => ({ ...d, recordings: (d.recordings ?? []).filter((r) => r.id !== rec.id) }));
      activeRecordings.delete(rec.id);
    }
    h.onDiscard(s.text);
    setTakeText('');
    setInterim('');
    setElapsed(0);
    setNotice(null);
    setPhase('idle');
  }, [setPhase]);

  // Leaving the app while recording pauses it, so nothing is captured without the person seeing it.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && phaseRef.current === 'recording') pause('auto-paused');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pause]);

  // Leaving the question mid-take: finish it, keeping what was said and transcribed.
  useEffect(
    () => () => {
      if (phaseRef.current === 'preparing') generation.current++;
      void stopRef.current();
    },
    [],
  );

  return { phase, elapsedMs, interim, takeText, download, waiting, notice, error, keepingAudio, start, cancel, pause, resume, stop, discard };
}

/** Minutes of recording that fit in `freeMB`. */
export function minutesThatFit(freeMB: number): number {
  return Math.floor(freeMB / RECORDING_MB_PER_MINUTE);
}
