import React, { useEffect, useState } from 'react';
import {
  Area,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Info,
  Repeat,
  X,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { AIForecastRow, AIInsight, SubscriptionItem } from '../types';
import { formatCurrency, formatDate, formatMonthLabel, formatShortCurrency } from '../utils/format';

interface ForecastResponse {
  forecasts: AIForecastRow[];
  categoryHistory: Array<{
    category_id: number;
    category_name: string;
    color_hex: string;
    month_start: string;
    monthly_spend: string;
  }>;
  monthlyHistory: Array<{
    month_start: string;
    total_expense: string;
    total_income: string;
    rolling_3m_avg_expense: string;
  }>;
}

export const AIInsightsPage: React.FC = () => {
  const { isDark } = useTheme();
  const [forecastData, setForecastData] = useState<ForecastResponse | null>(null);
  const [insights, setInsights] = useState<AIInsight[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  // Live Sandbox Categorizer
  const [sandboxText, setSandboxText] = useState('POS DEBIT BLUE BOTTLE COFFEE #12 SAN FRANCISCO');
  const [sandboxAmount, setSandboxAmount] = useState('8.50');
  const [sandboxResult, setSandboxResult] = useState<{
    categoryName: string;
    confidence: number;
    cleanedMerchant: string;
    source: string;
    reasoning: string;
    matchedSignals: string[];
  } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [fRes, iRes, sRes] = await Promise.all([
        apiRequest<ForecastResponse>('/ai/forecasts'),
        apiRequest<{ insights: AIInsight[] }>('/ai/insights'),
        apiRequest<{ subscriptions: SubscriptionItem[] }>('/ai/subscriptions'),
      ]);
      setForecastData(fRes);
      setInsights(iRes.insights);
      setSubscriptions(sRes.subscriptions);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRerunForecast = async () => {
    setRunning(true);
    try {
      await apiRequest('/ai/forecast/run', { method: 'POST' });
      await loadAll();
    } finally {
      setRunning(false);
    }
  };

  const handleDismissInsight = async (id: string) => {
    await apiRequest(`/ai/insights/${id}/dismiss`, { method: 'PATCH' });
    setInsights((prev) => prev.filter((i) => i.insight_id !== id));
  };

  const handleTestCategorize = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<any>('/ai/categorize', {
      method: 'POST',
      body: JSON.stringify({
        rawDescription: sandboxText,
        amount: sandboxAmount ? Number(sandboxAmount) : undefined,
        transactionType: 'expense',
      }),
    });
    setSandboxResult(res);
  };

  if (loading || !forecastData) {
    return <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />;
  }

  // Distinct forecast categories
  const categoryOptions = Array.from(
    new Map(
      forecastData.forecasts
        .filter((f) => f.category_id !== null)
        .map((f) => [String(f.category_id), f.category_name])
    ).entries()
  );

  // Build chart series for selectedCategory ('ALL' or categoryId)
  const chartData = (() => {
    if (selectedCategory === 'ALL') {
      const hist = forecastData.monthlyHistory.map((m) => ({
        month: formatMonthLabel(m.month_start),
        actual: Number(m.total_expense),
        predicted: null as number | null,
        range: null as [number, number] | null,
      }));
      const fc = forecastData.forecasts
        .filter((f) => f.category_id === null)
        .map((f) => ({
          month: `${formatMonthLabel(f.forecast_month)} (AI)`,
          actual: null as number | null,
          predicted: Number(f.predicted_amount),
          range: [Number(f.lower_bound), Number(f.upper_bound)] as [number, number],
        }));
      return [...hist, ...fc];
    } else {
      const catId = Number(selectedCategory);
      const hist = forecastData.categoryHistory
        .filter((h) => h.category_id === catId)
        .map((h) => ({
          month: formatMonthLabel(h.month_start),
          actual: Number(h.monthly_spend),
          predicted: null as number | null,
          range: null as [number, number] | null,
        }));
      const fc = forecastData.forecasts
        .filter((f) => f.category_id === catId)
        .map((f) => ({
          month: `${formatMonthLabel(f.forecast_month)} (AI)`,
          actual: null as number | null,
          predicted: Number(f.predicted_amount),
          range: [Number(f.lower_bound), Number(f.upper_bound)] as [number, number],
        }));
      return [...hist, ...fc];
    }
  })();

  // Category forecast summary cards (next month)
  const nextForecastMonth = forecastData.forecasts[0]?.forecast_month;
  const categorySummaries = forecastData.forecasts.filter(
    (f) => f.category_id !== null && f.forecast_month === nextForecastMonth
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">Forecasts &amp; Insights</h1>
          <p className="text-sm text-[#6B6963]">
            Three-month spending projections, recurring charges, and automatic transaction categorization
          </p>
        </div>
        <button
          type="button"
          onClick={handleRerunForecast}
          disabled={running}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-[#18181B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#27272A] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${running ? 'animate-spin' : ''}`} />
          {running ? 'Updating forecast...' : 'Update forecast'}
        </button>
      </div>

      {/* Interactive Forecast Chart */}
      <div className="ft-card p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">3-Month Spending Projection &amp; 90% Confidence Band</h2>
            <p className="text-xs text-slate-500">Solid emerald = observed history; dashed indigo = predicted spend with upper/lower interval</p>
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-600"
          >
            <option value="ALL">All Categories (Total Spending)</option>
            {categoryOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 15, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#2D2D29' : '#E6E4DD'} vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: isDark ? '#96948D' : '#6B6963' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatShortCurrency(v)} tick={{ fontSize: 11, fill: isDark ? '#96948D' : '#6B6963' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(value: any, name: string) => {
                  if (Array.isArray(value)) return [`${formatCurrency(value[0])} – ${formatCurrency(value[1])}`, name];
                  return [value != null ? formatCurrency(value) : '—', name];
                }}
                contentStyle={{
                  backgroundColor: isDark ? '#1B1B19' : '#FFFFFF',
                  borderRadius: '8px',
                  borderColor: isDark ? '#32322E' : '#E6E4DD',
                  color: isDark ? '#F4F3EF' : '#18181B',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area type="monotone" dataKey="range" name="Expected Range" fill={isDark ? 'rgba(34,197,94,0.16)' : '#EAF4EE'} stroke="none" />
              <Line type="monotone" dataKey="actual" name="Actual spending" stroke={isDark ? '#22C55E' : '#15803D'} strokeWidth={2.5} dot={{ r: 4 }} />
              <Line
                type="monotone"
                dataKey="predicted"
                name="Projected spending"
                stroke={isDark ? '#F59E0B' : '#B45309'}
                strokeWidth={2.5}
                strokeDasharray="5 4"
                dot={{ r: 4, fill: isDark ? '#F59E0B' : '#B45309' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Next Month Category Forecast Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:grid-cols-5">
          {categorySummaries.slice(0, 5).map((cat) => (
            <div key={cat.forecast_id} className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-semibold text-slate-600">{cat.category_name}</span>
                {cat.trend_direction === 'increasing' ? (
                  <TrendingUp className="h-3.5 w-3.5 text-rose-500" />
                ) : cat.trend_direction === 'decreasing' ? (
                  <TrendingDown className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Minus className="h-3.5 w-3.5 text-slate-400" />
                )}
              </div>
              <p className="font-mono-num mt-1 text-sm font-bold text-slate-900">{formatCurrency(cat.predicted_amount)}</p>
              <p className="font-mono-num text-[10px] text-slate-400">
                CI: {formatShortCurrency(cat.lower_bound)}–{formatShortCurrency(cat.upper_bound)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Live AI Categorizer Sandbox + Actionable Insights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Sandbox */}
        <div className="ft-card p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">AI Raw Transaction Classifier Sandbox</h2>
          </div>
          <p className="mt-1 text-xs text-[#6B6963]">
            Test how FinTrack cleans messy bank descriptions and assigns a spending category automatically.
          </p>
          <form onSubmit={handleTestCategorize} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Raw Bank Feed String</label>
              <input
                type="text"
                required
                value={sandboxText}
                onChange={(e) => setSandboxText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-600"
              />
            </div>
            <div className="flex gap-3">
              <div className="w-32">
                <label className="block text-xs font-semibold text-slate-700">Amount ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={sandboxAmount}
                  onChange={(e) => setSandboxAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600"
                />
              </div>
              <div className="flex flex-1 items-end">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
                >
                  Classify Transaction
                </button>
              </div>
            </div>
          </form>

          {sandboxResult && (
            <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-indigo-950">Predicted: {sandboxResult.categoryName}</span>
                <span className="font-mono-num rounded-full bg-[#14532D] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {Math.round(sandboxResult.confidence * 100)}% ({sandboxResult.source})
                </span>
              </div>
              <p className="mt-1.5 text-slate-700">
                Cleaned Merchant: <strong>{sandboxResult.cleanedMerchant}</strong>
              </p>
              <p className="mt-1 text-slate-600">{sandboxResult.reasoning}</p>
            </div>
          )}
        </div>

        {/* Detected Subscriptions */}
        <div className="ft-card p-6">
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-violet-600" />
            <h2 className="text-base font-bold text-slate-900">Detected Recurring Subscriptions ({subscriptions.length})</h2>
          </div>
          <p className="mt-1 text-xs text-[#6B6963]">
            Recurring charges identified across your monthly billing history
          </p>
          <div className="mt-4 max-h-64 overflow-y-auto divide-y divide-slate-100">
            {subscriptions.map((sub, i) => (
              <div key={i} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">{sub.merchantName}</p>
                  <p className="text-[11px] text-slate-500">
                    {sub.categoryName} &bull; {sub.occurrences} cycles &bull; Last {formatDate(sub.lastCharged)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono-num font-bold text-slate-900">{formatCurrency(sub.averageAmount)}/mo</p>
                  <p className="font-mono-num text-[10px] text-slate-400">{formatCurrency(sub.annualizedCost)}/yr</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Full Actionable Insights Feed */}
      <div className="ft-card p-6">
        <h2 className="mb-4 text-base font-bold text-slate-900">Actionable AI Financial Recommendations</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {insights.map((ins) => {
            const borderCls =
              ins.severity === 'critical'
                ? 'border-rose-200 bg-rose-50/50'
                : ins.severity === 'warning'
                  ? 'border-amber-200 bg-amber-50/50'
                  : ins.severity === 'positive'
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-slate-200 bg-slate-50/60';
            return (
              <div key={ins.insight_id} className={`relative rounded-xl border p-4 ${borderCls}`}>
                <button
                  type="button"
                  onClick={() => handleDismissInsight(ins.insight_id)}
                  className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                  title="Dismiss insight"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <div className="flex items-start gap-2.5 pr-6">
                  <div className="mt-0.5 shrink-0">
                    {ins.severity === 'critical' || ins.severity === 'warning' ? (
                      <AlertTriangle className={`h-4 w-4 ${ins.severity === 'critical' ? 'text-rose-600' : 'text-amber-600'}`} />
                    ) : ins.severity === 'positive' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Info className="h-4 w-4 text-indigo-600" />
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {ins.insight_type.replace('_', ' ')}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">{ins.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">{ins.summary}</p>
                    {ins.recommended_action && (
                      <p className="mt-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-800">
                        Recommendation: {ins.recommended_action}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
