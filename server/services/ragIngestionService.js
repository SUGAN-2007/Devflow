// server/services/ragIngestionService.js
// Chunks existing data (notes, tasks, commits) and upserts embeddings
// into the git_knowledge_embeddings table in Supabase pgvector.
//
// All public functions are fire-and-forget safe — they should be called
// as: syncNote(userId, note).catch(console.error)
// so they never block the HTTP response or crash the route.

import { supabase } from '../supabase.js';
import { generateEmbedding } from './embeddingService.js';

// ── CHUNK BUILDERS ──────────────────────────────────────────────────────────
// Each builder turns a DB row into a plain object ready for embedding.

function chunkNote(note) {
  return {
    source_type: 'note',
    source_id:   String(note.id),
    repo_name:   null,
    title:       (note.title || 'Untitled').substring(0, 255),
    content: [
      `[NOTE] ${note.title || 'Untitled'}`,
      `Tags: ${(note.tags || []).join(', ') || 'none'}`,
      `Created: ${note.created_at || ''}`,
      (note.content || '').substring(0, 3000),
    ].filter(Boolean).join('\n'),
    metadata: {
      tags:       note.tags || [],
      created_at: note.created_at,
    },
  };
}

function chunkTask(task) {
  return {
    source_type: 'task',
    source_id:   String(task.id),
    repo_name:   null,
    title:       (task.title || 'Untitled Task').substring(0, 255),
    content: [
      `[TASK] ${task.title || 'Untitled Task'}`,
      `Status: ${task.col_id || task.colId || 'todo'} | Priority: ${task.priority || 'medium'}`,
      task.due_date ? `Due: ${task.due_date}` : '',
      task.tags?.length ? `Tags: ${task.tags.join(', ')}` : '',
    ].filter(Boolean).join('\n'),
    metadata: {
      status:   task.col_id || task.colId || 'todo',
      priority: task.priority,
      due_date: task.due_date,
    },
  };
}

function chunkCommit(commit, repoName) {
  const sha    = commit.sha || '';
  const msg    = commit.message || commit.commit?.message || '';
  const author = commit.author  || commit.commit?.author?.name || '';
  const date   = commit.date    || commit.commit?.author?.date || '';

  return {
    source_type: 'commit',
    source_id:   sha,
    repo_name:   repoName,
    title:       msg.split('\n')[0].substring(0, 255),
    content: [
      `[COMMIT: ${sha.substring(0, 7)}] ${repoName}`,
      date   ? `Date: ${date}`     : '',
      author ? `Author: ${author}` : '',
      `Message: ${msg}`,
    ].filter(Boolean).join('\n'),
    metadata: {
      sha,
      author,
      date,
      repo: repoName,
    },
  };
}

// ── UPSERT SINGLE CHUNK ──────────────────────────────────────────────────────

async function upsertEmbedding(userId, chunk, customApiKey = null) {
  // Skip if already embedded — SHA / ID-based deduplication
  const { data: existing } = await supabase
    .from('git_knowledge_embeddings')
    .select('id')
    .eq('user_id',     userId)
    .eq('source_type', chunk.source_type)
    .eq('source_id',   chunk.source_id)
    .maybeSingle();

  if (existing) return { skipped: true };

  const embedding = await generateEmbedding(chunk.content, customApiKey, userId);

  const { error } = await supabase
    .from('git_knowledge_embeddings')
    .upsert(
      {
        user_id:    userId,
        ...chunk,
        embedding,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,source_type,source_id' }
    );

  if (error) throw error;
  return { inserted: true };
}

// ── PUBLIC API ───────────────────────────────────────────────────────────────

/**
 * Embed a single note. Call as: syncNote(userId, note).catch(console.error)
 */
export async function syncNote(userId, note, customApiKey = null) {
  return upsertEmbedding(userId, chunkNote(note), customApiKey);
}

/**
 * Embed a single task. Call as: syncTask(userId, task).catch(console.error)
 */
export async function syncTask(userId, task, customApiKey = null) {
  return upsertEmbedding(userId, chunkTask(task), customApiKey);
}

/**
 * Embed a batch of commits from one repo.
 * Call as: syncCommits(userId, commits, repoName).catch(console.error)
 *
 * @param {string}   userId
 * @param {object[]} commits  — raw GitHub commit objects (from /commits route)
 * @param {string}   repoName — full_name e.g. "owner/repo"
 * @param {string}   [customApiKey]
 */
export async function syncCommits(userId, commits, repoName, customApiKey = null) {
  for (const commit of commits) {
    try {
      await upsertEmbedding(userId, chunkCommit(commit, repoName), customApiKey);
    } catch (err) {
      if (err.message && err.message.includes('OPENROUTER_API_KEY is not set')) {
        console.log('[RAG] Commit embedding skipped: OpenRouter API key not configured for user.');
        break;
      }
      // Log per-commit failures but continue the batch
      console.warn(`[RAG] Failed to embed commit ${commit.sha?.substring(0, 7)}:`, err.message);
    }
  }
}
