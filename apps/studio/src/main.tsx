import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider, ToastProvider } from '@friend-live/ui';
import '@friend-live/ui/styles.css';
import './studio.css';
import { AuthProvider } from './auth/AuthContext';
import { BroadcastProvider } from './broadcast/BroadcastContext';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
        <AuthProvider>
          <BroadcastProvider>
            <App />
          </BroadcastProvider>
        </AuthProvider>
      </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
