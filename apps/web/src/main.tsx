import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app/App';
import { createDeps } from './bootstrap';
import './ds';

// @rule R-UX-024
registerSW({ immediate: true });

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
void createDeps().then((deps) =>
  createRoot(root).render(
    <StrictMode>
      <App {...deps} />
    </StrictMode>,
  ),
);
