import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../supabase';

/**
 * Cache key prefix and utility functions for SWR
 */
export const CACHE_PREFIX = 'gl_cache_';

export function getCacheKey(userId, dataType) {
  const cleanUser = userId || 'anon';
  return `${CACHE_PREFIX}${cleanUser}_${dataType}`;
}

export function getSWRCache(key, ttlMs = null) {
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.data === undefined) return null;

    // Optional TTL check: if ttlMs is provided and data exceeds it, consider it stale
    if (ttlMs && parsed.timestamp && (Date.now() - parsed.timestamp > ttlMs)) {
      return null;
    }
    return parsed.data;
  } catch (err) {
    console.warn('[SWR] getCache parse error for key:', key, err);
    return null;
  }
}

export function setSWRCache(key, data) {
  if (!key || typeof window === 'undefined') return;
  try {
    const payload = {
      data,
      timestamp: Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch (err) {
    console.warn('[SWR] setCache error for key:', key, err);
  }
}

export function invalidateCache(keyOrDataType, userId = null) {
  if (typeof window === 'undefined') return;
  try {
    if (keyOrDataType.startsWith(CACHE_PREFIX)) {
      localStorage.removeItem(keyOrDataType);
      return;
    }
    if (userId) {
      localStorage.removeItem(`${CACHE_PREFIX}${userId}_${keyOrDataType}`);
    } else {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX) && k.endsWith(`_${keyOrDataType}`)) {
          localStorage.removeItem(k);
        }
      }
    }
  } catch (err) {
    console.warn('[SWR] invalidateCache error:', err);
  }
}

export function clearAllUserCache() {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch (err) {
    console.warn('[SWR] clearAllUserCache error:', err);
  }
}

export function useUserId() {
  const [userId, setUserId] = useState(() => {
    try {
      const authKey = Object.keys(localStorage).find((k) => k.includes('-auth-token'));
      if (authKey) {
        const parsed = JSON.parse(localStorage.getItem(authKey));
        if (parsed?.user?.id) return parsed.user.id;
      }
    } catch {}
    return 'user';
  });

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.id) {
        setUserId(session.user.id);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      if (session?.user?.id) {
        setUserId(session.user.id);
      }
    });

    return () => subscription?.unsubscribe();
  }, []);

  return userId;
}

/**
 * Custom Stale-While-Revalidate (SWR) hook
 * 
 * @param {string|null} key - localStorage cache key (gl_cache_{userId}_{dataType})
 * @param {Function} fetcher - async function returning fresh data
 * @param {Object} options - { ttl: number in ms, revalidateOnFocus: boolean, retryInterval: number, initialData: any }
 */
export function useSWR(key, fetcher, options = {}) {
  const {
    ttl = 5 * 60 * 1000, // 5 minutes default
    revalidateOnFocus = true,
    retryInterval = 30000, // 30s auto-retry on failure
    initialData = null,
  } = options;

  // 1. Read localStorage synchronously on mount
  const [data, setData] = useState(() => {
    if (!key) return initialData;
    const cached = getSWRCache(key);
    return cached !== null ? cached : initialData;
  });

  const [loading, setLoading] = useState(() => {
    if (!key) return true;
    const cached = getSWRCache(key);
    return cached === null;
  });

  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState(null);
  const [syncError, setSyncError] = useState(false);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const retryTimerRef = useRef(null);
  const isMountedRef = useRef(true);

  const revalidate = useCallback(
    async (isBackground = true) => {
      if (!key || !fetcherRef.current) return;

      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      setUpdating(true);
      setError(null);
      setSyncError(false);

      try {
        const freshData = await fetcherRef.current();
        if (!isMountedRef.current) return;

        if (freshData !== undefined && freshData !== null) {
          setData(freshData);
          setSWRCache(key, freshData);
        }
        setLoading(false);
        setUpdating(false);
        setSyncError(false);
        setError(null);
      } catch (err) {
        if (!isMountedRef.current) return;
        console.warn(`[SWR] Background fetch failed for key: ${key}`, err.message || err);
        setError(err);
        setSyncError(true);
        setUpdating(false);

        // Keep cached data visible; only clear loading state if no cache
        const cached = getSWRCache(key);
        if (cached === null) {
          setLoading(false);
        }

        // Auto retry after 30 seconds
        if (retryInterval > 0) {
          retryTimerRef.current = setTimeout(() => {
            if (isMountedRef.current) {
              revalidate(true);
            }
          }, retryInterval);
        }
      }
    },
    [key, retryInterval]
  );

  // Synchronize on key change or initial mount
  useEffect(() => {
    isMountedRef.current = true;
    if (!key) {
      setLoading(true);
      return;
    }

    // Step 1: Read cache immediately
    const cached = getSWRCache(key);
    if (cached !== null) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    // Step 2: Fetch fresh in background
    revalidate(true);

    return () => {
      isMountedRef.current = false;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
    };
  }, [key, revalidate]);

  // Revalidate on tab focus
  useEffect(() => {
    if (!revalidateOnFocus || !key) return;

    const onFocus = () => {
      revalidate(true);
    };

    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [key, revalidateOnFocus, revalidate]);

  // Manual mutate helper
  const mutate = useCallback(
    (updater, shouldRevalidate = false) => {
      setData((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (key && next !== undefined && next !== null) {
          setSWRCache(key, next);
        }
        return next;
      });
      if (shouldRevalidate) {
        revalidate(true);
      }
    },
    [key, revalidate]
  );

  return {
    data,
    loading,
    updating,
    error,
    syncError,
    refresh: () => revalidate(false),
    mutate,
  };
}

export default useSWR;
