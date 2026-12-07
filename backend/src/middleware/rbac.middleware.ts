import { Request, Response, NextFunction } from 'express';
import { RoleName } from './auth.middleware';
import { Errors } from '../utils/errors';

export function requireRole(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(Errors.unauthorized());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        Errors.forbidden(
          `Role '${req.user.role}' is not authorized to access this endpoint. Required: ${allowedRoles.join(' or ')}.`
        )
      );
    }
    next();
  };
}
