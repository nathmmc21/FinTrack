import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { db } from './db/database';
import { errorHandler } from './middleware/error.middleware';

import authRoutes from './routes/auth.routes';
import accountsRoutes from './routes/accounts.routes';
import transactionsRoutes from './routes/transactions.routes';
import budgetsRoutes from './routes/budgets.routes';
import goalsRoutes from './routes/goals.routes';
import categoriesRoutes from './routes/categories.routes';
import aiRoutes from './routes/ai.routes';
import dashboardRoutes from './routes/dashboard.routes';
import adminRoutes from './routes/admin.routes';
import docsRoutes from './routes/docs.routes';

const LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  const configured = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (configured.includes('*') || configured.includes(origin)) {
    return true;
  }
  if (env.NODE_ENV !== 'production' && LAN_ORIGIN_REGEX.test(origin)) {
    return true;
  }
  return false;
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  if (env.NODE_ENV === 'production') {
    app.use((req, res, next) => {
      if (req.headers['x-forwarded-proto'] === 'http' && req.headers.host) {
        res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
        return;
      }
      next();
    });
  }

  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      strictTransportSecurity: {
        maxAge: 31536000,
        includeSubDomains: true,
      },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'wasm-unsafe-eval'", 'blob:', 'https://cdn.jsdelivr.net', 'https://accounts.google.com'],
          workerSrc: ["'self'", 'blob:', 'https://cdn.jsdelivr.net'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          frameSrc: ["'self'", 'https://accounts.google.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://lh3.googleusercontent.com'],
          mediaSrc: ["'self'", 'blob:'],
          connectSrc: ["'self'", 'https:', 'http:', 'blob:', 'data:', 'https://accounts.google.com'],
        },
      },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', service: 'FinTrack API', dbDriver: env.DB_DRIVER, timestamp: new Date().toISOString() });
    } catch (err) {
      res.status(503).json({ status: 'error', message: String(err) });
    }
  });

  app.use('/api/docs', docsRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/accounts', accountsRoutes);
  app.use('/api/transactions', transactionsRoutes);
  app.use('/api/budgets', budgetsRoutes);
  app.use('/api/goals', goalsRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/admin', adminRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API endpoint not found' } });
  });

  const setNoCacheHeaders = (res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  };

  const indexHtmlPath = path.join(env.FRONTEND_DIST_DIR, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(
      express.static(env.FRONTEND_DIST_DIR, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            setNoCacheHeaders(res);
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      setNoCacheHeaders(res);
      res.sendFile(indexHtmlPath);
    });
  } else {
    app.use((_req, res) => {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
    });
  }

  app.use(errorHandler);

  return app;
}
