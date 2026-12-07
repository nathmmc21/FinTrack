import { db } from '../db/database';

export interface GoalProgressRow {
  goal_id: string;
  user_id: string;
  linked_account_id: string | null;
  linked_account_name: string | null;
  goal_name: string;
  goal_category: string;
  target_amount: string;
  current_amount: string;
  remaining_amount: string;
  progress_pct: string;
  target_date: string | null;
  days_remaining: number | null;
  required_monthly_savings: string | null;
  priority: number;
  status: 'active' | 'completed' | 'paused' | 'cancelled';
  created_at: string;
  updated_at: string;
}

export const goalsRepository = {
  async listByUser(userId: string): Promise<GoalProgressRow[]> {
    const res = await db.query<GoalProgressRow>(
      `SELECT
         goal_id, user_id, linked_account_id, linked_account_name,
         goal_name, goal_category, target_amount, current_amount,
         remaining_amount, progress_pct,
         target_date::TEXT AS target_date,
         days_remaining, required_monthly_savings, priority, status,
         created_at, updated_at
       FROM v_goal_progress
       WHERE user_id = $1
       ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END, priority ASC, target_date ASC NULLS LAST`,
      [userId]
    );
    return res.rows;
  },

  async findById(goalId: string, userId: string): Promise<GoalProgressRow | null> {
    const res = await db.query<GoalProgressRow>(
      `SELECT
         goal_id, user_id, linked_account_id, linked_account_name,
         goal_name, goal_category, target_amount, current_amount,
         remaining_amount, progress_pct,
         target_date::TEXT AS target_date,
         days_remaining, required_monthly_savings, priority, status,
         created_at, updated_at
       FROM v_goal_progress
       WHERE goal_id = $1 AND user_id = $2`,
      [goalId, userId]
    );
    return res.rows[0] ?? null;
  },

  async create(params: {
    userId: string;
    linkedAccountId?: string | null;
    goalName: string;
    goalCategory: string;
    targetAmount: number;
    currentAmount?: number;
    targetDate?: string | null;
    priority?: number;
  }): Promise<GoalProgressRow> {
    const res = await db.query<{ goal_id: string }>(
      `INSERT INTO financial_goals (
         user_id, linked_account_id, goal_name, goal_category, target_amount, current_amount, target_date, priority
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8)
       RETURNING goal_id`,
      [
        params.userId,
        params.linkedAccountId ?? null,
        params.goalName,
        params.goalCategory,
        params.targetAmount,
        params.currentAmount ?? 0,
        params.targetDate ?? null,
        params.priority ?? 2,
      ]
    );
    const created = await this.findById(res.rows[0].goal_id, params.userId);
    if (!created) throw new Error('Failed to load created goal');
    return created;
  },

  async update(
    goalId: string,
    userId: string,
    patch: {
      goalName?: string;
      targetAmount?: number;
      targetDate?: string | null;
      priority?: number;
      status?: 'active' | 'completed' | 'paused' | 'cancelled';
      linkedAccountId?: string | null;
    }
  ): Promise<GoalProgressRow | null> {
    const res = await db.query<{ goal_id: string }>(
      `UPDATE financial_goals
       SET
         goal_name = COALESCE($3, goal_name),
         target_amount = COALESCE($4, target_amount),
         target_date = CASE WHEN $5::boolean THEN $6::date ELSE target_date END,
         priority = COALESCE($7, priority),
         status = COALESCE($8, status),
         linked_account_id = CASE WHEN $9::boolean THEN $10::uuid ELSE linked_account_id END
       WHERE goal_id = $1 AND user_id = $2
       RETURNING goal_id`,
      [
        goalId,
        userId,
        patch.goalName ?? null,
        patch.targetAmount ?? null,
        patch.targetDate !== undefined,
        patch.targetDate ?? null,
        patch.priority ?? null,
        patch.status ?? null,
        patch.linkedAccountId !== undefined,
        patch.linkedAccountId ?? null,
      ]
    );
    if (res.rows.length === 0) return null;
    return this.findById(goalId, userId);
  },

  async contribute(params: {
    userId: string;
    goalId: string;
    sourceAccountId?: string | null;
    amount: number;
    note?: string | null;
  }): Promise<GoalProgressRow> {
    await db.query(
      'CALL sp_allocate_goal_contribution($1::uuid, $2::uuid, $3::uuid, $4::numeric, $5::text)',
      [params.userId, params.goalId, params.sourceAccountId ?? null, params.amount, params.note ?? null]
    );
    const updated = await this.findById(params.goalId, params.userId);
    if (!updated) throw new Error('Goal not found after contribution');
    return updated;
  },

  async listContributions(goalId: string, userId: string) {
    const res = await db.query(
      `SELECT gc.contribution_id, gc.goal_id, gc.source_account_id, a.account_name AS source_account_name,
              gc.transaction_id, gc.amount, gc.contribution_date::TEXT AS contribution_date, gc.note, gc.created_at
       FROM goal_contributions gc
       JOIN financial_goals g ON g.goal_id = gc.goal_id
       LEFT JOIN accounts a ON a.account_id = gc.source_account_id
       WHERE gc.goal_id = $1 AND g.user_id = $2
       ORDER BY gc.contribution_date DESC, gc.created_at DESC`,
      [goalId, userId]
    );
    return res.rows;
  },

  async delete(goalId: string, userId: string): Promise<boolean> {
    const res = await db.query('DELETE FROM financial_goals WHERE goal_id = $1 AND user_id = $2', [goalId, userId]);
    return (res.rowCount ?? 0) > 0;
  },
};
