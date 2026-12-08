import { supabase } from "../supabase.ts";

const OPENROUTER_EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings";

export async function generateEmbedding(
  text: string,
  customApiKey?: string,
  userId?: string
): Promise<number[]> {
  let apiKey = (customApiKey || "").trim();

  // If no explicit key passed, look up the user's key in settings by userId
  if (!apiKey && userId && userId !== "anon") {
    try {
      const { data } = await supabase
        .from("settings")
        .select("openrouter_api_key")
        .eq("user_id", userId)
        .maybeSingle();

      if (data?.openrouter_api_key?.trim()) {
        apiKey = data.openrouter_api_key.trim();
      }
    } catch (dbErr: any) {
      console.warn(`[RAG] Failed to fetch OpenRouter key for user ${userId}:`, dbErr.message);
    }
  }

  if (!apiKey) {
    apiKey = (Deno.env.get("OPENROUTER_API_KEY") || "").trim();
  }

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set — cannot generate embedding.");
  }

  const input = (text || "").trim();
  if (!input) {
    throw new Error("Cannot embed empty text.");
  }

  const model = Deno.env.get("EMBEDDING_MODEL") || "BAAI/bge-large-en-v1.5";

  const res = await fetch(OPENROUTER_EMBEDDINGS_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://gitlytics.app",
      "X-Title": "GitLytics RAG",
    },
    body: JSON.stringify({
      model,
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
