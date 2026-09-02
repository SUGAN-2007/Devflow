import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { syncNote } from '../services/ragIngestionService.js';

const router = express.Router();

// Get all notes for user
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .eq('user_id', req.user.id)
      .order('updated_at', { ascending: false });
      
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    console.error('Error fetching notes:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create note
router.post('/', authMiddleware, async (req, res) => {
  const { id, title, content, preview, tags = ['general'] } = req.body;
  try {
    const { data, error } = await supabase
      .from('notes')
      .insert([
        { id, user_id: req.user.id, title, content, preview, tags }
      ])
      .select()
      .single();
      
    if (error) throw error;
    // Silently index into RAG — non-blocking, never affects the response
    syncNote(req.user.id, data).catch(e => console.warn('[RAG] Note index failed:', e.message));
    res.status(201).json(data);
  } catch (err) {
    console.error('Error creating note:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update note
router.put('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { title, content, preview, tags } = req.body;
  try {
    const { data, error } = await supabase
      .from('notes')
      .update({ title, content, preview, tags, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select()
      .single();
      
    if (error) throw error;
    // Re-index updated note into RAG — non-blocking
    syncNote(req.user.id, data).catch(e => console.warn('[RAG] Note re-index failed:', e.message));
    res.json(data);
  } catch (err) {
    console.error('Error updating note:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete note
router.delete('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('notes')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id);
      
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting note:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
