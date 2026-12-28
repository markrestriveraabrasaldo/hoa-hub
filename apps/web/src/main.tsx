import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// The design tokens have one home, in docs/design. Do not copy them here.
import '../../../docs/design/tokens/paper-pass.css';
import { App } from './app.tsx';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('index.html has no #root element.');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
