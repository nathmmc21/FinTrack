# FinTrack REST API Documentation

Base URL: `/api`
Authentication: JWT Bearer token (`Authorization: Bearer <token>`) + `HttpOnly` rotating refresh token cookie (`fintrack_rt` scoped to `/api/auth`).
Error Format:
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description",
    "details": []
  }
}
```

## RBAC Permissions Matrix

| Endpoint Group | `user` | `analyst` | `admin` |
|---|---|---|---|
| `/auth/*`, `/dashboard/*`, `/accounts/*`, `/transactions/*`, `/budgets/*`, `/goals/*`, `/ai/*` | Own Data | Own Data | Own Data |
| `POST /categories` (`isSystem: true`) | 201 (personal only) | 201 (personal only) | 201 (system allowed) |
| `GET /admin/analytics`, `GET /admin/db-overview` | **403 Forbidden** | **200 OK** | **200 OK** |
| `GET/PATCH /admin/users*`, `GET /admin/audit-logs` | **403 Forbidden** | **403 Forbidden** | **200 OK** |

## Endpoints

### Authentication (`/api/auth`)
- `POST /api/auth/register` — `{ email, password, fullName, baseCurrency? }` -> `201 { user, accessToken }`
- `POST /api/auth/login` — `{ email, password }` -> `200 { user, accessToken }` + `Set-Cookie: fintrack_rt`
- `POST /api/auth/refresh` — Rotates refresh cookie and returns new `{ user, accessToken }`. Reuse of a revoked token revokes all user sessions.
- `POST /api/auth/logout` — Revokes refresh token and clears cookie.
- `GET /api/auth/me` — Returns current authenticated user profile.

### Dashboard (`/api/dashboard`)
- `GET /api/dashboard/summary` — Returns `netWorth`, `currentMonthKpis`, `accounts`, `cashflowHistory`, `totalExpenseForecast`, `categorySpending`, `budgets`, `goals`, `recentTransactions`, and `topInsights`.

### Accounts (`/api/accounts`)
- `GET /api/accounts` — Lists accounts, net worth summary (`v_user_net_worth`), institutions, and account types.
- `POST /api/accounts` — Creates account `{ accountName, accountTypeId, institutionId?, accountMask?, initialBalance?, creditLimit? }`.
- `PATCH /api/accounts/:id` — Updates account name, mask, credit limit, or active status.
- `POST /api/accounts/transfer` — Calls `CALL sp_transfer_funds(...)` with `{ fromAccountId, toAccountId, amount, date?, description? }`.

### Transactions (`/api/transactions`)
- `GET /api/transactions` — Supports `search`, `accountId`, `categoryId`, `type`, `status`, `startDate`, `endDate`, `sortBy` (`date|amount|merchant|created_at`), `sortDir`, `page`, `limit`.
- `POST /api/transactions` — Calls `fn_record_transaction`; if `categoryId` is omitted or `autoCategorize: true`, classifies via `aiCategorizerService`.
- `POST /api/transactions/import` — Parses CSV (`csvText`) or structured `rows` and runs batch AI categorization (`dryRun: true` previews, `dryRun: false` commits).
- `PATCH /api/transactions/:id` — Updates transaction; changing `categoryId` triggers `aiCategorizerService.recordFeedback()` to learn a user rule.
- `DELETE /api/transactions/:id` — Deletes transaction and triggers balance rollback + audit log.

### Budgets (`/api/budgets`) & Goals (`/api/goals`)
- `GET /api/budgets?month=YYYY-MM-01` — Queries `v_budget_utilization`.
- `POST /api/budgets`, `PATCH /api/budgets/:id`, `DELETE /api/budgets/:id` — Budget CRUD.
- `GET /api/goals` — Queries `v_goal_progress`.
- `POST /api/goals`, `PATCH /api/goals/:id`, `DELETE /api/goals/:id` — Goal CRUD.
- `POST /api/goals/:id/contribute` — Calls `CALL sp_allocate_goal_contribution(...)` and triggers auto-completion if `current_amount >= target_amount`.
- `GET /api/goals/:id/contributions` — Lists goal contribution history.

### AI Categorization & Forecasting (`/api/ai`)
- `POST /api/ai/categorize` — `{ rawDescription, amount?, transactionType? }` -> `{ categoryId, categoryName, confidence, cleanedMerchant, source, reasoning, matchedSignals }`.
- `POST /api/ai/feedback` — `{ rawDescription, correctedCategoryId }` -> creates/boosts user rule in `ai_categorization_rules`.
- `GET /api/ai/forecasts` — Returns 3-month `ai_forecasts` + historical category/monthly spending series.
- `POST /api/ai/forecast/run` — Executes `fn_get_spending_forecast_baseline` + Holt linear smoothing + anomaly/subscription/goal insights generation.
- `GET /api/ai/insights` — Lists active `ai_insights`.
- `PATCH /api/ai/insights/:id/dismiss` — Dismisses an insight.
- `GET /api/ai/subscriptions` — Detects recurring subscriptions.

### Admin & Analyst (`/api/admin`) & OpenAPI (`/api/docs`)
- `GET /api/admin/analytics` — (`admin`, `analyst`) Platform volume, AI agreement rate, category breakdown.
- `GET /api/admin/db-overview` — (`admin`, `analyst`) Live `pg_tables`, `pg_views`, `pg_proc`, `pg_trigger` catalog introspection.
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `PATCH /api/admin/users/:id/status` — (`admin`) User RBAC management.
- `GET /api/admin/audit-logs` — (`admin`) Paginated trigger-captured `audit_logs`.
- `GET /api/docs` — Live OpenAPI 3.0 JSON specification.
