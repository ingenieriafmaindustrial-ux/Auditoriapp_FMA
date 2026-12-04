import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import './index.css';
import './lib/pwa';
import './lib/actualizacion';
import { AvisoActualizacion } from './components/shared/AvisoActualizacion';
import { instalarCapturaErrores } from './lib/errores';

instalarCapturaErrores();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <App />
          <AvisoActualizacion />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
);
