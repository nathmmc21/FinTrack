import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors';

interface PgLikeError {
  code?: string;
  message?: string;
  detail?: string;
  constraint?: string;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  const pgErr = err as PgLikeError;
  if (pgErr && typeof pgErr === 'object' && pgErr.code) {
    if (pgErr.code === '23505') {
      res.status(409).json({
        error: {
          code: 'DUPLICATE_RECORD',
          message: pgErr.detail || 'A record with these unique values already exists.',
        },
      });
      return;
    }
    if (pgErr.code === '23503' || pgErr.code === '23514' || pgErr.code === '22P02') {
      res.status(400).json({
        error: {
          code: 'DATABASE_CONSTRAINT_ERROR',
          message: pgErr.message || 'Invalid reference or constraint violation.',
        },
      });
      return;
    }
    if (pgErr.code === 'P0001') {
      res.status(400).json({
        error: {
          code: 'BUSINESS_RULE_VIOLATION',
          message: pgErr.message || 'Database procedure validation failed.',
        },
      });
      return;
    }
  }

  console.error('[API Error]', err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred.',
    },
  });
}
