import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { sendCalendarEventNotification } from '../services/emailService.js';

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
    res.status(500).json({ error: 'Internal server error' });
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

    // Send email notification via Brevo if enabled in user settings
    try {
      const { data: userSettings } = await supabase
        .from('settings')
        .select('email_notifications')
        .eq('user_id', req.user.id)
        .maybeSingle();

      const notifPrefs = userSettings?.email_notifications || {};
      const masterEnabled = notifPrefs.masterEnabled !== false;
      const calendarEnabled = notifPrefs.calendarEmail !== false;
      const targetEmail = notifPrefs.targetEmail || req.user?.email || 'sugan.nerd@gmail.com';

      if (masterEnabled && calendarEnabled) {
        sendCalendarEventNotification(data, targetEmail)
          .catch(e => console.warn('Failed to send calendar email notification:', e.message));
      }
    } catch (prefErr) {
      // Default to sending if settings lookup fails
      sendCalendarEventNotification(data, req.user?.email || 'sugan.nerd@gmail.com')
        .catch(e => console.warn('Failed to send calendar email notification:', e.message));
    }

    res.status(201).json(data);
  } catch (err) {
    console.error('Error creating event:', err.message);
    res.status(500).json({ error: 'Internal server error' });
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
    res.status(500).json({ error: 'Internal server error' });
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
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
