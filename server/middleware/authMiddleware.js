import { supabase } from '../supabase.js';

export async function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Access token is required' });
  }

  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: Authentication failed' });
  }
}

/**
 * Middleware for GitHub API routes — validates that the x-provider-token header
 * (GitHub OAuth token) is present. Does NOT require a Supabase JWT since GitHub
 * routes speak directly to the GitHub API using the provider token.
 */
export function requireToken(req, res, next) {
  const token = req.headers['x-provider-token'];
  if (!token) {
    return res.status(401).json({
      error: 'GitHub provider token required. Please log in with GitHub.',
    });
  }
  req.providerToken = token;
  next();
}
