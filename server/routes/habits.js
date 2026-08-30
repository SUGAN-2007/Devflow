import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = express.Router();

// Get all habits for user
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('habits')
      .select('*')
      .eq('user_id', req.user.id);
      
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    console.error('Error fetching habits:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create habit
router.post('/', authMiddleware, async (req, res) => {
  const { id, name, color, emoji, target, completions = [] } = req.body;
  try {
    const { data, error } = await supabase
      .from('habits')
      .insert([
        { id, user_id: req.user.id, name, color, emoji, target, completions }
      ])
      .select()
      .single();
      
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    console.error('Error creating habit:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update habit
router.put('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { name, color, emoji, target, completions } = req.body;
  try {
    const { data, error } = await supabase
      .from('habits')
      .update({ name, color, emoji, target, completions })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select()
      .single();
      
    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error('Error updating habit:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete habit
router.delete('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('habits')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id);
      
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting habit:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Bulk sync habits
router.post('/sync', authMiddleware, async (req, res) => {
  const { habits = [] } = req.body;
  try {
    // Delete existing habits for user
    await supabase
      .from('habits')
      .delete()
      .eq('user_id', req.user.id);
      
    // Insert new habits if any
    if (habits.length > 0) {
      const rows = habits.map(h => ({
        id: h.id,
        user_id: req.user.id,
        name: h.name,
        color: h.color,
        emoji: h.emoji,
        target: h.target,
        completions: h.completions || []
      }));
      
      const { data, error } = await supabase
        .from('habits')
        .insert(rows)
        .select();
        
      if (error) throw error;
      return res.json(data);
    }
    
    res.json([]);
  } catch (err) {
    console.error('Error syncing habits:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
