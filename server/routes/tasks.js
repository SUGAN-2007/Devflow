import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { sendTaskNotification } from '../services/emailService.js';
import { syncTask } from '../services/ragIngestionService.js';

const router = express.Router();

function getDefaultAssignee(user) {
  if (!user) return 'ME';
  const name = user.user_metadata?.full_name || user.user_metadata?.name;
  if (name) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }
  const username = user.user_metadata?.preferred_username || user.user_metadata?.user_name;
  if (username) return username.slice(0, 2).toUpperCase();
  if (user.email) return user.email.slice(0, 2).toUpperCase();
  return 'ME';
}

// Get all tasks for user
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', req.user.id);
      
    if (error) throw error;
    const defaultAssignee = getDefaultAssignee(req.user);
    const formatted = (data || []).map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      colId: t.col_id || t.colId || 'todo',
      tags: t.tags || [],
      assignee: t.assignee || defaultAssignee,
      due_date: t.due_date,
      createdAt: t.created_at || t.createdAt || new Date().toISOString(),
    }));
    res.json(formatted);
  } catch (err) {
    console.error('Error fetching tasks:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

async function assertTaskOwnership(ids, userId) {
  const validIds = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
  if (validIds.length === 0) return true;

  const { data: existing, error } = await supabase
    .from('tasks')
    .select('id, user_id')
    .in('id', validIds);

  if (error) throw error;
  return !(existing || []).some((row) => row.user_id !== userId);
}

router.post('/', authMiddleware, async (req, res) => {
  const defaultAssignee = getDefaultAssignee(req.user);
  const { id, title, priority, colId, col_id, tags = [], assignee = defaultAssignee, due_date } = req.body;
  const finalColId = colId || col_id || 'todo';
  try {
    if (id && !(await assertTaskOwnership(id, req.user.id))) {
      return res.status(403).json({ error: 'Forbidden: Task belongs to another user' });
    }

    const { data, error } = await supabase
      .from('tasks')
      .upsert([
        { id, user_id: req.user.id, title, priority, col_id: finalColId, tags, assignee, due_date }
      ], { onConflict: 'id' })
      .select()
      .single();
      
    if (error) throw error;

    // Send email notification via Brevo if enabled in user settings
    try {
      const { data: userSettings } = await supabase
        .from('settings')
        .select('email_notifications')
        .eq('user_id', req.user.id)
        .maybeSingle();

      const notifPrefs = userSettings?.email_notifications || {};
      const masterEnabled = notifPrefs.masterEnabled !== false;
      const tasksEnabled = notifPrefs.tasksEmail !== false;
      const targetEmail = notifPrefs.targetEmail || req.user?.email;

      if (targetEmail && masterEnabled && tasksEnabled) {
        sendTaskNotification(data, targetEmail)
          .catch(e => console.warn('Failed to send task email notification:', e.message));
      }
    } catch (prefErr) {
      if (req.user?.email) {
        sendTaskNotification(data, req.user.email)
          .catch(e => console.warn('Failed to send task email notification:', e.message));
      }
    }

    // Silently index into RAG — non-blocking
    syncTask(req.user.id, data).catch(e => console.warn('[RAG] Task index failed:', e.message));

    res.status(201).json({
      id: data.id,
      title: data.title,
      priority: data.priority,
      colId: data.col_id || 'todo',
      tags: data.tags || [],
      assignee: data.assignee || defaultAssignee,
      due_date: data.due_date,
      createdAt: data.created_at || new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error creating task:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update task
router.put('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { title, priority, colId, tags, assignee, due_date } = req.body;
  try {
    const { data, error } = await supabase
      .from('tasks')
      .update({ title, priority, col_id: colId, tags, assignee, due_date })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select()
      .single();
      
    if (error) throw error;
    // Re-index updated task into RAG — non-blocking
    syncTask(req.user.id, data).catch(e => console.warn('[RAG] Task re-index failed:', e.message));
    res.json(data);
  } catch (err) {
    console.error('Error updating task:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete task
router.delete('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id);
      
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting task:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/sync', authMiddleware, async (req, res) => {
  const { tasks = [] } = req.body;
  const defaultAssignee = getDefaultAssignee(req.user);
  try {
    if (tasks.length > 0) {
      const rows = tasks.map(t => ({
        id: t.id,
        user_id: req.user.id,
        title: t.title,
        priority: t.priority,
        col_id: t.colId || 'todo',
        tags: t.tags || [],
        assignee: t.assignee || defaultAssignee,
        due_date: t.due_date || null
      }));

      const incomingIds = rows.map(r => r.id);
      if (!(await assertTaskOwnership(incomingIds, req.user.id))) {
        return res.status(403).json({ error: 'Forbidden: One or more tasks belong to another user' });
      }

      // Upsert: insert or update on conflict — avoids duplicate key errors
      // from concurrent syncs or re-syncing already-existing IDs
      const { data, error } = await supabase
        .from('tasks')
        .upsert(rows, { onConflict: 'id' })
        .select();

      if (error) throw error;

      // Remove tasks from DB that are no longer in the local list
      await supabase
        .from('tasks')
        .delete()
        .eq('user_id', req.user.id)
        .not('id', 'in', `(${incomingIds.join(',')})`);

      return res.json(data);
    }

    // No tasks — wipe all for this user
    await supabase
      .from('tasks')
      .delete()
      .eq('user_id', req.user.id);

    res.json([]);
  } catch (err) {
    console.error('Error syncing tasks:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
