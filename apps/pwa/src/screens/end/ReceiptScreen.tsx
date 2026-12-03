import { api } from '../../api';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { CopyButton, DemoNote, formatDate } from './common';
import './end.css';

const S = {
  es: {
    title: 'Recibimos su relato.',
    label: 'Comprobante',
    code: 'Código de caso',
    phrase: 'Frase secreta',
    copyCode: 'código de caso',
    copyPhrase: 'frase secreta',
    status: 'Recibido — en espera de revisión',
    keep: 'Guárdelos en un lugar seguro.',
    why: 'Los necesitará para ver el estado de su caso. Este teléfono ya no guarda su relato ni sus datos.',
    done: 'Terminar',
    demoTitle: 'Simulación terminada.',
    demoStatus: 'Simulación: nadie ha recibido este relato ni responderá.',
  },
  en: {
    title: 'We received your account.',
    label: 'Receipt',
    code: 'Case code',
    phrase: 'Secret phrase',
    copyCode: 'case code',
    copyPhrase: 'secret phrase',
    status: 'Received — waiting for review',
    keep: 'Keep them somewhere safe.',
    why: 'You will need them to check on your case. This phone no longer stores your account or your details.',
    done: 'Finish',
    demoTitle: 'Simulation finished.',
    demoStatus: 'Simulation: no one has received this account or will reply.',
  },
};

export function ReceiptScreen() {
  const { screen, show, locale } = useApp();
  const s = useStrings(S);
  if (screen.name !== 'receipt') return null;
  const { receipt, phrase } = screen;
  const demo = api.mode === 'demo';

  return (
    <div className="screen end">
      <ScreenHead title={demo ? s.demoTitle : s.title} />
      <section className="coupon end-receipt" aria-label={s.label}>
        <div className="end-receipt-row">
          <p className="caps ink-2 end-receipt-cap">
            <span>{s.code}</span>
            <time className="num" dateTime={receipt.receivedAt}>
              {formatDate(receipt.receivedAt, locale)}
            </time>
          </p>
          <div className="end-receipt-val">
            <span className="end-code carbon num">{receipt.caseCode}</span>
            <CopyButton text={receipt.caseCode} what={s.copyCode} />
          </div>
        </div>
        <div className="perf" aria-hidden="true" />
        <div className="end-receipt-row">
          <p className="caps ink-2">{s.phrase}</p>
          <div className="end-receipt-val">
            <span className="end-phrase carbon" lang={locale}>
              {phrase.join(' · ')}
            </span>
            <CopyButton text={phrase.join(' ')} what={s.copyPhrase} />
          </div>
        </div>
        <div className="perf" aria-hidden="true" />
        <p className="end-status">
          <span className="end-dot" aria-hidden="true" />
          {demo ? s.demoStatus : s.status}
        </p>
      </section>
      <p className="end-instr">
        <strong>{s.keep}</strong> {s.why}
      </p>
      <div className="end-receipt-demo">
        <DemoNote />
      </div>
      <Actions onNext={() => show({ name: 'home' })} nextLabel={s.done} />
    </div>
  );
}
