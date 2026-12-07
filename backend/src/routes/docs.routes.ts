import { Router, Request, Response } from 'express';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'FinTrack REST API',
      version: '1.0.0',
      description: 'Financial Portfolio & Budget Tracker API with PostgreSQL 3NF Storage, RBAC, and AI Categorization & Forecasting',
    },
    servers: [{ url: '/api' }],
    paths: {
      '/health': { get: { summary: 'Health & database connectivity check' } },
      '/auth/providers': { get: { summary: 'Check configured OAuth identity providers (Google Client ID)' } },
      '/auth/google': { post: { summary: 'Verify Google ID token and sign in or auto-provision user' } },
      '/auth/register/request-code': { post: { summary: 'Send a 6-digit verification code before registering' } },
      '/auth/register': { post: { summary: 'Verify 6-digit code and create a new user account' } },
      '/auth/password/request-reset': { post: { summary: 'Send a 6-digit verification code to reset password' } },
      '/auth/password/reset': { post: { summary: 'Verify 6-digit reset code and update password' } },
      '/auth/login': { post: { summary: 'Authenticate and receive JWT + HttpOnly refresh cookie' } },
      '/auth/refresh': { post: { summary: 'Rotate refresh token and issue new access token' } },
      '/auth/logout': { post: { summary: 'Revoke refresh token and clear session cookie' } },
      '/auth/me': { get: { summary: 'Get current authenticated user profile' } },
      '/dashboard/summary': { get: { summary: 'Portfolio KPIs, cashflow, budgets, goals, and AI insights summary' } },
      '/accounts': {
        get: { summary: 'List user accounts and net worth summary' },
        post: { summary: 'Create a new bank/brokerage/credit card account' },
      },
      '/accounts/{id}': { patch: { summary: 'Update account details or active status' } },
      '/accounts/transfer': { post: { summary: 'Atomic account transfer via CALL sp_transfer_funds' } },
      '/categories': {
        get: { summary: 'List system and user categories' },
        post: { summary: 'Create custom category (admin can create system categories)' },
      },
      '/transactions': {
        get: { summary: 'Filterable, searchable, paginated transaction history' },
        post: { summary: 'Record transaction via fn_record_transaction with optional AI auto-categorization' },
      },
      '/transactions/import': { post: { summary: 'Batch parse and AI-categorize raw bank statement / CSV lines' } },
      '/transactions/{id}': {
        patch: { summary: 'Update transaction (triggers AI feedback rule learning on category change)' },
        delete: { summary: 'Delete transaction (triggers balance rollback & audit log)' },
      },
      '/budgets': {
        get: { summary: 'List monthly budget utilization via v_budget_utilization' },
        post: { summary: 'Create categorized monthly budget' },
      },
      '/budgets/{id}': {
        patch: { summary: 'Update budget limit or alert threshold' },
        delete: { summary: 'Delete budget' },
      },
      '/goals': {
        get: { summary: 'List financial goals via v_goal_progress' },
        post: { summary: 'Create financial goal' },
      },
      '/goals/{id}': {
        patch: { summary: 'Update goal target, date, or status' },
        delete: { summary: 'Delete financial goal' },
      },
      '/goals/{id}/contribute': { post: { summary: 'Allocate goal contribution via CALL sp_allocate_goal_contribution' } },
      '/goals/{id}/contributions': { get: { summary: 'List contribution ledger for a goal' } },
      '/ai/categorize': { post: { summary: 'Predict category & clean merchant name from raw bank text' } },
      '/ai/feedback': { post: { summary: 'Teach AI categorizer from user category correction' } },
      '/ai/forecasts': { get: { summary: 'Retrieve 3-month spending forecasts and historical category trends' } },
      '/ai/forecast/run': { post: { summary: 'Recompute 3-month Holt + SQL regression forecasts and insights' } },
      '/ai/insights': { get: { summary: 'List active AI-generated financial insights' } },
      '/ai/insights/{id}/dismiss': { patch: { summary: 'Dismiss an AI insight' } },
      '/ai/subscriptions': { get: { summary: 'Detect recurring subscriptions from transaction cadence' } },
      '/ai/parse-receipt': { post: { summary: 'Extract merchant, total, date, line items, and AI category from OCR receipt text' } },
      '/admin/analytics': { get: { summary: 'RBAC (admin, analyst): Platform & AI telemetry' } },
      '/admin/db-overview': { get: { summary: 'RBAC (admin, analyst): Live PostgreSQL schema, views, procedures, triggers catalog' } },
      '/admin/users': { get: { summary: 'RBAC (admin): List all user accounts' } },
      '/admin/users/{id}/role': { patch: { summary: 'RBAC (admin): Update user role' } },
      '/admin/users/{id}/status': { patch: { summary: 'RBAC (admin): Activate or deactivate user' } },
      '/admin/audit-logs': { get: { summary: 'RBAC (admin): Paginated SQL trigger audit trail' } },
    },
  });
});

export default router;
