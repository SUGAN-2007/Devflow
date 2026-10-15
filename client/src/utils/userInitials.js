/**
 * Dynamic User Initials, Avatar Coloring, and Greeting Utilities
 * Replaces all static/hardcoded names, initials, and greeting messages.
 */

const AVATAR_PALETTE = [
  'var(--color-accent-cyan)',
  'var(--color-accent-purple)',
  'var(--color-accent-green)',
  'var(--color-accent-orange)',
  'var(--color-accent-pink)',
];

/**
 * Extracts 1-2 uppercase initials from a name, username, or email.
 * E.g. "John Doe" -> "JD", "sugan2007" -> "SU", "alice.smith@dev.io" -> "AS"
 */
export function getUserInitials(str, fallback = 'ME') {
  if (!str || typeof str !== 'string') return fallback;
  const clean = str.trim().replace(/^@/, '');
  if (!clean) return fallback;

  // If email format, extract name portion
  if (clean.includes('@')) {
    const localPart = clean.split('@')[0];
    const parts = localPart.split(/[._-]+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return localPart.slice(0, 2).toUpperCase();
  }

  // If multi-word name
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  // Single word/handle: take first 2 chars
  return clean.slice(0, 2).toUpperCase();
}

/**
 * Deterministically computes an accent color for an avatar/initials tag.
 */
export function getAvatarColor(str) {
  if (!str || typeof str !== 'string') return AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_PALETTE.length;
  return AVATAR_PALETTE[index];
}

/**
 * Computes a dynamic greeting based on current hour of day.
 */
export function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Derives the best human display name from GitHub profile or Supabase user metadata.
 */
export function getDisplayName(profile, user) {
  return (
    profile?.name ||
    profile?.username ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.user_metadata?.preferred_username ||
    user?.user_metadata?.user_name ||
    (user?.email ? user.email.split('@')[0] : '') ||
    'there'
  );
}

/**
 * Derives user initials from either profile or user metadata.
 */
export function getCurrentUserInitials(profile, user, fallback = 'ME') {
  const candidate =
    profile?.name ||
    profile?.username ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.preferred_username ||
    user?.email ||
    fallback;
  return getUserInitials(candidate, fallback);
}
