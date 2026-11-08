import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { validatePsychoTestDefinitions } from './data/psychoTestsValidator';

if (import.meta.env.DEV) {
  validatePsychoTestDefinitions();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
