import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = express.Router();

// Get all tasks for user
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', req.user.id);
      
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    console.error('Error fetching tasks:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Create task
router.post('/', authMiddleware, async (req, res) => {
  const { id, title, priority, colId, tags = [], assignee = 'JD', due_date } = req.body;
  try {
    const { data, error } = await supabase
      .from('tasks')
      .insert([
        { id, user_id: req.user.id, title, priority, col_id: colId, tags, assignee, due_date }
      ])
      .select()
      .single();
      
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    console.error('Error creating task:', err.message);
    res.status(500).json({ error: err.message });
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
    res.json(data);
  } catch (err) {
    console.error('Error updating task:', err.message);
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
  }
});

// Bulk sync tasks
router.post('/sync', authMiddleware, async (req, res) => {
  const { tasks = [] } = req.body;
  try {
    if (tasks.length > 0) {
      const rows = tasks.map(t => ({
        id: t.id,
        user_id: req.user.id,
        title: t.title,
        priority: t.priority,
        col_id: t.colId || 'todo',
        tags: t.tags || [],
        assignee: t.assignee || 'JD',
        due_date: t.due_date || null
      }));

      // Upsert: insert or update on conflict — avoids duplicate key errors
      // from concurrent syncs or re-syncing already-existing IDs
      const { data, error } = await supabase
        .from('tasks')
        .upsert(rows, { onConflict: 'id' })
        .select();

      if (error) throw error;

      // Remove tasks from DB that are no longer in the local list
      const incomingIds = rows.map(r => r.id);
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
    res.status(500).json({ error: err.message });
  }
});

export default router;
