import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './app';
import './index.css';
import 'leaflet/dist/leaflet.css';
import { portalScope } from './config/portal-scope';
import { shouldRetryAdminQuery } from './utils/admin-query';

// Apply theme before first paint to avoid flash.
(() => {
  try {
    document.documentElement.dataset.portalScope = portalScope;
    const stored = localStorage.getItem('admin_theme');
    const prefersDark = window.matchMedia?.(
      '(prefers-color-scheme: dark)',
    )?.matches;
    const shouldUseDark = stored ? stored === 'dark' : Boolean(prefersDark);
    document.documentElement.classList.toggle('dark', shouldUseDark);
  } catch {
    // ignore
  }
})();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetryAdminQuery,
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    // By default the library holds an action back while the browser is offline and sends it by itself when the
    // network returns. Nobody expects a deactivation or a payout then, so an action fails at once instead.
    mutations: { networkMode: 'always' },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
