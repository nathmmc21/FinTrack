import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { AppError } from '../utils/errors';

type ValidationTarget = 'body' | 'query' | 'params';

export function validate(schema: ZodSchema, target: ValidationTarget = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse(req[target]);
      (req as any)[target] = parsed;
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.errors.map((e) => ({ path: e.path.join('.'), message: e.message }));
        const first = details[0];
        const message = first
          ? first.path
            ? `${first.path}: ${first.message}`
            : first.message
          : 'Request validation failed';
        return next(new AppError(400, 'VALIDATION_ERROR', message, details));
      }
      next(err);
    }
  };
}
