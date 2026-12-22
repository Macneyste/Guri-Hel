import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { router } from './app/router';
import { startI18n } from './lib/i18n';
import { startTheme } from './lib/use-theme';
import './styles/globals.css';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');

startTheme();
await startI18n();
createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
