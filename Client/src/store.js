/**
 * Shared localStorage store for cross-page data sharing.
 * Pages persist their data here; the Dashboard reads it.
 *
 * Keys:
 *   devflow_tasks   – array of { id, title, priority, done, colId }
 *   devflow_habits  – array of { id, name, color, completions[28] }
 */

const KEYS = {
  tasks: 'devflow_tasks',
  habits: 'devflow_habits',
};

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    // Dispatch a custom event so other tabs/components can react
    window.dispatchEvent(new StorageEvent('storage', { key }));
  } catch (e) {
    console.warn('devflow store write error', e);
  }
}

export const store = {
  getTasks: () => read(KEYS.tasks) || [],
  setTasks: (tasks) => write(KEYS.tasks, tasks),

  getHabits: () => read(KEYS.habits) || [],
  setHabits: (habits) => write(KEYS.habits, habits),

  KEYS,
};
