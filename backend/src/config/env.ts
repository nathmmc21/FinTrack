import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  HOST: process.env.HOST || '0.0.0.0',
  PORT: Number(process.env.PORT || 4000),
  HTTPS_MODE: process.env.HTTPS as 'true' | 'false' | undefined,
  SSL_KEY_PATH: process.env.SSL_KEY_PATH || path.resolve(__dirname, '../../../certs/key.pem'),
  SSL_CERT_PATH: process.env.SSL_CERT_PATH || path.resolve(__dirname, '../../../certs/cert.pem'),
  FRONTEND_DIST_DIR: path.resolve(__dirname, '../../../frontend/dist'),
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'https://localhost:5173,http://localhost:5173',
  DB_DRIVER: (process.env.DB_DRIVER || (process.env.DATABASE_URL ? 'pg' : 'pglite')) as 'pglite' | 'pg',
  PGLITE_DATA_DIR: path.resolve(__dirname, '../../', process.env.PGLITE_DATA_DIR || './data/pgdata'),
  DATABASE_URL: process.env.DATABASE_URL || '',
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'fintrack-dev-access-secret-change-in-prod-2026',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'fintrack-dev-refresh-secret-change-in-prod-2026',
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_DAYS: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: Number(process.env.SMTP_PORT || 587),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || 'FinTrack <no-reply@fintrack.app>',
  EMAIL_WEBHOOK_URL: process.env.EMAIL_WEBHOOK_URL || '',
  EMAIL_WEBHOOK_SECRET: process.env.EMAIL_WEBHOOK_SECRET || '',
  BREVO_API_KEY: process.env.BREVO_API_KEY || '',
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
};
