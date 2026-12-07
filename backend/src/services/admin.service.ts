import { db } from '../db/database';
import { RoleName } from '../middleware/auth.middleware';
import { Errors } from '../utils/errors';

export const adminService = {
  async getPlatformAnalytics() {
    const [countsRes, volumeRes, aiAccuracyRes, catDistRes] = await Promise.all([
      db.query<{
        total_users: string;
        active_users: string;
        total_accounts: string;
        total_transactions: string;
        total_goals: string;
        total_budgets: string;
      }>(`
        SELECT
          (SELECT COUNT(*) FROM users) AS total_users,
          (SELECT COUNT(*) FROM users WHERE is_active = TRUE) AS active_users,
          (SELECT COUNT(*) FROM accounts WHERE is_active = TRUE) AS total_accounts,
          (SELECT COUNT(*) FROM transactions WHERE status <> 'void') AS total_transactions,
          (SELECT COUNT(*) FROM financial_goals) AS total_goals,
          (SELECT COUNT(*) FROM budgets) AS total_budgets
      `),
      db.query<{
        total_income_volume: string;
        total_expense_volume: string;
        avg_tx_amount: string;
      }>(`
        SELECT
          COALESCE(SUM(amount) FILTER (WHERE transaction_type = 'income'), 0) AS total_income_volume,
          COALESCE(SUM(amount) FILTER (WHERE transaction_type = 'expense'), 0) AS total_expense_volume,
          COALESCE(ROUND(AVG(amount), 2), 0) AS avg_tx_amount
        FROM transactions
        WHERE status <> 'void'
      `),
      db.query<{
        ai_categorized_count: string;
        agreed_count: string;
        avg_confidence: string;
        active_rules_count: string;
      }>(`
        SELECT
          COUNT(*) FILTER (WHERE ai_suggested_category_id IS NOT NULL) AS ai_categorized_count,
          COUNT(*) FILTER (WHERE ai_suggested_category_id IS NOT NULL AND category_id = ai_suggested_category_id) AS agreed_count,
          ROUND(COALESCE(AVG(ai_confidence) FILTER (WHERE ai_confidence IS NOT NULL), 0), 4) AS avg_confidence,
          (SELECT COUNT(*) FROM ai_categorization_rules WHERE is_active = TRUE) AS active_rules_count
        FROM transactions
      `),
      db.query<{ category_name: string; color_hex: string; tx_count: string; total_amount: string }>(`
        SELECT c.category_name, c.color_hex, COUNT(*) AS tx_count, SUM(t.amount) AS total_amount
        FROM transactions t
        JOIN categories c ON c.category_id = t.category_id
        WHERE t.transaction_type = 'expense' AND t.status <> 'void'
        GROUP BY c.category_name, c.color_hex
        ORDER BY total_amount DESC
        LIMIT 8
      `),
    ]);

    const c = countsRes.rows[0];
    const v = volumeRes.rows[0];
    const ai = aiAccuracyRes.rows[0];
    const aiTotal = Number(ai.ai_categorized_count);
    const aiAgreed = Number(ai.agreed_count);

    return {
      counts: {
        totalUsers: Number(c.total_users),
        activeUsers: Number(c.active_users),
        totalAccounts: Number(c.total_accounts),
        totalTransactions: Number(c.total_transactions),
        totalGoals: Number(c.total_goals),
        totalBudgets: Number(c.total_budgets),
      },
      volume: {
        totalIncomeVolume: Number(v.total_income_volume),
        totalExpenseVolume: Number(v.total_expense_volume),
        avgTransactionAmount: Number(v.avg_tx_amount),
      },
      aiTelemetry: {
        aiCategorizedCount: aiTotal,
        agreedCount: aiAgreed,
        acceptanceRatePct: aiTotal > 0 ? Number(((aiAgreed / aiTotal) * 100).toFixed(1)) : 100,
        avgConfidence: Number(ai.avg_confidence),
        activeRulesCount: Number(ai.active_rules_count),
      },
      categoryDistribution: catDistRes.rows.map((r) => ({
        categoryName: r.category_name,
        colorHex: r.color_hex,
        txCount: Number(r.tx_count),
        totalAmount: Number(r.total_amount),
      })),
    };
  },

  async getDbOverview() {
    const [tablesRes, viewsRes, routinesRes, triggersRes, indexesRes] = await Promise.all([
      db.query<{ table_name: string }>(`
        SELECT tablename AS table_name
        FROM pg_tables
        WHERE schemaname = 'public' AND tablename <> 'schema_migrations'
        ORDER BY tablename
      `),
      db.query<{ view_name: string }>(`
        SELECT viewname AS view_name
        FROM pg_views
        WHERE schemaname = 'public'
        ORDER BY viewname
      `),
      db.query<{ routine_name: string; routine_type: string }>(`
        SELECT p.proname AS routine_name,
               CASE p.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END AS routine_type
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname NOT LIKE 'fn_trg_%'
          AND p.proname <> 'fn_tx_balance_delta'
        ORDER BY routine_type DESC, p.proname
      `),
      db.query<{ trigger_name: string; table_name: string }>(`
        SELECT DISTINCT tg.tgname AS trigger_name, cls.relname AS table_name
        FROM pg_trigger tg
        JOIN pg_class cls ON cls.oid = tg.tgrelid
        JOIN pg_namespace ns ON ns.oid = cls.relnamespace
        WHERE ns.nspname = 'public' AND NOT tg.tgisinternal
        ORDER BY cls.relname, tg.tgname
      `),
      db.query<{ index_count: string }>(`
        SELECT COUNT(*) AS index_count FROM pg_indexes WHERE schemaname = 'public'
      `),
    ]);

    const tableCounts = await Promise.all(
      tablesRes.rows.map(async (t) => {
        const res = await db.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM "${t.table_name}"`);
        return { tableName: t.table_name, rowCount: Number(res.rows[0]?.cnt ?? 0) };
      })
    );

    return {
      tables: tableCounts,
      views: viewsRes.rows.map((v) => v.view_name),
      routines: routinesRes.rows.map((r) => ({ name: r.routine_name, type: r.routine_type })),
      triggers: triggersRes.rows.map((tr) => ({ name: tr.trigger_name, table: tr.table_name })),
      indexCount: Number(indexesRes.rows[0]?.index_count ?? 0),
    };
  },

  async listUsers() {
    const res = await db.query(
      `SELECT u.user_id, u.email, u.full_name, u.base_currency, u.is_active, u.last_login_at, u.created_at,
              r.role_name AS role
       FROM users u
       JOIN roles r ON r.role_id = u.role_id
       ORDER BY u.created_at ASC`
    );
    return res.rows;
  },

  async updateUserRole(targetUserId: string, roleName: RoleName) {
    const roleRes = await db.query<{ role_id: number }>('SELECT role_id FROM roles WHERE role_name = $1', [roleName]);
    if (roleRes.rows.length === 0) throw Errors.badRequest('Invalid role name');

    const res = await db.query(
      `UPDATE users SET role_id = $2 WHERE user_id = $1 RETURNING user_id`,
      [targetUserId, roleRes.rows[0].role_id]
    );
    if (res.rows.length === 0) throw Errors.notFound('User not found');

    const updated = await db.query(
      `SELECT u.user_id, u.email, u.full_name, u.base_currency, u.is_active, u.last_login_at, u.created_at, r.role_name AS role
       FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = $1`,
      [targetUserId]
    );
    return updated.rows[0];
  },

  async updateUserStatus(targetUserId: string, isActive: boolean, actorUserId: string) {
    if (targetUserId === actorUserId && !isActive) {
      throw Errors.badRequest('Administrators cannot deactivate their own active account');
    }
    const res = await db.query(
      `UPDATE users SET is_active = $2 WHERE user_id = $1 RETURNING user_id`,
      [targetUserId, isActive]
    );
    if (res.rows.length === 0) throw Errors.notFound('User not found');
    const updated = await db.query(
      `SELECT u.user_id, u.email, u.full_name, u.base_currency, u.is_active, u.last_login_at, u.created_at, r.role_name AS role
       FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = $1`,
      [targetUserId]
    );
    return updated.rows[0];
  },

  async listAuditLogs(page = 1, limit = 30, tableName?: string) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const offset = (Math.max(page, 1) - 1) * safeLimit;
    const params: any[] = [];
    let where = '';
    if (tableName) {
      params.push(tableName);
      where = `WHERE al.table_name = $1`;
    }

    const [countRes, logsRes] = await Promise.all([
      db.query<{ total: string }>(`SELECT COUNT(*) AS total FROM audit_logs al ${where}`, params),
      db.query(
        `SELECT al.audit_id, al.user_id, u.email AS user_email, al.table_name, al.record_id,
                al.action, al.old_data, al.new_data, al.created_at
         FROM audit_logs al
         LEFT JOIN users u ON u.user_id = al.user_id
         ${where}
         ORDER BY al.audit_id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, safeLimit, offset]
      ),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);
    return {
      items: logsRes.rows,
      pagination: {
        page,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  },
};
