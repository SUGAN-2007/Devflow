import dotenv from 'dotenv';
dotenv.config();
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

const app = express();
const PORT = process.env.PORT || 5000;
app.set('trust proxy', 1);

// HTTP security headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// CORS configuration — strict in production, permissive for local dev/Vercel
const isProduction = process.env.NODE_ENV === 'production';
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map(o => o.trim()).filter(Boolean)
  : (isProduction ? [] : [
    'http://localhost:3000',
    'http://localhost:3010',
    'http://localhost:4173',
    'http://localhost:5173',
    'http://localhost:8080',
  ]);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, server-to-server)
    if (!origin) return callback(null, true);

    if (isProduction) {
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    }

    if (
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin) ||
      origin.endsWith('.vercel.app') ||
      /^https?:\/\/localhost(:\d+)?$/.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
}));

app.use(express.json({ limit: '1mb' }));

// In-memory rate limiting middleware factory
function createRateLimiter(maxRequests, windowMs = 60 * 1000) {
  const store = new Map();
  return (req, res, next) => {
    const ip = req.ip || req.headers['x-forwarded-for'] || 'anonymous';
    const now = Date.now();

    const record = store.get(ip);
    if (!record || now > record.resetTime) {
      store.set(ip, { count: 1, resetTime: now + windowMs });
    } else {
      record.count += 1;
    }

    if (store.size > 1000) {
      for (const [key, entry] of store.entries()) {
        if (now > entry.resetTime) store.delete(key);
      }
    }

    if (store.get(ip).count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }

    next();
  };
}

const aiRateLimiter = createRateLimiter(20, 60 * 1000);
const strictRateLimiter = createRateLimiter(5, 60 * 1000);

import authRoutes from './routes/auth.js';
import githubRoutes from './routes/github.js';
import notesRoutes from './routes/notes.js';
import tasksRoutes from './routes/tasks.js';
import habitsRoutes from './routes/habits.js';
import aiRoutes from './routes/ai.js';
import settingsRoutes from './routes/settings.js';
import calendarRoutes from './routes/calendar.js';
import emailRoutes from './routes/email.js';
import { requireToken } from './middleware/authMiddleware.js';

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/github', requireToken, githubRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api/habits', habitsRoutes);
app.use('/api/ai/verify-key', strictRateLimiter);
app.use('/api/ai', aiRateLimiter, aiRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/email', strictRateLimiter, emailRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'GitLytics API is running' });
});
app.get('/', (req, res) => {
  res.json({ message: 'Hi, I am Gitlytics' });
});

// 404 Handler for unhandled routes
app.use((req, res, next) => {
  res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
});

// Global Express Error Handler
app.use((err, req, res, next) => {
  console.error('[Unhandled Express Error]:', err);
  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
    error: statusCode === 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message || 'An unexpected error occurred'
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
