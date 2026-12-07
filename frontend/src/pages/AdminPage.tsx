import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Database, Users, FileText, BarChart3, ShieldCheck, Layers, Zap, Cpu } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { RoleName } from '../types';
import { formatCurrency, formatDate, formatShortCurrency } from '../utils/format';

interface AnalyticsData {
  counts: {
    totalUsers: number;
    activeUsers: number;
    totalAccounts: number;
    totalTransactions: number;
    totalGoals: number;
    totalBudgets: number;
  };
  volume: { totalIncomeVolume: number; totalExpenseVolume: number; avgTransactionAmount: number };
  aiTelemetry: {
    aiCategorizedCount: number;
    agreedCount: number;
    acceptanceRatePct: number;
    avgConfidence: number;
    activeRulesCount: number;
  };
  categoryDistribution: Array<{ categoryName: string; colorHex: string; txCount: number; totalAmount: number }>;
}

interface DbOverview {
  tables: Array<{ tableName: string; rowCount: number }>;
  views: string[];
  routines: Array<{ name: string; type: string }>;
  triggers: Array<{ name: string; table: string }>;
  indexCount: number;
}

interface AdminUserRow {
  user_id: string;
  email: string;
  full_name: string;
  role: RoleName;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

interface AuditLogRow {
  audit_id: number;
  user_email: string | null;
  table_name: string;
  record_id: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  old_data: any;
  new_data: any;
  created_at: string;
}

export const AdminPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState<'analytics' | 'database' | 'users' | 'audit'>('analytics');
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [dbOverview, setDbOverview] = useState<DbOverview | null>(null);
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const promises: Promise<any>[] = [
        apiRequest<AnalyticsData>('/admin/analytics'),
        apiRequest<DbOverview>('/admin/db-overview'),
      ];
      if (isAdmin) {
        promises.push(apiRequest<{ users: AdminUserRow[] }>('/admin/users'));
        promises.push(apiRequest<{ items: AuditLogRow[] }>('/admin/audit-logs?limit=40'));
      }
      const results = await Promise.all(promises);
      setAnalytics(results[0]);
      setDbOverview(results[1]);
      if (isAdmin) {
        setUsersList(results[2].users);
        setAuditLogs(results[3].items);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [isAdmin]);

  const handleRoleChange = async (userId: string, role: RoleName) => {
    await apiRequest(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    showToast('User RBAC role updated.');
    loadAll();
  };

  const handleToggleActive = async (target: AdminUserRow) => {
    try {
      await apiRequest(`/admin/users/${target.user_id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !target.is_active }),
      });
      showToast(`User ${target.email} ${target.is_active ? 'deactivated' : 'activated'}.`);
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Status update failed');
    }
  };

  if (loading || !analytics || !dbOverview) {
    return <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {isAdmin ? 'Admin, RBAC & Database Console' : 'Analyst Telemetry & SQL Architecture'}
          </h1>
          <p className="text-sm text-slate-500">
            Live PostgreSQL catalog introspection, AI performance telemetry, and RBAC governance
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold uppercase text-indigo-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          Signed in as {user?.role}
        </span>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('analytics')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'analytics' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Platform &amp; AI Analytics
        </button>
        <button
          type="button"
          onClick={() => setTab('database')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'database' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Database className="h-4 w-4" />
          PostgreSQL Catalog ({dbOverview.tables.length} Tables)
        </button>
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === 'users' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Users className="h-4 w-4" />
              Users &amp; RBAC ({usersList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === 'audit' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FileText className="h-4 w-4" />
              SQL Audit Logs ({auditLogs.length})
            </button>
          </>
        )}
      </div>

      {/* Tab 1: Platform & AI Analytics */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Tracked Transactions</p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900">{analytics.counts.totalTransactions}</p>
              <p className="mt-1 text-xs text-slate-500">Across {analytics.counts.totalAccounts} active accounts</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Platform Expense Volume</p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
                {formatCurrency(analytics.volume.totalExpenseVolume)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Avg tx: {formatCurrency(analytics.volume.avgTransactionAmount)}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">AI Categorization Agreement</p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-emerald-600">
                {analytics.aiTelemetry.acceptanceRatePct}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Avg confidence {(analytics.aiTelemetry.avgConfidence * 100).toFixed(1)}%
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Active AI Rules</p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-indigo-600">
                {analytics.aiTelemetry.activeRulesCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">System + user-learned patterns</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="mb-4 text-base font-bold text-slate-900">Expense Distribution by Category</h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.categoryDistribution} layout="vertical" margin={{ left: 30, right: 20 }}>
                  <XAxis type="number" tickFormatter={(v) => formatShortCurrency(v)} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="categoryName" width={150} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: any) => formatCurrency(val)} />
                  <Bar dataKey="totalAmount" name="Total Spend" radius={[0, 6, 6, 0]}>
                    {analytics.categoryDistribution.map((entry, idx) => (
                      <Cell key={idx} fill={entry.colorHex || '#4F46E5'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Live PostgreSQL Catalog */}
      {tab === 'database' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Database className="h-4 w-4 text-emerald-600" />
                3NF Normalized Tables ({dbOverview.tables.length})
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {dbOverview.indexCount} Indexes
              </span>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {dbOverview.tables.map((t) => (
                <div key={t.tableName} className="flex items-center justify-between py-2">
                  <span className="font-mono font-semibold text-slate-800">{t.tableName}</span>
                  <span className="font-mono-num rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">{t.rowCount} rows</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
                <Layers className="h-4 w-4 text-indigo-600" />
                Analytical SQL Views ({dbOverview.views.length})
              </h2>
              <div className="flex flex-wrap gap-2">
                {dbOverview.views.map((v) => (
                  <span key={v} className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-800">
                    {v}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
                <Cpu className="h-4 w-4 text-sky-600" />
                Stored Procedures &amp; PL/pgSQL Functions ({dbOverview.routines.length})
              </h2>
              <div className="space-y-2 text-xs">
                {dbOverview.routines.map((r) => (
                  <div key={r.name} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span className="font-mono font-semibold text-slate-800">{r.name}</span>
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                      {r.type}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
                <Zap className="h-4 w-4 text-amber-600" />
                Active Triggers ({dbOverview.triggers.length})
              </h2>
              <div className="space-y-1.5 text-xs">
                {dbOverview.triggers.map((tr, i) => (
                  <div key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5">
                    <span className="font-mono font-semibold text-slate-800">{tr.name}</span>
                    <span className="font-mono text-[11px] text-slate-500">ON {tr.table}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Users & RBAC */}
      {tab === 'users' && isAdmin && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role (RBAC)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersList.map((u) => (
                  <tr key={u.user_id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{u.full_name}</p>
                      <p className="text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.user_id, e.target.value as RoleName)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                      >
                        <option value="user">user</option>
                        <option value="analyst">analyst</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(u.last_login_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u)}
                        className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Audit Logs */}
      {tab === 'audit' && isAdmin && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Record ID</th>
                  <th className="px-4 py-3">Payload Snapshot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.audit_id}>
                    <td className="font-mono-num px-4 py-2.5 text-slate-500">#{log.audit_id}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          log.action === 'INSERT'
                            ? 'bg-emerald-50 text-emerald-700'
                            : log.action === 'UPDATE'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="font-mono px-4 py-2.5 font-semibold text-slate-800">{log.table_name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{log.user_email || 'system'}</td>
                    <td className="max-w-[130px] truncate font-mono text-[10px] text-slate-500">{log.record_id}</td>
                    <td className="max-w-xs truncate font-mono text-[10px] text-slate-500">
                      {JSON.stringify(log.new_data || log.old_data)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
