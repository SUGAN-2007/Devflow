import { authenticateUser } from "../middleware/auth.ts";
import { supabase } from "../supabase.ts";
import { syncNote } from "../services/ragIngestionService.ts";

export async function handleNotesRoute(req: Request, path: string): Promise<Response> {
  const user = await authenticateUser(req);

  // GET /api/notes or /notes
  if ((path === "" || path === "/") && req.method === "GET") {
    try {
      const { data, error } = await supabase
        .from("notes")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      if (error) throw error;
      return new Response(JSON.stringify(data || []), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error fetching notes:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/notes or /notes
  if ((path === "" || path === "/") && req.method === "POST") {
    try {
      const body = await req.json();
      const { id, title, content, preview, tags = ["general"] } = body;

      const { data, error } = await supabase
        .from("notes")
        .insert([{ id, user_id: user.id, title, content, preview, tags }])
        .select()
        .single();

      if (error) throw error;

      // Silently index into RAG
      syncNote(user.id, data).catch((e) =>
        console.warn("[RAG] Note index failed:", e.message)
      );

      return new Response(JSON.stringify(data), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error creating note:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // Single note operations: /:id
  const idMatch = path.match(/^\/([^/]+)$/);
  if (idMatch) {
    const id = idMatch[1];

    // PUT /api/notes/:id
    if (req.method === "PUT") {
      try {
        const body = await req.json();
        const { title, content, preview, tags } = body;

        const { data, error } = await supabase
          .from("notes")
          .update({
            title,
            content,
            preview,
            tags,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("user_id", user.id)
          .select()
          .single();

        if (error) throw error;

        syncNote(user.id, data).catch((e) =>
          console.warn("[RAG] Note re-index failed:", e.message)
        );

        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err: any) {
        console.error("Error updating note:", err.message);
        return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    // DELETE /api/notes/:id
    if (req.method === "DELETE") {
      try {
        const { error } = await supabase
          .from("notes")
          .delete()
          .eq("id", id)
          .eq("user_id", user.id);

        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err: any) {
        console.error("Error deleting note:", err.message);
        return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
  }

  return new Response(JSON.stringify({ error: "Not Found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
