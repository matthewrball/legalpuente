import { INSTRUMENTS, VIOLATION_CATEGORIES, tr } from '@legalpuente/schema';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp, useStrings } from '../store';
import { ScreenHead } from '../ui/Frame';
import { Icon } from '../ui/Icon';
import { ROUTE_CODE } from '../ui/routes';
import { hasVault } from '../vault';

const S = {
  es: {
    title: '¿Qué le pasó?',
    lede: 'Elija lo que más se parezca. Podrá contar todo después.',
    resume: 'Continuar mi relato guardado',
    resumeHelp: 'Necesitará su clave.',
    start: 'Empezar',
    questions: (n: number) => `${n} preguntas · todas se pueden saltar`,
    status: 'Ver el estado de mi caso',
    note: 'Sus respuestas se guardan cifradas en este teléfono.',
    demo: 'Modo demostración: nada sale de este teléfono.',
  },
  en: {
    title: 'What happened to you?',
    lede: 'Choose the closest match. You can tell us everything afterwards.',
    resume: 'Continue my saved account',
    resumeHelp: 'You will need your PIN.',
    start: 'Start',
    questions: (n: number) => `${n} questions · all can be skipped`,
    status: 'Check the status of my case',
    note: 'Your answers are stored encrypted on this phone.',
    demo: 'Demo mode: nothing leaves this phone.',
  },
};

function respondentQuestionCount(instrumentId: keyof typeof INSTRUMENTS): number {
  let n = 0;
  for (const section of INSTRUMENTS[instrumentId].sections) {
    if ((section.audience ?? 'respondent') !== 'respondent') continue;
    for (const q of section.questions) if ((q.audience ?? 'respondent') === 'respondent') n += 1;
  }
  return n;
}

export function Home() {
  const { locale, startDraft, show } = useApp();
  const s = useStrings(S);
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void hasVault().then(setSaved);
  }, []);

  return (
    <main className="screen">
      <ScreenHead title={s.title} lede={s.lede} />

      {saved ? (
        <div className="coupons resume">
          <button type="button" className="coupon pick" onClick={() => show({ name: 'unlock' })}>
            <span className="pick-code" aria-hidden="true">
              <Icon name="lock" />
            </span>
            <span className="vperf" aria-hidden="true" />
            <span className="pick-label">
              {s.resume}
              <span className="pick-more">{s.resumeHelp}</span>
            </span>
            <Icon name="chevron" />
          </button>
        </div>
      ) : null}

      <ul className="coupons picks" role="list">
        {VIOLATION_CATEGORIES.map((category) => {
          const expanded = open === category.id;
          const panelId = `pick-${category.id}`;
          return (
            <li key={category.id} className="coupon pick-item" data-open={expanded}>
              <button
                type="button"
                className="pick"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setOpen(expanded ? null : category.id)}
              >
                <span className="pick-code caps" aria-hidden="true">
                  {ROUTE_CODE[category.instrument]}
                </span>
                <span className="vperf" aria-hidden="true" />
                <span className="pick-label">{tr(category.label, locale)}</span>
                <Icon name="chevron" />
              </button>
              <div className="pick-panel" id={panelId} hidden={!expanded}>
                <p className="help">{tr(category.examples, locale)}</p>
                <p className="pick-count caps carbon num">{s.questions(respondentQuestionCount(category.instrument))}</p>
                <button type="button" className="btn btn-block pick-start" onClick={() => startDraft(category.id)}>
                  {s.start}
                  <Icon name="arrow" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <footer className="home-foot">
        <button type="button" className="linkrow" onClick={() => show({ name: 'status' })}>
          {s.status}
          <Icon name="chevron" />
        </button>
        <p className="note">
          <Icon name="lock" small />
          {api.mode === 'demo' ? s.demo : s.note}
        </p>
      </footer>
    </main>
  );
}
