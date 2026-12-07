import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { Budget, Category } from '../types';
import { formatCurrency } from '../utils/format';
import { Modal } from '../components/Modal';

export const BudgetsPage: React.FC = () => {
  const [periodMonth, setPeriodMonth] = useState(new Date().toISOString().slice(0, 7));
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [limitAmount, setLimitAmount] = useState('300');
  const [thresholdPct, setThresholdPct] = useState('80');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadData = async (month = periodMonth) => {
    setLoading(true);
    try {
      const [bRes, cRes] = await Promise.all([
        apiRequest<{ budgets: Budget[] }>(`/budgets?month=${month}-01`),
        apiRequest<{ categories: Category[] }>('/categories'),
      ]);
      setBudgets(bRes.budgets);
      const expenseCats = cRes.categories.filter((c) => c.category_type === 'expense');
      setCategories(expenseCats);
      if (expenseCats.length > 0 && !categoryId) {
        setCategoryId(String(expenseCats[0].category_id));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(periodMonth);
  }, [periodMonth]);

  const openCreate = () => {
    setEditing(null);
    setLimitAmount('350');
    setThresholdPct('80');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (b: Budget) => {
    setEditing(b);
    setCategoryId(String(b.category_id));
    setLimitAmount(String(Number(b.limit_amount)));
    setThresholdPct(String(Number(b.alert_threshold_pct)));
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      if (editing) {
        await apiRequest(`/budgets/${editing.budget_id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            limitAmount: Number(limitAmount),
            alertThresholdPct: Number(thresholdPct),
          }),
        });
        showToast('Budget updated.');
      } else {
        await apiRequest('/budgets', {
          method: 'POST',
          body: JSON.stringify({
            categoryId: Number(categoryId),
            periodMonth: `${periodMonth}-01`,
            limitAmount: Number(limitAmount),
            alertThresholdPct: Number(thresholdPct),
          }),
        });
        showToast('Monthly budget created.');
      }
      setModalOpen(false);
      await loadData(periodMonth);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to save budget');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/budgets/${id}`, { method: 'DELETE' });
    showToast('Budget deleted.');
    await loadData(periodMonth);
  };

  const totalLimit = budgets.reduce((s, b) => s + Number(b.limit_amount), 0);
  const totalSpent = budgets.reduce((s, b) => s + Number(b.spent_amount), 0);
  const overallPct = totalLimit > 0 ? Math.min((totalSpent / totalLimit) * 100, 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Categorized Budgets</h1>
          <p className="text-sm text-slate-500">
            Powered by PostgreSQL view <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">v_budget_utilization</code> &amp; threshold alert triggers
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={periodMonth}
            onChange={(e) => setPeriodMonth(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-600"
          />
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            New Budget
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      )}

      {/* Overall Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Monthly Budget Utilization</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-slate-900">
              {formatCurrency(totalSpent)} <span className="text-sm font-normal text-slate-500">of {formatCurrency(totalLimit)}</span>
            </p>
          </div>
          <span className="font-mono-num text-lg font-bold text-indigo-600">
            {totalLimit > 0 ? ((totalSpent / totalLimit) * 100).toFixed(1) : '0.0'}%
          </span>
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full ${totalSpent > totalLimit ? 'bg-rose-600' : 'bg-indigo-600'}`}
            style={{ width: `${overallPct}%` }}
          />
        </div>
      </div>

      {/* Budget Cards */}
      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
      ) : budgets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No budgets configured for {periodMonth}. Click "New Budget" to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {budgets.map((b) => {
            const pct = Number(b.utilization_pct);
            const barWidth = Math.min(pct, 100);
            const statusStyle =
              b.budget_status === 'exceeded'
                ? { badge: 'bg-rose-50 text-rose-700 border-rose-200', bar: 'bg-rose-600', label: 'Exceeded' }
                : b.budget_status === 'warning'
                  ? { badge: 'bg-amber-50 text-amber-700 border-amber-200', bar: 'bg-amber-500', label: 'Near Limit' }
                  : { badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', bar: 'bg-emerald-600', label: 'On Track' };

            return (
              <div key={b.budget_id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: b.color_hex }} />
                      <h3 className="text-base font-bold text-slate-900">{b.category_name}</h3>
                    </div>
                    <span
                      className={`mt-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle.badge}`}
                    >
                      {b.budget_status === 'on_track' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {statusStyle.label} ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      title="Edit budget"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(b.budget_id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete budget"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex justify-between text-xs">
                    <span className="font-mono-num font-semibold text-slate-900">
                      Spent: {formatCurrency(b.spent_amount)}
                    </span>
                    <span className="font-mono-num text-slate-500">Limit: {formatCurrency(b.limit_amount)}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${statusStyle.bar}`} style={{ width: `${barWidth}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    {Number(b.remaining_amount) >= 0 ? (
                      <>
                        Remaining: <span className="font-mono-num font-semibold text-emerald-700">{formatCurrency(b.remaining_amount)}</span>
                      </>
                    ) : (
                      <>
                        Over by: <span className="font-mono-num font-semibold text-rose-600">{formatCurrency(Math.abs(Number(b.remaining_amount)))}</span>
                      </>
                    )}
                    {' '}&bull; Alert at {Number(b.alert_threshold_pct).toFixed(0)}%
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.category_name} Budget` : 'Create Monthly Budget'}
        subtitle={`Period: ${periodMonth}`}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Expense Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                {categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Monthly Limit ($)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={limitAmount}
                onChange={(e) => setLimitAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Alert Threshold (%)</label>
              <input
                type="number"
                min="1"
                max="100"
                required
                value={thresholdPct}
                onChange={(e) => setThresholdPct(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
          </div>
          {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
              {submitting ? 'Saving...' : 'Save Budget'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
