import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = express.Router();

// Get settings for user
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('settings')
      .select('*')
      .eq('user_id', req.user.id)
      .maybeSingle();
      
    if (error) throw error;
    res.json(data || {});
  } catch (err) {
    console.error('Error fetching settings:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update/upsert settings
router.post('/', authMiddleware, async (req, res) => {
  const { theme, accent, fontSize, reduceMotion, aiSummary, habitLogs, openrouterApiKey, emailNotifications } = req.body;
  try {
    // Fetch existing settings first to prevent overwriting
    const { data: existing } = await supabase
      .from('settings')
      .select('*')
      .eq('user_id', req.user.id)
      .maybeSingle();

    const updateObj = {
      user_id: req.user.id,
      theme: theme !== undefined ? theme : (existing?.theme || 'dark'),
      accent: accent !== undefined ? accent : (existing?.accent || '#4FC3F7'),
      font_size: fontSize !== undefined ? fontSize : (existing?.font_size || 'medium'),
      reduce_motion: reduceMotion !== undefined ? reduceMotion : (existing?.reduce_motion !== undefined ? existing.reduce_motion : false),
      ai_summary: aiSummary !== undefined ? aiSummary : (existing?.ai_summary || null),
      habit_logs: habitLogs !== undefined ? habitLogs : (existing?.habit_logs || {}),
      openrouter_api_key: openrouterApiKey !== undefined ? openrouterApiKey : (existing?.openrouter_api_key || null),
      ...(emailNotifications !== undefined ? { email_notifications: emailNotifications } : existing?.email_notifications ? { email_notifications: existing.email_notifications } : {})
    };

    try {
      const { data, error } = await supabase
        .from('settings')
        .upsert(updateObj, { onConflict: 'user_id' })
        .select()
        .single();
        
      if (error) throw error;
      return res.json(data);
    } catch (dbErr) {
      // If email_notifications column doesn't exist in Supabase schema, try without it
      delete updateObj.email_notifications;
      const { data, error } = await supabase
        .from('settings')
        .upsert(updateObj, { onConflict: 'user_id' })
        .select()
        .single();

      if (error) throw error;
      return res.json({ ...data, email_notifications: emailNotifications });
    }
  } catch (err) {
    console.error('Error updating settings:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
