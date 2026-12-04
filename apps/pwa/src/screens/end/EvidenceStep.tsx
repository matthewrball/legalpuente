import { MAX_EVIDENCE_ITEMS } from '@legalpuente/schema';
import { useId, useRef, useState, type ChangeEvent } from 'react';
import { MAX_EVIDENCE_BYTES } from '../../config';
import { prepareEvidence, type DraftEvidence, type EvidenceKind } from '../../evidence';
import { useApp, useStrings } from '../../store';
import { evidenceAllowed } from '../../submit';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon, type IconName } from '@legalpuente/ui/Icon';
import { formatBytes } from './common';
import './end.css';

/** Files and voice recordings together. */
const MAX_ITEMS = MAX_EVIDENCE_ITEMS;

const ACCEPT =
  'image/*,video/*,audio/*,application/pdf,.pdf,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.ods,.ppt,.pptx,.odp';

const KIND_ICON: Record<EvidenceKind, IconName> = {
  image: 'image',
  video: 'video',
  audio: 'mic',
  document: 'file',
  other: 'paperclip',
};

const S = {
  es: {
    title: 'Fotos, videos, audios o documentos',
    lede: 'Si tiene pruebas, puede añadirlas aquí. Es opcional.',
    add: 'Añadir archivos',
    addHelp: 'Puede elegir varios a la vez, o tomar una foto o video ahora.',
    strip: 'Quitar ubicación y datos del teléfono de las fotos (recomendado)',
    stripHelp: 'Las fotos pueden guardar dónde y con qué teléfono se tomaron.',
    stored: 'Los archivos se guardan cifrados en este teléfono hasta que usted envíe su relato.',
    declinedTitle: 'Usted no autorizó que recibamos pruebas.',
    declinedBody: 'Por eso no recibiremos archivos. Si cambia de opinión, puede cambiar su respuesta en el consentimiento.',
    declinedAction: 'Revisar mi consentimiento',
    unsent: 'Estos archivos no se enviarán. Quítelos o cambie su consentimiento para continuar.',
    removeAll: 'Quitar todos los archivos',
    listLabel: 'Archivos añadidos',
    empty: 'Aún no ha añadido archivos.',
    kinds: { image: 'Foto', video: 'Video', audio: 'Audio', document: 'Documento', other: 'Archivo' } as Record<
      EvidenceKind,
      string
    >,
    fingerprint: 'Huella SHA-256',
    fingerprintHelp: 'Sirve para demostrar que el archivo no cambió.',
    stripped: 'Sin ubicación ni datos del teléfono',
    warning: 'Puede contener ubicación o autor. Revíselo antes de enviar.',
    recording: (ref: string) => `Grabación de voz de la respuesta ${ref}`,
    recordingStatus: 'Grabada en la aplicación, sin ubicación. Su voz puede identificarle.',
    pendingTranscript: 'Transcripción pendiente',
    describe: 'Qué muestra (opcional)',
    describePlaceholder: 'Por ejemplo: dónde y cuándo se tomó',
    remove: (name: string) => `Quitar ${name}`,
    queued: 'En espera',
    working: 'Preparando…',
    dismiss: 'Entendido',
    tooBig: (name: string, size: string, max: string) => `«${name}» pesa ${size}. El máximo por archivo es ${max}.`,
    tooMany: (n: number) => `Puede añadir hasta ${MAX_ITEMS} archivos. No se añadieron ${n}.`,
    failed: (name: string) => `No pudimos añadir «${name}». Inténtelo de nuevo.`,
    added: (name: string) => `Se añadió «${name}».`,
    preparing: (n: number) => (n === 1 ? 'Preparando 1 archivo…' : `Preparando ${n} archivos…`),
    full: `Ya añadió el máximo de ${MAX_ITEMS} archivos.`,
  },
  en: {
    title: 'Photos, videos, audio or documents',
    lede: 'If you have evidence, you can add it here. This is optional.',
    add: 'Add files',
    addHelp: 'You can choose several at once, or take a photo or video now.',
    strip: 'Remove location and phone details from photos (recommended)',
    stripHelp: 'Photos can record where they were taken and with which phone.',
    stored: 'Files are kept encrypted on this phone until you send your account.',
    declinedTitle: 'You did not authorize us to receive evidence.',
    declinedBody: 'So we will not receive files. If you change your mind, you can change your answer in the consent step.',
    declinedAction: 'Review my consent',
    unsent: 'These files will not be sent. Remove them or change your consent to continue.',
    removeAll: 'Remove all files',
    listLabel: 'Added files',
    empty: 'You have not added any files yet.',
    kinds: { image: 'Photo', video: 'Video', audio: 'Audio', document: 'Document', other: 'File' } as Record<
      EvidenceKind,
      string
    >,
    fingerprint: 'SHA-256 fingerprint',
    fingerprintHelp: 'Proves the file has not changed.',
    stripped: 'No location or phone details',
    warning: 'May contain location or author. Check it before sending.',
    recording: (ref: string) => `Voice recording for answer ${ref}`,
    recordingStatus: 'Recorded in the app, with no location. Your voice can identify you.',
    pendingTranscript: 'Transcription pending',
    describe: 'What it shows (optional)',
    describePlaceholder: 'For example: where and when it was taken',
    remove: (name: string) => `Remove ${name}`,
    queued: 'Waiting',
    working: 'Preparing…',
    dismiss: 'OK',
    tooBig: (name: string, size: string, max: string) => `“${name}” is ${size}. The limit per file is ${max}.`,
    tooMany: (n: number) => `You can add up to ${MAX_ITEMS} files. ${n} were not added.`,
    failed: (name: string) => `We could not add “${name}”. Please try again.`,
    added: (name: string) => `Added “${name}”.`,
    preparing: (n: number) => (n === 1 ? 'Preparing 1 file…' : `Preparing ${n} files…`),
    full: `You have added the maximum of ${MAX_ITEMS} files.`,
  },
};

type Pending = { key: string; name: string; state: 'queued' | 'working' } | { key: string; state: 'error'; message: string };

export function EvidenceStep() {
  const { draft, updateDraft, putEvidence, removeEvidence, goTo, next, back, locale } = useApp();
  const s = useStrings(S);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [strip, setStrip] = useState(true);
  const [pending, setPending] = useState<Pending[]>([]);
  const [announce, setAnnounce] = useState('');
  if (!draft) return null;

  // Only an explicit "Sí" allows evidence; "No" or no answer both block it.
  const declined = !evidenceAllowed(draft);
  const blocked = declined && draft.evidence.length > 0;
  const inProgress = pending.filter((p) => p.state !== 'error').length;
  const errors = pending.filter((p) => p.state === 'error');
  const full = draft.evidence.length + inProgress >= MAX_ITEMS;

  const patch = (key: string, change: Pending | null) =>
    setPending((list) => (change ? list.map((p) => (p.key === key ? change : p)) : list.filter((p) => p.key !== key)));

  async function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!draft || files.length === 0) return;

    const room = Math.max(0, MAX_ITEMS - draft.evidence.length - inProgress);
    const accepted = files.slice(0, room);
    const queue = accepted.map((file) => ({ file, key: crypto.randomUUID() }));
    const rejected: Pending[] = [];
    if (files.length > room) rejected.push({ key: crypto.randomUUID(), state: 'error', message: s.tooMany(files.length - room) });
    setPending((list) => [
      ...list,
      ...rejected,
      ...queue.map(({ file, key }): Pending => ({ key, name: file.name, state: 'queued' })),
    ]);
    setAnnounce(s.preparing(queue.length));

    // One at a time: large videos would otherwise hold several copies in memory at once.
    for (const { file, key } of queue) {
      const max = formatBytes(MAX_EVIDENCE_BYTES, locale);
      if (file.size > MAX_EVIDENCE_BYTES) {
        patch(key, { key, state: 'error', message: s.tooBig(file.name, formatBytes(file.size, locale), max) });
        continue;
      }
      patch(key, { key, name: file.name, state: 'working' });
      try {
        const { meta, bytes } = await prepareEvidence(file, strip);
        if (meta.size > MAX_EVIDENCE_BYTES) {
          patch(key, { key, state: 'error', message: s.tooBig(file.name, formatBytes(meta.size, locale), max) });
          continue;
        }
        const evidenceId = crypto.randomUUID();
        await putEvidence(evidenceId, bytes);
        updateDraft((d) => ({ ...d, evidence: [...d.evidence, { ...meta, id: evidenceId }] }));
        patch(key, null);
        setAnnounce(s.added(file.name));
      } catch {
        patch(key, { key, state: 'error', message: s.failed(file.name) });
      }
    }
  }

  async function remove(item: DraftEvidence) {
    await removeEvidence(item.id);
    updateDraft((d) => ({ ...d, evidence: d.evidence.filter((e) => e.id !== item.id) }));
  }

  async function removeAll() {
    if (!draft) return;
    for (const item of draft.evidence) await removeEvidence(item.id);
    updateDraft((d) => ({ ...d, evidence: [] }));
    setAnnounce(s.empty);
  }

  function describe(itemId: string, text: string) {
    updateDraft((d) => ({
      ...d,
      evidence: d.evidence.map((e) => (e.id === itemId ? { ...e, description: text || undefined } : e)),
    }));
  }

  return (
    <div className="screen end">
      <ScreenHead title={s.title} lede={s.lede} small />
      <div className="coupons">
        <section className="coupon">
          <div className="coupon-body">
            {declined ? (
              <div className="end-declined" role="note">
                <p className="end-opt-title">{s.declinedTitle}</p>
                <p className="help">{s.declinedBody}</p>
                <button type="button" className="btn btn-line" onClick={() => goTo('consent')}>
                  <Icon name="pencil" small />
                  {s.declinedAction}
                </button>
                {blocked ? (
                  <>
                    <p className="form-error">{s.unsent}</p>
                    <button type="button" className="btn btn-quiet" onClick={() => void removeAll()}>
                      <Icon name="trash" small />
                      {s.removeAll}
                    </button>
                  </>
                ) : null}
              </div>
            ) : (
              <>
                <input
                  ref={input}
                  id={`${id}-files`}
                  type="file"
                  multiple
                  accept={ACCEPT}
                  hidden
                  onChange={addFiles}
                />
                <button
                  type="button"
                  className="btn btn-line btn-block"
                  disabled={full}
                  aria-describedby={`${id}-add-help`}
                  onClick={() => input.current?.click()}
                >
                  <Icon name="plus" small />
                  {s.add}
                </button>
                <p id={`${id}-add-help`} className="help end-help-below">
                  {full ? s.full : s.addHelp}
                </p>
                <label className="option end-toggle" data-checked={strip}>
                  <input type="checkbox" checked={strip} onChange={(e) => setStrip(e.target.checked)} />
                  <span className="end-opt">
                    <span className="end-opt-title">{s.strip}</span>
                    <span className="help">{s.stripHelp}</span>
                  </span>
                </label>
              </>
            )}
            <div className="perf" aria-hidden="true" />
            <p className="end-assure">
              <Icon name="lock" small />
              <span>{s.stored}</span>
            </p>
          </div>
        </section>

        <p className="sr-only" role="status">
          {announce}
        </p>

        <div role="alert">
          {errors.length > 0 ? (
            <ul className="end-alerts">
              {errors.map((e) =>
                e.state === 'error' ? (
                  <li key={e.key} className="end-alert">
                    <Icon name="alert" small />
                    <span>{e.message}</span>
                    <button type="button" className="btn btn-quiet end-alert-dismiss" onClick={() => patch(e.key, null)}>
                      {s.dismiss}
                    </button>
                  </li>
                ) : null,
              )}
            </ul>
          ) : null}
        </div>

        <h2 className="sr-only">{s.listLabel}</h2>
        {draft.evidence.length === 0 && inProgress === 0 ? <p className="note end-empty">{s.empty}</p> : null}
        <ul className="end-stubs" aria-busy={inProgress > 0 || undefined}>
          {draft.evidence.map((item) => (
            <EvidenceStub key={item.id} item={item} onRemove={() => remove(item)} onDescribe={(t) => describe(item.id, t)} />
          ))}
          {pending.map((p) =>
            p.state === 'error' ? null : (
              <li key={p.key} className="end-stub end-stub-pending">
                <div className="end-stub-head">
                  <span className="end-spinner" aria-hidden="true" />
                  <span className="end-stub-name">{p.name}</span>
                </div>
                <span className="caps ink-2">{p.state === 'working' ? s.working : s.queued}</span>
              </li>
            ),
          )}
        </ul>
      </div>
      <Actions onBack={back} onNext={next} busy={inProgress > 0} nextDisabled={blocked} />
    </div>
  );
}

function EvidenceStub({
  item,
  onRemove,
  onDescribe,
}: {
  item: DraftEvidence;
  onRemove: () => void;
  onDescribe: (text: string) => void;
}) {
  const { locale } = useApp();
  const s = useStrings(S);
  const id = useId();
  return (
    <li className="end-stub">
      <div className="end-stub-head">
        <Icon name={KIND_ICON[item.kind]} small />
        <span className="end-stub-name">{item.name}</span>
        <button type="button" className="btn btn-quiet end-icon-btn" onClick={onRemove}>
          <Icon name="trash" small label={s.remove(item.name)} />
        </button>
      </div>
      <p className="end-stub-meta">
        <span>{item.recording ? s.recording(item.recording.questionId.slice(item.recording.questionId.indexOf('.') + 1)) : s.kinds[item.kind]}</span>
        <span className="num">{formatBytes(item.size, locale)}</span>
        {item.recording?.transcription === 'pending' ? <span className="chip">{s.pendingTranscript}</span> : null}
      </p>
      <p className="caps carbon num end-hash" title={s.fingerprintHelp}>
        {s.fingerprint}: {item.sha256.slice(0, 4)}…
      </p>
      <p className="end-stub-status">
        <Icon name={item.recording || item.metadataStripped ? 'check' : 'alert'} small />
        <span>{item.recording ? s.recordingStatus : item.metadataStripped ? s.stripped : s.warning}</span>
      </p>
      <label className="label end-stub-label" htmlFor={id}>
        {s.describe}
      </label>
      <input
        id={id}
        className="field"
        type="text"
        autoComplete="off"
        placeholder={s.describePlaceholder}
        value={item.description ?? ''}
        onChange={(e) => onDescribe(e.target.value)}
      />
    </li>
  );
}
