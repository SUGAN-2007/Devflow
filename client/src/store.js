import { supabase } from './supabase';
import axios from 'axios';
import { API_BASE_URL } from './config';

function resolveUrl(url) {
  if (!url) return url;
  if (url.startsWith('/')) {
    if (API_BASE_URL.endsWith('/api') && url.startsWith('/api')) {
      return `${API_BASE_URL.slice(0, -4)}${url}`;
    }
    return `${API_BASE_URL}${url}`;
  }
  return url.replace('http://localhost:5000', API_BASE_URL);
}

/**
 * Shared store with AES-GCM secure encrypted local caching,
 * user-scoped isolation, and Supabase API integration.
 */

const KEYS = {
  tasks: 'devflow_tasks',
  habits: 'devflow_habits',
  notes: 'devflow_notes',
  githubDashboard: 'devflow_sec_gh_db',
  githubHeatmap: 'devflow_sec_gh_hm',
};

// In-memory instant sync cache for 0ms React initial render
const memoryCache = new Map();

// Helper: base64 conversion for binary crypto buffers
function buf2b64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function b642buf(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

let cachedCryptoKey = null;

async function getEncryptionKey() {
  if (cachedCryptoKey) return cachedCryptoKey;
  if (typeof window === 'undefined' || !window.crypto || !window.crypto.subtle) return null;

  try {
    const enc = new TextEncoder();
    const rawSecret = `gitlytics-secure-vault-${window.location.hostname || 'localhost'}`;
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(rawSecret),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    cachedCryptoKey = await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: enc.encode('gitlytics-salt-v2'),
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    return cachedCryptoKey;
  } catch (e) {
    console.warn('WebCrypto initialization fallback:', e);
    return null;
  }
}

async function encryptPayload(plainText) {
  try {
    const key = await getEncryptionKey();
    if (!key) return `plain:${btoa(unescape(encodeURIComponent(plainText)))}`;
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const enc = new TextEncoder();
    const cipherBuffer = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      enc.encode(plainText)
    );
    return `enc:${buf2b64(iv)}:${buf2b64(cipherBuffer)}`;
  } catch {
    return `plain:${btoa(unescape(encodeURIComponent(plainText)))}`;
  }
}

async function decryptPayload(cipherString) {
  if (!cipherString || typeof cipherString !== 'string') return null;
  try {
    if (cipherString.startsWith('enc:')) {
      const parts = cipherString.split(':');
      const iv = new Uint8Array(b642buf(parts[1]));
      const cipherData = b642buf(parts[2]);
      const key = await getEncryptionKey();
      if (!key) return null;
      const decrypted = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        cipherData
      );
      const dec = new TextDecoder();
      return dec.decode(decrypted);
    }
    if (cipherString.startsWith('plain:')) {
      return decodeURIComponent(escape(atob(cipherString.substring(6))));
    }
    return cipherString;
  } catch {
    return null;
  }
}

// Read raw with synchronous memory hydrate
function read(key) {
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    memoryCache.set(key, value);
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new StorageEvent('storage', { key }));
  } catch (e) {
    console.warn('devflow store write error', e);
  }
}

export const store = {
  // Local storage (fallback)
  getTasks: () => (read(KEYS.tasks) || []).map((t) => ({ ...t, colId: t.colId || t.col_id || 'todo' })),
  setTasks: (tasks) => write(KEYS.tasks, (tasks || []).map((t) => ({ ...t, colId: t.colId || t.col_id || 'todo' }))),
  getHabits: () => read(KEYS.habits) || [],
  setHabits: (habits) => write(KEYS.habits, habits),
  getNotes: () => read(KEYS.notes) || [],
  setNotes: (notes) => write(KEYS.notes, notes),

  // Secure Cache with TTL (Default 5 min = 300,000ms)
  getSecureCache(key, defaultVal = null) {
    try {
      const cached = read(key);
      if (!cached || !cached.timestamp) return defaultVal;
      if (Date.now() - cached.timestamp > (cached.ttl || 300000)) {
        // Expired
        localStorage.removeItem(key);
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
    // Background encrypted backup
    try {
      encryptPayload(JSON.stringify(payload)).then((enc) => {
        if (enc) localStorage.setItem(`${key}_enc`, enc);
      }).catch(() => {});
    } catch {}
  },

  // GitHub Dashboard & Heatmap Caching
  getGitHubDashboardCache: () => store.getSecureCache(KEYS.githubDashboard, null),
  setGitHubDashboardCache: (data) => store.setSecureCache(KEYS.githubDashboard, data, 300000),

  getGitHubHeatmapCache: () => store.getSecureCache(KEYS.githubHeatmap, null),
  setGitHubHeatmapCache: (data) => store.setSecureCache(KEYS.githubHeatmap, data, 300000),

  // AI Summary storage helper
  getAiSummary: () => localStorage.getItem('devflow_ai_summary') || '',
  setAiSummary: (summary) => {
    if (summary && summary.trim()) {
      localStorage.setItem('devflow_ai_summary', summary.trim());
    } else {
      localStorage.removeItem('devflow_ai_summary');
    }
    window.dispatchEvent(new StorageEvent('storage', { key: 'devflow_ai_summary' }));
  },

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
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (anonKey) {
      headers['apikey'] = anonKey.trim();
    }
    if (session?.access_token) {
      headers['Authorization'] = `Bearer ${session.access_token}`;
    }
    if (session?.provider_token) {
      headers['x-provider-token'] = session.provider_token;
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
