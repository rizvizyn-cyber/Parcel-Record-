import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import './index.css';

const isSwProtocolSupported =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'https:' ||
    (window.location.protocol === 'http:' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')));

if ('serviceWorker' in navigator && isSwProtocolSupported) {
  registerSW({
    immediate: true,
    onRegisterError() {
      // Ignore service worker registration errors inside restricted WebViews
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
