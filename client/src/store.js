import { supabase } from './supabase';
import axios from 'axios';
import { API_BASE_URL } from './config';

function resolveUrl(url) {
  if (!url) return url;
  if (url.startsWith('/')) {
    return `${API_BASE_URL}${url}`;
  }
  return url.replace('http://localhost:5000', API_BASE_URL);
}

/**
 * Shared store with local storage fallback and Supabase API integration.
 */

const KEYS = {
  tasks: 'devflow_tasks',
  habits: 'devflow_habits',
  notes: 'devflow_notes',
};

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new StorageEvent('storage', { key }));
  } catch (e) {
    console.warn('devflow store write error', e);
  }
}

export const store = {
  // Local storage (fallback)
  getTasks: () => read(KEYS.tasks) || [],
  setTasks: (tasks) => write(KEYS.tasks, tasks),
  getHabits: () => read(KEYS.habits) || [],
  setHabits: (habits) => write(KEYS.habits, habits),
  getNotes: () => read(KEYS.notes) || [],
  setNotes: (notes) => write(KEYS.notes, notes),

  // OpenRouter Key storage helper
  getOpenRouterKey: () => localStorage.getItem('openrouter_api_key') || '',
  setOpenRouterKey: (key) => {
    if (key) {
      localStorage.setItem('openrouter_api_key', key.trim());
    } else {
      localStorage.removeItem('openrouter_api_key');
    }
  },

  // API wrappers
  async getHeaders() {
    const { data: { session } } = await supabase.auth.getSession();
    const headers = {};
    if (session?.access_token) {
      headers['Authorization'] = `Bearer ${session.access_token}`;
    }
    const openrouterKey = this.getOpenRouterKey();
    if (openrouterKey) {
      headers['x-openrouter-key'] = openrouterKey;
    }
    return headers;
  },

  async apiGet(url, localFallback) {
    const targetUrl = resolveUrl(url);
    try {
      const headers = await this.getHeaders();
      const res = await axios.get(targetUrl, { headers });
      return res.data;
    } catch (e) {
      console.warn(`API GET failed for ${targetUrl}, using local fallback:`, e.message);
      return localFallback();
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
