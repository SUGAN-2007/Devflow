import { supabase } from './supabase';
import axios from 'axios';
import { API_BASE_URL } from './config';

const NORMALIZED_API_BASE = API_BASE_URL.replace(/\/+$/, '').replace(/\/api$/i, '');

export function resolveUrl(url) {
  if (!url) return url;
  const normalizedPath = url.startsWith('http://localhost:5000')
    ? url.slice('http://localhost:5000'.length)
    : url;
  if (normalizedPath.startsWith('/')) {
    return `${NORMALIZED_API_BASE}${normalizedPath}`;
  }
  return normalizedPath;
}

/**
 * Shared store backed by Database (Supabase / API)
 * with fast in-memory reactive state cache.
 */

const KEYS = {
  tasks: 'devflow_tasks',
  habits: 'devflow_habits',
  notes: 'devflow_notes',
  githubDashboard: 'devflow_sec_gh_db',
  githubHeatmap: 'devflow_sec_gh_hm',
  aiSummary: 'devflow_ai_summary',
  openrouterKey: 'openrouter_api_key',
  settings: 'devflow_settings',
};

// In-memory instant sync cache for fast 0ms React initial render
const memoryCache = new Map();

function read(key) {
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem(key);
      if (stored !== null && stored !== undefined) {
        try {
          const parsed = JSON.parse(stored);
          memoryCache.set(key, parsed);
          return parsed;
        } catch {
          memoryCache.set(key, stored);
          return stored;
        }
      }
    }
  } catch {}
  return null;
}

function write(key, value) {
  try {
    memoryCache.set(key, value);
    if (typeof window !== 'undefined' && window.localStorage) {
      if (value === null || value === undefined || value === '') {
        localStorage.removeItem(key);
      } else {
        const serialized = typeof value === 'string' ? value : JSON.stringify(value);
        localStorage.setItem(key, serialized);
      }
    }
    window.dispatchEvent(new CustomEvent('devflow_data_change', { detail: { key, value } }));
    window.dispatchEvent(new StorageEvent('storage', { key }));
  } catch (e) {
    console.warn('devflow store write error', e);
  }
}

export const store = {
  // Database-backed in-memory state
  getTasks: () => (read(KEYS.tasks) || []).map((t) => ({ ...t, colId: t.colId || t.col_id || 'todo' })),
  setTasks: (tasks) => write(KEYS.tasks, (tasks || []).map((t) => ({ ...t, colId: t.colId || t.col_id || 'todo' }))),

  getHabits: () => read(KEYS.habits) || [],
  setHabits: (habits) => write(KEYS.habits, habits || []),

  getNotes: () => read(KEYS.notes) || [],
  setNotes: (notes) => write(KEYS.notes, notes || []),

  // Secure in-memory Cache with TTL (Default 5 min = 300,000ms)
  getSecureCache(key, defaultVal = null) {
    try {
      const cached = read(key);
      if (!cached || !cached.timestamp) return defaultVal;
      if (Date.now() - cached.timestamp > (cached.ttl || 300000)) {
        memoryCache.delete(key);
        return defaultVal;
      }
      return cached.data !== undefined ? cached.data : defaultVal;
    } catch {
      return defaultVal;
    }
  },

  setSecureCache(key, data, ttlMs = 300000) {
    const payload = {
      data,
      timestamp: Date.now(),
      ttl: ttlMs,
    };
    write(key, payload);
  },

  // GitHub Dashboard & Heatmap Caching
  getGitHubDashboardCache: () => store.getSecureCache(KEYS.githubDashboard, null),
  setGitHubDashboardCache: (data) => store.setSecureCache(KEYS.githubDashboard, data, 300000),

  getGitHubHeatmapCache: () => store.getSecureCache(KEYS.githubHeatmap, null),
  setGitHubHeatmapCache: (data) => store.setSecureCache(KEYS.githubHeatmap, data, 300000),

  // AI Summary storage helper (stores in memory and persists to DB settings)
  getAiSummary: () => read(KEYS.aiSummary) || '',
  setAiSummary: (summary) => {
    const text = (summary || '').trim();
    write(KEYS.aiSummary, text);
    // Persist directly to DB settings
    if (text) {
      store.apiPost('/api/settings', { aiSummary: text }).catch(() => {});
    }
  },

  // OpenRouter Key storage helper (stores in memory and persists to localStorage and DB settings)
  getOpenRouterKey: () => {
    const mem = memoryCache.get(KEYS.openrouterKey);
    if (mem && typeof mem === 'string') return mem;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const local = localStorage.getItem(KEYS.openrouterKey);
        if (local) {
          memoryCache.set(KEYS.openrouterKey, local);
          return local;
        }
      }
    } catch {}
    return '';
  },
  setOpenRouterKey: (key) => {
    const cleanKey = (key || '').trim();
    memoryCache.set(KEYS.openrouterKey, cleanKey);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (cleanKey) {
          localStorage.setItem(KEYS.openrouterKey, cleanKey);
          localStorage.setItem('openrouter_key_prompt_dismissed', 'true');
        } else {
          localStorage.removeItem(KEYS.openrouterKey);
        }
      }
      window.dispatchEvent(new CustomEvent('devflow_data_change', { detail: { key: KEYS.openrouterKey, value: cleanKey } }));
      window.dispatchEvent(new StorageEvent('storage', { key: KEYS.openrouterKey }));
    } catch (e) {
      console.warn('Failed to persist OpenRouter key to localStorage:', e);
    }
    // Persist directly to DB settings
    store.apiPost('/api/settings', { openrouterApiKey: cleanKey || null }).catch(() => {});
  },

  // API wrappers
  async getHeaders() {
    let session = null;
    try {
      const { data } = await supabase.auth.getSession();
      session = data?.session;
    } catch {}

    const headers = {};
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (anonKey) {
      headers['apikey'] = anonKey.trim();
    }
    if (session?.access_token) {
      headers['Authorization'] = `Bearer ${session.access_token}`;
    }
    const providerToken = session?.provider_token || read('provider_token') || localStorage.getItem('provider_token');
    if (providerToken) {
      headers['x-provider-token'] = providerToken;
    }
    const openrouterKey = this.getOpenRouterKey();
    if (openrouterKey) {
      headers['x-openrouter-key'] = openrouterKey;
    }
    return headers;
  },

  async apiGet(url, localFallback = () => null) {
    const targetUrl = resolveUrl(url);
    try {
      const headers = await this.getHeaders();
      const res = await axios.get(targetUrl, { headers });

      // Cache directly to in-memory state based on route
      if (url.includes('/api/tasks') && Array.isArray(res.data)) {
        memoryCache.set(KEYS.tasks, res.data);
      } else if (url.includes('/api/habits') && Array.isArray(res.data)) {
        memoryCache.set(KEYS.habits, res.data);
      } else if (url.includes('/api/notes') && Array.isArray(res.data)) {
        memoryCache.set(KEYS.notes, res.data);
      } else if (url.includes('/api/settings') && res.data) {
        if (res.data.ai_summary) {
          memoryCache.set(KEYS.aiSummary, res.data.ai_summary);
        }
        if (res.data.openrouter_api_key) {
          memoryCache.set(KEYS.openrouterKey, res.data.openrouter_api_key);
        }
      }

      return res.data;
    } catch (e) {
      console.warn(`API GET failed for ${targetUrl}:`, e.message);
      return typeof localFallback === 'function' ? localFallback() : localFallback;
    }
  },

  async apiPost(url, body) {
    const targetUrl = resolveUrl(url);
    try {
      const headers = await this.getHeaders();
      const res = await axios.post(targetUrl, body, { headers });
      return res.data;
    } catch (e) {
      console.warn(`API POST failed for ${targetUrl}:`, e.message);
      throw e;
    }
  },

  async apiPut(url, body) {
    const targetUrl = resolveUrl(url);
    try {
      const headers = await this.getHeaders();
      const res = await axios.put(targetUrl, body, { headers });
      return res.data;
    } catch (e) {
      console.warn(`API PUT failed for ${targetUrl}:`, e.message);
      throw e;
    }
  },

  async apiDelete(url) {
    const targetUrl = resolveUrl(url);
    try {
      const headers = await this.getHeaders();
      const res = await axios.delete(targetUrl, { headers });
      return res.data;
    } catch (e) {
      console.warn(`API DELETE failed for ${targetUrl}:`, e.message);
      throw e;
    }
  },

  KEYS,
};
