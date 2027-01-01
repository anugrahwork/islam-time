// src/main.jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/fonts.css';
import './styles/index.css';

// The CSP requires Trusted Types for script URLs, so registering the
// service worker needs one. This policy (the only one the CSP allows) turns
// exactly one URL, this build's sw.js, into a TrustedScriptURL and refuses
// anything else.
function serviceWorkerUrl() {
  const url = `${import.meta.env.BASE_URL}sw.js`;
  if (!window.trustedTypes?.createPolicy) return url;
  const policy = window.trustedTypes.createPolicy('islam-time-sw', {
    createScriptURL: (input) => {
      if (input !== url) throw new TypeError('Not the Islam Time service worker');
      return input;
    },
  });
  return policy.createScriptURL(url);
}

// Register the service worker in production so the app can be installed
// (Add to Home Screen) and opens offline. It caches only the app's own
// files and collects nothing; the app works fine without it.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register(serviceWorkerUrl()).catch(() => {
        // Offline support is a bonus; the app works fine without it.
      });
    } catch {
      // Same: no offline support, nothing else changes.
    }
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
