import { authenticateUser } from "../middleware/auth.ts";
import { supabase } from "../supabase.ts";
import { sendTaskNotification } from "../services/emailService.ts";
import { syncTask } from "../services/ragIngestionService.ts";

export async function handleTasksRoute(req: Request, path: string): Promise<Response> {
  const user = await authenticateUser(req);

  // Bulk sync: POST /api/tasks/sync or /tasks/sync
  if ((path === "/sync" || path === "sync") && req.method === "POST") {
    try {
      const { tasks = [] } = await req.json();
      if (tasks.length > 0) {
        const rows = tasks.map((t: any) => ({
          id: t.id,
          user_id: user.id,
          title: t.title,
          priority: t.priority,
          col_id: t.colId || t.col_id || "todo",
          tags: t.tags || [],
          assignee: t.assignee || "JD",
          due_date: t.due_date || null,
        }));

        const { data, error } = await supabase
          .from("tasks")
          .upsert(rows, { onConflict: "id" })
          .select();

        if (error) throw error;

        const incomingIds = rows.map((r: any) => r.id);
        await supabase
          .from("tasks")
          .delete()
          .eq("user_id", user.id)
          .not("id", "in", `(${incomingIds.join(",")})`);

        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      }

      await supabase.from("tasks").delete().eq("user_id", user.id);
      return new Response(JSON.stringify([]), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error syncing tasks:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // GET /api/tasks or /tasks
  if ((path === "" || path === "/") && req.method === "GET") {
    try {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", user.id);

      if (error) throw error;
      const formatted = (data || []).map((t: any) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        colId: t.col_id || t.colId || "todo",
        col_id: t.col_id || t.colId || "todo",
        tags: t.tags || [],
        assignee: t.assignee || "JD",
        due_date: t.due_date,
        createdAt: t.created_at || t.createdAt || new Date().toISOString(),
      }));
      return new Response(JSON.stringify(formatted), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error fetching tasks:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/tasks or /tasks
  if ((path === "" || path === "/") && req.method === "POST") {
    try {
      const body = await req.json();
      const { id, title, priority, colId, col_id, tags = [], assignee = "JD", due_date } = body;

      const finalColId = colId || col_id || "todo";
      const { data, error } = await supabase
        .from("tasks")
        .upsert(
          [
            {
              id: id || crypto.randomUUID(),
              user_id: user.id,
              title,
              priority,
              col_id: finalColId,
              tags,
              assignee,
              due_date,
            },
          ],
          { onConflict: "id" }
        )
        .select()
        .single();

      if (error) throw error;

      // Brevo email notification check
      try {
        const { data: userSettings } = await supabase
          .from("settings")
          .select("email_notifications")
          .eq("user_id", user.id)
          .maybeSingle();

        const notifPrefs = userSettings?.email_notifications || {};
        const masterEnabled = notifPrefs.masterEnabled !== false;
        const tasksEnabled = notifPrefs.tasksEmail !== false;
        const targetEmail = notifPrefs.targetEmail || user.email;

        if (targetEmail && masterEnabled && tasksEnabled) {
          sendTaskNotification(data, targetEmail).catch((e) =>
            console.warn("Failed to send task email notification:", e.message)
          );
        }
      } catch {
        if (user.email) {
          sendTaskNotification(data, user.email).catch((e) =>
            console.warn("Failed to send task email notification:", e.message)
          );
        }
      }

      // Silently index into RAG
      syncTask(user.id, data).catch((e) =>
        console.warn("[RAG] Task index failed:", e.message)
      );

      return new Response(
        JSON.stringify({
          id: data.id,
          title: data.title,
          priority: data.priority,
          colId: data.col_id || "todo",
          col_id: data.col_id || "todo",
          tags: data.tags || [],
          assignee: data.assignee || "JD",
          due_date: data.due_date,
          createdAt: data.created_at || new Date().toISOString(),
        }),
        {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }
      );
    } catch (err: any) {
      console.error("Error creating task:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // Single task operations: /:id
  const idMatch = path.match(/^\/([^/]+)$/);
  if (idMatch) {
    const id = idMatch[1];

    // PUT /api/tasks/:id
    if (req.method === "PUT") {
      try {
        const body = await req.json();
        const { title, priority, colId, col_id, tags, assignee, due_date } = body;

        const { data, error } = await supabase
          .from("tasks")
          .update({
            title,
            priority,
            col_id: colId || col_id,
            tags,
            assignee,
            due_date,
          })
          .eq("id", id)
          .eq("user_id", user.id)
          .select()
          .single();

        if (error) throw error;

        syncTask(user.id, data).catch((e) =>
          console.warn("[RAG] Task re-index failed:", e.message)
        );

        return new Response(
          JSON.stringify({
            id: data.id,
            title: data.title,
            priority: data.priority,
            colId: data.col_id || "todo",
            col_id: data.col_id || "todo",
            tags: data.tags || [],
            assignee: data.assignee || "JD",
            due_date: data.due_date,
            createdAt: data.created_at || new Date().toISOString(),
          }),
          {
            headers: { "Content-Type": "application/json" },
          }
        );
      } catch (err: any) {
        console.error("Error updating task:", err.message);
        return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    // DELETE /api/tasks/:id
    if (req.method === "DELETE") {
      try {
        const { error } = await supabase
          .from("tasks")
          .delete()
          .eq("id", id)
          .eq("user_id", user.id);

        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err: any) {
        console.error("Error deleting task:", err.message);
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
