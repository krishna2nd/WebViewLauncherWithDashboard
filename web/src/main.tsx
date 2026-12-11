import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initBridge } from './bridge/NativeBridge';
import './styles/tokens.css';
import './styles/app.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element missing');

const params = new URLSearchParams(window.location.search);
const forceMock = params.get('mock') === '1';

initBridge(forceMock)
  .then(() => {
    createRoot(container).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  })
  .catch((error: unknown) => {
    container.innerHTML = `<div style="font:14px system-ui;color:#e8ecf8;padding:24px">Launcher failed to start: ${
      error instanceof Error ? error.message : 'unknown error'
    }</div>`;
  });
