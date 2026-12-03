import { FinishScreen } from './screens/end/FinishScreen';
import { ReceiptScreen } from './screens/end/ReceiptScreen';
import { StatusScreen } from './screens/end/StatusScreen';
import { Flow } from './screens/flow/Flow';
import { Home } from './screens/Home';
import { Unlock } from './screens/Unlock';
import { AppProvider, useApp } from './store';
import { TopBar } from './ui/TopBar';

function Screens() {
  const { screen } = useApp();
  switch (screen.name) {
    case 'home':
      return <Home />;
    case 'unlock':
      return <Unlock />;
    case 'flow':
      return <Flow />;
    case 'finish':
      return <FinishScreen />;
    case 'receipt':
      return <ReceiptScreen />;
    case 'status':
      return <StatusScreen />;
  }
}

export function App() {
  return (
    <AppProvider>
      <div className="app">
        <TopBar />
        <Screens />
      </div>
    </AppProvider>
  );
}
