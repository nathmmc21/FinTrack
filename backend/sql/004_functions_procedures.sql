-- FinTrack Stored Procedures and PL/pgSQL Functions

-- 1. Stored Procedure: Atomic Fund Transfer between two user accounts
CREATE OR REPLACE PROCEDURE sp_transfer_funds(
  p_user_id UUID,
  p_from_account_id UUID,
  p_to_account_id UUID,
  p_amount NUMERIC,
  p_date DATE,
  p_description TEXT,
  p_transfer_group_id UUID DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_from_balance NUMERIC(14,2);
  v_from_is_liability BOOLEAN;
  v_from_active BOOLEAN;
  v_from_name VARCHAR(120);
  v_to_active BOOLEAN;
  v_to_name VARCHAR(120);
  v_transfer_cat_id INT;
  v_group_id UUID;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be greater than zero' USING ERRCODE = 'P0001';
  END IF;

  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'Source and destination accounts must be different' USING ERRCODE = 'P0001';
  END IF;

  SELECT a.current_balance, at.is_liability, a.is_active, a.account_name
    INTO v_from_balance, v_from_is_liability, v_from_active, v_from_name
  FROM accounts a
  JOIN account_types at ON at.account_type_id = a.account_type_id
  WHERE a.account_id = p_from_account_id AND a.user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source account not found or does not belong to user' USING ERRCODE = 'P0001';
  END IF;

  IF NOT v_from_active THEN
    RAISE EXCEPTION 'Source account is inactive' USING ERRCODE = 'P0001';
  END IF;

  SELECT a.is_active, a.account_name
    INTO v_to_active, v_to_name
  FROM accounts a
  WHERE a.account_id = p_to_account_id AND a.user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Destination account not found or does not belong to user' USING ERRCODE = 'P0001';
  END IF;

  IF NOT v_to_active THEN
    RAISE EXCEPTION 'Destination account is inactive' USING ERRCODE = 'P0001';
  END IF;

  IF NOT v_from_is_liability AND v_from_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient funds in source account' USING ERRCODE = 'P0001';
  END IF;

  SELECT category_id INTO v_transfer_cat_id
  FROM categories
  WHERE category_type = 'transfer' AND is_system = TRUE
  ORDER BY category_id
  LIMIT 1;

  v_group_id := COALESCE(p_transfer_group_id, gen_random_uuid());

  INSERT INTO transactions (
    user_id, account_id, category_id, transfer_group_id, transaction_type,
    amount, transaction_date, merchant_name, raw_description, status, categorization_source
  ) VALUES (
    p_user_id, p_from_account_id, v_transfer_cat_id, v_group_id, 'transfer_out',
    p_amount, COALESCE(p_date, CURRENT_DATE),
    'Transfer to ' || v_to_name,
    COALESCE(NULLIF(TRIM(p_description), ''), 'Internal transfer to ' || v_to_name),
    'posted', 'rule'
  );

  INSERT INTO transactions (
    user_id, account_id, category_id, transfer_group_id, transaction_type,
    amount, transaction_date, merchant_name, raw_description, status, categorization_source
  ) VALUES (
    p_user_id, p_to_account_id, v_transfer_cat_id, v_group_id, 'transfer_in',
    p_amount, COALESCE(p_date, CURRENT_DATE),
    'Transfer from ' || v_from_name,
    COALESCE(NULLIF(TRIM(p_description), ''), 'Internal transfer from ' || v_from_name),
    'posted', 'rule'
  );
END;
$$;

-- 2. Stored Procedure: Allocate Contribution to Financial Goal
CREATE OR REPLACE PROCEDURE sp_allocate_goal_contribution(
  p_user_id UUID,
  p_goal_id UUID,
  p_source_account_id UUID,
  p_amount NUMERIC,
  p_note TEXT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_goal_status VARCHAR(20);
  v_goal_name VARCHAR(120);
  v_linked_account_id UUID;
  v_src_active BOOLEAN;
  v_src_balance NUMERIC(14,2);
  v_src_is_liability BOOLEAN;
  v_tx_id UUID := NULL;
  v_group_id UUID;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Contribution amount must be greater than zero' USING ERRCODE = 'P0001';
  END IF;

  SELECT status, goal_name, linked_account_id
    INTO v_goal_status, v_goal_name, v_linked_account_id
  FROM financial_goals
  WHERE goal_id = p_goal_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Financial goal not found' USING ERRCODE = 'P0001';
  END IF;

  IF v_goal_status NOT IN ('active', 'paused') THEN
    RAISE EXCEPTION 'Cannot contribute to a % goal', v_goal_status USING ERRCODE = 'P0001';
  END IF;

  IF p_source_account_id IS NOT NULL THEN
    SELECT a.is_active, a.current_balance, at.is_liability
      INTO v_src_active, v_src_balance, v_src_is_liability
    FROM accounts a
    JOIN account_types at ON at.account_type_id = a.account_type_id
    WHERE a.account_id = p_source_account_id AND a.user_id = p_user_id;

    IF NOT FOUND OR NOT v_src_active THEN
      RAISE EXCEPTION 'Source account not found or inactive' USING ERRCODE = 'P0001';
    END IF;

    IF NOT v_src_is_liability AND v_src_balance < p_amount THEN
      RAISE EXCEPTION 'Insufficient balance in source account' USING ERRCODE = 'P0001';
    END IF;

    -- If goal has a distinct linked savings/investment account, transfer funds atomically
    IF v_linked_account_id IS NOT NULL AND v_linked_account_id <> p_source_account_id THEN
      v_group_id := gen_random_uuid();
      CALL sp_transfer_funds(
        p_user_id,
        p_source_account_id,
        v_linked_account_id,
        p_amount,
        CURRENT_DATE,
        'Goal contribution: ' || v_goal_name,
        v_group_id
      );

      SELECT transaction_id INTO v_tx_id
      FROM transactions
      WHERE transfer_group_id = v_group_id AND transaction_type = 'transfer_out'
      LIMIT 1;
    END IF;
  END IF;

  INSERT INTO goal_contributions (
    goal_id, source_account_id, transaction_id, amount, contribution_date, note
  ) VALUES (
    p_goal_id, p_source_account_id, v_tx_id, p_amount, CURRENT_DATE, p_note
  );

  UPDATE financial_goals
  SET current_amount = current_amount + p_amount
  WHERE goal_id = p_goal_id;
END;
$$;

-- 3. PL/pgSQL Function: Record Single Transaction with Ownership Validation
CREATE OR REPLACE FUNCTION fn_record_transaction(
  p_user_id UUID,
  p_account_id UUID,
  p_category_id INT,
  p_transaction_type VARCHAR(20),
  p_amount NUMERIC,
  p_transaction_date DATE,
  p_merchant_name VARCHAR(160),
  p_raw_description TEXT,
  p_notes TEXT DEFAULT NULL,
  p_status VARCHAR(20) DEFAULT 'posted',
  p_is_recurring BOOLEAN DEFAULT FALSE,
  p_ai_suggested_category_id INT DEFAULT NULL,
  p_ai_confidence NUMERIC DEFAULT NULL,
  p_categorization_source VARCHAR(20) DEFAULT 'manual'
)
RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_account_active BOOLEAN;
  v_tx_id UUID;
BEGIN
  SELECT is_active INTO v_account_active
  FROM accounts
  WHERE account_id = p_account_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not found for user' USING ERRCODE = 'P0001';
  END IF;

  IF NOT v_account_active THEN
    RAISE EXCEPTION 'Cannot record transaction on an inactive account' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO transactions (
    user_id, account_id, category_id, transaction_type, amount, transaction_date,
    merchant_name, raw_description, notes, status, is_recurring,
    ai_suggested_category_id, ai_confidence, categorization_source
  ) VALUES (
    p_user_id, p_account_id, p_category_id, p_transaction_type, p_amount, COALESCE(p_transaction_date, CURRENT_DATE),
    p_merchant_name, p_raw_description, p_notes, COALESCE(p_status, 'posted'), COALESCE(p_is_recurring, FALSE),
    p_ai_suggested_category_id, p_ai_confidence, COALESCE(p_categorization_source, 'manual')
  )
  RETURNING transaction_id INTO v_tx_id;

  RETURN v_tx_id;
END;
$$;

-- 4. PL/pgSQL Function: SQL Linear Regression & Variance Baseline for AI Spending Forecast
CREATE OR REPLACE FUNCTION fn_get_spending_forecast_baseline(
  p_user_id UUID,
  p_months_back INT DEFAULT 6
)
RETURNS TABLE (
  category_id INT,
  category_name VARCHAR(80),
  color_hex CHAR(7),
  months_observed BIGINT,
  mean_monthly_spend NUMERIC(14,2),
  stddev_monthly_spend NUMERIC(14,2),
  linear_slope NUMERIC(14,4),
  linear_intercept NUMERIC(14,4),
  last_month_spend NUMERIC(14,2),
  latest_month DATE
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  RETURN QUERY
  WITH month_series AS (
    SELECT generate_series(
      (DATE_TRUNC('month', CURRENT_DATE) - ((GREATEST(p_months_back, 2) - 1) || ' months')::INTERVAL)::DATE,
      DATE_TRUNC('month', CURRENT_DATE)::DATE,
      INTERVAL '1 month'
    )::DATE AS month_start
  ),
  indexed_months AS (
    SELECT
      ms.month_start,
      ROW_NUMBER() OVER (ORDER BY ms.month_start)::NUMERIC AS month_idx
    FROM month_series ms
  ),
  active_expense_categories AS (
    SELECT DISTINCT c.category_id, c.category_name, c.color_hex
    FROM transactions t
    JOIN categories c ON c.category_id = t.category_id
    WHERE t.user_id = p_user_id
      AND t.transaction_type = 'expense'
      AND t.status <> 'void'
      AND t.transaction_date >= (DATE_TRUNC('month', CURRENT_DATE) - ((GREATEST(p_months_back, 2) - 1) || ' months')::INTERVAL)::DATE
  ),
  monthly_category_spend AS (
    SELECT
      aec.category_id,
      aec.category_name,
      aec.color_hex,
      im.month_start,
      im.month_idx,
      COALESCE(SUM(t.amount), 0)::NUMERIC(14,2) AS spend
    FROM active_expense_categories aec
    CROSS JOIN indexed_months im
    LEFT JOIN transactions t
      ON t.user_id = p_user_id
      AND t.category_id = aec.category_id
      AND t.transaction_type = 'expense'
      AND t.status <> 'void'
      AND DATE_TRUNC('month', t.transaction_date)::DATE = im.month_start
    GROUP BY aec.category_id, aec.category_name, aec.color_hex, im.month_start, im.month_idx
  )
  SELECT
    mcs.category_id,
    mcs.category_name,
    mcs.color_hex,
    COUNT(*) FILTER (WHERE mcs.spend > 0) AS months_observed,
    ROUND(AVG(mcs.spend), 2)::NUMERIC(14,2) AS mean_monthly_spend,
    ROUND(COALESCE(STDDEV_POP(mcs.spend), 0), 2)::NUMERIC(14,2) AS stddev_monthly_spend,
    ROUND(COALESCE(REGR_SLOPE(mcs.spend::DOUBLE PRECISION, mcs.month_idx::DOUBLE PRECISION), 0)::NUMERIC, 4)::NUMERIC(14,4) AS linear_slope,
    ROUND(COALESCE(REGR_INTERCEPT(mcs.spend::DOUBLE PRECISION, mcs.month_idx::DOUBLE PRECISION)::NUMERIC, AVG(mcs.spend)), 4)::NUMERIC(14,4) AS linear_intercept,
    (
      SELECT m2.spend
      FROM monthly_category_spend m2
      WHERE m2.category_id = mcs.category_id
      ORDER BY m2.month_start DESC
      LIMIT 1
    )::NUMERIC(14,2) AS last_month_spend,
    MAX(mcs.month_start) AS latest_month
  FROM monthly_category_spend mcs
  GROUP BY mcs.category_id, mcs.category_name, mcs.color_hex
  ORDER BY mean_monthly_spend DESC;
END;
$$;
