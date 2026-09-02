// server/services/embeddingService.js
// Wraps the OpenRouter embeddings API.
// Uses native fetch — no additional npm packages required.

const OPENROUTER_EMBEDDINGS_URL = 'https://openrouter.ai/api/v1/embeddings';
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'BAAI/bge-large-en-v1.5';

/**
 * Generate a 1536-dim embedding vector for a single text string.
 * Reuses the existing OPENROUTER_API_KEY already configured in .env.
 * Throws if the key is missing or the API call fails.
 *
 * @param {string} text
 * @returns {Promise<number[]>} 1536-dim float array
 */
export async function generateEmbedding(text) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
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
      'HTTP-Referer': process.env.CLIENT_ORIGIN || 'http://localhost:5173',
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
