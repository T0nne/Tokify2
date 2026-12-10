import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { StoreProvider } from './store/store';
import { PlayerProvider } from './store/player';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <PlayerProvider>
        <App />
      </PlayerProvider>
    </StoreProvider>
  </StrictMode>,
);
