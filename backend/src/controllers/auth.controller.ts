import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';
import { env } from '../config/env';

const REFRESH_COOKIE_NAME = 'fintrack_rt';

function isHttpsRequest(req: Request): boolean {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https' || env.NODE_ENV === 'production');
}

function setRefreshCookie(req: Request, res: Response, token: string) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

export const authController = {
  async requestRegisterCode(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.requestRegisterCode(req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.register({
        ...req.body,
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip,
      });
      setRefreshCookie(req, res, result.refreshToken);
      res.status(201).json({
        user: result.user,
        accessToken: result.accessToken,
      });
    } catch (err) {
      next(err);
    }
  },

  async requestPasswordReset(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.requestPasswordResetCode(req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.resetPassword(req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.login({
        ...req.body,
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip,
      });
      setRefreshCookie(req, res, result.refreshToken);
      res.json({
        user: result.user,
        accessToken: result.accessToken,
      });
    } catch (err) {
      next(err);
    }
  },

  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const token = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
      const result = await authService.refresh(token, req.headers['user-agent'], req.ip);
      setRefreshCookie(req, res, result.refreshToken);
      res.json({
        user: result.user,
        accessToken: result.accessToken,
      });
    } catch (err) {
      next(err);
    }
  },

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const token = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
      await authService.logout(token);
      res.clearCookie(REFRESH_COOKIE_NAME, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttpsRequest(req),
        path: '/api/auth',
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await authService.getMe(req.user!.userId);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  },

  providers(_req: Request, res: Response) {
    res.json({
      googleEnabled: Boolean(env.GOOGLE_CLIENT_ID),
      googleClientId: env.GOOGLE_CLIENT_ID || null,
    });
  },

  async google(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.loginWithGoogle({
        credential: req.body.credential,
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip,
      });
      setRefreshCookie(req, res, result.refreshToken);
      res.json({
        user: result.user,
        accessToken: result.accessToken,
      });
    } catch (err) {
      next(err);
    }
  },
};
