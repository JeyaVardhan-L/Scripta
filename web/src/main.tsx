import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startBackgroundSync } from './data/store';
import './styles.css';

startBackgroundSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
