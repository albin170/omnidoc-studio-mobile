import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initDeviceAdaptation } from './services/deviceService';
import {
  applyLayoutVariant,
  applyThemeMode,
  getStoredLayoutVariant,
  getStoredThemeMode,
  hydrateStoredLayoutVariant,
} from './theme/designTokens';
import './index.css';

initDeviceAdaptation();
applyThemeMode(getStoredThemeMode());
applyLayoutVariant(getStoredLayoutVariant());
void hydrateStoredLayoutVariant();

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol === 'https:' &&
  window.location.hostname !== 'localhost'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(new CustomEvent('omnidoc:sw-update-ready'));
            }
          });
        });

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => {});
          }
        });
      })
      .catch(() => {
        // ignore service worker registration errors
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
