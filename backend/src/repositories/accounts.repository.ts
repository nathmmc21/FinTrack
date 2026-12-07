import { db } from '../db/database';

export interface AccountViewRow {
  account_id: string;
  user_id: string;
  institution_id: number | null;
  institution_name: string | null;
  institution_type: string | null;
  account_type_id: number;
  type_code: string;
  account_type_name: string;
  is_liability: boolean;
  account_name: string;
  account_mask: string | null;
  currency: string;
  current_balance: string;
  credit_limit: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const accountsRepository = {
  async listByUser(userId: string): Promise<AccountViewRow[]> {
    const res = await db.query<AccountViewRow>(
      `SELECT
         a.account_id, a.user_id, a.institution_id,
         i.institution_name, i.institution_type,
         a.account_type_id, at.type_code, at.display_name AS account_type_name, at.is_liability,
         a.account_name, a.account_mask, a.currency, a.current_balance, a.credit_limit,
         a.is_active, a.created_at, a.updated_at
       FROM accounts a
       LEFT JOIN institutions i ON i.institution_id = a.institution_id
       JOIN account_types at ON at.account_type_id = a.account_type_id
       WHERE a.user_id = $1
       ORDER BY at.is_liability ASC, a.created_at ASC`,
      [userId]
    );
    return res.rows;
  },

  async findById(accountId: string, userId: string): Promise<AccountViewRow | null> {
    const res = await db.query<AccountViewRow>(
      `SELECT
         a.account_id, a.user_id, a.institution_id,
         i.institution_name, i.institution_type,
         a.account_type_id, at.type_code, at.display_name AS account_type_name, at.is_liability,
         a.account_name, a.account_mask, a.currency, a.current_balance, a.credit_limit,
         a.is_active, a.created_at, a.updated_at
       FROM accounts a
       LEFT JOIN institutions i ON i.institution_id = a.institution_id
       JOIN account_types at ON at.account_type_id = a.account_type_id
       WHERE a.account_id = $1 AND a.user_id = $2`,
      [accountId, userId]
    );
    return res.rows[0] ?? null;
  },

  async getNetWorthSummary(userId: string) {
    const res = await db.query<{
      total_assets: string;
      total_liabilities: string;
      net_worth: string;
      active_account_count: string;
    }>('SELECT total_assets, total_liabilities, net_worth, active_account_count FROM v_user_net_worth WHERE user_id = $1', [
      userId,
    ]);
    const row = res.rows[0];
    return {
      totalAssets: Number(row?.total_assets ?? 0),
      totalLiabilities: Number(row?.total_liabilities ?? 0),
      netWorth: Number(row?.net_worth ?? 0),
      activeAccountCount: Number(row?.active_account_count ?? 0),
    };
  },

  async listMetadata() {
    const [institutions, accountTypes] = await Promise.all([
      db.query('SELECT institution_id, institution_name, institution_type, country_code FROM institutions ORDER BY institution_name'),
      db.query('SELECT account_type_id, type_code, display_name, is_liability FROM account_types ORDER BY account_type_id'),
    ]);
    return {
      institutions: institutions.rows,
      accountTypes: accountTypes.rows,
    };
  },

  async create(params: {
    userId: string;
    institutionId?: number | null;
    accountTypeId: number;
    accountName: string;
    accountMask?: string | null;
    currency?: string;
    initialBalance?: number;
    creditLimit?: number | null;
  }): Promise<AccountViewRow> {
    const res = await db.query<{ account_id: string }>(
      `INSERT INTO accounts (
         user_id, institution_id, account_type_id, account_name, account_mask, currency, current_balance, credit_limit
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING account_id`,
      [
        params.userId,
        params.institutionId ?? null,
        params.accountTypeId,
        params.accountName,
        params.accountMask ?? null,
        (params.currency || 'USD').toUpperCase(),
        params.initialBalance ?? 0,
        params.creditLimit ?? null,
      ]
    );
    const created = await this.findById(res.rows[0].account_id, params.userId);
    if (!created) throw new Error('Failed to load created account');
    return created;
  },

  async update(
    accountId: string,
    userId: string,
    patch: { accountName?: string; creditLimit?: number | null; isActive?: boolean; accountMask?: string | null }
  ): Promise<AccountViewRow | null> {
    const res = await db.query<{ account_id: string }>(
      `UPDATE accounts
       SET
         account_name = COALESCE($3, account_name),
         credit_limit = CASE WHEN $4::boolean THEN $5 ELSE credit_limit END,
         is_active = COALESCE($6, is_active),
         account_mask = COALESCE($7, account_mask)
       WHERE account_id = $1 AND user_id = $2
       RETURNING account_id`,
      [
        accountId,
        userId,
        patch.accountName ?? null,
        patch.creditLimit !== undefined,
        patch.creditLimit ?? null,
        patch.isActive ?? null,
        patch.accountMask ?? null,
      ]
    );
    if (res.rows.length === 0) return null;
    return this.findById(accountId, userId);
  },

  async transferFunds(params: {
    userId: string;
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    date?: string;
    description?: string;
    transferGroupId: string;
  }): Promise<void> {
    await db.query(
      'CALL sp_transfer_funds($1::uuid, $2::uuid, $3::uuid, $4::numeric, $5::date, $6::text, $7::uuid)',
      [
        params.userId,
        params.fromAccountId,
        params.toAccountId,
        params.amount,
        params.date || new Date().toISOString().slice(0, 10),
        params.description || '',
        params.transferGroupId,
      ]
    );
  },
};
