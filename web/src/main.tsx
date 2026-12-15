import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { getStore, startBackgroundSync } from './data/store';
import { preloadGoogle } from './lib/googleAuth';
import './styles.css';

startBackgroundSync();
if (getStore().config?.provider === 'drive') preloadGoogle();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
