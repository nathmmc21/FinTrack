-- FinTrack Analytical SQL Views (CTEs, Window Functions, Aggregations)

-- 1. User Net Worth (Assets vs Liabilities)
CREATE OR REPLACE VIEW v_user_net_worth AS
SELECT
  a.user_id,
  COALESCE(SUM(CASE WHEN at.is_liability = FALSE AND a.is_active THEN a.current_balance ELSE 0 END), 0)::NUMERIC(14,2) AS total_assets,
  COALESCE(SUM(CASE WHEN at.is_liability = TRUE AND a.is_active THEN a.current_balance ELSE 0 END), 0)::NUMERIC(14,2) AS total_liabilities,
  (
    COALESCE(SUM(CASE WHEN at.is_liability = FALSE AND a.is_active THEN a.current_balance ELSE 0 END), 0) -
    COALESCE(SUM(CASE WHEN at.is_liability = TRUE AND a.is_active THEN a.current_balance ELSE 0 END), 0)
  )::NUMERIC(14,2) AS net_worth,
  COUNT(*) FILTER (WHERE a.is_active) AS active_account_count
FROM accounts a
JOIN account_types at ON at.account_type_id = a.account_type_id
GROUP BY a.user_id;

-- 2. Monthly Budget Utilization View
CREATE OR REPLACE VIEW v_budget_utilization AS
SELECT
  b.budget_id,
  b.user_id,
  b.category_id,
  c.category_name,
  c.color_hex,
  c.icon,
  b.period_month,
  b.limit_amount,
  b.alert_threshold_pct,
  b.rollover_enabled,
  COALESCE(SUM(t.amount), 0)::NUMERIC(14,2) AS spent_amount,
  (b.limit_amount - COALESCE(SUM(t.amount), 0))::NUMERIC(14,2) AS remaining_amount,
  ROUND((COALESCE(SUM(t.amount), 0) / NULLIF(b.limit_amount, 0)) * 100, 2)::NUMERIC(6,2) AS utilization_pct,
  CASE
    WHEN COALESCE(SUM(t.amount), 0) >= b.limit_amount THEN 'exceeded'
    WHEN (COALESCE(SUM(t.amount), 0) / NULLIF(b.limit_amount, 0)) * 100 >= b.alert_threshold_pct THEN 'warning'
    ELSE 'on_track'
  END AS budget_status
FROM budgets b
JOIN categories c ON c.category_id = b.category_id
LEFT JOIN transactions t
  ON t.user_id = b.user_id
  AND t.category_id = b.category_id
  AND t.transaction_type = 'expense'
  AND t.status <> 'void'
  AND DATE_TRUNC('month', t.transaction_date)::DATE = b.period_month
GROUP BY b.budget_id, c.category_id, c.category_name, c.color_hex, c.icon;

-- 3. Monthly Cashflow with MoM LAG and 3-Month Rolling Average
CREATE OR REPLACE VIEW v_monthly_cashflow AS
WITH monthly_totals AS (
  SELECT
    t.user_id,
    DATE_TRUNC('month', t.transaction_date)::DATE AS month_start,
    COALESCE(SUM(CASE WHEN t.transaction_type = 'income' THEN t.amount ELSE 0 END), 0)::NUMERIC(14,2) AS total_income,
    COALESCE(SUM(CASE WHEN t.transaction_type = 'expense' THEN t.amount ELSE 0 END), 0)::NUMERIC(14,2) AS total_expense,
    COUNT(*) FILTER (WHERE t.status <> 'void') AS transaction_count
  FROM transactions t
  WHERE t.status <> 'void'
  GROUP BY t.user_id, DATE_TRUNC('month', t.transaction_date)::DATE
)
SELECT
  mt.user_id,
  mt.month_start,
  mt.total_income,
  mt.total_expense,
  (mt.total_income - mt.total_expense)::NUMERIC(14,2) AS net_savings,
  CASE
    WHEN mt.total_income > 0
      THEN ROUND(((mt.total_income - mt.total_expense) / mt.total_income) * 100, 2)
    ELSE 0.00
  END::NUMERIC(6,2) AS savings_rate_pct,
  mt.transaction_count,
  LAG(mt.total_expense) OVER (PARTITION BY mt.user_id ORDER BY mt.month_start)::NUMERIC(14,2) AS prev_month_expense,
  ROUND(
    AVG(mt.total_expense) OVER (
      PARTITION BY mt.user_id
      ORDER BY mt.month_start
      ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
    ), 2
  )::NUMERIC(14,2) AS rolling_3m_avg_expense
FROM monthly_totals mt;

-- 4. Category Spending Trends with Trailing Mean, StdDev, and Z-Score
CREATE OR REPLACE VIEW v_category_spending_trends AS
WITH cat_months AS (
  SELECT
    t.user_id,
    t.category_id,
    c.category_name,
    c.color_hex,
    DATE_TRUNC('month', t.transaction_date)::DATE AS month_start,
    SUM(t.amount)::NUMERIC(14,2) AS monthly_spend,
    COUNT(*) AS tx_count
  FROM transactions t
  JOIN categories c ON c.category_id = t.category_id
  WHERE t.transaction_type = 'expense'
    AND t.status <> 'void'
    AND t.category_id IS NOT NULL
  GROUP BY t.user_id, t.category_id, c.category_name, c.color_hex, DATE_TRUNC('month', t.transaction_date)::DATE
)
SELECT
  cm.user_id,
  cm.category_id,
  cm.category_name,
  cm.color_hex,
  cm.month_start,
  cm.monthly_spend,
  cm.tx_count,
  ROUND(AVG(cm.monthly_spend) OVER (PARTITION BY cm.user_id, cm.category_id), 2)::NUMERIC(14,2) AS avg_monthly_spend,
  ROUND(COALESCE(STDDEV_POP(cm.monthly_spend) OVER (PARTITION BY cm.user_id, cm.category_id), 0), 2)::NUMERIC(14,2) AS stddev_monthly_spend,
  CASE
    WHEN COALESCE(STDDEV_POP(cm.monthly_spend) OVER (PARTITION BY cm.user_id, cm.category_id), 0) > 0
      THEN ROUND(
        (cm.monthly_spend - AVG(cm.monthly_spend) OVER (PARTITION BY cm.user_id, cm.category_id))
        / STDDEV_POP(cm.monthly_spend) OVER (PARTITION BY cm.user_id, cm.category_id),
        3
      )
    ELSE 0.000
  END::NUMERIC(8,3) AS z_score
FROM cat_months cm;

-- 5. Financial Goal Progress & Required Monthly Pace
CREATE OR REPLACE VIEW v_goal_progress AS
SELECT
  g.goal_id,
  g.user_id,
  g.linked_account_id,
  a.account_name AS linked_account_name,
  g.goal_name,
  g.goal_category,
  g.target_amount,
  g.current_amount,
  GREATEST(g.target_amount - g.current_amount, 0)::NUMERIC(14,2) AS remaining_amount,
  LEAST(ROUND((g.current_amount / NULLIF(g.target_amount, 0)) * 100, 2), 100.00)::NUMERIC(6,2) AS progress_pct,
  g.target_date,
  CASE
    WHEN g.target_date IS NOT NULL THEN (g.target_date - CURRENT_DATE)
    ELSE NULL
  END AS days_remaining,
  CASE
    WHEN g.status = 'completed' OR g.current_amount >= g.target_amount THEN 0.00
    WHEN g.target_date IS NULL THEN NULL
    WHEN g.target_date <= CURRENT_DATE THEN (g.target_amount - g.current_amount)
    ELSE ROUND(
      (g.target_amount - g.current_amount) /
      GREATEST(((g.target_date - CURRENT_DATE)::NUMERIC / 30.4375), 1.0),
      2
    )
  END::NUMERIC(14,2) AS required_monthly_savings,
  g.priority,
  g.status,
  g.created_at,
  g.updated_at
FROM financial_goals g
LEFT JOIN accounts a ON a.account_id = g.linked_account_id;
