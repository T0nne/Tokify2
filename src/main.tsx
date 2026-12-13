import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { StoreProvider } from './store/store';
import { PlayerProvider } from './store/player';

// PWA: registra o service worker (só instalação; sem cache). Falha em silêncio se o navegador não suportar.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    try { navigator.serviceWorker.register('./sw.js').catch(() => { /* ignora */ }); } catch { /* ignora */ }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <PlayerProvider>
        <App />
      </PlayerProvider>
    </StoreProvider>
  </StrictMode>,
);
