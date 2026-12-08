import { supabase } from "../supabase.ts";

export interface AuthUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, any>;
  app_metadata?: Record<string, any>;
}

export async function authenticateUser(req: Request): Promise<AuthUser> {
  const authHeader = req.headers.get("authorization");
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    throw new Response(
      JSON.stringify({ error: "Unauthorized: Access token is required" }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      throw new Response(
        JSON.stringify({ error: "Unauthorized: Invalid token" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }
    return user as AuthUser;
  } catch (err: any) {
    if (err instanceof Response) throw err;
    throw new Response(
      JSON.stringify({ error: "Unauthorized: Authentication failed" }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }
}

export async function getOptionalUser(req: Request): Promise<AuthUser | null> {
  const authHeader = req.headers.get("authorization");
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return null;

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user as AuthUser;
  } catch {
    return null;
  }
}

export function requireProviderToken(req: Request): string {
  const token = req.headers.get("x-provider-token");
  if (!token) {
    throw new Response(
      JSON.stringify({
        error: "GitHub provider token required. Please log in with GitHub.",
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }
  return token;
}
