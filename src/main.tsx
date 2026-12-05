import '@fontsource-variable/inter';
import './styles/base.css';
import './styles/layout.css';
import './styles/dashboard.css';
import './styles/modules.css';
import './styles/features.css';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './app/app';

const queryClient = new QueryClient();
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>,
);
