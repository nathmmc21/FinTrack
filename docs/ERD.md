# FinTrack Entity-Relationship Diagram (ERD) & Normalization Analysis

## 1. Entity-Relationship Diagram (15 Tables, 3NF)

```mermaid
erDiagram
    ROLES ||--o{ USERS : "assigns"
    USERS ||--o{ REFRESH_TOKENS : "owns"
    USERS ||--o{ ACCOUNTS : "holds"
    USERS ||--o{ CATEGORIES : "customizes"
    USERS ||--o{ TRANSACTIONS : "records"
    USERS ||--o{ BUDGETS : "sets"
    USERS ||--o{ FINANCIAL_GOALS : "pursues"
    USERS ||--o{ AI_CATEGORIZATION_RULES : "trains"
    USERS ||--o{ AI_FORECASTS : "receives"
    USERS ||--o{ AI_INSIGHTS : "receives"
    USERS ||--o{ AUDIT_LOGS : "triggers"

    INSTITUTIONS ||--o{ ACCOUNTS : "hosts"
    ACCOUNT_TYPES ||--o{ ACCOUNTS : "classifies"
    ACCOUNTS ||--o{ TRANSACTIONS : "contains"
    ACCOUNTS ||--o{ FINANCIAL_GOALS : "links"
    ACCOUNTS ||--o{ GOAL_CONTRIBUTIONS : "funds"

    CATEGORIES ||--o{ CATEGORIES : "parent_of"
    CATEGORIES ||--o{ TRANSACTIONS : "categorizes"
    CATEGORIES ||--o{ BUDGETS : "caps"
    CATEGORIES ||--o{ AI_CATEGORIZATION_RULES : "maps_to"
    CATEGORIES ||--o{ AI_FORECASTS : "projects"
    CATEGORIES ||--o{ AI_INSIGHTS : "references"

    BUDGETS ||--o{ AI_INSIGHTS : "alerts"
    FINANCIAL_GOALS ||--o{ GOAL_CONTRIBUTIONS : "receives"
    FINANCIAL_GOALS ||--o{ AI_INSIGHTS : "projects"
    TRANSACTIONS ||--o{ GOAL_CONTRIBUTIONS : "links"
    REFRESH_TOKENS ||--o| REFRESH_TOKENS : "rotates_to"

    ROLES {
        serial role_id PK
        varchar role_name UK
        jsonb permissions
    }
    USERS {
        uuid user_id PK
        int role_id FK
        varchar email UK
        varchar password_hash
        varchar full_name
        char base_currency
        boolean is_active
    }
    REFRESH_TOKENS {
        uuid token_id PK
        uuid user_id FK
        varchar token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        uuid replaced_by_token_id FK
    }
    INSTITUTIONS {
        serial institution_id PK
        varchar institution_name UK
        varchar institution_type
        varchar routing_code
    }
    ACCOUNT_TYPES {
        serial account_type_id PK
        varchar type_code UK
        varchar display_name
        boolean is_liability
    }
    ACCOUNTS {
        uuid account_id PK
        uuid user_id FK
        int institution_id FK
        int account_type_id FK
        varchar account_name
        numeric current_balance
        numeric credit_limit
    }
    CATEGORIES {
        serial category_id PK
        uuid user_id FK
        int parent_category_id FK
        varchar category_name
        varchar category_type
        boolean is_system
    }
    TRANSACTIONS {
        uuid transaction_id PK
        uuid user_id FK
        uuid account_id FK
        int category_id FK
        uuid transfer_group_id
        varchar transaction_type
        numeric amount
        date transaction_date
        varchar merchant_name
        int ai_suggested_category_id FK
        numeric ai_confidence
    }
    BUDGETS {
        uuid budget_id PK
        uuid user_id FK
        int category_id FK
        date period_month
        numeric limit_amount
        numeric alert_threshold_pct
    }
    FINANCIAL_GOALS {
        uuid goal_id PK
        uuid user_id FK
        uuid linked_account_id FK
        varchar goal_name
        varchar goal_category
        numeric target_amount
        numeric current_amount
        date target_date
        varchar status
    }
    GOAL_CONTRIBUTIONS {
        uuid contribution_id PK
        uuid goal_id FK
        uuid source_account_id FK
        uuid transaction_id FK
        numeric amount
        date contribution_date
    }
    AI_CATEGORIZATION_RULES {
        serial rule_id PK
        uuid user_id FK
        int category_id FK
        varchar keyword_pattern
        varchar match_type
        numeric weight
    }
    AI_FORECASTS {
        uuid forecast_id PK
        uuid user_id FK
        int category_id FK
        date forecast_month
        numeric predicted_amount
        numeric lower_bound
        numeric upper_bound
    }
    AI_INSIGHTS {
        uuid insight_id PK
        uuid user_id FK
        int related_category_id FK
        uuid related_budget_id FK
        uuid related_goal_id FK
        varchar insight_type
        varchar severity
        varchar title
    }
    AUDIT_LOGS {
        bigserial audit_id PK
        uuid user_id FK
        varchar table_name
        varchar record_id
        varchar action
        jsonb old_data
        jsonb new_data
    }
```

## 2. Third Normal Form (3NF) Justification

1. **First Normal Form (1NF)**:
   - Every table has an atomic primary key (`UUID`, `SERIAL`, or `BIGSERIAL`) and no repeating groups or multi-valued columns.
   - Multi-row entities such as `goal_contributions` and `refresh_tokens` are modeled as child tables rather than arrays.
2. **Second Normal Form (2NF)**:
   - All tables with composite uniqueness (`budgets` on `(user_id, category_id, period_month)`, `ai_forecasts` on `(user_id, category_id, forecast_month)`) use surrogate primary keys (`budget_id`, `forecast_id`), and every non-key attribute depends on the entire key.
3. **Third Normal Form (3NF)**:
   - No transitive dependencies exist:
     - `users` stores `role_id` referencing `roles` rather than repeating `role_name` and `permissions`.
     - `accounts` references `institutions` (`institution_id`) and `account_types` (`account_type_id`, where `is_liability` lives), avoiding duplication of institution routing codes or liability semantics.
     - `transactions` stores `category_id` rather than duplicating `category_name` or `color_hex`, and stores `transfer_group_id` to pair `transfer_out` and `transfer_in` rows without redundant source/destination attributes.
     - Derived aggregates (`net_worth`, `spent_amount`, `utilization_pct`, `required_monthly_savings`) are computed dynamically in SQL views (`v_user_net_worth`, `v_budget_utilization`, `v_goal_progress`) rather than stored redundantly.
