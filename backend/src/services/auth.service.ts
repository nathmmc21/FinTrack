import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';
import { authRepository, UserRow } from '../repositories/auth.repository';
import { emailService, VerificationPurpose } from './email.service';
import { AppError, Errors } from '../utils/errors';

const BCRYPT_ROUNDS = 12;
const CODE_TTL_MINUTES = 10;
const googleClient = new OAuth2Client();

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hashVerificationCode(email: string, purpose: VerificationPurpose, code: string): string {
  return sha256(`${email.trim().toLowerCase()}:${purpose}:${code.trim()}`);
}

async function verifyAndConsumeCode(email: string, purpose: VerificationPurpose, code: string): Promise<void> {
  const row = await authRepository.findLatestActiveCode(email, purpose);
  if (!row) {
    throw Errors.badRequest('No active verification code found. Please request a new code.');
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await authRepository.consumeCode(row.code_id);
    throw Errors.badRequest('Verification code has expired. Please request a new code.');
  }
  if (row.attempts >= row.max_attempts) {
    await authRepository.consumeCode(row.code_id);
    throw Errors.badRequest('Too many incorrect attempts. Please request a new code.');
  }

  const expectedBuf = Buffer.from(row.code_hash, 'hex');
  const providedBuf = Buffer.from(hashVerificationCode(email, purpose, code), 'hex');
  const matches = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!matches) {
    await authRepository.incrementCodeAttempts(row.code_id);
    throw Errors.badRequest('Invalid verification code.');
  }

  await authRepository.consumeCode(row.code_id);
}

function signAccessToken(user: UserRow): string {
  return jwt.sign(
    {
      sub: user.user_id,
      email: user.email,
      role: user.role_name,
      fullName: user.full_name,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN } as SignOptions
  );
}

function sanitizeUser(user: UserRow) {
  return {
    userId: user.user_id,
    email: user.email,
    fullName: user.full_name,
    role: user.role_name,
    baseCurrency: user.base_currency,
    avatarUrl: user.avatar_url,
    authProvider: user.auth_provider,
    isActive: user.is_active,
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
  };
}

export const authService = {
  async requestRegisterCode(input: { email: string; fullName?: string }) {
    const existing = await authRepository.findUserByEmail(input.email);
    if (existing) {
      throw Errors.conflict('An account with this email already exists');
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);

    await authRepository.invalidateActiveCodes(input.email, 'register');
    await authRepository.createVerificationCode({
      email: input.email,
      purpose: 'register',
      codeHash: hashVerificationCode(input.email, 'register', code),
      expiresAt,
    });

    const delivery = await emailService.sendVerificationCode({
      to: input.email,
      code,
      purpose: 'register',
      recipientName: input.fullName,
    });

    return {
      ok: true,
      expiresInMinutes: CODE_TTL_MINUTES,
      ...delivery,
    };
  },

  async register(input: {
    email: string;
    password: string;
    fullName: string;
    verificationCode: string;
    baseCurrency?: string;
    userAgent?: string;
    ipAddress?: string;
  }) {
    const existing = await authRepository.findUserByEmail(input.email);
    if (existing) {
      throw Errors.conflict('An account with this email already exists');
    }

    await verifyAndConsumeCode(input.email, 'register', input.verificationCode);

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const user = await authRepository.createUser({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      baseCurrency: (input.baseCurrency || 'USD').toUpperCase(),
      roleName: 'user',
    });

    const tokens = await this.issueTokenPair(user, input.userAgent, input.ipAddress);
    await authRepository.updateLastLogin(user.user_id);

    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  },

  async requestPasswordResetCode(input: { email: string }) {
    const user = await authRepository.findUserByEmail(input.email);
    if (!user || !user.is_active) {
      return {
        ok: true,
        expiresInMinutes: CODE_TTL_MINUTES,
        deliveredVia: emailService.isSmtpConfigured() ? ('smtp' as const) : ('preview' as const),
      };
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);

    await authRepository.invalidateActiveCodes(input.email, 'password_reset');
    await authRepository.createVerificationCode({
      email: input.email,
      purpose: 'password_reset',
      codeHash: hashVerificationCode(input.email, 'password_reset', code),
      expiresAt,
    });

    const delivery = await emailService.sendVerificationCode({
      to: input.email,
      code,
      purpose: 'password_reset',
      recipientName: user.full_name,
    });

    return {
      ok: true,
      expiresInMinutes: CODE_TTL_MINUTES,
      ...delivery,
    };
  },

  async resetPassword(input: { email: string; code: string; newPassword: string }) {
    const user = await authRepository.findUserByEmail(input.email);
    if (!user || !user.is_active) {
      throw Errors.badRequest('Invalid verification code.');
    }

    await verifyAndConsumeCode(input.email, 'password_reset', input.code);

    const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
    await authRepository.updateUserPassword(user.user_id, passwordHash);
    await authRepository.revokeAllUserTokens(user.user_id);

    return { ok: true };
  },

  async login(input: {
    email: string;
    password: string;
    userAgent?: string;
    ipAddress?: string;
  }) {
    const user = await authRepository.findUserByEmail(input.email);
    if (!user) {
      throw Errors.unauthorized('Invalid email or password');
    }
    if (!user.is_active) {
      throw Errors.forbidden('This account has been deactivated. Contact an administrator.');
    }
    if (!user.password_hash) {
      throw Errors.unauthorized('This account uses Google Sign-In. Please click Continue with Google.');
    }

    const valid = await bcrypt.compare(input.password, user.password_hash);
    if (!valid) {
      throw Errors.unauthorized('Invalid email or password');
    }

    const tokens = await this.issueTokenPair(user, input.userAgent, input.ipAddress);
    await authRepository.updateLastLogin(user.user_id);

    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  },

  async loginWithGoogle(input: { credential: string; userAgent?: string; ipAddress?: string }) {
    if (!env.GOOGLE_CLIENT_ID) {
      throw new AppError(
        503,
        'GOOGLE_AUTH_NOT_CONFIGURED',
        'Google Sign-In is not configured on this server yet. Set GOOGLE_CLIENT_ID in environment variables.'
      );
    }

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: input.credential,
        audience: env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch {
      throw Errors.unauthorized('Invalid or expired Google credential');
    }

    if (!payload?.sub || !payload.email || !payload.email_verified) {
      throw Errors.unauthorized('Google account email could not be verified');
    }

    let user = await authRepository.findUserByGoogleSub(payload.sub);
    if (!user) {
      const existingByEmail = await authRepository.findUserByEmail(payload.email);
      if (existingByEmail) {
        user = await authRepository.linkGoogleAccount(existingByEmail.user_id, payload.sub, payload.picture);
      } else {
        user = await authRepository.createGoogleUser({
          email: payload.email,
          fullName: payload.name || payload.email.split('@')[0],
          googleSub: payload.sub,
          avatarUrl: payload.picture,
        });
      }
    }

    if (!user.is_active) {
      throw Errors.forbidden('This account has been deactivated. Contact an administrator.');
    }

    const tokens = await this.issueTokenPair(user, input.userAgent, input.ipAddress);
    await authRepository.updateLastLogin(user.user_id);

    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  },

  async refresh(rawRefreshToken: string, userAgent?: string, ipAddress?: string) {
    if (!rawRefreshToken) {
      throw Errors.unauthorized('Refresh token missing');
    }

    const tokenHash = sha256(rawRefreshToken);
    const stored = await authRepository.findRefreshTokenByHash(tokenHash);
    if (!stored) {
      throw Errors.unauthorized('Invalid refresh token');
    }

    // Reuse detection: if an already revoked refresh token is presented, revoke all user sessions
    if (stored.revoked_at) {
      await authRepository.revokeAllUserTokens(stored.user_id);
      throw Errors.unauthorized('Refresh token reuse detected. All sessions revoked.');
    }

    if (new Date(stored.expires_at).getTime() <= Date.now()) {
      await authRepository.revokeRefreshToken(stored.token_id);
      throw Errors.unauthorized('Refresh token expired');
    }

    const user = await authRepository.findUserById(stored.user_id);
    if (!user || !user.is_active) {
      throw Errors.unauthorized('User inactive or not found');
    }

    const nextPair = await this.issueTokenPair(user, userAgent, ipAddress);
    await authRepository.revokeRefreshToken(stored.token_id, nextPair.refreshTokenId);

    return {
      user: sanitizeUser(user),
      accessToken: nextPair.accessToken,
      refreshToken: nextPair.refreshToken,
    };
  },

  async logout(rawRefreshToken?: string) {
    if (!rawRefreshToken) return;
    const stored = await authRepository.findRefreshTokenByHash(sha256(rawRefreshToken));
    if (stored && !stored.revoked_at) {
      await authRepository.revokeRefreshToken(stored.token_id);
    }
  },

  async getMe(userId: string) {
    const user = await authRepository.findUserById(userId);
    if (!user) throw Errors.notFound('User not found');
    return sanitizeUser(user);
  },

  async issueTokenPair(user: UserRow, userAgent?: string, ipAddress?: string) {
    const accessToken = signAccessToken(user);
    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const tokenHash = sha256(rawRefreshToken);
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

    const refreshTokenId = await authRepository.storeRefreshToken({
      userId: user.user_id,
      tokenHash,
      expiresAt,
      userAgent,
      ipAddress,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshTokenId,
    };
  },
};
