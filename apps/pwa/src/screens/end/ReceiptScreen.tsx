import { useState, type MouseEvent } from 'react';
import { api } from '../../api';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { CopyButton, DemoNote, formatDate } from './common';
import './end.css';

const S = {
  es: {
    title: 'Recibimos su relato.',
    label: 'Comprobante',
    number: 'Número de confirmación',
    copyWhat: 'número de confirmación',
    saveImage: 'Guardar imagen',
    print: 'Imprimir o PDF',
    imageFile: 'numero-de-confirmacion.png',
    imageFailed: 'No se pudo crear la imagen. Anote el número a mano.',
    only: 'Es la única forma de añadir información a su caso más adelante. No podemos recuperarlo ni enviárselo.',
    paper: 'Lo más seguro es anotarlo en papel y guardarlo donde nadie más lo vea.',
    device: 'Una imagen o un PDF quedan guardados en este teléfono. Bórrelos si alguien podría revisarlo.',
    share: 'Nadie del equipo le pedirá este número. No se lo dé a nadie.',
    reference: 'Referencia del caso',
    referenceHelp: 'Si escribe al equipo, dé esta referencia. No sirve para añadir información ni para ver su caso.',
    status: 'Recibido',
    saved: 'Ya guardé mi número de confirmación',
    done: 'Terminar',
    addTitle: 'Añadimos su información a su caso.',
    addSame: 'Su número de confirmación sigue siendo el mismo. Úselo otra vez si quiere añadir algo más.',
    addUnchanged: 'Lo que envió antes no cambió.',
    demoTitle: 'Simulación terminada.',
    demoStatus: 'Simulación: nadie ha recibido este relato ni responderá.',
  },
  en: {
    title: 'We received your account.',
    label: 'Receipt',
    number: 'Confirmation number',
    copyWhat: 'confirmation number',
    saveImage: 'Save image',
    print: 'Print or PDF',
    imageFile: 'confirmation-number.png',
    imageFailed: 'Could not create the image. Please write the number down by hand.',
    only: 'It is the only way to add information to your case later. We cannot recover it or send it to you.',
    paper: 'The safest is to write it on paper and keep it where no one else can see it.',
    device: 'An image or a PDF stays saved on this phone. Delete it if someone might inspect the phone.',
    share: 'No one from the team will ask you for this number. Do not give it to anyone.',
    reference: 'Case reference',
    referenceHelp: 'If you write to the team, give this reference. It cannot add information or show your case.',
    status: 'Received',
    saved: 'I have saved my confirmation number',
    done: 'Finish',
    addTitle: 'We added your information to your case.',
    addSame: 'Your confirmation number stays the same. Use it again if you want to add something else.',
    addUnchanged: 'What you sent before did not change.',
    demoTitle: 'Simulation finished.',
    demoStatus: 'Simulation: no one has received this account or will reply.',
  },
};

/**
 * Draw the number on a plain card and download it as a PNG. Deliberately neutral: only the label, the number and
 * the date, nothing naming the organization or what was reported, because the image stays in the phone's files.
 */
async function saveImage(label: string, number: string, date: string, fileName: string, fontFamily: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#16233f';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 40px ${fontFamily}`;
  ctx.fillText(label, 80, 130);
  ctx.font = `750 120px ${fontFamily}`;
  const middle = number.length >> 1;
  ctx.fillText(number.slice(0, middle + 1), 80, 300);
  ctx.fillText(number.slice(middle + 1), 80, 440);
  ctx.font = `500 36px ${fontFamily}`;
  ctx.fillText(date, 80, 550);
  const exported = Promise.withResolvers<Blob | null>();
  canvas.toBlob(exported.resolve, 'image/png');
  const blob = await exported.promise;
  if (!blob) throw new Error('canvas export failed');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ReceiptScreen() {
  const { screen, show, locale } = useApp();
  const s = useStrings(S);
  const [saved, setSaved] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  if (screen.name !== 'receipt') return null;
  const { receipt, confirmationNumber, addition } = screen;
  const demo = api.mode === 'demo';
  const date = formatDate(receipt.receivedAt, locale);

  if (addition) {
    return (
      <div className="screen end">
        <ScreenHead title={demo ? s.demoTitle : s.addTitle} />
        <section className="coupon end-receipt" aria-label={s.label}>
          <p className="end-status">
            <span className="end-dot" aria-hidden="true" />
            <span>{demo ? s.demoStatus : s.status}</span>
            <time className="caps ink-2 num end-status-date" dateTime={receipt.receivedAt}>
              {date}
            </time>
          </p>
          <div className="perf" aria-hidden="true" />
          <div className="end-receipt-row">
            <p className="end-assure">
              <Icon name="key" small />
              <span>{s.addSame}</span>
            </p>
            <p className="end-assure">
              <Icon name="shield" small />
              <span>{s.addUnchanged}</span>
            </p>
          </div>
        </section>
        <div className="end-receipt-demo">
          <DemoNote />
        </div>
        <Actions onNext={() => show({ name: 'home' })} nextLabel={s.done} />
      </div>
    );
  }

  async function onSaveImage(event: MouseEvent<HTMLButtonElement>) {
    try {
      const font = getComputedStyle(event.currentTarget).fontFamily || 'sans-serif';
      await saveImage(s.number, confirmationNumber, date, s.imageFile, font);
      setImageFailed(false);
    } catch {
      setImageFailed(true);
    }
  }

  return (
    <div className="screen end">
      <ScreenHead title={demo ? s.demoTitle : s.title} />
      <section className="coupon end-receipt" aria-label={s.label}>
        <div className="end-receipt-row end-print">
          <p className="caps ink-2 end-receipt-cap">
            <span>{s.number}</span>
            <time className="num" dateTime={receipt.receivedAt}>
              {date}
            </time>
          </p>
          <p className="end-code end-number carbon num">{confirmationNumber}</p>
        </div>
        <div className="end-save">
          <CopyButton text={confirmationNumber} what={s.copyWhat} />
          <button type="button" className="btn btn-quiet" onClick={onSaveImage}>
            <Icon name="download" small />
            {s.saveImage}
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => window.print()}>
            <Icon name="print" small />
            {s.print}
          </button>
        </div>
        <div role="alert">{imageFailed ? <p className="help end-help-below">{s.imageFailed}</p> : null}</div>
        <div className="perf" aria-hidden="true" />
        <div className="end-receipt-row">
          <p className="end-assure end-assure-strong">
            <Icon name="key" small />
            <span>{s.only}</span>
          </p>
          <p className="end-assure">
            <Icon name="pencil" small />
            <span>{s.paper}</span>
          </p>
          <p className="end-assure">
            <Icon name="alert" small />
            <span>{s.device}</span>
          </p>
          <p className="end-assure">
            <Icon name="shield" small />
            <span>{s.share}</span>
          </p>
          <label className="option end-confirm" data-checked={saved}>
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            <span className="end-opt-title">{s.saved}</span>
          </label>
        </div>
        <div className="perf" aria-hidden="true" />
        <div className="end-receipt-row end-reference">
          <p className="caps ink-2 end-receipt-cap">
            <span>{s.reference}</span>
            <span className="carbon num">{receipt.caseCode}</span>
          </p>
          <p className="help end-help-below">{s.referenceHelp}</p>
        </div>
        <div className="perf" aria-hidden="true" />
        <p className="end-status">
          <span className="end-dot" aria-hidden="true" />
          {demo ? s.demoStatus : s.status}
        </p>
      </section>
      <div className="end-receipt-demo">
        <DemoNote />
      </div>
      <Actions onNext={() => show({ name: 'home' })} nextLabel={s.done} nextDisabled={!saved} />
    </div>
  );
}
