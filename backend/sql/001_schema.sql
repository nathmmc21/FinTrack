-- FinTrack PostgreSQL Schema (3NF Normalized)
-- 15 Core Relational Tables with Primary Keys, Foreign Keys, CHECK, and UNIQUE constraints.

CREATE TABLE IF NOT EXISTS roles (
  role_id SERIAL PRIMARY KEY,
  role_name VARCHAR(30) NOT NULL UNIQUE,
  description TEXT,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE RESTRICT,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  base_currency CHAR(3) NOT NULL DEFAULT 'USD',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  replaced_by_token_id UUID REFERENCES refresh_tokens(token_id) ON DELETE SET NULL,
  user_agent VARCHAR(255),
  ip_address VARCHAR(45),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutions (
  institution_id SERIAL PRIMARY KEY,
  institution_name VARCHAR(120) NOT NULL UNIQUE,
  institution_type VARCHAR(40) NOT NULL CHECK (institution_type IN ('bank', 'credit_union', 'brokerage', 'digital_wallet', 'card_issuer')),
  routing_code VARCHAR(32),
  country_code CHAR(2) NOT NULL DEFAULT 'US',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS account_types (
  account_type_id SERIAL PRIMARY KEY,
  type_code VARCHAR(30) NOT NULL UNIQUE,
  display_name VARCHAR(60) NOT NULL,
  is_liability BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS accounts (
  account_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  institution_id INT REFERENCES institutions(institution_id) ON DELETE SET NULL,
  account_type_id INT NOT NULL REFERENCES account_types(account_type_id) ON DELETE RESTRICT,
  account_name VARCHAR(120) NOT NULL,
  account_mask VARCHAR(4),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  current_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  credit_limit NUMERIC(14,2) CHECK (credit_limit IS NULL OR credit_limit >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  category_id SERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
  parent_category_id INT REFERENCES categories(category_id) ON DELETE SET NULL,
  category_name VARCHAR(80) NOT NULL,
  category_type VARCHAR(20) NOT NULL CHECK (category_type IN ('income', 'expense', 'transfer')),
  icon VARCHAR(40) NOT NULL DEFAULT 'tag',
  color_hex CHAR(7) NOT NULL DEFAULT '#64748B',
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
  transaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  category_id INT REFERENCES categories(category_id) ON DELETE SET NULL,
  transfer_group_id UUID,
  transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('income', 'expense', 'transfer_in', 'transfer_out')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  transaction_date DATE NOT NULL,
  merchant_name VARCHAR(160) NOT NULL,
  raw_description TEXT,
  notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'posted' CHECK (status IN ('pending', 'posted', 'void')),
  is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  ai_suggested_category_id INT REFERENCES categories(category_id) ON DELETE SET NULL,
  ai_confidence NUMERIC(5,4) CHECK (ai_confidence IS NULL OR (ai_confidence >= 0 AND ai_confidence <= 1)),
  categorization_source VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (categorization_source IN ('manual', 'ai_model', 'llm', 'rule')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS budgets (
  budget_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES categories(category_id) ON DELETE RESTRICT,
  period_month DATE NOT NULL CHECK (EXTRACT(DAY FROM period_month) = 1),
  limit_amount NUMERIC(14,2) NOT NULL CHECK (limit_amount > 0),
  alert_threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 80.00 CHECK (alert_threshold_pct > 0 AND alert_threshold_pct <= 100),
  rollover_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, category_id, period_month)
);

CREATE TABLE IF NOT EXISTS financial_goals (
  goal_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  linked_account_id UUID REFERENCES accounts(account_id) ON DELETE SET NULL,
  goal_name VARCHAR(120) NOT NULL,
  goal_category VARCHAR(40) NOT NULL CHECK (goal_category IN ('emergency_fund', 'retirement', 'home', 'travel', 'education', 'debt_payoff', 'investment', 'other')),
  target_amount NUMERIC(14,2) NOT NULL CHECK (target_amount > 0),
  current_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (current_amount >= 0),
  target_date DATE,
  priority SMALLINT NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS goal_contributions (
  contribution_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES financial_goals(goal_id) ON DELETE CASCADE,
  source_account_id UUID REFERENCES accounts(account_id) ON DELETE SET NULL,
  transaction_id UUID REFERENCES transactions(transaction_id) ON DELETE SET NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  contribution_date DATE NOT NULL DEFAULT CURRENT_DATE,
  note VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_categorization_rules (
  rule_id SERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES categories(category_id) ON DELETE CASCADE,
  keyword_pattern VARCHAR(120) NOT NULL,
  match_type VARCHAR(20) NOT NULL DEFAULT 'contains' CHECK (match_type IN ('contains', 'regex', 'exact')),
  weight NUMERIC(4,2) NOT NULL DEFAULT 1.00 CHECK (weight > 0),
  hit_count INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_forecasts (
  forecast_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  category_id INT REFERENCES categories(category_id) ON DELETE CASCADE,
  forecast_month DATE NOT NULL,
  predicted_amount NUMERIC(14,2) NOT NULL CHECK (predicted_amount >= 0),
  lower_bound NUMERIC(14,2) NOT NULL CHECK (lower_bound >= 0),
  upper_bound NUMERIC(14,2) NOT NULL CHECK (upper_bound >= lower_bound),
  confidence_score NUMERIC(5,4) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
  trend_direction VARCHAR(15) NOT NULL CHECK (trend_direction IN ('increasing', 'decreasing', 'stable')),
  model_version VARCHAR(40) NOT NULL DEFAULT 'holt-linear-v1',
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_insights (
  insight_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  related_category_id INT REFERENCES categories(category_id) ON DELETE SET NULL,
  related_budget_id UUID REFERENCES budgets(budget_id) ON DELETE SET NULL,
  related_goal_id UUID REFERENCES financial_goals(goal_id) ON DELETE SET NULL,
  insight_type VARCHAR(30) NOT NULL CHECK (insight_type IN ('overspend_risk', 'anomaly', 'savings_opportunity', 'subscription_detected', 'goal_projection', 'categorization_summary')),
  severity VARCHAR(15) NOT NULL CHECK (severity IN ('info', 'warning', 'critical', 'positive')),
  title VARCHAR(180) NOT NULL,
  summary TEXT NOT NULL,
  recommended_action TEXT,
  metric_value NUMERIC(14,2),
  is_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
  table_name VARCHAR(60) NOT NULL,
  record_id VARCHAR(64) NOT NULL,
  action VARCHAR(16) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
