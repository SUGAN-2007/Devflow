import { authenticateUser } from "../middleware/auth.ts";
import { supabase } from "../supabase.ts";

export async function handleHabitsRoute(req: Request, path: string): Promise<Response> {
  const user = await authenticateUser(req);

  // Bulk sync: POST /api/habits/sync or /habits/sync
  if ((path === "/sync" || path === "sync") && req.method === "POST") {
    try {
      const { habits = [] } = await req.json();

      await supabase.from("habits").delete().eq("user_id", user.id);

      if (habits.length > 0) {
        const rows = habits.map((h: any) => ({
          id: h.id || crypto.randomUUID(),
          user_id: user.id,
          name: h.name,
          color: h.color,
          emoji: h.emoji,
          target: h.target,
          completions: h.completions || [],
        }));

        const { data, error } = await supabase
          .from("habits")
          .insert(rows)
          .select();

        if (error) throw error;
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify([]), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error syncing habits:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // GET /api/habits or /habits
  if ((path === "" || path === "/") && req.method === "GET") {
    try {
      const { data, error } = await supabase
        .from("habits")
        .select("*")
        .eq("user_id", user.id);

      if (error) throw error;
      return new Response(JSON.stringify(data || []), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error fetching habits:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/habits or /habits
  if ((path === "" || path === "/") && req.method === "POST") {
    try {
      const body = await req.json();
      const { id, name, color, emoji, target, completions = [] } = body;

      const { data, error } = await supabase
        .from("habits")
        .insert([
          {
            id: id || crypto.randomUUID(),
            user_id: user.id,
            name,
            color,
            emoji,
            target,
            completions,
          },
        ])
        .select()
        .single();

      if (error) throw error;
      return new Response(JSON.stringify(data), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error creating habit:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // Single habit operations: /:id
  const idMatch = path.match(/^\/([^/]+)$/);
  if (idMatch) {
    const id = idMatch[1];

    // PUT /api/habits/:id
    if (req.method === "PUT") {
      try {
        const body = await req.json();
        const { name, color, emoji, target, completions } = body;

        const { data, error } = await supabase
          .from("habits")
          .update({ name, color, emoji, target, completions })
          .eq("id", id)
          .eq("user_id", user.id)
          .select()
          .single();

        if (error) throw error;
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err: any) {
        console.error("Error updating habit:", err.message);
        return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    // DELETE /api/habits/:id
    if (req.method === "DELETE") {
      try {
        const { error } = await supabase
          .from("habits")
          .delete()
          .eq("id", id)
          .eq("user_id", user.id);

        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err: any) {
        console.error("Error deleting habit:", err.message);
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
