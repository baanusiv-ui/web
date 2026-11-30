import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Update existing legacy registrations only; never install a worker for new visitors.
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then(async registrations => {
    for (const registration of registrations) {
      if (registration.scope === new URL('/', location.origin).href &&
          [registration.active, registration.waiting, registration.installing].some(worker => worker?.scriptURL === new URL('/sw.js', location.origin).href)) {
        await registration.update();
      }
    }
  }).catch(error => console.warn('Legacy worker retirement will retry on next visit', error));
}
