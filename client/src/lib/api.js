import axios from 'axios';
import { supabase } from '../supabase';
import { store } from '../store';

// Determine base URL: Dev defaults to Express (:5000), Prod defaults to Supabase Edge Function
const getBaseURL = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  if (import.meta.env.DEV) {
    return 'http://localhost:5000';
  }
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  return supabaseUrl ? `${supabaseUrl}/functions/v1/api` : 'http://localhost:5000';
};

export const api = axios.create({
  baseURL: getBaseURL(),
});

// Interceptor to auto-attach Supabase auth token and GitHub provider token
api.interceptors.request.use(async (config) => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${session.access_token}`;
    }
    
    const providerToken = session?.provider_token || localStorage.getItem('provider_token');
    if (providerToken && !config.headers['x-provider-token']) {
      config.headers['x-provider-token'] = providerToken;
    }

    const openRouterKey = store?.getOpenRouterKey?.();
    if (openRouterKey && !config.headers['x-openrouter-key']) {
      config.headers['x-openrouter-key'] = openRouterKey;
    }
  } catch (err) {
    console.warn('API Interceptor token retrieval error:', err);
  }

  return config;
});

export default api;
