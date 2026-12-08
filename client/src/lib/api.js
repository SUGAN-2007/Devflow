import axios from 'axios';
import { supabase } from '../supabase';
import { store, resolveUrl } from '../store';

// Use the shared URL resolver (no trailing /api)
const getBaseURL = () => resolveUrl('/').replace(/\/+$/, '');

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
