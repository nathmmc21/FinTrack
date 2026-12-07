# FinTrack Data Dictionary

## 1. Relational Tables (15 Tables)

### `roles`
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `role_id` | `SERIAL` | `PRIMARY KEY` | Role identifier |
| `role_name` | `VARCHAR(30)` | `NOT NULL, UNIQUE` | Role key (`user`, `analyst`, `admin`) |
| `description` | `TEXT` | | Human-readable role summary |
| `permissions` | `JSONB` | `NOT NULL DEFAULT '{}'` | Granular capability map |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Creation timestamp |

### `users`
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `user_id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | User UUID |
| `role_id` | `INT` | `NOT NULL REFERENCES roles(role_id) ON DELETE RESTRICT` | Assigned RBAC role |
| `email` | `VARCHAR(255)` | `NOT NULL, UNIQUE` | Login email (lowercased) |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | `bcryptjs` (cost 12) password hash |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | Display name |
| `base_currency` | `CHAR(3)` | `NOT NULL DEFAULT 'USD'` | ISO 4217 currency code |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Account active flag |
| `last_login_at` | `TIMESTAMPTZ` | | Most recent successful login |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Auto-updated via trigger |

### `refresh_tokens`
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `token_id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Token record UUID |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(user_id) ON DELETE CASCADE` | Owning user |
| `token_hash` | `VARCHAR(64)` | `NOT NULL, UNIQUE` | SHA-256 hex digest of raw refresh token |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | Expiration timestamp |
| `revoked_at` | `TIMESTAMPTZ` | | Timestamp when rotated or logged out |
| `replaced_by_token_id` | `UUID` | `REFERENCES refresh_tokens(token_id) ON DELETE SET NULL` | Rotation chain link |
| `user_agent` | `VARCHAR(255)` | | Client user-agent |
| `ip_address` | `VARCHAR(45)` | | Client IP |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Creation timestamp |

### `institutions` & `account_types`
- **`institutions`**: `institution_id (SERIAL PK)`, `institution_name (VARCHAR(120) UNIQUE)`, `institution_type (bank|credit_union|brokerage|digital_wallet|card_issuer)`, `routing_code (VARCHAR(32))`, `country_code (CHAR(2))`, `created_at (TIMESTAMPTZ)`.
- **`account_types`**: `account_type_id (SERIAL PK)`, `type_code (VARCHAR(30) UNIQUE)`, `display_name (VARCHAR(60))`, `is_liability (BOOLEAN)`.

### `accounts`
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `account_id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Account UUID |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(user_id) ON DELETE CASCADE` | Account owner |
| `institution_id` | `INT` | `REFERENCES institutions(institution_id) ON DELETE SET NULL` | Financial institution |
| `account_type_id` | `INT` | `NOT NULL REFERENCES account_types(account_type_id) ON DELETE RESTRICT` | Checking, savings, credit_card, investment, cash |
| `account_name` | `VARCHAR(120)` | `NOT NULL` | Display name |
| `account_mask` | `VARCHAR(4)` | | Last 4 digits |
| `currency` | `CHAR(3)` | `NOT NULL DEFAULT 'USD'` | Currency code |
| `current_balance` | `NUMERIC(14,2)` | `NOT NULL DEFAULT 0.00` | Live balance maintained by `trg_sync_account_balance` |
| `credit_limit` | `NUMERIC(14,2)` | `CHECK (credit_limit IS NULL OR credit_limit >= 0)` | Credit limit for liability accounts |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Active flag |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Timestamps |

### `categories`
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `category_id` | `SERIAL` | `PRIMARY KEY` | Category ID |
| `user_id` | `UUID` | `REFERENCES users(user_id) ON DELETE CASCADE` | `NULL` for system categories |
| `parent_category_id` | `INT` | `REFERENCES categories(category_id) ON DELETE SET NULL` | Optional parent hierarchy |
| `category_name` | `VARCHAR(80)` | `NOT NULL` | Category label |
| `category_type` | `VARCHAR(20)` | `CHECK (category_type IN ('income','expense','transfer'))` | Flow direction |
| `icon` / `color_hex` | `VARCHAR(40)` / `CHAR(7)` | `NOT NULL` | UI metadata |
| `is_system` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Shared system flag |

### `transactions`
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `transaction_id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Transaction UUID |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(user_id) ON DELETE CASCADE` | Owner |
| `account_id` | `UUID` | `NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE` | Account |
| `category_id` | `INT` | `REFERENCES categories(category_id) ON DELETE SET NULL` | Assigned category |
| `transfer_group_id` | `UUID` | | Links paired `transfer_out` / `transfer_in` rows |
| `transaction_type` | `VARCHAR(20)` | `CHECK IN ('income','expense','transfer_in','transfer_out')` | Transaction direction |
| `amount` | `NUMERIC(14,2)` | `NOT NULL CHECK (amount > 0)` | Positive magnitude |
| `transaction_date` | `DATE` | `NOT NULL` | Posting date |
| `merchant_name` | `VARCHAR(160)` | `NOT NULL` | Cleaned merchant name |
| `raw_description` | `TEXT` | | Unmodified bank statement string |
| `status` | `VARCHAR(20)` | `CHECK IN ('pending','posted','void')` | Posting status |
| `is_recurring` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Subscription/recurring flag |
| `ai_suggested_category_id` | `INT` | `REFERENCES categories(category_id) ON DELETE SET NULL` | Original AI prediction |
| `ai_confidence` | `NUMERIC(5,4)` | `CHECK (0 <= ai_confidence <= 1)` | Prediction confidence |
| `categorization_source` | `VARCHAR(20)` | `CHECK IN ('manual','ai_model','llm','rule')` | Attribution source |

### `budgets`
- `budget_id (UUID PK)`, `user_id (UUID FK)`, `category_id (INT FK)`, `period_month (DATE, day=1)`, `limit_amount (NUMERIC(14,2) > 0)`, `alert_threshold_pct (NUMERIC(5,2) 0..100)`, `rollover_enabled (BOOLEAN)`, `UNIQUE(user_id, category_id, period_month)`.

### `financial_goals` & `goal_contributions`
- **`financial_goals`**: `goal_id (UUID PK)`, `user_id (UUID FK)`, `linked_account_id (UUID FK)`, `goal_name`, `goal_category (emergency_fund|retirement|home|travel|education|debt_payoff|investment|other)`, `target_amount (> 0)`, `current_amount (>= 0)`, `target_date (DATE)`, `priority (1..3)`, `status (active|completed|paused|cancelled)`.
- **`goal_contributions`**: `contribution_id (UUID PK)`, `goal_id (UUID FK)`, `source_account_id (UUID FK)`, `transaction_id (UUID FK)`, `amount (> 0)`, `contribution_date (DATE)`, `note`.

### `ai_categorization_rules`, `ai_forecasts`, `ai_insights`, `audit_logs`
- **`ai_categorization_rules`**: `rule_id (SERIAL PK)`, `user_id (UUID FK nullable)`, `category_id (INT FK)`, `keyword_pattern`, `match_type (contains|regex|exact)`, `weight`, `hit_count`, `is_active`.
- **`ai_forecasts`**: `forecast_id (UUID PK)`, `user_id (UUID FK)`, `category_id (INT FK nullable for total)`, `forecast_month (DATE)`, `predicted_amount`, `lower_bound`, `upper_bound`, `confidence_score`, `trend_direction (increasing|decreasing|stable)`, `model_version`.
- **`ai_insights`**: `insight_id (UUID PK)`, `user_id (UUID FK)`, `related_category_id`, `related_budget_id`, `related_goal_id`, `insight_type`, `severity (info|warning|critical|positive)`, `title`, `summary`, `recommended_action`, `metric_value`, `is_dismissed`.
- **`audit_logs`**: `audit_id (BIGSERIAL PK)`, `user_id (UUID FK)`, `table_name`, `record_id`, `action (INSERT|UPDATE|DELETE)`, `old_data (JSONB)`, `new_data (JSONB)`, `created_at`.

---

## 2. Analytical SQL Views (5)
1. `v_user_net_worth` — Computes `total_assets`, `total_liabilities`, `net_worth`, and `active_account_count` per user.
2. `v_budget_utilization` — Joins `budgets`, `categories`, and monthly `transactions` to output `spent_amount`, `remaining_amount`, `utilization_pct`, and `budget_status`.
3. `v_monthly_cashflow` — Uses CTE + `LAG()` and `AVG() OVER (ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)` for month-over-month spending and 3-month rolling averages.
4. `v_category_spending_trends` — Computes per-category monthly spend, trailing average, `STDDEV_POP()`, and `z_score` for anomaly detection.
5. `v_goal_progress` — Computes `progress_pct`, `days_remaining`, and `required_monthly_savings`.

## 3. Stored Procedures & PL/pgSQL Functions (4)
1. `sp_transfer_funds(...)` — Atomic transfer between two active user accounts with balance validation and paired `transfer_out`/`transfer_in` rows.
2. `sp_allocate_goal_contribution(...)` — Validates goal & source account, optionally executes `sp_transfer_funds`, records `goal_contributions`, and increments `financial_goals.current_amount`.
3. `fn_record_transaction(...) RETURNS UUID` — Validates active account ownership and inserts a transaction.
4. `fn_get_spending_forecast_baseline(p_user_id, p_months_back)` — Uses `generate_series`, CTEs, `REGR_SLOPE`, `REGR_INTERCEPT`, and `STDDEV_POP` to compute statistical spending baselines.

## 4. Database Triggers (5 Types / 8 Bindings)
1. `trg_*_updated_at` (`users`, `accounts`, `transactions`, `budgets`, `financial_goals`) — Maintains `updated_at`.
2. `trg_sync_account_balance` (`transactions`) — Automatically updates `accounts.current_balance` on `INSERT`/`UPDATE`/`DELETE` respecting `account_types.is_liability`.
3. `trg_goal_auto_complete` (`financial_goals`) — Auto-transitions `status` to `'completed'` when `current_amount >= target_amount`.
4. `trg_audit_*` (`accounts`, `transactions`, `budgets`, `financial_goals`) — Writes `JSONB` snapshots to `audit_logs`.
5. `trg_budget_threshold_alert` (`transactions`) — Inserts `'overspend_risk'` insight when an expense crosses a budget's `alert_threshold_pct`.
