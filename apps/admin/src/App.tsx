import { CaseView } from './case/CaseView';
import { DraftView } from './draft/DraftView';
import { BrainProvider } from './library/brainContext';
import { LibraryView } from './library/LibraryView';
import { Queue } from './queue/Queue';
import { useRoute } from './route';
import { AccessScreen, TopBar } from './shell';
import { useAdmin, useStrings } from './store';
import { TeamView } from './unlock/TeamView';
import { UnlockScreen } from './unlock/UnlockScreen';

const S = {
  es: {
    empty: 'Elija un caso de la lista.',
    missing: 'Este caso no está en la lista. Puede que lo haya abierto con otra llave o que ya no exista.',
  },
  en: {
    empty: 'Choose a case from the list.',
    missing: 'This case is not in the list. It may be sealed to another key or no longer exist.',
  },
};

export function App() {
  const { session } = useAdmin();
  if (session.state !== 'ready') return <AccessScreen />;
  // The library connection outlives view changes (Library ↔ draft), but is never stored.
  return (
    <BrainProvider>
      <Views />
    </BrainProvider>
  );
}

function Views() {
  const { keys, cases } = useAdmin();
  const [route, navigate] = useRoute();
  const s = useStrings(S);

  // Public documents only: needs the team session, not a key or a case.
  if (route.view === 'library') {
    return (
      <div className="admin">
        <TopBar />
        <LibraryView />
      </div>
    );
  }
  if (!keys.testimony) return <UnlockScreen />;

  if (route.view === 'team') {
    return (
      <div className="admin">
        <TopBar />
        <TeamView />
      </div>
    );
  }

  const selected = route.code ? cases.find((c) => c.code === route.code) : undefined;

  if (route.view === 'draft' && selected) {
    return (
      <div className="admin">
        <TopBar />
        <DraftView item={selected} onBack={() => navigate({ view: 'queue', code: selected.code })} />
      </div>
    );
  }

  return (
    <div className="admin">
      <TopBar />
      <div className="split">
        <Queue selected={route.code} onSelect={(code) => navigate({ view: 'queue', code })} />
        <main className="detail" aria-live="polite">
          {selected ? (
            <CaseView
              key={selected.code}
              item={selected}
              onSelect={(code) => navigate({ view: 'queue', code })}
              onOpenDraft={() => navigate({ view: 'draft', code: selected.code })}
            />
          ) : (
            <p className="detail-empty">{route.code ? s.missing : s.empty}</p>
          )}
        </main>
      </div>
    </div>
  );
}
