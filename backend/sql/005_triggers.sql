-- FinTrack Database Triggers

-- 1. Automatic updated_at timestamp maintenance
CREATE OR REPLACE FUNCTION fn_trg_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION fn_trg_set_updated_at();

DROP TRIGGER IF EXISTS trg_accounts_updated_at ON accounts;
CREATE TRIGGER trg_accounts_updated_at
  BEFORE UPDATE ON accounts
  FOR EACH ROW EXECUTE FUNCTION fn_trg_set_updated_at();

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON transactions;
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION fn_trg_set_updated_at();

DROP TRIGGER IF EXISTS trg_budgets_updated_at ON budgets;
CREATE TRIGGER trg_budgets_updated_at
  BEFORE UPDATE ON budgets
  FOR EACH ROW EXECUTE FUNCTION fn_trg_set_updated_at();

DROP TRIGGER IF EXISTS trg_goals_updated_at ON financial_goals;
CREATE TRIGGER trg_goals_updated_at
  BEFORE UPDATE ON financial_goals
  FOR EACH ROW EXECUTE FUNCTION fn_trg_set_updated_at();

-- 2. Automatic Account Balance Synchronization on Transaction INSERT/UPDATE/DELETE
CREATE OR REPLACE FUNCTION fn_tx_balance_delta(
  p_tx_type VARCHAR,
  p_amount NUMERIC,
  p_is_liability BOOLEAN
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_is_liability THEN
    -- For credit cards / liabilities: spending increases balance owed, income/payment decreases balance owed
    IF p_tx_type IN ('expense', 'transfer_out') THEN
      RETURN p_amount;
    ELSE
      RETURN -p_amount;
    END IF;
  ELSE
    -- For asset accounts: income/transfer_in increases balance, expense/transfer_out decreases balance
    IF p_tx_type IN ('income', 'transfer_in') THEN
      RETURN p_amount;
    ELSE
      RETURN -p_amount;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION fn_trg_sync_account_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_old_is_liability BOOLEAN;
  v_new_is_liability BOOLEAN;
  v_old_delta NUMERIC(14,2) := 0;
  v_new_delta NUMERIC(14,2) := 0;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'void' THEN
      SELECT at.is_liability INTO v_new_is_liability
      FROM accounts a
      JOIN account_types at ON at.account_type_id = a.account_type_id
      WHERE a.account_id = NEW.account_id;

      v_new_delta := fn_tx_balance_delta(NEW.transaction_type, NEW.amount, COALESCE(v_new_is_liability, FALSE));
      UPDATE accounts SET current_balance = current_balance + v_new_delta WHERE account_id = NEW.account_id;
    END IF;
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'void' THEN
      SELECT at.is_liability INTO v_old_is_liability
      FROM accounts a
      JOIN account_types at ON at.account_type_id = a.account_type_id
      WHERE a.account_id = OLD.account_id;

      v_old_delta := fn_tx_balance_delta(OLD.transaction_type, OLD.amount, COALESCE(v_old_is_liability, FALSE));
      UPDATE accounts SET current_balance = current_balance - v_old_delta WHERE account_id = OLD.account_id;
    END IF;
    RETURN OLD;

  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'void' THEN
      SELECT at.is_liability INTO v_old_is_liability
      FROM accounts a
      JOIN account_types at ON at.account_type_id = a.account_type_id
      WHERE a.account_id = OLD.account_id;

      v_old_delta := fn_tx_balance_delta(OLD.transaction_type, OLD.amount, COALESCE(v_old_is_liability, FALSE));
      UPDATE accounts SET current_balance = current_balance - v_old_delta WHERE account_id = OLD.account_id;
    END IF;

    IF NEW.status <> 'void' THEN
      SELECT at.is_liability INTO v_new_is_liability
      FROM accounts a
      JOIN account_types at ON at.account_type_id = a.account_type_id
      WHERE a.account_id = NEW.account_id;

      v_new_delta := fn_tx_balance_delta(NEW.transaction_type, NEW.amount, COALESCE(v_new_is_liability, FALSE));
      UPDATE accounts SET current_balance = current_balance + v_new_delta WHERE account_id = NEW.account_id;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_account_balance ON transactions;
CREATE TRIGGER trg_sync_account_balance
  AFTER INSERT OR UPDATE OR DELETE ON transactions
  FOR EACH ROW EXECUTE FUNCTION fn_trg_sync_account_balance();

-- 3. Automatic Goal Completion Trigger
CREATE OR REPLACE FUNCTION fn_trg_goal_auto_complete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.current_amount >= NEW.target_amount AND NEW.status = 'active' THEN
    NEW.status := 'completed';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_goal_auto_complete ON financial_goals;
CREATE TRIGGER trg_goal_auto_complete
  BEFORE UPDATE OF current_amount ON financial_goals
  FOR EACH ROW EXECUTE FUNCTION fn_trg_goal_auto_complete();

-- 4. Security & Compliance Audit Log Trigger
CREATE OR REPLACE FUNCTION fn_trg_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id UUID;
  v_record_id VARCHAR(64);
  v_old JSONB := NULL;
  v_new JSONB := NULL;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_old := to_jsonb(OLD);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_new := to_jsonb(NEW);
  END IF;

  IF TG_TABLE_NAME = 'accounts' THEN
    v_user_id := COALESCE(NEW.user_id, OLD.user_id);
    v_record_id := COALESCE(NEW.account_id, OLD.account_id)::TEXT;
  ELSIF TG_TABLE_NAME = 'transactions' THEN
    v_user_id := COALESCE(NEW.user_id, OLD.user_id);
    v_record_id := COALESCE(NEW.transaction_id, OLD.transaction_id)::TEXT;
  ELSIF TG_TABLE_NAME = 'budgets' THEN
    v_user_id := COALESCE(NEW.user_id, OLD.user_id);
    v_record_id := COALESCE(NEW.budget_id, OLD.budget_id)::TEXT;
  ELSIF TG_TABLE_NAME = 'financial_goals' THEN
    v_user_id := COALESCE(NEW.user_id, OLD.user_id);
    v_record_id := COALESCE(NEW.goal_id, OLD.goal_id)::TEXT;
  END IF;

  INSERT INTO audit_logs (user_id, table_name, record_id, action, old_data, new_data)
  VALUES (v_user_id, TG_TABLE_NAME, v_record_id, TG_OP, v_old, v_new);

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_accounts ON accounts;
CREATE TRIGGER trg_audit_accounts
  AFTER INSERT OR UPDATE OR DELETE ON accounts
  FOR EACH ROW EXECUTE FUNCTION fn_trg_audit_log();

DROP TRIGGER IF EXISTS trg_audit_transactions ON transactions;
CREATE TRIGGER trg_audit_transactions
  AFTER INSERT OR UPDATE OR DELETE ON transactions
  FOR EACH ROW EXECUTE FUNCTION fn_trg_audit_log();

DROP TRIGGER IF EXISTS trg_audit_budgets ON budgets;
CREATE TRIGGER trg_audit_budgets
  AFTER INSERT OR UPDATE OR DELETE ON budgets
  FOR EACH ROW EXECUTE FUNCTION fn_trg_audit_log();

DROP TRIGGER IF EXISTS trg_audit_goals ON financial_goals;
CREATE TRIGGER trg_audit_goals
  AFTER INSERT OR UPDATE OR DELETE ON financial_goals
  FOR EACH ROW EXECUTE FUNCTION fn_trg_audit_log();

-- 5. Budget Threshold Alert Trigger (writes overspend_risk into ai_insights)
CREATE OR REPLACE FUNCTION fn_trg_budget_threshold_alert()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_budget RECORD;
  v_spent NUMERIC(14,2);
  v_pct NUMERIC(6,2);
  v_cat_name VARCHAR(80);
  v_already_exists BOOLEAN;
BEGIN
  IF NEW.transaction_type <> 'expense' OR NEW.status = 'void' OR NEW.category_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT b.budget_id, b.limit_amount, b.alert_threshold_pct, c.category_name
    INTO v_budget
  FROM budgets b
  JOIN categories c ON c.category_id = b.category_id
  WHERE b.user_id = NEW.user_id
    AND b.category_id = NEW.category_id
    AND b.period_month = DATE_TRUNC('month', NEW.transaction_date)::DATE
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(t.amount), 0) INTO v_spent
  FROM transactions t
  WHERE t.user_id = NEW.user_id
    AND t.category_id = NEW.category_id
    AND t.transaction_type = 'expense'
    AND t.status <> 'void'
    AND DATE_TRUNC('month', t.transaction_date)::DATE = DATE_TRUNC('month', NEW.transaction_date)::DATE;

  v_pct := ROUND((v_spent / NULLIF(v_budget.limit_amount, 0)) * 100, 2);

  IF v_pct >= v_budget.alert_threshold_pct THEN
    SELECT EXISTS (
      SELECT 1 FROM ai_insights
      WHERE user_id = NEW.user_id
        AND related_budget_id = v_budget.budget_id
        AND insight_type = 'overspend_risk'
        AND is_dismissed = FALSE
        AND generated_at::DATE = CURRENT_DATE
    ) INTO v_already_exists;

    IF NOT v_already_exists THEN
      INSERT INTO ai_insights (
        user_id, related_category_id, related_budget_id, insight_type, severity,
        title, summary, recommended_action, metric_value
      ) VALUES (
        NEW.user_id,
        NEW.category_id,
        v_budget.budget_id,
        'overspend_risk',
        CASE WHEN v_pct >= 100 THEN 'critical' ELSE 'warning' END,
        v_budget.category_name || ' budget at ' || v_pct || '% utilization',
        'You have spent $' || TO_CHAR(v_spent, 'FM999,999,990.00') || ' of your $' || TO_CHAR(v_budget.limit_amount, 'FM999,999,990.00') || ' monthly limit for ' || v_budget.category_name || '.',
        'Review recent ' || v_budget.category_name || ' expenses or adjust your monthly allocation.',
        v_pct
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_budget_threshold_alert ON transactions;
CREATE TRIGGER trg_budget_threshold_alert
  AFTER INSERT ON transactions
  FOR EACH ROW EXECUTE FUNCTION fn_trg_budget_threshold_alert();
