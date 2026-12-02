import {createRoot} from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import './index.css';
import { installDesignViewport } from './ui/designViewport';

const appRoot = import.meta.env.BASE_URL;
if (location.pathname === `${appRoot}index.html` || location.pathname === `${appRoot}launch.html`) {
  history.replaceState(history.state, '', appRoot + location.search + location.hash);
}

installDesignViewport();

createRoot(document.getElementById('root')!).render(
  <BrowserRouter basename={appRoot}>
    <App />
  </BrowserRouter>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const worker = `${appRoot}sw.js`;
  void navigator.serviceWorker.register(worker, { updateViaCache: 'none' })
    .catch(error => console.warn('PWA installation unavailable', error));
}
