// The browser's speech recognition, used ONLY in on-device mode (`processLocally = true`, Web Speech API).
// Without that guarantee the browser may stream audio to its vendor's cloud, so this module refuses to start
// unless the browser exposes `processLocally` and `available()`, and the session reads `processLocally` back
// as true. Chrome ships on-device language packs; Safari and Firefox do not expose this, so they never use it.

type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface RecognitionOptions {
  langs: string[];
  processLocally: boolean;
}

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: RecognitionAlternative;
}
interface RecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: { readonly length: number; [index: number]: RecognitionResult };
}
interface RecognitionErrorEvent extends Event {
  readonly error: string;
}

interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally: boolean;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

interface RecognitionConstructor {
  new (): Recognition;
  available(options: RecognitionOptions): Promise<Availability>;
  install(options: RecognitionOptions): Promise<boolean>;
}

function recognitionClass(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!ctor || typeof ctor.available !== 'function' || typeof ctor.install !== 'function') return null;
  if (!('processLocally' in ctor.prototype)) return null;
  return ctor;
}

/** Set when installing the language pack failed or timed out in this page load: use another engine. */
let unusable = false;
const INSTALL_TIMEOUT_MS = 120_000;

const LANGS: Record<'es' | 'en', string[]> = { es: ['es-419', 'es-US', 'es-ES'], en: ['en-US', 'en-GB'] };

/**
 * The first language tag the browser can recognize on the device, with its availability. Browsers mask an
 * installed pack as "downloadable" until this site calls `install()` (spec privacy rule), so "downloadable" is
 * common even when nothing will be downloaded.
 */
export async function localSpeechLanguage(
  locale: 'es' | 'en',
): Promise<{ lang: string; status: Exclude<Availability, 'unavailable'> } | null> {
  const ctor = recognitionClass();
  if (!ctor || unusable) return null;
  for (const lang of LANGS[locale]) {
    try {
      const status = await ctor.available({ langs: [lang], processLocally: true });
      if (status !== 'unavailable') return { lang, status };
    } catch {
      // Policy or implementation refused: try the next tag.
    }
  }
  return null;
}

/**
 * Install the on-device language pack. Must run inside the tap that starts dictation (needs user activation).
 * A failure or a download that never finishes marks the engine unusable for this page load, so the next try
 * falls back to Whisper or to recording only.
 */
export async function installLocalSpeech(lang: string): Promise<boolean> {
  const ctor = recognitionClass();
  if (!ctor) return false;
  const timeout = Promise.withResolvers<boolean>();
  const timer = window.setTimeout(() => timeout.resolve(false), INSTALL_TIMEOUT_MS);
  const ok = await Promise.race([ctor.install({ langs: [lang], processLocally: true }).catch(() => false), timeout.promise]);
  window.clearTimeout(timer);
  if (!ok) unusable = true;
  return ok;
}

/** The person cancelled a pack download that was taking too long: try another engine next time. */
export function giveUpLocalSpeech(): void {
  unusable = true;
}

export type SpeechFailure = 'not-local' | 'mic' | 'engine';

/**
 * One continuous on-device recognition session. Chrome ends sessions after silence or a time limit, so it
 * restarts itself until `stop()`. Final phrases go to `onFinal`; the phrase still being heard to `onInterim`.
 */
export class LocalSpeech {
  private recognition: Recognition | null = null;
  private running = false;
  private interim = '';
  private ended: (() => void) | null = null;
  private restartTimer: number | undefined;

  constructor(
    private readonly lang: string,
    private readonly track: MediaStreamTrack | null,
    private readonly onFinal: (text: string) => void,
    private readonly onInterim: (text: string) => void,
    private readonly onFailure: (failure: SpeechFailure) => void,
  ) {}

  start(): void {
    const ctor = recognitionClass();
    if (!ctor) return this.onFailure('not-local');
    const recognition = new ctor();
    recognition.lang = this.lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.processLocally = true;
    // Never run a session that might go to a server.
    if (recognition.processLocally !== true) return this.onFailure('not-local');

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!;
        const text = result[0]?.transcript.trim() ?? '';
        if (!text) continue;
        if (result.isFinal) this.onFinal(text);
        else interim = interim ? `${interim} ${text}` : text;
      }
      this.interim = interim;
      this.onInterim(interim);
    };
    recognition.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      this.running = false;
      this.onFailure(event.error === 'audio-capture' || event.error === 'not-allowed' ? 'mic' : 'engine');
    };
    recognition.onend = () => {
      if (this.running) {
        // Session timed out on its own: carry on.
        this.restartTimer = window.setTimeout(() => this.begin(), 150);
        return;
      }
      this.flushInterim();
      this.ended?.();
    };
    this.recognition = recognition;
    this.running = true;
    this.begin();
  }

  private begin(): void {
    const recognition = this.recognition;
    if (!recognition || !this.running) return;
    try {
      // Feeding our own microphone track lets the recording and the recognizer share one capture.
      if (this.track && this.track.readyState === 'live') recognition.start(this.track);
      else recognition.start();
    } catch {
      try {
        recognition.start();
      } catch {
        this.running = false;
        this.onFailure('engine');
      }
    }
  }

  private flushInterim(): void {
    if (this.interim) this.onFinal(this.interim);
    this.interim = '';
    this.onInterim('');
  }

  /** Stop and wait (briefly) for the last phrase. */
  async stop(): Promise<void> {
    window.clearTimeout(this.restartTimer);
    const recognition = this.recognition;
    if (!recognition) return;
    this.running = false;
    const { promise, resolve } = Promise.withResolvers<void>();
    const timer = window.setTimeout(() => {
      this.flushInterim();
      resolve();
    }, 2000);
    this.ended = () => {
      window.clearTimeout(timer);
      resolve();
    };
    try {
      recognition.stop();
    } catch {
      window.clearTimeout(timer);
      this.flushInterim();
      resolve();
    }
    await promise;
    this.recognition = null;
    this.ended = null;
  }

  abort(): void {
    window.clearTimeout(this.restartTimer);
    this.running = false;
    this.interim = '';
    this.recognition?.abort();
    this.recognition = null;
  }
}
