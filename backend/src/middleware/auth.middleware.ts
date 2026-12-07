import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { Errors } from '../utils/errors';
import { db } from '../db/database';

export type RoleName = 'user' | 'analyst' | 'admin';

export interface AuthUser {
  userId: string;
  email: string;
  fullName: string;
  role: RoleName;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: string;
  email: string;
  role: RoleName;
  fullName: string;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.fintrack_at) {
      token = req.cookies.fintrack_at;
    }

    if (!token) {
      return next(Errors.unauthorized('Missing access token'));
    }

    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtPayload;
    const result = await db.query<{
      user_id: string;
      email: string;
      full_name: string;
      role_name: RoleName;
      is_active: boolean;
    }>(
      `SELECT u.user_id, u.email, u.full_name, r.role_name, u.is_active
       FROM users u
       JOIN roles r ON r.role_id = u.role_id
       WHERE u.user_id = $1`,
      [decoded.sub]
    );

    if (result.rows.length === 0 || !result.rows[0].is_active) {
      return next(Errors.unauthorized('User account is inactive or no longer exists'));
    }

    req.user = {
      userId: result.rows[0].user_id,
      email: result.rows[0].email,
      fullName: result.rows[0].full_name,
      role: result.rows[0].role_name,
    };

    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return next(Errors.unauthorized('Access token expired'));
    }
    return next(Errors.unauthorized('Invalid or expired access token'));
  }
}
