import { db } from '../db/database';

export interface TransactionViewRow {
  transaction_id: string;
  user_id: string;
  account_id: string;
  account_name: string;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
  transfer_group_id: string | null;
  transaction_type: 'income' | 'expense' | 'transfer_in' | 'transfer_out';
  amount: string;
  transaction_date: string;
  merchant_name: string;
  raw_description: string | null;
  notes: string | null;
  status: 'pending' | 'posted' | 'void';
  is_recurring: boolean;
  ai_suggested_category_id: number | null;
  ai_confidence: string | null;
  categorization_source: 'manual' | 'ai_model' | 'llm' | 'rule';
  created_at: string;
  updated_at: string;
}

const ALLOWED_SORT_COLUMNS: Record<string, string> = {
  date: 't.transaction_date',
  amount: 't.amount',
  merchant: 't.merchant_name',
  created_at: 't.created_at',
};

export const transactionsRepository = {
  async list(params: {
    userId: string;
    accountId?: string;
    categoryId?: number;
    type?: string;
    status?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }) {
    const conditions: string[] = ['t.user_id = $1'];
    const values: any[] = [params.userId];

    if (params.accountId) {
      values.push(params.accountId);
      conditions.push(`t.account_id = $${values.length}`);
    }
    if (params.categoryId) {
      values.push(params.categoryId);
      conditions.push(`t.category_id = $${values.length}`);
    }
    if (params.type) {
      values.push(params.type);
      conditions.push(`t.transaction_type = $${values.length}`);
    }
    if (params.status) {
      values.push(params.status);
      conditions.push(`t.status = $${values.length}`);
    }
    if (params.startDate) {
      values.push(params.startDate);
      conditions.push(`t.transaction_date >= $${values.length}::date`);
    }
    if (params.endDate) {
      values.push(params.endDate);
      conditions.push(`t.transaction_date <= $${values.length}::date`);
    }
    if (params.search && params.search.trim().length > 0) {
      values.push(`%${params.search.trim()}%`);
      conditions.push(
        `(t.merchant_name ILIKE $${values.length} OR COALESCE(t.raw_description, '') ILIKE $${values.length} OR COALESCE(t.notes, '') ILIKE $${values.length})`
      );
    }

    const whereClause = conditions.join(' AND ');
    const sortCol = ALLOWED_SORT_COLUMNS[params.sortBy || 'date'] || 't.transaction_date';
    const sortDir = params.sortDir === 'asc' ? 'ASC' : 'DESC';
    const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
    const page = Math.max(params.page ?? 1, 1);
    const offset = (page - 1) * limit;

    const countRes = await db.query<{ total: string }>(
      `SELECT COUNT(*) AS total FROM transactions t WHERE ${whereClause}`,
      values
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const dataRes = await db.query<TransactionViewRow>(
      `SELECT
         t.transaction_id, t.user_id, t.account_id, a.account_name,
         t.category_id, c.category_name, c.color_hex AS category_color,
         t.transfer_group_id, t.transaction_type, t.amount,
         t.transaction_date::TEXT AS transaction_date,
         t.merchant_name, t.raw_description, t.notes, t.status, t.is_recurring,
         t.ai_suggested_category_id, t.ai_confidence, t.categorization_source,
         t.created_at, t.updated_at
       FROM transactions t
       JOIN accounts a ON a.account_id = t.account_id
       LEFT JOIN categories c ON c.category_id = t.category_id
       WHERE ${whereClause}
       ORDER BY ${sortCol} ${sortDir}, t.created_at DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset]
    );

    return {
      items: dataRes.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async findById(transactionId: string, userId: string): Promise<TransactionViewRow | null> {
    const res = await db.query<TransactionViewRow>(
      `SELECT
         t.transaction_id, t.user_id, t.account_id, a.account_name,
         t.category_id, c.category_name, c.color_hex AS category_color,
         t.transfer_group_id, t.transaction_type, t.amount,
         t.transaction_date::TEXT AS transaction_date,
         t.merchant_name, t.raw_description, t.notes, t.status, t.is_recurring,
         t.ai_suggested_category_id, t.ai_confidence, t.categorization_source,
         t.created_at, t.updated_at
       FROM transactions t
       JOIN accounts a ON a.account_id = t.account_id
       LEFT JOIN categories c ON c.category_id = t.category_id
       WHERE t.transaction_id = $1 AND t.user_id = $2`,
      [transactionId, userId]
    );
    return res.rows[0] ?? null;
  },

  async createViaFunction(params: {
    userId: string;
    accountId: string;
    categoryId: number | null;
    transactionType: 'income' | 'expense' | 'transfer_in' | 'transfer_out';
    amount: number;
    transactionDate: string;
    merchantName: string;
    rawDescription?: string | null;
    notes?: string | null;
    status?: 'pending' | 'posted' | 'void';
    isRecurring?: boolean;
    aiSuggestedCategoryId?: number | null;
    aiConfidence?: number | null;
    categorizationSource?: 'manual' | 'ai_model' | 'llm' | 'rule';
  }): Promise<TransactionViewRow> {
    const res = await db.query<{ tx_id: string }>(
      `SELECT fn_record_transaction(
         $1::uuid, $2::uuid, $3::int, $4::varchar, $5::numeric, $6::date,
         $7::varchar, $8::text, $9::text, $10::varchar, $11::boolean,
         $12::int, $13::numeric, $14::varchar
       ) AS tx_id`,
      [
        params.userId,
        params.accountId,
        params.categoryId,
        params.transactionType,
        params.amount,
        params.transactionDate,
        params.merchantName,
        params.rawDescription ?? params.merchantName,
        params.notes ?? null,
        params.status ?? 'posted',
        Boolean(params.isRecurring),
        params.aiSuggestedCategoryId ?? null,
        params.aiConfidence ?? null,
        params.categorizationSource ?? 'manual',
      ]
    );
    const created = await this.findById(res.rows[0].tx_id, params.userId);
    if (!created) throw new Error('Failed to load created transaction');
    return created;
  },

  async update(
    transactionId: string,
    userId: string,
    patch: {
      categoryId?: number | null;
      merchantName?: string;
      amount?: number;
      transactionDate?: string;
      notes?: string | null;
      status?: 'pending' | 'posted' | 'void';
      isRecurring?: boolean;
      categorizationSource?: 'manual' | 'ai_model' | 'llm' | 'rule';
    }
  ): Promise<TransactionViewRow | null> {
    const res = await db.query<{ transaction_id: string }>(
      `UPDATE transactions
       SET
         category_id = CASE WHEN $3::boolean THEN $4 ELSE category_id END,
         merchant_name = COALESCE($5, merchant_name),
         amount = COALESCE($6, amount),
         transaction_date = COALESCE($7::date, transaction_date),
         notes = CASE WHEN $8::boolean THEN $9 ELSE notes END,
         status = COALESCE($10, status),
         is_recurring = COALESCE($11, is_recurring),
         categorization_source = COALESCE($12, categorization_source)
       WHERE transaction_id = $1 AND user_id = $2
       RETURNING transaction_id`,
      [
        transactionId,
        userId,
        patch.categoryId !== undefined,
        patch.categoryId ?? null,
        patch.merchantName ?? null,
        patch.amount ?? null,
        patch.transactionDate ?? null,
        patch.notes !== undefined,
        patch.notes ?? null,
        patch.status ?? null,
        patch.isRecurring ?? null,
        patch.categorizationSource ?? null,
      ]
    );
    if (res.rows.length === 0) return null;
    return this.findById(transactionId, userId);
  },

  async delete(transactionId: string, userId: string): Promise<boolean> {
    const res = await db.query('DELETE FROM transactions WHERE transaction_id = $1 AND user_id = $2', [
      transactionId,
      userId,
    ]);
    return (res.rowCount ?? 0) > 0;
  },
};
