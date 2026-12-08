import { supabase } from "../supabase.ts";
import { generateEmbedding } from "./embeddingService.ts";

export interface RetrieveContextOptions {
  matchCount?: number;
  matchThreshold?: number;
  sourceType?: string | null;
  repoName?: string | null;
  apiKey?: string;
}

export async function retrieveContext(
  userId: string,
  query: string,
  options: RetrieveContextOptions = {}
) {
  const defaultThreshold = parseFloat(Deno.env.get("RAG_MATCH_THRESHOLD") || "0.65");
  const defaultCount = parseInt(Deno.env.get("RAG_MATCH_COUNT") || "5");

  const {
    matchCount = defaultCount,
    matchThreshold = defaultThreshold,
    sourceType = null,
    repoName = null,
    apiKey,
  } = options;

  const queryEmbedding = await generateEmbedding(query, apiKey, userId);

  const { data, error } = await supabase.rpc("match_git_knowledge", {
    query_embedding: queryEmbedding,
    match_threshold: matchThreshold,
    match_count: matchCount,
    filter_user_id: userId,
    filter_repo: repoName,
    filter_source_type: sourceType,
  });

  if (error) throw error;
  return data || [];
}

export function formatContextForPrompt(chunks: any[]) {
  if (!chunks || chunks.length === 0) return "";

  return chunks
    .map((chunk, i) =>
      [
        `[${i + 1}] ${chunk.source_type?.toUpperCase()} — ${chunk.title}`,
        chunk.repo_name ? `Repo: ${chunk.repo_name}` : "",
        `${(chunk.content || "").substring(0, 500)}`,
      ]
        .filter(Boolean)
        .join("\n")
    )
    .join("\n\n---\n\n");
}
