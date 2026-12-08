// server/services/embeddingService.js
// Wraps the OpenRouter embeddings API.
// Uses native fetch — no additional npm packages required.

import { supabase } from '../supabase.js';

const OPENROUTER_EMBEDDINGS_URL = 'https://openrouter.ai/api/v1/embeddings';
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'BAAI/bge-large-en-v1.5';
const PRIMARY_CLIENT_ORIGIN = process.env.CLIENT_ORIGIN?.split(',').map(o => o.trim()).filter(Boolean)[0] || 'http://localhost:5173';

/**
 * Generate a 1536-dim embedding vector for a single text string.
 * Resolves API key using customApiKey, or loads the user's stored OpenRouter key from DB settings by userId,
 * or falls back to OPENROUTER_API_KEY from .env.
 *
 * @param {string} text
 * @param {string} [customApiKey]
 * @param {string} [userId]
 * @returns {Promise<number[]>} 1536-dim float array
 */
export async function generateEmbedding(text, customApiKey = null, userId = null) {
  let apiKey = (customApiKey || '').trim();

  // If no explicit key passed, look up the user's key in the settings table by userId
  if (!apiKey && userId && userId !== 'anon') {
    try {
      const { data } = await supabase
        .from('settings')
        .select('openrouter_api_key')
        .eq('user_id', userId)
        .maybeSingle();

      if (data?.openrouter_api_key?.trim()) {
        apiKey = data.openrouter_api_key.trim();
      }
    } catch (dbErr) {
      console.warn(`[RAG] Failed to fetch OpenRouter key for user ${userId}:`, dbErr.message);
    }
  }

  // Fallback to server environment variable
  if (!apiKey) {
    apiKey = process.env.OPENROUTER_API_KEY?.trim() || '';
  }

  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set — cannot generate embedding.');
  }

  const input = (text || '').trim();
  if (!input) {
    throw new Error('Cannot embed empty text.');
  }

  const res = await fetch(OPENROUTER_EMBEDDINGS_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': PRIMARY_CLIENT_ORIGIN,
      'X-Title': 'GitLytics RAG',
    },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      // Cap at 8000 chars to stay within token limits
      input: input.substring(0, 8000),
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter embedding API error ${res.status}: ${err}`);
  }

  const data = await res.json();
  return data.data[0].embedding;
}
