import { supabase } from './supabase';
import axios from 'axios';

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

  // API wrappers
  async getHeaders() {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {};
  },

  async apiGet(url, localFallback) {
    try {
      const headers = await this.getHeaders();
      const res = await axios.get(url, { headers });
      return res.data;
    } catch (e) {
      console.warn(`API GET failed for ${url}, using local fallback:`, e.message);
      return localFallback();
    }
  },

  async apiPost(url, body) {
    try {
      const headers = await this.getHeaders();
      const res = await axios.post(url, body, { headers });
      return res.data;
    } catch (e) {
      console.warn(`API POST failed for ${url}:`, e.message);
      throw e;
    }
  },

  async apiPut(url, body) {
    try {
      const headers = await this.getHeaders();
      const res = await axios.put(url, body, { headers });
      return res.data;
    } catch (e) {
      console.warn(`API PUT failed for ${url}:`, e.message);
      throw e;
    }
  },

  async apiDelete(url) {
    try {
      const headers = await this.getHeaders();
      const res = await axios.delete(url, { headers });
      return res.data;
    } catch (e) {
      console.warn(`API DELETE failed for ${url}:`, e.message);
      throw e;
    }
  },

  KEYS,
};
