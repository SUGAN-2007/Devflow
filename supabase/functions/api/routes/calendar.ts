import { authenticateUser } from "../middleware/auth.ts";
import { supabase } from "../supabase.ts";
import { sendCalendarEventNotification } from "../services/emailService.ts";

export async function handleCalendarRoute(req: Request, path: string): Promise<Response> {
  const user = await authenticateUser(req);

  // GET /api/calendar or /calendar
  if ((path === "" || path === "/") && req.method === "GET") {
    try {
      const { data, error } = await supabase
        .from("events")
        .select("*")
        .eq("user_id", user.id);

      if (error) throw error;
      return new Response(JSON.stringify(data || []), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error fetching events:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/calendar or /calendar
  if ((path === "" || path === "/") && req.method === "POST") {
    try {
      const body = await req.json();
      const { id, title, description = "", event_date, start_time = "", end_time = "" } = body;

      if (!title || !event_date) {
        return new Response(
          JSON.stringify({ error: "Title and event_date are required" }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("events")
        .insert([
          {
            id: id || `e${Date.now()}`,
            user_id: user.id,
            title,
            description,
            event_date,
            start_time,
            end_time,
          },
        ])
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
        const calendarEnabled = notifPrefs.calendarEmail !== false;
        const targetEmail = notifPrefs.targetEmail || user.email;

        if (targetEmail && masterEnabled && calendarEnabled) {
          sendCalendarEventNotification(data, targetEmail).catch((e) =>
            console.warn("Failed to send calendar email notification:", e.message)
          );
        }
      } catch {
        if (user.email) {
          sendCalendarEventNotification(data, user.email).catch((e) =>
            console.warn("Failed to send calendar email notification:", e.message)
          );
        }
      }

      return new Response(JSON.stringify(data), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error creating event:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // Single event operations: /:id
  const idMatch = path.match(/^\/([^/]+)$/);
  if (idMatch) {
    const id = idMatch[1];

    // PUT /api/calendar/:id
    if (req.method === "PUT") {
      try {
        const body = await req.json();
        const { title, description = "", event_date, start_time = "", end_time = "" } = body;

        if (!title || !event_date) {
          return new Response(
            JSON.stringify({ error: "Title and event_date are required" }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }

        const { data, error } = await supabase
          .from("events")
          .update({ title, description, event_date, start_time, end_time })
          .eq("id", id)
          .eq("user_id", user.id)
          .select()
          .single();

        if (error) throw error;
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err: any) {
        console.error("Error updating event:", err.message);
        return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    // DELETE /api/calendar/:id
    if (req.method === "DELETE") {
      try {
        const { error } = await supabase
          .from("events")
          .delete()
          .eq("id", id)
          .eq("user_id", user.id);

        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err: any) {
        console.error("Error deleting event:", err.message);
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
