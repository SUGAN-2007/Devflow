import { authenticateUser } from "../middleware/auth.ts";
import { supabase } from "../supabase.ts";

export async function handleSettingsRoute(req: Request, path: string): Promise<Response> {
  const user = await authenticateUser(req);

  // GET /api/settings or /settings
  if ((path === "" || path === "/") && req.method === "GET") {
    try {
      const { data, error } = await supabase
        .from("settings")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) throw error;
      return new Response(JSON.stringify(data || {}), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error fetching settings:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/settings or /settings
  if ((path === "" || path === "/") && req.method === "POST") {
    try {
      const body = await req.json();
      const {
        theme,
        accent,
        fontSize,
        reduceMotion,
        aiSummary,
        habitLogs,
        openrouterApiKey,
        emailNotifications,
      } = body;

      const { data: existing } = await supabase
        .from("settings")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      const updateObj: Record<string, any> = {
        user_id: user.id,
        theme: theme !== undefined ? theme : existing?.theme || "dark",
        accent: accent !== undefined ? accent : existing?.accent || "#4FC3F7",
        font_size: fontSize !== undefined ? fontSize : existing?.font_size || "medium",
        reduce_motion:
          reduceMotion !== undefined
            ? reduceMotion
            : existing?.reduce_motion !== undefined
            ? existing.reduce_motion
            : false,
        ai_summary: aiSummary !== undefined ? aiSummary : existing?.ai_summary || null,
        habit_logs: habitLogs !== undefined ? habitLogs : existing?.habit_logs || {},
        openrouter_api_key:
          openrouterApiKey !== undefined
            ? openrouterApiKey
            : existing?.openrouter_api_key || null,
        ...(emailNotifications !== undefined
          ? { email_notifications: emailNotifications }
          : existing?.email_notifications
          ? { email_notifications: existing.email_notifications }
          : {}),
      };

      try {
        const { data, error } = await supabase
          .from("settings")
          .upsert(updateObj, { onConflict: "user_id" })
          .select()
          .single();

        if (error) throw error;
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      } catch {
        delete updateObj.email_notifications;
        const { data, error } = await supabase
          .from("settings")
          .upsert(updateObj, { onConflict: "user_id" })
          .select()
          .single();

        if (error) throw error;
        return new Response(
          JSON.stringify({ ...data, email_notifications: emailNotifications }),
          { headers: { "Content-Type": "application/json" } }
        );
      }
    } catch (err: any) {
      console.error("Error updating settings:", err.message);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  return new Response(JSON.stringify({ error: "Not Found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
