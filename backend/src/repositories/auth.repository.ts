import { db } from '../db/database';
import { RoleName } from '../middleware/auth.middleware';

export interface UserRow {
  user_id: string;
  role_id: number;
  role_name: RoleName;
  email: string;
  password_hash: string | null;
  google_sub: string | null;
  auth_provider: 'local' | 'google' | 'hybrid';
  avatar_url: string | null;
  full_name: string;
  base_currency: string;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface RefreshTokenRow {
  token_id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  replaced_by_token_id: string | null;
}

export interface VerificationCodeRow {
  code_id: string;
  email: string;
  purpose: 'register' | 'password_reset';
  code_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: string;
  consumed_at: string | null;
}

export const authRepository = {
  async findUserByEmail(email: string): Promise<UserRow | null> {
    const res = await db.query<UserRow>(
      `SELECT u.user_id, u.role_id, r.role_name, u.email, u.password_hash, u.google_sub, u.auth_provider, u.avatar_url,
              u.full_name, u.base_currency, u.is_active, u.last_login_at, u.created_at
       FROM users u
       JOIN roles r ON r.role_id = u.role_id
       WHERE LOWER(u.email) = LOWER($1)`,
      [email]
    );
    return res.rows[0] ?? null;
  },

  async findUserByGoogleSub(googleSub: string): Promise<UserRow | null> {
    const res = await db.query<UserRow>(
      `SELECT u.user_id, u.role_id, r.role_name, u.email, u.password_hash, u.google_sub, u.auth_provider, u.avatar_url,
              u.full_name, u.base_currency, u.is_active, u.last_login_at, u.created_at
       FROM users u
       JOIN roles r ON r.role_id = u.role_id
       WHERE u.google_sub = $1`,
      [googleSub]
    );
    return res.rows[0] ?? null;
  },

  async findUserById(userId: string): Promise<UserRow | null> {
    const res = await db.query<UserRow>(
      `SELECT u.user_id, u.role_id, r.role_name, u.email, u.password_hash, u.google_sub, u.auth_provider, u.avatar_url,
              u.full_name, u.base_currency, u.is_active, u.last_login_at, u.created_at
       FROM users u
       JOIN roles r ON r.role_id = u.role_id
       WHERE u.user_id = $1`,
      [userId]
    );
    return res.rows[0] ?? null;
  },

  async getRoleId(roleName: RoleName): Promise<number> {
    const res = await db.query<{ role_id: number }>('SELECT role_id FROM roles WHERE role_name = $1', [roleName]);
    if (res.rows.length === 0) throw new Error(`Role '${roleName}' not found`);
    return res.rows[0].role_id;
  },

  async createUser(params: {
    email: string;
    passwordHash: string;
    fullName: string;
    baseCurrency: string;
    roleName?: RoleName;
  }): Promise<UserRow> {
    const roleId = await this.getRoleId(params.roleName ?? 'user');
    const res = await db.query<{ user_id: string }>(
      `INSERT INTO users (role_id, email, password_hash, full_name, base_currency)
       VALUES ($1, LOWER($2), $3, $4, $5)
       RETURNING user_id`,
      [roleId, params.email, params.passwordHash, params.fullName, params.baseCurrency]
    );
    const userId = res.rows[0].user_id;

    // Create a starter checking account so newly registered users can track or scan right away
    const checkingType = await db.query<{ account_type_id: number }>(
      "SELECT account_type_id FROM account_types WHERE type_code = 'checking' LIMIT 1"
    );
    if (checkingType.rows.length > 0) {
      await db.query(
        `INSERT INTO accounts (user_id, account_type_id, account_name, current_balance)
         VALUES ($1, $2, 'Main Checking', 0.00)`,
        [userId, checkingType.rows[0].account_type_id]
      );
    }

    const created = await this.findUserById(userId);
    if (!created) throw new Error('Failed to load newly created user');
    return created;
  },

  async createGoogleUser(params: {
    email: string;
    fullName: string;
    googleSub: string;
    avatarUrl?: string | null;
  }): Promise<UserRow> {
    const roleId = await this.getRoleId('user');
    const res = await db.query<{ user_id: string }>(
      `INSERT INTO users (role_id, email, password_hash, google_sub, auth_provider, avatar_url, full_name, base_currency)
       VALUES ($1, LOWER($2), NULL, $3, 'google', $4, $5, 'USD')
       RETURNING user_id`,
      [roleId, params.email, params.googleSub, params.avatarUrl ?? null, params.fullName]
    );
    const userId = res.rows[0].user_id;

    // Create a starter checking account for new Google users so portfolio & receipt scanner work immediately
    const checkingType = await db.query<{ account_type_id: number }>(
      "SELECT account_type_id FROM account_types WHERE type_code = 'checking' LIMIT 1"
    );
    if (checkingType.rows.length > 0) {
      await db.query(
        `INSERT INTO accounts (user_id, account_type_id, account_name, current_balance)
         VALUES ($1, $2, 'Main Checking', 0.00)`,
        [userId, checkingType.rows[0].account_type_id]
      );
    }

    const created = await this.findUserById(userId);
    if (!created) throw new Error('Failed to load newly created Google user');
    return created;
  },

  async linkGoogleAccount(userId: string, googleSub: string, avatarUrl?: string | null): Promise<UserRow> {
    await db.query(
      `UPDATE users
       SET google_sub = $2,
           avatar_url = COALESCE($3, avatar_url),
           auth_provider = CASE WHEN password_hash IS NOT NULL THEN 'hybrid' ELSE 'google' END
       WHERE user_id = $1`,
      [userId, googleSub, avatarUrl ?? null]
    );
    const updated = await this.findUserById(userId);
    if (!updated) throw new Error('Failed to load linked user');
    return updated;
  },

  async updateLastLogin(userId: string): Promise<void> {
    await db.query('UPDATE users SET last_login_at = NOW() WHERE user_id = $1', [userId]);
  },

  async storeRefreshToken(params: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<string> {
    const res = await db.query<{ token_id: string }>(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING token_id`,
      [params.userId, params.tokenHash, params.expiresAt.toISOString(), params.userAgent ?? null, params.ipAddress ?? null]
    );
    return res.rows[0].token_id;
  },

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRow | null> {
    const res = await db.query<RefreshTokenRow>(
      `SELECT token_id, user_id, token_hash, expires_at, revoked_at, replaced_by_token_id
       FROM refresh_tokens
       WHERE token_hash = $1`,
      [tokenHash]
    );
    return res.rows[0] ?? null;
  },

  async revokeRefreshToken(tokenId: string, replacedByTokenId?: string): Promise<void> {
    await db.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW(), replaced_by_token_id = COALESCE($2, replaced_by_token_id)
       WHERE token_id = $1`,
      [tokenId, replacedByTokenId ?? null]
    );
  },

  async revokeAllUserTokens(userId: string): Promise<void> {
    await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  },

  async invalidateActiveCodes(email: string, purpose: 'register' | 'password_reset'): Promise<void> {
    await db.query(
      `UPDATE verification_codes
       SET consumed_at = NOW()
       WHERE LOWER(email) = LOWER($1) AND purpose = $2 AND consumed_at IS NULL`,
      [email, purpose]
    );
  },

  async createVerificationCode(params: {
    email: string;
    purpose: 'register' | 'password_reset';
    codeHash: string;
    expiresAt: Date;
  }): Promise<string> {
    const res = await db.query<{ code_id: string }>(
      `INSERT INTO verification_codes (email, purpose, code_hash, expires_at)
       VALUES (LOWER($1), $2, $3, $4)
       RETURNING code_id`,
      [params.email, params.purpose, params.codeHash, params.expiresAt.toISOString()]
    );
    return res.rows[0].code_id;
  },

  async findLatestActiveCode(email: string, purpose: 'register' | 'password_reset'): Promise<VerificationCodeRow | null> {
    const res = await db.query<VerificationCodeRow>(
      `SELECT code_id, email, purpose, code_hash, attempts, max_attempts, expires_at, consumed_at
       FROM verification_codes
       WHERE LOWER(email) = LOWER($1) AND purpose = $2 AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [email, purpose]
    );
    return res.rows[0] ?? null;
  },

  async incrementCodeAttempts(codeId: string): Promise<void> {
    await db.query('UPDATE verification_codes SET attempts = attempts + 1 WHERE code_id = $1', [codeId]);
  },

  async consumeCode(codeId: string): Promise<void> {
    await db.query('UPDATE verification_codes SET consumed_at = NOW() WHERE code_id = $1', [codeId]);
  },

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    await db.query(
      `UPDATE users
       SET password_hash = $2,
           auth_provider = CASE WHEN google_sub IS NOT NULL THEN 'hybrid' ELSE 'local' END
       WHERE user_id = $1`,
      [userId, passwordHash]
    );
  },
};
