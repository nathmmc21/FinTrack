# FinTrack — Financial Portfolio & Budget Tracker

**FinTrack** is a full-stack web application for tracking personal bank/brokerage accounts, transaction histories, categorized monthly budgets, and financial goals—augmented by a database-integrated AI engine that automatically categorizes raw bank transactions and forecasts future spending patterns.

## Key Features & Rubric Alignment

1. **Database Design & Architecture (3NF)**
   - **15 Normalized PostgreSQL Tables** (`roles`, `users`, `refresh_tokens`, `institutions`, `account_types`, `accounts`, `categories`, `transactions`, `budgets`, `financial_goals`, `goal_contributions`, `ai_categorization_rules`, `ai_forecasts`, `ai_insights`, `audit_logs`) with PK/FK, `CHECK`, and `UNIQUE` constraints and strategic partial/composite indexes.
2. **Advanced SQL Implementation**
   - **5 Analytical Views** (`v_user_net_worth`, `v_budget_utilization`, `v_monthly_cashflow`, `v_category_spending_trends`, `v_goal_progress`) using CTEs, `LAG()`, rolling `AVG() OVER (...)`, and `STDDEV_POP()` Z-scores.
   - **4 Stored Procedures & PL/pgSQL Functions** (`sp_transfer_funds`, `sp_allocate_goal_contribution`, `fn_record_transaction`, `fn_get_spending_forecast_baseline` using `REGR_SLOPE`/`REGR_INTERCEPT`).
   - **Database Triggers** (`trg_sync_account_balance`, `trg_goal_auto_complete`, `trg_budget_threshold_alert`, `trg_audit_*`, `trg_*_updated_at`).
3. **Layered Backend REST API (`Express + TypeScript`)**
   - Strict `routes -> middleware -> controllers -> services -> repositories -> db` architecture with Zod request validation and uniform PostgreSQL error mapping.
4. **Modern Responsive Frontend (`React 19 + Tailwind CSS v4 + Recharts`)**
   - Responsive mobile drawer & desktop sidebar across Dashboard, Accounts & Atomic Transfers, Transactions & Batch AI CSV Importer, Budgets, Financial Goals, AI Insights & Forecaster Sandbox, and Admin/Analyst DB Console.
5. **Database-Integrated AI**
   - **Auto-Categorizer**: Merchant normalizer + PostgreSQL `ai_categorization_rules` + Laplace-smoothed Naive Bayes classifier trained on historical transactions + instant feedback learning + optional Gemini API fallback (`GEMINI_API_KEY`).
   - **Spending Forecaster**: Blends SQL `REGR_SLOPE` baselines with Holt's linear exponential smoothing for 3-month projections with 90% confidence intervals, Z-score anomalies, recurring subscription detection, and goal pace alerts.
6. **Security, HTTPS & RBAC**
   - `bcryptjs` (12 rounds), short-lived JWT access tokens, rotating SHA-256 `HttpOnly; Secure` refresh cookies with reuse detection, parameterized SQL queries, Helmet + HSTS + CSP, rate limiting, and RBAC (`user`, `analyst`, `admin`).

---

## Local & Multi-Device HTTPS (Phones, Tablets & Desktops)

FinTrack automatically generates a local TLS certificate (`certs/cert.pem` & `certs/key.pem`, excluded from Git) with Subject Alternative Names for `localhost`, `127.0.0.1`, and your computer's LAN IPv4 address, and binds both servers to `0.0.0.0`:

```powershell
cd c:\Projects\FinTrack
npm run dev
```

- **On your computer:** open **https://localhost:5173**
- **On any phone, tablet, or laptop on the same Wi-Fi:** check the `Network:` URL printed by Vite (e.g. `https://192.168.1.25:5173`) and open it on your mobile browser.
- Because local certificates are self-signed, your browser will show a one-time security warning—click **Advanced → Proceed** to accept the local cert.

---

## Share Instantly on the Public Internet (`npm run share`)

Want a friend on a **completely different Wi-Fi or mobile network** to open your app right now with a **trusted `https://` link** (zero browser certificate warnings)?

```powershell
cd c:\Projects\FinTrack
npm run share
```

- Automatically builds FinTrack if needed, downloads the official Cloudflare Tunnel client into `.tools/` (git-ignored), and prints a live public URL like `https://example-name.trycloudflare.com`.
- Send that `https://` link to your friend—it works from any phone, tablet, or computer anywhere in the world as long as your terminal stays open (`Ctrl + C` to stop sharing).

---

## Publishing to GitHub & Public HTTPS Deployment (24/7 Cloud Hosting)

> **Important:** GitHub Pages only serves static HTML/JS files and cannot run the Node.js Express API or PostgreSQL database. To give every device worldwide a **trusted public `https://` URL** directly from your GitHub repository, deploy the repo to **Render**, **Railway**, or any **Docker** host—each automatically provides a free, globally trusted SSL/TLS certificate (no browser warnings).

### Option A: 1-Click HTTPS Deploy on Render (from GitHub)
This repo includes [`render.yaml`](render.yaml):
1. Push `c:\Projects\FinTrack` to a GitHub repository.
2. Go to [Render](https://render.com) → **New +** → **Blueprint** → select your GitHub repo.
3. Render automatically builds both backend & frontend (`npm run build`), runs `npm start` (Express serves the built React SPA and `/api/*` from one origin), and issues a trusted `https://<your-app>.onrender.com` URL.
4. *(Optional)* To persist data across free-tier restarts, attach a free **Render PostgreSQL** database and set `DB_DRIVER=pg` + `DATABASE_URL` in Render's Environment tab, then run `npm run db:migrate`.

### Option B: Docker Deploy (Railway / Fly.io / Cloud Run / VPS)
This repo includes [`Dockerfile`](Dockerfile):
```bash
docker build -t fintrack .
docker run -p 4000:4000 -e JWT_ACCESS_SECRET=change-me -e JWT_REFRESH_SECRET=change-me fintrack
```

### Demo Accounts (One-Click Login Available on Sign-In Page)
| Role | Email | Password | Capabilities |
|---|---|---|---|
| **User** | `alex@fintrack.app` | `FinTrack!2026` | Full portfolio, 6 months seeded data, budgets, goals, AI insights |
| **Analyst** | `analyst@fintrack.app` | `Analyst!2026` | Read-only platform telemetry & live PostgreSQL catalog view |
| **Admin** | `admin@fintrack.app` | `Admin!2026` | Full RBAC user management, SQL audit logs, analytics & DB overview |

---

## Documentation
- [Entity-Relationship Diagram & 3NF Analysis](docs/ERD.md)
- [Data Dictionary](docs/DATA_DICTIONARY.md)
- [REST API & RBAC Documentation](docs/API_DOCUMENTATION.md)
- [Team Work Distribution Matrix](docs/TEAM_WORK_DISTRIBUTION.md)
- Live OpenAPI 3.0 Spec: `GET /api/docs`
