import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { handleGitHubRoute } from "./routes/github.ts";
import { handleNotesRoute } from "./routes/notes.ts";
import { handleTasksRoute } from "./routes/tasks.ts";
import { handleHabitsRoute } from "./routes/habits.ts";
import { handleCalendarRoute } from "./routes/calendar.ts";
import { handleSettingsRoute } from "./routes/settings.ts";
import { handleAiRoute } from "./routes/ai.ts";
import { handleEmailRoute } from "./routes/email.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-provider-token, x-openrouter-key",
  "Access-Control-Allow-Methods": "POST, GET, PUT, DELETE, OPTIONS",
};

function withCors(res: Response): Response {
  const newHeaders = new Headers(res.headers);
  for (const [key, value] of Object.entries(corsHeaders)) {
    newHeaders.set(key, value);
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: newHeaders,
  });
}

function normalizePath(pathname: string): string {
  let p = pathname || "/";
  if (p.startsWith("/functions/v1/")) {
    p = p.substring(14);
  }
  p = p.replace(/^\/+/, "");
  p = p.replace(/^(gitlytics-ai|api|server|devflow)\b\/?/i, "");
  while (/^api\b\/?/i.test(p)) {
    p = p.replace(/^api\b\/?/i, "");
  }
  if (!p.startsWith("/")) {
    p = "/" + p;
  }
  if (p.length > 1 && p.endsWith("/")) {
    p = p.substring(0, p.length - 1);
  }
  return p;
}

Deno.serve(async (req: Request) => {
  // 1. Handle CORS Preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const pathname = normalizePath(url.pathname);

    // Health check / Root
    if (pathname === "" || pathname === "/" || pathname === "/health") {
      if (req.method === "GET") {
        return withCors(
          new Response(
            JSON.stringify({
              status: "ok",
              message: "GitLytics Supabase Edge API is running!",
              region: Deno.env.get("SB_REGION") || "global",
              timestamp: new Date().toISOString(),
            }),
            { headers: { "Content-Type": "application/json" } }
          )
        );
      }

      // Legacy fallback if POST to root with { action: 'summary' | 'schedule' }
      if (req.method === "POST") {
        const clonedReq = req.clone();
        const body = await clonedReq.json().catch(() => ({}));
        if (body.action === "summary") {
          return withCors(await handleAiRoute(req, "/summary"));
        }
        if (body.action === "schedule") {
          return withCors(await handleAiRoute(req, "/generate-events"));
        }
      }
    }

    // Auth ping
    if (pathname === "/auth" && req.method === "GET") {
      return withCors(
        new Response(JSON.stringify({ message: "Endpoint active" }), {
          headers: { "Content-Type": "application/json" },
        })
      );
    }

    // GitHub routes
    if (pathname === "/github" || pathname.startsWith("/github/")) {
      const subpath = pathname.substring(7); // strip '/github'
      return withCors(await handleGitHubRoute(req, subpath));
    }

    // Notes routes
    if (pathname === "/notes" || pathname.startsWith("/notes/")) {
      const subpath = pathname.substring(6); // strip '/notes'
      return withCors(await handleNotesRoute(req, subpath));
    }

    // Tasks routes
    if (pathname === "/tasks" || pathname.startsWith("/tasks/")) {
      const subpath = pathname.substring(6); // strip '/tasks'
      return withCors(await handleTasksRoute(req, subpath));
    }

    // Habits routes
    if (pathname === "/habits" || pathname.startsWith("/habits/")) {
      const subpath = pathname.substring(7); // strip '/habits'
      return withCors(await handleHabitsRoute(req, subpath));
    }

    // Calendar routes
    if (pathname === "/calendar" || pathname.startsWith("/calendar/")) {
      const subpath = pathname.substring(9); // strip '/calendar'
      return withCors(await handleCalendarRoute(req, subpath));
    }

    // Settings routes
    if (pathname === "/settings" || pathname.startsWith("/settings/")) {
      const subpath = pathname.substring(9); // strip '/settings'
      return withCors(await handleSettingsRoute(req, subpath));
    }

    // AI routes
    if (pathname === "/ai" || pathname.startsWith("/ai/")) {
      const subpath = pathname.substring(3); // strip '/ai'
      return withCors(await handleAiRoute(req, subpath));
    }

    // Email routes
    if (pathname === "/email" || pathname.startsWith("/email/")) {
      const subpath = pathname.substring(6); // strip '/email'
      return withCors(await handleEmailRoute(req, subpath));
    }

    return withCors(
      new Response(JSON.stringify({ error: `Not Found: ${url.pathname} (normalized: ${pathname})` }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      })
    );
  } catch (err: any) {
    if (err instanceof Response) {
      return withCors(err);
    }
    console.error("Unhandled Edge Function error:", err);
    return withCors(
      new Response(
        JSON.stringify({
          error: "Internal Edge Function Error",
          message: err.message,
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      )
    );
  }
});
