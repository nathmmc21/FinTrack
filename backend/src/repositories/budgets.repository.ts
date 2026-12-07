import { db } from '../db/database';

export interface BudgetUtilizationRow {
  budget_id: string;
  user_id: string;
  category_id: number;
  category_name: string;
  color_hex: string;
  icon: string;
  period_month: string;
  limit_amount: string;
  alert_threshold_pct: string;
  rollover_enabled: boolean;
  spent_amount: string;
  remaining_amount: string;
  utilization_pct: string;
  budget_status: 'on_track' | 'warning' | 'exceeded';
}

export const budgetsRepository = {
  async listByMonth(userId: string, periodMonth: string): Promise<BudgetUtilizationRow[]> {
    const res = await db.query<BudgetUtilizationRow>(
      `SELECT
         budget_id, user_id, category_id, category_name, color_hex, icon,
         period_month::TEXT AS period_month,
         limit_amount, alert_threshold_pct, rollover_enabled,
         spent_amount, remaining_amount, utilization_pct, budget_status
       FROM v_budget_utilization
       WHERE user_id = $1 AND period_month = $2::date
       ORDER BY utilization_pct DESC, category_name ASC`,
      [userId, periodMonth]
    );
    return res.rows;
  },

  async findById(budgetId: string, userId: string): Promise<BudgetUtilizationRow | null> {
    const res = await db.query<BudgetUtilizationRow>(
      `SELECT
         budget_id, user_id, category_id, category_name, color_hex, icon,
         period_month::TEXT AS period_month,
         limit_amount, alert_threshold_pct, rollover_enabled,
         spent_amount, remaining_amount, utilization_pct, budget_status
       FROM v_budget_utilization
       WHERE budget_id = $1 AND user_id = $2`,
      [budgetId, userId]
    );
    return res.rows[0] ?? null;
  },

  async create(params: {
    userId: string;
    categoryId: number;
    periodMonth: string;
    limitAmount: number;
    alertThresholdPct?: number;
    rolloverEnabled?: boolean;
  }): Promise<BudgetUtilizationRow> {
    const res = await db.query<{ budget_id: string }>(
      `INSERT INTO budgets (user_id, category_id, period_month, limit_amount, alert_threshold_pct, rollover_enabled)
       VALUES ($1, $2, DATE_TRUNC('month', $3::date)::DATE, $4, $5, $6)
       RETURNING budget_id`,
      [
        params.userId,
        params.categoryId,
        params.periodMonth,
        params.limitAmount,
        params.alertThresholdPct ?? 80,
        Boolean(params.rolloverEnabled),
      ]
    );
    const created = await this.findById(res.rows[0].budget_id, params.userId);
    if (!created) throw new Error('Failed to load created budget');
    return created;
  },

  async update(
    budgetId: string,
    userId: string,
    patch: { limitAmount?: number; alertThresholdPct?: number; rolloverEnabled?: boolean }
  ): Promise<BudgetUtilizationRow | null> {
    const res = await db.query<{ budget_id: string }>(
      `UPDATE budgets
       SET
         limit_amount = COALESCE($3, limit_amount),
         alert_threshold_pct = COALESCE($4, alert_threshold_pct),
         rollover_enabled = COALESCE($5, rollover_enabled)
       WHERE budget_id = $1 AND user_id = $2
       RETURNING budget_id`,
      [budgetId, userId, patch.limitAmount ?? null, patch.alertThresholdPct ?? null, patch.rolloverEnabled ?? null]
    );
    if (res.rows.length === 0) return null;
    return this.findById(budgetId, userId);
  },

  async delete(budgetId: string, userId: string): Promise<boolean> {
    const res = await db.query('DELETE FROM budgets WHERE budget_id = $1 AND user_id = $2', [budgetId, userId]);
    return (res.rowCount ?? 0) > 0;
  },
};
