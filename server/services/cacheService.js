import NodeCache from 'node-cache';

// stdTTL: 300s (5 minutes), checkperiod: 60s
const cache = new NodeCache({ stdTTL: 300, checkperiod: 60 });

export const getCache = (key) => cache.get(key);
export const setCache = (key, val, ttl = 300) => cache.set(key, val, ttl);
export const deleteCache = (key) => cache.del(key);
export const deleteCacheByPrefix = (prefix) => {
  const keys = cache.keys().filter((k) => k.startsWith(prefix));
  if (keys.length > 0) {
    cache.del(keys);
  }
};

export default cache;
