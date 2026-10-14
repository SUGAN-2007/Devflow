// server/services/ragRetrievalService.js
// Retrieves semantically similar records from pgvector and formats
// them into a string ready to be injected into an LLM prompt.

import { supabase } from '../supabase.js';
import { generateEmbedding } from './embeddingService.js';

const DEFAULT_THRESHOLD = parseFloat(process.env.RAG_MATCH_THRESHOLD) || 0.65;
const DEFAULT_COUNT     = parseInt(process.env.RAG_MATCH_COUNT)       || 5;

/**
 * Retrieve top-K semantically similar records for a query string.
 *
 * @param {string} userId
 * @param {string} query         — natural language query
 * @param {object} [options]
 * @param {number} [options.matchCount]     — max results (default: 5)
 * @param {number} [options.matchThreshold] — cosine similarity floor (default: 0.65)
 * @param {string} [options.sourceType]     — filter: 'note' | 'task' | 'commit'
 * @param {string} [options.repoName]       — filter by repo
 * @returns {Promise<object[]>}
 */
export async function retrieveContext(userId, query, options = {}) {
  const {
    matchCount     = DEFAULT_COUNT,
    matchThreshold = DEFAULT_THRESHOLD,
    sourceType     = null,
    repoName       = null,
    apiKey         = null,
  } = options;

  const queryEmbedding = await generateEmbedding(query, apiKey, userId);

  const { data, error } = await supabase.rpc('match_git_knowledge', {
    query_embedding:    queryEmbedding,
    match_threshold:    matchThreshold,
    match_count:        matchCount,
    filter_user_id:     userId,
    filter_repo:        repoName,
    filter_source_type: sourceType,
  });

  if (error) throw error;
  return data || [];
}

/**
 * Format retrieved context chunks into a compact, prompt-ready string.
 * Returns an empty string (not an error) when no chunks are available,
 * so callers can safely append it without checking.
 *
 * @param {object[]} chunks
 * @returns {string}
 */
export function formatContextForPrompt(chunks) {
  if (!chunks || chunks.length === 0) return '';

  return chunks
    .map((chunk, i) =>
      [
        `[${i + 1}] ${chunk.source_type.toUpperCase()} — ${chunk.title}`,
        chunk.repo_name ? `Repo: ${chunk.repo_name}` : '',
        `${chunk.content.substring(0, 500)}`,
      ]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n\n---\n\n');
}
