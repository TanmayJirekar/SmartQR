import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import './styles.css';
import './premium.css';

if (import.meta.env.VITE_ADSENSE_ENABLED === 'true' && import.meta.env.VITE_ADSENSE_CLIENT_ID) {
  const adsense = document.createElement('script');
  adsense.async = true;
  adsense.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(import.meta.env.VITE_ADSENSE_CLIENT_ID)}`;
  adsense.crossOrigin = 'anonymous';
  document.head.appendChild(adsense);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

ReactDOM.createRoot(document.getElementById('app')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
          <Toaster position="top-right" />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
