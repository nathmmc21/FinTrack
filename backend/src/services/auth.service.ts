import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { authRepository, UserRow } from '../repositories/auth.repository';
import { Errors } from '../utils/errors';

const BCRYPT_ROUNDS = 12;

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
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
    isActive: user.is_active,
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
  };
}

export const authService = {
  async register(input: {
    email: string;
    password: string;
    fullName: string;
    baseCurrency?: string;
    userAgent?: string;
    ipAddress?: string;
  }) {
    const existing = await authRepository.findUserByEmail(input.email);
    if (existing) {
      throw Errors.conflict('An account with this email already exists');
    }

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
