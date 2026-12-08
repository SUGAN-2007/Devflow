import express from 'express';
import {
  sendEmail,
  sendCalendarEventNotification,
  sendTaskNotification,
  sendHabitReminderNotification,
  sendGitHubReportNotification
} from '../services/emailService.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = express.Router();
router.use(authMiddleware);

// POST /api/email/send-test - Send test connection email
router.post('/send-test', async (req, res) => {
  const { recipientEmail } = req.body;
  if (!recipientEmail) {
    return res.status(400).json({ success: false, error: 'recipientEmail is required' });
  }
  try {
    const toName = req.body.toName || req.body.name || (recipientEmail.split('@')[0]) || 'Developer';
    const result = await sendEmail({
      to: recipientEmail,
      toName,
      subject: 'GitLytics - Brevo Email Connection Verification',
      htmlContent: `
        <div style="font-family: -apple-system, sans-serif; max-width: 500px; margin: 0 auto; background: #0d0d0f; color: #e2e8f0; border-radius: 14px; padding: 24px; border: 1px solid #27272b;">
          <h2 style="color: #4FC3F7; margin-top: 0;">⚡ Brevo Email Connected!</h2>
          <p style="font-size: 14px; color: #cbd5e1; line-height: 1.5;">
            Your Brevo transactional email integration for <strong>GitLytics</strong> is active and connected.
          </p>
          <div style="background: #161619; padding: 12px; border-radius: 8px; border: 1px solid #27272b; font-size: 12px; color: #A5D6A7;">
            ✔ Instant notifications enabled for Calendar Events<br/>
            ✔ Instant notifications enabled for Kanban Tasks<br/>
            ✔ Habit Tracker daily fill reminders<br/>
            ✔ On-demand GitHub Analytics email reports
          </div>
          <p style="font-size: 11px; color: #64748b; margin-bottom: 0; margin-top: 16px;">
            Target Email: ${recipientEmail} | Sent via GitLytics API
          </p>
        </div>
      `
    });

    if (result.success) {
      res.json({ success: true, message: `Test email sent successfully to ${recipientEmail}`, messageId: result.messageId });
    } else {
      res.status(500).json({ success: false, error: result.error });
    }
  } catch (err) {
    console.error('Error sending test email:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/email/send-dummy-calendar - Send dummy calendar reminder
router.post('/send-dummy-calendar', async (req, res) => {
  const { recipientEmail, leadTimeShort = '15_min', leadTimeDays = '1_day' } = req.body;
  if (!recipientEmail) {
    return res.status(400).json({ success: false, error: 'recipientEmail is required' });
  }
  const now = new Date();
  const nextHour = new Date(now.getTime() + 60 * 60 * 1000);
  const dummyEvent = {
    title: req.body.title || 'Sprint Planning & Architecture Sync',
    event_date: req.body.event_date || now.toISOString().split('T')[0],
    start_time: req.body.start_time || now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    end_time: req.body.end_time || nextHour.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    description: req.body.description || 'Review Q3 roadmap, assign backend tasks, and align on API schema updates.'
  };

  const shortLabel = leadTimeShort !== 'disabled' ? `${leadTimeShort.replace('_', ' ')} before` : 'short-term disabled';
  const daysLabel = leadTimeDays !== 'disabled' ? `${leadTimeDays.replace('_', ' ')} before` : 'advance notice disabled';
  const leadTimeLabel = `${shortLabel} & ${daysLabel}`;

  try {
    const result = await sendCalendarEventNotification(dummyEvent, recipientEmail, leadTimeLabel);
    if (result.success) {
      res.json({ success: true, message: `Dummy calendar reminder sent to ${recipientEmail}`, messageId: result.messageId, event: dummyEvent });
    } else {
      res.status(500).json({ success: false, error: result.error });
    }
  } catch (err) {
    console.error('Error sending dummy calendar reminder:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/email/send-dummy-task - Send dummy task reminder
router.post('/send-dummy-task', async (req, res) => {
  const { recipientEmail } = req.body;
  if (!recipientEmail) {
    return res.status(400).json({ success: false, error: 'recipientEmail is required' });
  }
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const dummyTask = {
    title: req.body.title || 'Deploy Brevo Email Notification Microservice',
    due_date: req.body.due_date || tomorrow,
    priority: req.body.priority || 'high',
    tags: req.body.tags || ['backend', 'email', 'production']
  };

  try {
    const result = await sendTaskNotification(dummyTask, recipientEmail);
    if (result.success) {
      res.json({ success: true, message: `Dummy task reminder sent to ${recipientEmail}`, messageId: result.messageId, task: dummyTask });
    } else {
      res.status(500).json({ success: false, error: result.error });
    }
  } catch (err) {
    console.error('Error sending dummy task reminder:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/email/send-habit-reminder - Send habit tracker fill reminder
router.post('/send-habit-reminder', async (req, res) => {
  const { recipientEmail, habits = [], completedCount, totalCount } = req.body;
  if (!recipientEmail) {
    return res.status(400).json({ success: false, error: 'recipientEmail is required' });
  }

  // If custom habits passed, use them; otherwise construct default dummy habits list
  const habitsList = habits.length > 0 ? habits : [
    { name: 'Sleep 7 hrs', emoji: '😴', done: true },
    { name: '3L Water', emoji: '💧', done: true },
    { name: '10,000 Steps', emoji: '🚶', done: false },
    { name: 'Workout 30 mins', emoji: '💪', done: false },
    { name: 'Read Documentation', emoji: '📖', done: false }
  ];

  const cCount = completedCount !== undefined ? completedCount : habitsList.filter(h => h.done).length;
  const tCount = totalCount !== undefined ? totalCount : habitsList.length;

  try {
    const result = await sendHabitReminderNotification({
      habits: habitsList,
      completedCount: cCount,
      totalCount: tCount,
      recipientEmail
    });

    if (result.success) {
      res.json({ success: true, message: `Habit tracker reminder sent to ${recipientEmail}`, messageId: result.messageId });
    } else {
      res.status(500).json({ success: false, error: result.error });
    }
  } catch (err) {
    console.error('Error sending habit reminder email:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/email/send-github-report - Send GitHub activity report
router.post('/send-github-report', async (req, res) => {
  const { profile = {}, repos = [], commits = [], summary = '', recipientEmail } = req.body;
  const username = req.body.username || profile?.name || profile?.login || (recipientEmail ? recipientEmail.split('@')[0] : 'Developer');
  if (!recipientEmail) {
    return res.status(400).json({ success: false, error: 'recipientEmail is required' });
  }
  try {
    const result = await sendGitHubReportNotification({
      username,
      profile,
      repos,
      commits,
      summary,
      recipientEmail
    });

    if (result.success) {
      res.json({ success: true, message: `GitHub report sent successfully to ${recipientEmail}`, messageId: result.messageId });
    } else {
      res.status(500).json({ success: false, error: result.error });
    }
  } catch (err) {
    console.error('Error sending GitHub report email:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
