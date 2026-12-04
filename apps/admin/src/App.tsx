import { CaseView, NoCase } from './case/CaseView';
import { DraftView } from './draft/DraftView';
import { AskView } from './library/AskView';
import { BrainProvider } from './library/brainContext';
import { LibraryView } from './library/LibraryView';
import { Queue } from './queue/Queue';
import { useRoute } from './route';
import { AccessScreen, Shell } from './shell';
import { useAdmin } from './store';
import { TeamView } from './unlock/TeamView';
import { UnlockScreen } from './unlock/UnlockScreen';

export function App() {
  const { session } = useAdmin();
  if (session.state !== 'ready') return <AccessScreen />;
  // The library connection outlives view changes (Library ↔ draft), but is never stored.
  return (
    <BrainProvider>
      <Shell>
        <Views />
      </Shell>
    </BrainProvider>
  );
}

function Views() {
  const { keys, cases } = useAdmin();
  const [route, navigate] = useRoute();

  // Public documents only: needs the team session, not a key or a case.
  if (route.view === 'library') return <LibraryView intent={route} />;
  if (!keys.testimony) return <UnlockScreen recovery={route.view === 'recovery'} />;
  // Ask reads the open cases as well as the library, so it opens only with the keys.
  if (route.view === 'ask') return <AskView intent={route} />;
  if (route.view === 'team') return <TeamView />;

  const code = route.view === 'queue' || route.view === 'draft' ? route.code : null;
  const selected = code ? cases.find((c) => c.code === code) : undefined;
  if (route.view === 'draft' && selected) {
    return <DraftView item={selected} onBack={() => navigate({ view: 'queue', code: selected.code })} />;
  }

  return (
    <div className="split">
      <Queue selected={code} onSelect={(next) => navigate({ view: 'queue', code: next })} />
      <main className="detail">
        {selected ? (
          <CaseView
            key={selected.code}
            item={selected}
            onSelect={(code) => navigate({ view: 'queue', code })}
            onOpenDraft={() => navigate({ view: 'draft', code: selected.code })}
          />
        ) : (
          <NoCase missing={Boolean(code)} />
        )}
      </main>
    </div>
  );
}
