import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authController } from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts, please try again later.' } },
});

const requestRegisterCodeSchema = z.object({
  email: z.string().email().max(255),
  fullName: z.string().min(2).max(120).optional(),
});

const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  verificationCode: z.string().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
  baseCurrency: z.string().length(3).optional(),
});

const requestResetSchema = z.object({
  email: z.string().email().max(255),
});

const resetPasswordSchema = z.object({
  email: z.string().email().max(255),
  code: z.string().regex(/^\d{6}$/, 'Reset code must be 6 digits'),
  newPassword: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const googleSchema = z.object({
  credential: z.string().min(20),
});

router.get('/providers', authController.providers);
router.post('/google', authLimiter, validate(googleSchema), authController.google);

router.post('/register/request-code', authLimiter, validate(requestRegisterCodeSchema), authController.requestRegisterCode);
router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/password/request-reset', authLimiter, validate(requestResetSchema), authController.requestPasswordReset);
router.post('/password/reset', authLimiter, validate(resetPasswordSchema), authController.resetPassword);
router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);

export default router;
