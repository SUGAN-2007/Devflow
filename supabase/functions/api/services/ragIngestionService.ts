import { supabase } from "../supabase.ts";
import { generateEmbedding } from "./embeddingService.ts";

function chunkNote(note: any) {
  return {
    source_type: "note",
    source_id: String(note.id),
    repo_name: null,
    title: (note.title || "Untitled").substring(0, 255),
    content: [
      `[NOTE] ${note.title || "Untitled"}`,
      `Tags: ${(note.tags || []).join(", ") || "none"}`,
      `Created: ${note.created_at || ""}`,
      (note.content || "").substring(0, 3000),
    ]
      .filter(Boolean)
      .join("\n"),
    metadata: {
      tags: note.tags || [],
      created_at: note.created_at,
    },
  };
}

function chunkTask(task: any) {
  return {
    source_type: "task",
    source_id: String(task.id),
    repo_name: null,
    title: (task.title || "Untitled Task").substring(0, 255),
    content: [
      `[TASK] ${task.title || "Untitled Task"}`,
      `Status: ${task.col_id || task.colId || "todo"} | Priority: ${task.priority || "medium"}`,
      task.due_date ? `Due: ${task.due_date}` : "",
      task.tags?.length ? `Tags: ${task.tags.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    metadata: {
      status: task.col_id || task.colId || "todo",
      priority: task.priority,
      due_date: task.due_date,
    },
  };
}

function chunkCommit(commit: any, repoName: string) {
  const sha = commit.sha || "";
  const msg = commit.message || commit.commit?.message || "";
  const author = commit.author || commit.commit?.author?.name || "";
  const date = commit.date || commit.commit?.author?.date || "";

  return {
    source_type: "commit",
    source_id: sha,
    repo_name: repoName,
    title: msg.split("\n")[0].substring(0, 255),
    content: [
      `[COMMIT: ${sha.substring(0, 7)}] ${repoName}`,
      date ? `Date: ${date}` : "",
      author ? `Author: ${author}` : "",
      `Message: ${msg}`,
    ]
      .filter(Boolean)
      .join("\n"),
    metadata: {
      sha,
      author,
      date,
      repo: repoName,
    },
  };
}

async function upsertEmbedding(userId: string, chunk: any, apiKey?: string) {
  const { data: existing } = await supabase
    .from("git_knowledge_embeddings")
    .select("id")
    .eq("user_id", userId)
    .eq("source_type", chunk.source_type)
    .eq("source_id", chunk.source_id)
    .maybeSingle();

  if (existing) return { skipped: true };

  const embedding = await generateEmbedding(chunk.content, apiKey, userId);

  const { error } = await supabase.from("git_knowledge_embeddings").upsert(
    {
      user_id: userId,
      ...chunk,
      embedding,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,source_type,source_id" }
  );

  if (error) throw error;
  return { inserted: true };
}

export async function syncNote(userId: string, note: any, apiKey?: string) {
  return upsertEmbedding(userId, chunkNote(note), apiKey);
}

export async function syncTask(userId: string, task: any, apiKey?: string) {
  return upsertEmbedding(userId, chunkTask(task), apiKey);
}

export async function syncCommits(userId: string, commits: any[], repoName: string, apiKey?: string) {
  for (const commit of commits) {
    try {
      await upsertEmbedding(userId, chunkCommit(commit, repoName), apiKey);
    } catch (err: any) {
      console.warn(`[RAG] Failed to embed commit ${commit.sha?.substring(0, 7)}:`, err.message);
    }
  }
}
