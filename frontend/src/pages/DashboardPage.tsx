import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  PiggyBank,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Info,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { Budget, FinancialGoal, Transaction, AIInsight } from '../types';
import { formatCurrency, formatDate, formatMonthLabel, formatShortCurrency } from '../utils/format';

interface DashboardData {
  netWorth: { totalAssets: number; totalLiabilities: number; netWorth: number; activeAccountCount: number };
  currentMonthKpis: { month: string; income: number; expense: number; netSavings: number; savingsRatePct: number };
  cashflowHistory: Array<{ month: string; income: number; expense: number; netSavings: number; rolling3mAvgExpense: number }>;
  totalExpenseForecast: Array<{ month: string; predicted: number; lower: number; upper: number; confidence: number; trendDirection: string }>;
  categorySpending: Array<{ categoryId: number; categoryName: string; colorHex: string; amount: number }>;
  budgets: Budget[];
  goals: FinancialGoal[];
  recentTransactions: Transaction[];
  topInsights: AIInsight[];
}

export const DashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runningAi, setRunningAi] = useState(false);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const res = await apiRequest<DashboardData>('/dashboard/summary');
      setData(res);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleRunAi = async () => {
    setRunningAi(true);
    try {
      await apiRequest('/ai/forecast/run', { method: 'POST' });
      await loadDashboard();
    } finally {
      setRunningAi(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-56 rounded-lg bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-slate-200" />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <p className="font-semibold">{error || 'Unable to load dashboard'}</p>
        <button onClick={loadDashboard} className="mt-3 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white">
          Retry
        </button>
      </div>
    );
  }

  const chartSeries = [
    ...data.cashflowHistory.map((m) => ({
      label: formatMonthLabel(m.month),
      income: m.income,
      expense: m.expense,
      forecast: null as number | null,
    })),
    ...data.totalExpenseForecast.map((f) => ({
      label: `${formatMonthLabel(f.month)} (AI)`,
      income: null as number | null,
      expense: null as number | null,
      forecast: f.predicted,
    })),
  ];

  const totalCatSpend = data.categorySpending.reduce((s, c) => s + c.amount, 0);

  const severityBadge = (sev: AIInsight['severity']) => {
    if (sev === 'critical') return <AlertTriangle className="h-4 w-4 text-rose-600" />;
    if (sev === 'warning') return <AlertTriangle className="h-4 w-4 text-amber-600" />;
    if (sev === 'positive') return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
    return <Info className="h-4 w-4 text-indigo-600" />;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Portfolio &amp; Cashflow</h1>
          <p className="text-sm text-slate-500">
            Real-time net worth across {data.netWorth.activeAccountCount} active accounts with AI spending intelligence
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunAi}
          disabled={runningAi}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:brightness-110 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${runningAi ? 'animate-spin' : ''}`} />
          {runningAi ? 'Updating AI Models...' : 'Refresh AI Insights'}
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Signature Obsidian Net Worth Card */}
        <div className="ft-obsidian relative overflow-hidden p-5">
          <div
            className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-35 blur-2xl"
            style={{ background: 'radial-gradient(circle, #10B981 0%, transparent 70%)' }}
          />
          <div className="relative flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">Net Portfolio Worth</span>
            <span className="rounded-xl border border-white/15 bg-white/10 p-2 text-emerald-300">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="font-mono-num relative mt-3 text-2xl font-extrabold tracking-tight text-white">
            {formatCurrency(data.netWorth.netWorth)}
          </p>
          <div className="relative mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-medium text-emerald-200">
              Assets {formatShortCurrency(data.netWorth.totalAssets)}
            </span>
            <span className="rounded-full bg-rose-500/20 px-2 py-0.5 font-medium text-rose-200">
              Debt {formatShortCurrency(data.netWorth.totalLiabilities)}
            </span>
          </div>
        </div>

        <div className="ft-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Monthly Income</span>
            <span className="rounded-xl bg-emerald-50 p-2 text-emerald-600 ring-1 ring-emerald-100">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-extrabold text-emerald-600">
            {formatCurrency(data.currentMonthKpis.income)}
          </p>
          <p className="mt-2 text-xs text-slate-500">Current month posted inflows</p>
        </div>

        <div className="ft-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Monthly Expenses</span>
            <span className="rounded-xl bg-rose-50 p-2 text-rose-600 ring-1 ring-rose-100">
              <ArrowDownRight className="h-4 w-4" />
            </span>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-extrabold text-slate-900">
            {formatCurrency(data.currentMonthKpis.expense)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Next mo. AI forecast:{' '}
            <span className="font-mono-num font-bold text-indigo-600">
              {data.totalExpenseForecast[0] ? formatCurrency(data.totalExpenseForecast[0].predicted) : '—'}
            </span>
          </p>
        </div>

        <div className="ft-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Savings Rate</span>
            <span className="rounded-xl bg-indigo-50 p-2 text-indigo-600 ring-1 ring-indigo-100">
              <PiggyBank className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <p className="font-mono-num text-2xl font-extrabold text-indigo-600">
              {data.currentMonthKpis.savingsRatePct.toFixed(1)}%
            </p>
            <span className="font-mono-num text-xs font-semibold text-slate-600">
              +{formatShortCurrency(data.currentMonthKpis.netSavings)}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-indigo-600"
              style={{ width: `${Math.min(Math.max(data.currentMonthKpis.savingsRatePct, 0), 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Chart + AI Insights */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="ft-card p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Cashflow History &amp; 3-Month AI Expense Forecast</h2>
              <p className="text-xs text-slate-500">Historical monthly income vs. spending + Holt-regression expense projection</p>
            </div>
            <Link to="/ai-insights" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              Explore AI Models &rarr;
            </Link>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartSeries} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                  <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1E293B" />
                    <stop offset="100%" stopColor="#0F172A" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatShortCurrency(v)}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: any) => (value != null ? formatCurrency(value) : '—')}
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.1)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="income" name="Income" fill="url(#incomeGrad)" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Bar dataKey="expense" name="Actual Expense" fill="url(#expenseGrad)" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="AI Projected Spend"
                  stroke="#4F46E5"
                  strokeWidth={3}
                  strokeDasharray="6 4"
                  dot={{ r: 5, fill: '#4F46E5', strokeWidth: 2, stroke: '#fff' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* AI Insights */}
        <div className="ft-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900">AI Financial Insights</h2>
            </div>
            <Link to="/ai-insights" className="text-xs font-semibold text-indigo-600 hover:underline">
              View All
            </Link>
          </div>
          <div className="space-y-3">
            {data.topInsights.length === 0 ? (
              <p className="text-sm text-slate-500">No active alerts. Click "Refresh AI Insights" to run diagnostics.</p>
            ) : (
              data.topInsights.map((ins) => {
                const accent =
                  ins.severity === 'critical'
                    ? 'border-l-rose-500 bg-rose-50/50'
                    : ins.severity === 'warning'
                      ? 'border-l-amber-500 bg-amber-50/50'
                      : ins.severity === 'positive'
                        ? 'border-l-emerald-500 bg-emerald-50/50'
                        : 'border-l-indigo-500 bg-slate-50/80';
                return (
                  <div key={ins.insight_id} className={`rounded-xl border border-slate-100 border-l-4 p-3.5 ${accent}`}>
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">{severityBadge(ins.severity)}</div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900">{ins.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{ins.summary}</p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Category Breakdown Donut + Budgets + Goals + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-4">
        {/* Category Donut */}
        <div className="ft-card p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Monthly Spend Mix</h2>
            <span className="font-mono-num text-xs font-semibold text-slate-500">{formatShortCurrency(totalCatSpend)}</span>
          </div>
          {data.categorySpending.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">No expenses logged this month.</p>
          ) : (
            <>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.categorySpending}
                      dataKey="amount"
                      nameKey="categoryName"
                      innerRadius={46}
                      outerRadius={70}
                      paddingAngle={2.5}
                    >
                      {data.categorySpending.map((entry) => (
                        <Cell key={entry.categoryId} fill={entry.colorHex || '#4F46E5'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5">
                {data.categorySpending.slice(0, 4).map((c) => (
                  <div key={c.categoryId} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 truncate text-slate-700">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.colorHex }} />
                      <span className="truncate">{c.categoryName}</span>
                    </span>
                    <span className="font-mono-num font-semibold text-slate-900">{formatShortCurrency(c.amount)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Budget Health */}
        <div className="ft-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Monthly Budgets</h2>
            <Link to="/budgets" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-4">
            {data.budgets.slice(0, 5).map((b) => {
              const pct = Math.min(Number(b.utilization_pct), 100);
              const barColor =
                b.budget_status === 'exceeded'
                  ? 'bg-rose-600'
                  : b.budget_status === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-600';
              return (
                <div key={b.budget_id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{b.category_name}</span>
                    <span className="font-mono-num text-slate-600">
                      {formatShortCurrency(b.spent_amount)} / {formatShortCurrency(b.limit_amount)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {data.budgets.length === 0 && <p className="text-xs text-slate-500">No budgets set for this month.</p>}
          </div>
        </div>

        {/* Goals Progress */}
        <div className="ft-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Financial Goals</h2>
            <Link to="/goals" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-3.5">
            {data.goals.slice(0, 4).map((g) => (
              <div key={g.goal_id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-slate-900">{g.goal_name}</span>
                  <span className="font-mono-num text-xs font-bold text-indigo-600">{Number(g.progress_pct).toFixed(0)}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500"
                    style={{ width: `${Math.min(Number(g.progress_pct), 100)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-mono-num">
                    {formatShortCurrency(g.current_amount)} / {formatShortCurrency(g.target_amount)}
                  </span>
                  <span>{g.status === 'completed' ? 'Completed' : g.target_date ? formatDate(g.target_date) : 'Flexible'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="ft-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Recent Activity</h2>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
            >
              Ledger <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentTransactions.slice(0, 6).map((tx) => {
              const isInflow = tx.transaction_type === 'income' || tx.transaction_type === 'transfer_in';
              return (
                <div key={tx.transaction_id} className="flex items-center justify-between py-2.5">
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-xs font-semibold text-slate-900">{tx.merchant_name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {tx.category_name || 'Uncategorized'} &bull; {formatDate(tx.transaction_date)}
                    </p>
                  </div>
                  <span
                    className={`font-mono-num shrink-0 text-xs font-bold ${
                      isInflow ? 'text-emerald-600' : 'text-slate-900'
                    }`}
                  >
                    {isInflow ? '+' : '-'}
                    {formatCurrency(tx.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
