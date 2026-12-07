import { db } from '../db/database';

interface BaselineRow {
  category_id: number;
  category_name: string;
  color_hex: string;
  months_observed: string;
  mean_monthly_spend: string;
  stddev_monthly_spend: string;
  linear_slope: string;
  linear_intercept: string;
  last_month_spend: string;
  latest_month: string;
}

interface MonthlyCategoryRow {
  category_id: number;
  month_start: string;
  monthly_spend: string;
}

interface HoltResult {
  level: number;
  trend: number;
  residualsStd: number;
}

function holtLinearSmooth(series: number[], alpha = 0.45, beta = 0.25): HoltResult {
  if (series.length === 0) return { level: 0, trend: 0, residualsStd: 0 };
  if (series.length === 1) return { level: series[0], trend: 0, residualsStd: series[0] * 0.15 };

  let level = series[0];
  let trend = series[1] - series[0];
  const residuals: number[] = [];

  for (let i = 1; i < series.length; i++) {
    const forecast = level + trend;
    residuals.push(series[i] - forecast);
    const nextLevel = alpha * series[i] + (1 - alpha) * (level + trend);
    const nextTrend = beta * (nextLevel - level) + (1 - beta) * trend;
    level = nextLevel;
    trend = nextTrend;
  }

  const meanSq = residuals.length > 0 ? residuals.reduce((a, b) => a + b * b, 0) / residuals.length : 0;
  return { level, trend, residualsStd: Math.sqrt(meanSq) };
}

function toIsoDate(val: string | Date | null | undefined): string {
  if (!val) return new Date().toISOString().slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString().slice(0, 10) : parsed.toISOString().slice(0, 10);
}

function addMonths(isoMonth: string | Date, offset: number): string {
  const iso = toIsoDate(isoMonth);
  const [y, m] = iso.slice(0, 7).split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return d.toISOString().slice(0, 10);
}

export const aiForecastService = {
  async runForecastAndInsights(userId: string) {
    // 1. Pull SQL linear regression baselines via PL/pgSQL function
    const baselineRes = await db.query<BaselineRow>(
      'SELECT * FROM fn_get_spending_forecast_baseline($1::uuid, 6)',
      [userId]
    );

    const baselines = baselineRes.rows;
    const latestMonth = baselines[0]?.latest_month
      ? toIsoDate(baselines[0].latest_month)
      : new Date().toISOString().slice(0, 7) + '-01';

    // Pull historical monthly series per category for Holt smoothing
    const seriesRes = await db.query<MonthlyCategoryRow>(
      `SELECT category_id, DATE_TRUNC('month', transaction_date)::DATE::TEXT AS month_start, SUM(amount)::TEXT AS monthly_spend
       FROM transactions
       WHERE user_id = $1 AND transaction_type = 'expense' AND status <> 'void' AND category_id IS NOT NULL
         AND transaction_date >= (DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '5 months')::DATE
       GROUP BY category_id, DATE_TRUNC('month', transaction_date)::DATE
       ORDER BY month_start ASC`,
      [userId]
    );

    const monthKeys: string[] = [];
    for (let i = 5; i >= 0; i--) {
      monthKeys.push(addMonths(latestMonth, -i));
    }

    const catSeriesMap = new Map<number, number[]>();
    for (const row of seriesRes.rows) {
      if (!catSeriesMap.has(row.category_id)) {
        catSeriesMap.set(row.category_id, new Array(monthKeys.length).fill(0));
      }
      const idx = monthKeys.indexOf(row.month_start.slice(0, 10));
      if (idx >= 0) {
        catSeriesMap.get(row.category_id)![idx] = Number(row.monthly_spend);
      }
    }

    // Clear old forecasts for this user and recompute next 3 months
    await db.query('DELETE FROM ai_forecasts WHERE user_id = $1', [userId]);

    const totalByMonth = [0, 0, 0];
    const totalLowerByMonth = [0, 0, 0];
    const totalUpperByMonth = [0, 0, 0];
    const createdForecasts: any[] = [];

    for (const base of baselines) {
      const series = catSeriesMap.get(base.category_id) || [Number(base.mean_monthly_spend)];
      const holt = holtLinearSmooth(series);
      const sqlSlope = Number(base.linear_slope);
      const sqlMean = Number(base.mean_monthly_spend);
      const sqlStd = Number(base.stddev_monthly_spend);
      const monthsObs = Number(base.months_observed);

      // Blend Holt trend with SQL REGR_SLOPE to avoid runaway spikes
      const blendedSlope = holt.trend * 0.55 + sqlSlope * 0.45;
      const dampenedSlope = Math.max(Math.min(blendedSlope, sqlMean * 0.2), -sqlMean * 0.2);

      const relSlope = sqlMean > 0 ? dampenedSlope / sqlMean : 0;
      const trendDirection: 'increasing' | 'decreasing' | 'stable' =
        relSlope > 0.03 ? 'increasing' : relSlope < -0.03 ? 'decreasing' : 'stable';

      const spreadBase = Math.max(holt.residualsStd, sqlStd * 0.85, sqlMean * 0.08);
      const confidence = Number(
        Math.min(0.95, Math.max(0.55, 0.55 + monthsObs * 0.06 - (sqlMean > 0 ? Math.min(sqlStd / sqlMean, 0.35) * 0.4 : 0))).toFixed(4)
      );

      for (let h = 1; h <= 3; h++) {
        const forecastMonth = addMonths(latestMonth, h);
        const rawPred = Math.max(0, holt.level + dampenedSlope * h);
        const predicted = Number(rawPred.toFixed(2));
        const margin = 1.645 * spreadBase * Math.sqrt(h); // 90% CI widens with horizon
        const lower = Number(Math.max(0, predicted - margin).toFixed(2));
        const upper = Number(Math.max(predicted, predicted + margin).toFixed(2));

        totalByMonth[h - 1] += predicted;
        totalLowerByMonth[h - 1] += lower;
        totalUpperByMonth[h - 1] += upper;

        const ins = await db.query(
          `INSERT INTO ai_forecasts (
             user_id, category_id, forecast_month, predicted_amount, lower_bound, upper_bound,
             confidence_score, trend_direction, model_version
           ) VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, 'holt-sql-hybrid-v1')
           RETURNING *`,
          [userId, base.category_id, forecastMonth, predicted, lower, upper, confidence, trendDirection]
        );
        createdForecasts.push(ins.rows[0]);
      }
    }

    // Aggregate total forecast rows (category_id IS NULL)
    const overallTrend: 'increasing' | 'decreasing' | 'stable' =
      totalByMonth[2] > totalByMonth[0] * 1.03
        ? 'increasing'
        : totalByMonth[2] < totalByMonth[0] * 0.97
          ? 'decreasing'
          : 'stable';

    for (let h = 1; h <= 3; h++) {
      const forecastMonth = addMonths(latestMonth, h);
      await db.query(
        `INSERT INTO ai_forecasts (
           user_id, category_id, forecast_month, predicted_amount, lower_bound, upper_bound,
           confidence_score, trend_direction, model_version
         ) VALUES ($1, NULL, $2::date, $3, $4, $5, $6, $7, 'holt-sql-hybrid-v1')`,
        [
          userId,
          forecastMonth,
          Number(totalByMonth[h - 1].toFixed(2)),
          Number(totalLowerByMonth[h - 1].toFixed(2)),
          Number(totalUpperByMonth[h - 1].toFixed(2)),
          0.86,
          overallTrend,
        ]
      );
    }

    // 2. Regenerate actionable AI insights (preserve dismissed state for identical titles? Simpler: refresh non-trigger insights)
    await db.query(
      `DELETE FROM ai_insights
       WHERE user_id = $1 AND insight_type IN ('anomaly', 'subscription_detected', 'goal_projection', 'savings_opportunity', 'overspend_risk')`,
      [userId]
    );

    const insightsToInsert: {
      relatedCategoryId?: number | null;
      relatedBudgetId?: string | null;
      relatedGoalId?: string | null;
      insightType: string;
      severity: 'info' | 'warning' | 'critical' | 'positive';
      title: string;
      summary: string;
      recommendedAction: string;
      metricValue: number | null;
    }[] = [];

    // 2a. Z-Score Anomaly Detection from v_category_spending_trends
    const anomalyRes = await db.query<{
      category_id: number;
      category_name: string;
      monthly_spend: string;
      avg_monthly_spend: string;
      z_score: string;
    }>(
      `SELECT category_id, category_name, monthly_spend, avg_monthly_spend, z_score
       FROM v_category_spending_trends
       WHERE user_id = $1 AND month_start = DATE_TRUNC('month', CURRENT_DATE)::DATE AND z_score >= 1.35
       ORDER BY z_score DESC
       LIMIT 3`,
      [userId]
    );

    for (const anom of anomalyRes.rows) {
      const spend = Number(anom.monthly_spend);
      const avg = Number(anom.avg_monthly_spend);
      const pctAbove = avg > 0 ? Math.round(((spend - avg) / avg) * 100) : 0;
      insightsToInsert.push({
        relatedCategoryId: anom.category_id,
        insightType: 'anomaly',
        severity: Number(anom.z_score) >= 1.8 ? 'critical' : 'warning',
        title: `Spending spike in ${anom.category_name} (+${pctAbove}% vs average)`,
        summary: `This month's ${anom.category_name} spending ($${spend.toFixed(2)}) is ${anom.z_score} standard deviations above your 6-month average ($${avg.toFixed(2)}).`,
        recommendedAction: `Inspect individual ${anom.category_name} transactions to confirm whether this was a one-off purchase or a shifting habit.`,
        metricValue: spend,
      });
    }

    // 2b. Budget Overrun Forecast (current spend + projected vs budget limit)
    const budgetRes = await db.query<{
      budget_id: string;
      category_id: number;
      category_name: string;
      limit_amount: string;
      spent_amount: string;
      utilization_pct: string;
      budget_status: string;
    }>(
      `SELECT budget_id, category_id, category_name, limit_amount, spent_amount, utilization_pct, budget_status
       FROM v_budget_utilization
       WHERE user_id = $1 AND period_month = DATE_TRUNC('month', CURRENT_DATE)::DATE`,
      [userId]
    );

    for (const b of budgetRes.rows) {
      const util = Number(b.utilization_pct);
      const nextMonthFc = createdForecasts.find(
        (f) => f.category_id === b.category_id && String(f.forecast_month).startsWith(addMonths(latestMonth, 1).slice(0, 7))
      );
      if (util >= 85 || (nextMonthFc && Number(nextMonthFc.predicted_amount) > Number(b.limit_amount))) {
        const fcAmt = nextMonthFc ? Number(nextMonthFc.predicted_amount) : Number(b.spent_amount);
        insightsToInsert.push({
          relatedCategoryId: b.category_id,
          relatedBudgetId: b.budget_id,
          insightType: 'overspend_risk',
          severity: util >= 100 ? 'critical' : 'warning',
          title: `${b.category_name} projected to exceed $${Number(b.limit_amount).toFixed(0)} budget`,
          summary: `Current utilization is ${util.toFixed(1)}%, and AI forecasts next month's ${b.category_name} spending at $${fcAmt.toFixed(2)}.`,
          recommendedAction: `Consider trimming discretionary ${b.category_name} spend by $${Math.max(25, Math.round(fcAmt - Number(b.limit_amount))).toFixed(0)}/mo or raising the budget cap.`,
          metricValue: fcAmt,
        });
      }
    }

    // 2c. Recurring Subscriptions Detection
    const subscriptions = await this.detectSubscriptions(userId);
    if (subscriptions.length > 0) {
      const totalMonthlySub = subscriptions.reduce((sum, s) => sum + s.averageAmount, 0);
      insightsToInsert.push({
        insightType: 'subscription_detected',
        severity: 'info',
        title: `${subscriptions.length} recurring subscriptions ($${totalMonthlySub.toFixed(2)}/mo)`,
        summary: `Detected consistent recurring charges including ${subscriptions.slice(0, 3).map((s) => s.merchantName).join(', ')}. Annualized cost: $${(totalMonthlySub * 12).toFixed(2)}.`,
        recommendedAction: `Audit unused memberships—canceling just one $15–$20/mo subscription frees up $180–$240/year toward your savings goals.`,
        metricValue: Number(totalMonthlySub.toFixed(2)),
      });
    }

    // 2d. Goal Trajectory & Cashflow Savings Opportunity
    const [goalsRes, cashflowRes] = await Promise.all([
      db.query<{
        goal_id: string;
        goal_name: string;
        remaining_amount: string;
        required_monthly_savings: string | null;
        progress_pct: string;
        status: string;
      }>(
        `SELECT goal_id, goal_name, remaining_amount, required_monthly_savings, progress_pct, status
         FROM v_goal_progress
         WHERE user_id = $1 AND status = 'active'
         ORDER BY priority ASC`,
        [userId]
      ),
      db.query<{ total_income: string; total_expense: string; net_savings: string; savings_rate_pct: string }>(
        `SELECT total_income, total_expense, net_savings, savings_rate_pct
         FROM v_monthly_cashflow
         WHERE user_id = $1
         ORDER BY month_start DESC
         LIMIT 3`,
        [userId]
      ),
    ]);

    const avgNetSavings =
      cashflowRes.rows.length > 0
        ? cashflowRes.rows.reduce((s, r) => s + Number(r.net_savings), 0) / cashflowRes.rows.length
        : 0;
    const avgSavingsRate =
      cashflowRes.rows.length > 0
        ? cashflowRes.rows.reduce((s, r) => s + Number(r.savings_rate_pct), 0) / cashflowRes.rows.length
        : 0;

    if (cashflowRes.rows.length > 0) {
      insightsToInsert.push({
        insightType: 'savings_opportunity',
        severity: avgSavingsRate >= 20 ? 'positive' : 'info',
        title:
          avgSavingsRate >= 20
            ? `Strong ${avgSavingsRate.toFixed(1)}% average savings rate`
            : `Savings rate at ${avgSavingsRate.toFixed(1)}% — room to optimize`,
        summary: `Across the last ${cashflowRes.rows.length} months, you averaged $${avgNetSavings.toFixed(2)}/mo in net cash surplus. Next month's total spend is forecasted at $${totalByMonth[0].toFixed(2)}.`,
        recommendedAction:
          avgNetSavings > 200
            ? `Automate transferring $${Math.round(avgNetSavings * 0.4)}/mo directly into your highest-priority financial goal.`
            : `Target reducing your top discretionary category by 10% to expand your monthly savings buffer.`,
        metricValue: Number(avgNetSavings.toFixed(2)),
      });
    }

    for (const g of goalsRes.rows.slice(0, 2)) {
      const reqMonthly = g.required_monthly_savings ? Number(g.required_monthly_savings) : 0;
      if (reqMonthly > 0) {
        const achievable = avgNetSavings >= reqMonthly;
        insightsToInsert.push({
          relatedGoalId: g.goal_id,
          insightType: 'goal_projection',
          severity: achievable ? 'positive' : 'warning',
          title: achievable
            ? `"${g.goal_name}" is on pace (${g.progress_pct}% funded)`
            : `"${g.goal_name}" needs $${reqMonthly.toFixed(0)}/mo to hit target`,
          summary: `Remaining balance is $${Number(g.remaining_amount).toFixed(2)}, requiring $${reqMonthly.toFixed(2)}/mo against your $${avgNetSavings.toFixed(2)}/mo average surplus.`,
          recommendedAction: achievable
            ? `Keep up your monthly contribution schedule to reach 100% ahead of target.`
            : `Allocate an extra $${Math.max(50, Math.round(reqMonthly - avgNetSavings)).toFixed(0)}/mo or extend the target date.`,
          metricValue: reqMonthly,
        });
      }
    }

    for (const ins of insightsToInsert) {
      await db.query(
        `INSERT INTO ai_insights (
           user_id, related_category_id, related_budget_id, related_goal_id,
           insight_type, severity, title, summary, recommended_action, metric_value
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          userId,
          ins.relatedCategoryId ?? null,
          ins.relatedBudgetId ?? null,
          ins.relatedGoalId ?? null,
          ins.insightType,
          ins.severity,
          ins.title,
          ins.summary,
          ins.recommendedAction,
          ins.metricValue,
        ]
      );
    }

    return this.getForecasts(userId);
  },

  async getForecasts(userId: string) {
    const [forecastsRes, historyRes, totalHistoryRes] = await Promise.all([
      db.query(
        `SELECT
           f.forecast_id, f.category_id,
           COALESCE(c.category_name, 'Total Expenses') AS category_name,
           COALESCE(c.color_hex, '#4F46E5') AS color_hex,
           f.forecast_month::TEXT AS forecast_month,
           f.predicted_amount, f.lower_bound, f.upper_bound,
           f.confidence_score, f.trend_direction, f.model_version, f.generated_at
         FROM ai_forecasts f
         LEFT JOIN categories c ON c.category_id = f.category_id
         WHERE f.user_id = $1
         ORDER BY f.forecast_month ASC, f.category_id NULLS FIRST`,
        [userId]
      ),
      db.query(
        `SELECT category_id, category_name, color_hex, month_start::TEXT AS month_start, monthly_spend
         FROM v_category_spending_trends
         WHERE user_id = $1
         ORDER BY month_start ASC`,
        [userId]
      ),
      db.query(
        `SELECT month_start::TEXT AS month_start, total_expense, total_income, rolling_3m_avg_expense
         FROM v_monthly_cashflow
         WHERE user_id = $1
         ORDER BY month_start ASC`,
        [userId]
      ),
    ]);

    return {
      forecasts: forecastsRes.rows,
      categoryHistory: historyRes.rows,
      monthlyHistory: totalHistoryRes.rows,
    };
  },

  async getInsights(userId: string, includeDismissed = false) {
    const res = await db.query(
      `SELECT
         i.insight_id, i.insight_type, i.severity, i.title, i.summary,
         i.recommended_action, i.metric_value, i.is_dismissed, i.generated_at,
         i.related_category_id, c.category_name AS related_category_name,
         i.related_budget_id, i.related_goal_id
       FROM ai_insights i
       LEFT JOIN categories c ON c.category_id = i.related_category_id
       WHERE i.user_id = $1 ${includeDismissed ? '' : 'AND i.is_dismissed = FALSE'}
       ORDER BY
         CASE i.severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 WHEN 'positive' THEN 2 ELSE 3 END,
         i.generated_at DESC`,
      [userId]
    );
    return res.rows;
  },

  async dismissInsight(insightId: string, userId: string): Promise<boolean> {
    const res = await db.query('UPDATE ai_insights SET is_dismissed = TRUE WHERE insight_id = $1 AND user_id = $2', [
      insightId,
      userId,
    ]);
    return (res.rowCount ?? 0) > 0;
  },

  async detectSubscriptions(userId: string) {
    const res = await db.query<{
      merchant_name: string;
      category_name: string | null;
      occurrences: string;
      avg_amount: string;
      stddev_amount: string;
      last_charged: string;
      is_flagged_recurring: boolean;
    }>(
      `SELECT
         t.merchant_name,
         MAX(c.category_name) AS category_name,
         COUNT(DISTINCT DATE_TRUNC('month', t.transaction_date)) AS occurrences,
         ROUND(AVG(t.amount), 2) AS avg_amount,
         ROUND(COALESCE(STDDEV_POP(t.amount), 0), 2) AS stddev_amount,
         MAX(t.transaction_date)::TEXT AS last_charged,
         BOOL_OR(t.is_recurring) AS is_flagged_recurring
       FROM transactions t
       LEFT JOIN categories c ON c.category_id = t.category_id
       WHERE t.user_id = $1
         AND t.transaction_type = 'expense'
         AND t.status <> 'void'
       GROUP BY t.merchant_name
       HAVING (COUNT(DISTINCT DATE_TRUNC('month', t.transaction_date)) >= 2
               AND COALESCE(STDDEV_POP(t.amount), 0) <= GREATEST(AVG(t.amount) * 0.12, 2.00))
          OR BOOL_OR(t.is_recurring) = TRUE
       ORDER BY AVG(t.amount) DESC`,
      [userId]
    );

    return res.rows.map((r) => ({
      merchantName: r.merchant_name,
      categoryName: r.category_name || 'Subscriptions & Software',
      occurrences: Number(r.occurrences),
      averageAmount: Number(r.avg_amount),
      annualizedCost: Number((Number(r.avg_amount) * 12).toFixed(2)),
      lastCharged: r.last_charged,
      isFlaggedRecurring: r.is_flagged_recurring,
    }));
  },
};
