import { type ApiStatusState, useApiStatus } from './hooks/use-api-status.ts';
import './app.css';

const STATUS_TEXT: Record<ApiStatusState, string> = {
  checking: 'Checking the backend…',
  connected: 'Connected to the backend',
  unreachable: 'Cannot reach the backend',
};

/** The setup page. It proves the PWA and the backend talk; real screens replace it. */
export function App() {
  const status = useApiStatus();

  return (
    <main className="setup-page">
      <h1 className="setup-page__title">HOA Hub</h1>
      <p className="setup-page__text">The app is set up. Its screens are not built yet.</p>
      <output className="setup-page__status" data-status={status}>
        {STATUS_TEXT[status]}
      </output>
    </main>
  );
}
