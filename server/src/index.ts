import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import { config } from './config/index.js';
import routes from './routes/index.js';
import { errorHandler } from './middleware/error.js';

const app = express();

export function isOriginAllowed(
  origin: string | undefined,
  options: { nodeEnv: string; corsOrigins: string[]; corsPreviewOrigins: string[] } = config
): boolean {
  // Allow requests with no origin (like mobile apps, curl, health checks)
  if (!origin) return true;

  // Exact match in configured production or explicitly approved preview origins
  if (options.corsOrigins.includes(origin) || options.corsPreviewOrigins.includes(origin)) {
    return true;
  }

  // Allow localhost in development only (strict hostname check)
  if (options.nodeEnv === 'development') {
    try {
      const parsed = new URL(origin);
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

// Security Middleware
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Logging & Body Parsers
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health Check
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api', routes);

// Global Error Handler
app.use(errorHandler);

import { WebPushService } from './services/webPushService.js';
import { SchedulerService } from './services/schedulerService.js';

const server = app.listen(config.port, () => {
  console.log(`🚀 Finance ERP Backend running in ${config.nodeEnv} mode on port ${config.port}`);
  
  // Initialize Web Push VAPID & Financial Reminders Scheduler
  WebPushService.initialize();
  SchedulerService.initScheduler();
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  SchedulerService.stopScheduler();
  server.close(() => {
    console.log('HTTP server closed');
  });
});

export default app;
