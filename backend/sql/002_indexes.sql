-- FinTrack Strategic Indexes for High-Frequency Query Paths

-- Transactions composite & partial indexes
CREATE INDEX IF NOT EXISTS idx_transactions_user_date
  ON transactions (user_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_category_date
  ON transactions (user_id, category_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_account_date
  ON transactions (account_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_posted_expenses
  ON transactions (user_id, transaction_date, category_id)
  WHERE transaction_type = 'expense' AND status = 'posted';

CREATE INDEX IF NOT EXISTS idx_transactions_transfer_group
  ON transactions (transfer_group_id)
  WHERE transfer_group_id IS NOT NULL;

-- Accounts & Budgets & Goals
CREATE INDEX IF NOT EXISTS idx_accounts_user_active
  ON accounts (user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_budgets_user_month
  ON budgets (user_id, period_month);

CREATE INDEX IF NOT EXISTS idx_goals_user_status
  ON financial_goals (user_id, status);

CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal
  ON goal_contributions (goal_id, contribution_date DESC);

-- Categories unique scoping (system vs user-owned)
CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_system_name_type
  ON categories (LOWER(category_name), category_type)
  WHERE user_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_user_name_type
  ON categories (user_id, LOWER(category_name), category_type)
  WHERE user_id IS NOT NULL;

-- Refresh tokens active lookup
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_active
  ON refresh_tokens (user_id, expires_at)
  WHERE revoked_at IS NULL;

-- AI rules, forecasts, insights
CREATE INDEX IF NOT EXISTS idx_ai_rules_active
  ON ai_categorization_rules (user_id, is_active);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_rules_system_pattern
  ON ai_categorization_rules (category_id, LOWER(keyword_pattern))
  WHERE user_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_forecasts_category
  ON ai_forecasts (user_id, category_id, forecast_month)
  WHERE category_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_forecasts_total
  ON ai_forecasts (user_id, forecast_month)
  WHERE category_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_ai_insights_user_active
  ON ai_insights (user_id, generated_at DESC)
  WHERE is_dismissed = FALSE;

-- Audit logs
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created
  ON audit_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_table_record
  ON audit_logs (table_name, record_id);
