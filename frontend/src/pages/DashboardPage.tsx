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
  AlertTriangle,
  CheckCircle2,
  Info,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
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

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { isDark } = useTheme();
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
        <div className="h-8 w-56 rounded-lg bg-[#E8E6DF]" />
        <div className="h-28 rounded-xl bg-[#E8E6DF]" />
        <div className="h-80 rounded-xl bg-[#E8E6DF]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <p className="font-semibold">{error || 'Unable to load dashboard'}</p>
        <button onClick={loadDashboard} className="mt-3 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white">
          Retry
        </button>
      </div>
    );
  }

  const firstName = (user?.fullName || 'there').split(' ')[0];
  const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const chartSeries = [
    ...data.cashflowHistory.map((m) => ({
      label: formatMonthLabel(m.month),
      income: m.income,
      expense: m.expense,
      forecast: null as number | null,
    })),
    ...data.totalExpenseForecast.map((f) => ({
      label: `${formatMonthLabel(f.month)} (est.)`,
      income: null as number | null,
      expense: null as number | null,
      forecast: f.predicted,
    })),
  ];

  const totalCatSpend = data.categorySpending.reduce((s, c) => s + c.amount, 0);

  const severityBadge = (sev: AIInsight['severity']) => {
    if (sev === 'critical') return <AlertTriangle className="h-4 w-4 text-[#BE123C]" />;
    if (sev === 'warning') return <AlertTriangle className="h-4 w-4 text-[#B45309]" />;
    if (sev === 'positive') return <CheckCircle2 className="h-4 w-4 text-[#15803D]" />;
    return <Info className="h-4 w-4 text-[#57534E]" />;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#6B6963]">{monthLabel}</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#18181B]">
            {getTimeGreeting()}, {firstName}
          </h1>
        </div>
        <button
          type="button"
          onClick={handleRunAi}
          disabled={runningAi}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#DCD9D0] bg-white px-3.5 py-2 text-xs font-medium text-[#18181B] transition hover:bg-[#FAF9F6] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#57534E] ${runningAi ? 'animate-spin' : ''}`} />
          {runningAi ? 'Updating forecasts...' : 'Refresh forecasts'}
        </button>
      </div>

      {/* Unified Editorial KPI Ledger */}
      <div className="ft-card grid grid-cols-1 divide-y divide-[#ECEAE3] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
        <div className="p-5 sm:border-b sm:border-[#ECEAE3] xl:border-b-0">
          <p className="text-xs font-medium text-[#6B6963]">Net worth</p>
          <p className="font-mono-num mt-2 text-2xl font-semibold tracking-tight text-[#18181B]">
            {formatCurrency(data.netWorth.netWorth)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#6B6963]">
            {formatShortCurrency(data.netWorth.totalAssets)} assets &middot; {formatShortCurrency(data.netWorth.totalLiabilities)} debt
          </p>
        </div>

        <div className="p-5 sm:border-b sm:border-l sm:border-[#ECEAE3] xl:border-b-0 xl:border-l-0">
          <p className="text-xs font-medium text-[#6B6963]">Monthly income</p>
          <p className="font-mono-num mt-2 text-2xl font-semibold tracking-tight text-[#15803D]">
            {formatCurrency(data.currentMonthKpis.income)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#6B6963]">Posted deposits this month</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#6B6963]">Monthly spending</p>
          <p className="font-mono-num mt-2 text-2xl font-semibold tracking-tight text-[#18181B]">
            {formatCurrency(data.currentMonthKpis.expense)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#6B6963]">
            Next mo. estimate:{' '}
            <span className="font-mono-num font-medium text-[#18181B]">
              {data.totalExpenseForecast[0] ? formatCurrency(data.totalExpenseForecast[0].predicted) : '—'}
            </span>
          </p>
        </div>

        <div className="p-5 sm:border-l sm:border-[#ECEAE3] xl:border-l-0">
          <p className="text-xs font-medium text-[#6B6963]">Savings rate</p>
          <div className="mt-2 flex items-baseline gap-2.5">
            <p className="font-mono-num text-2xl font-semibold tracking-tight text-[#18181B]">
              {data.currentMonthKpis.savingsRatePct.toFixed(1)}%
            </p>
            <span className="font-mono-num text-xs text-[#15803D]">
              +{formatShortCurrency(data.currentMonthKpis.netSavings)}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE3]">
            <div
              className="h-full rounded-full bg-[#15803D]"
              style={{ width: `${Math.min(Math.max(data.currentMonthKpis.savingsRatePct, 0), 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Chart + Spending Notes */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="ft-card p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#18181B]">Cashflow &amp; 3-month spending projection</h2>
              <p className="text-xs text-[#6B6963]">Monthly income vs. spending with upcoming projected expenses</p>
            </div>
            <Link to="/ai-insights" className="text-xs font-medium text-[#14532D] hover:underline">
              See full forecast &rarr;
            </Link>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartSeries} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#2D2D29' : '#E6E4DD'} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: isDark ? '#96948D' : '#6B6963' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatShortCurrency(v)}
                  tick={{ fontSize: 11, fill: isDark ? '#96948D' : '#6B6963' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: any) => (value != null ? formatCurrency(value) : '—')}
                  contentStyle={{
                    backgroundColor: isDark ? '#1B1B19' : '#FFFFFF',
                    borderRadius: '8px',
                    borderColor: isDark ? '#32322E' : '#E6E4DD',
                    color: isDark ? '#F4F3EF' : '#18181B',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(24, 24, 27, 0.12)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="income" name="Income" fill={isDark ? '#22C55E' : '#15803D'} radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="expense" name="Actual spending" fill={isDark ? '#D6D3CD' : '#27272A'} radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="Projected spending"
                  stroke={isDark ? '#F59E0B' : '#B45309'}
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  dot={{ r: 4, fill: isDark ? '#F59E0B' : '#B45309', strokeWidth: 2, stroke: isDark ? '#1B1B19' : '#FFFFFF' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Spending Notes / Insights */}
        <div className="ft-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#18181B]">Insights &amp; alerts</h2>
            <Link to="/ai-insights" className="text-xs font-medium text-[#14532D] hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-3">
            {data.topInsights.length === 0 ? (
              <p className="text-xs text-[#6B6963]">No active notes right now. Click "Refresh forecasts" to update.</p>
            ) : (
              data.topInsights.map((ins) => {
                const bg =
                  ins.severity === 'critical'
                    ? 'border-l-[#BE123C] bg-rose-50/40'
                    : ins.severity === 'warning'
                      ? 'border-l-[#B45309] bg-amber-50/40'
                      : ins.severity === 'positive'
                        ? 'border-l-[#15803D] bg-[#EAF4EE]/50'
                        : 'border-l-[#78756E] bg-[#FAF9F6]';
                return (
                  <div key={ins.insight_id} className={`rounded-lg border border-[#ECEAE3] border-l-[3px] p-3 ${bg}`}>
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">{severityBadge(ins.severity)}</div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#18181B]">{ins.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-[#57534E]">{ins.summary}</p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Category Breakdown + Budgets + Goals + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-4">
        <div className="ft-card p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#18181B]">Spending breakdown</h2>
            <span className="font-mono-num text-xs font-medium text-[#6B6963]">{formatShortCurrency(totalCatSpend)}</span>
          </div>
          {data.categorySpending.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#6B6963]">No expenses logged this month.</p>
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
                      outerRadius={68}
                      paddingAngle={2}
                    >
                      {data.categorySpending.map((entry) => (
                        <Cell key={entry.categoryId} fill={entry.colorHex || '#14532D'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5">
                {data.categorySpending.slice(0, 4).map((c) => (
                  <div key={c.categoryId} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 truncate text-[#57534E]">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.colorHex }} />
                      <span className="truncate">{c.categoryName}</span>
                    </span>
                    <span className="font-mono-num font-medium text-[#18181B]">{formatShortCurrency(c.amount)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Budget Health */}
        <div className="ft-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#18181B]">Budgets</h2>
            <Link to="/budgets" className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-4">
            {data.budgets.slice(0, 5).map((b) => {
              const pct = Math.min(Number(b.utilization_pct), 100);
              const barColor =
                b.budget_status === 'exceeded'
                  ? 'bg-[#BE123C]'
                  : b.budget_status === 'warning'
                    ? 'bg-[#B45309]'
                    : 'bg-[#15803D]';
              return (
                <div key={b.budget_id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#18181B]">{b.category_name}</span>
                    <span className="font-mono-num text-[#6B6963]">
                      {formatShortCurrency(b.spent_amount)} / {formatShortCurrency(b.limit_amount)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE3]">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {data.budgets.length === 0 && <p className="text-xs text-[#6B6963]">No budgets set for this month.</p>}
          </div>
        </div>

        {/* Goals Progress */}
        <div className="ft-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#18181B]">Goals</h2>
            <Link to="/goals" className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-3">
            {data.goals.slice(0, 4).map((g) => (
              <div key={g.goal_id} className="rounded-lg border border-[#ECEAE3] bg-[#FAF9F6] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-[#18181B]">{g.goal_name}</span>
                  <span className="font-mono-num text-xs font-semibold text-[#15803D]">{Number(g.progress_pct).toFixed(0)}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E3DC]">
                  <div
                    className="h-full rounded-full bg-[#15803D]"
                    style={{ width: `${Math.min(Number(g.progress_pct), 100)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6B6963]">
                  <span className="font-mono-num">
                    {formatShortCurrency(g.current_amount)} of {formatShortCurrency(g.target_amount)}
                  </span>
                  <span>{g.status === 'completed' ? 'Done' : g.target_date ? formatDate(g.target_date) : 'Open'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="ft-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#18181B]">Recent activity</h2>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] hover:underline"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-[#ECEAE3]">
            {data.recentTransactions.slice(0, 6).map((tx) => {
              const isInflow = tx.transaction_type === 'income' || tx.transaction_type === 'transfer_in';
              return (
                <div key={tx.transaction_id} className="flex items-center justify-between py-2.5">
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-xs font-medium text-[#18181B]">{tx.merchant_name}</p>
                    <p className="truncate text-[11px] text-[#6B6963]">
                      {tx.category_name || 'Uncategorized'} &middot; {formatDate(tx.transaction_date)}
                    </p>
                  </div>
                  <span
                    className={`font-mono-num shrink-0 text-xs font-semibold ${
                      isInflow ? 'text-[#15803D]' : 'text-[#18181B]'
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
