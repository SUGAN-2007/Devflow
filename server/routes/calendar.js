import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = express.Router();

// Get all events for user
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('user_id', req.user.id);
      
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    console.error('Error fetching events:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Create event
router.post('/', authMiddleware, async (req, res) => {
  const { id, title, description = '', event_date, start_time = '', end_time = '' } = req.body;
  if (!title || !event_date) {
    return res.status(400).json({ error: 'Title and event_date are required' });
  }
  try {
    const { data, error } = await supabase
      .from('events')
      .insert([
        { id: id || `e${Date.now()}`, user_id: req.user.id, title, description, event_date, start_time, end_time }
      ])
      .select()
      .single();
      
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    console.error('Error creating event:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Update event
router.put('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { title, description = '', event_date, start_time = '', end_time = '' } = req.body;
  if (!title || !event_date) {
    return res.status(400).json({ error: 'Title and event_date are required' });
  }
  try {
    const { data, error } = await supabase
      .from('events')
      .update({ title, description, event_date, start_time, end_time })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select()
      .single();
      
    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error('Error updating event:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Delete event
router.delete('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('events')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id);
      
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting event:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;
