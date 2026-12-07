import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyThemeClass, getInitialTheme } from './context/ThemeContext';
import './index.css';
import App from './App';

applyThemeClass(getInitialTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
