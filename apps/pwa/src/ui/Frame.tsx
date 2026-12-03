import type { ReactNode } from 'react';
import { useStrings } from '../store';
import { Icon } from '@legalpuente/ui/Icon';

const S = {
  es: { back: 'Atrás', next: 'Continuar' },
  en: { back: 'Back', next: 'Continue' },
};

/** Screen heading on the navy shell. */
export function ScreenHead({ title, lede, small }: { title: ReactNode; lede?: ReactNode; small?: boolean }) {
  return (
    <div className="screen-head">
      <h1 className={small ? 'title-sm' : 'title'} tabIndex={-1} data-autofocus>
        {title}
      </h1>
      {lede ? <p className="lede">{lede}</p> : null}
    </div>
  );
}

/** Sticky bottom bar: Atrás (ghost) + primary action. */
export function Actions({
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  busy,
}: {
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  busy?: boolean;
}) {
  const s = useStrings(S);
  return (
    <div className="actions">
      {onBack ? (
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <Icon name="back" />
          {s.back}
        </button>
      ) : null}
      <button
        type="button"
        className="btn btn-primary"
        onClick={onNext}
        disabled={nextDisabled || busy}
        aria-busy={busy || undefined}
      >
        {nextLabel ?? s.next}
        <Icon name="arrow" />
      </button>
    </div>
  );
}
