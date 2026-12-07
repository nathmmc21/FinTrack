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
            <div key={i} className="h-32 rounded-2xl bg-slate-200" />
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
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Financial Overview</h1>
          <p className="text-sm text-slate-500">
            Real-time net worth, cashflow telemetry, and AI-generated spending projections
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunAi}
          disabled={runningAi}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${runningAi ? 'animate-spin' : ''}`} />
          {runningAi ? 'Updating AI Models...' : 'Refresh AI Insights'}
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Net Worth</span>
            <span className="rounded-lg bg-slate-100 p-2 text-slate-700">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-slate-900">{formatCurrency(data.netWorth.netWorth)}</p>
          <p className="mt-1 text-xs text-slate-500">
            Assets {formatShortCurrency(data.netWorth.totalAssets)} &bull; Liabilities {formatShortCurrency(data.netWorth.totalLiabilities)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Monthly Income</span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-emerald-600">
            {formatCurrency(data.currentMonthKpis.income)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Current month posted inflows</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Monthly Expenses</span>
            <span className="rounded-lg bg-rose-50 p-2 text-rose-600">
              <ArrowDownRight className="h-4 w-4" />
            </span>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-slate-900">
            {formatCurrency(data.currentMonthKpis.expense)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Next mo. AI forecast:{' '}
            <span className="font-mono-num font-semibold text-indigo-600">
              {data.totalExpenseForecast[0] ? formatCurrency(data.totalExpenseForecast[0].predicted) : '—'}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Savings Rate</span>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <PiggyBank className="h-4 w-4" />
            </span>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold text-indigo-600">
            {data.currentMonthKpis.savingsRatePct.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Net surplus: <span className="font-mono-num font-semibold">{formatCurrency(data.currentMonthKpis.netSavings)}</span>
          </p>
        </div>
      </div>

      {/* Main Chart + AI Insights */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Cashflow History &amp; 3-Month AI Expense Forecast</h2>
              <p className="text-xs text-slate-500">Historical monthly income vs. spending + Holt-regression expense forecast</p>
            </div>
            <Link to="/ai-insights" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              Explore AI Models &rarr;
            </Link>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartSeries} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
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
                  contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="income" name="Income" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="expense" name="Actual Expense" fill="#0F172A" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="AI Projected Spend"
                  stroke="#4F46E5"
                  strokeWidth={3}
                  strokeDasharray="6 4"
                  dot={{ r: 5, fill: '#4F46E5' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* AI Insights */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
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
              data.topInsights.map((ins) => (
                <div key={ins.insight_id} className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 shrink-0">{severityBadge(ins.severity)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900">{ins.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{ins.summary}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Budgets + Goals + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Budget Health */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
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
                      {formatCurrency(b.spent_amount)} / {formatCurrency(b.limit_amount)}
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
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Financial Goals</h2>
            <Link to="/goals" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-4">
            {data.goals.slice(0, 4).map((g) => (
              <div key={g.goal_id} className="rounded-xl border border-slate-100 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-slate-900">{g.goal_name}</span>
                  <span className="font-mono-num text-xs font-semibold text-indigo-600">{Number(g.progress_pct).toFixed(0)}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${Math.min(Number(g.progress_pct), 100)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-mono-num">
                    {formatShortCurrency(g.current_amount)} of {formatShortCurrency(g.target_amount)}
                  </span>
                  <span>{g.status === 'completed' ? 'Completed' : g.target_date ? `Target ${formatDate(g.target_date)}` : 'Flexible'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Recent Transactions</h2>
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
