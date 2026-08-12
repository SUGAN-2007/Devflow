import dotenv from 'dotenv';
dotenv.config();
import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

import authRoutes from './routes/auth.js';
import githubRoutes from './routes/github.js';
import notesRoutes from './routes/notes.js';
import tasksRoutes from './routes/tasks.js';
import habitsRoutes from './routes/habits.js';
import aiRoutes from './routes/ai.js';
import settingsRoutes from './routes/settings.js';
import calendarRoutes from './routes/calendar.js';
import { requireToken } from './middleware/authMiddleware.js';

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/github', requireToken, githubRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api/habits', habitsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/calendar', calendarRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'GitLytics API is running' });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
