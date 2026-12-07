import React, { useEffect, useState } from 'react';
import { Plus, Target, ArrowUpCircle, Trash2, CheckCircle2 } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { Account, FinancialGoal } from '../types';
import { formatCurrency, formatDate } from '../utils/format';
import { Modal } from '../components/Modal';

const GOAL_CATEGORIES = [
  { value: 'emergency_fund', label: 'Emergency Fund' },
  { value: 'retirement', label: 'Retirement' },
  { value: 'home', label: 'Home & Real Estate' },
  { value: 'travel', label: 'Travel' },
  { value: 'education', label: 'Education' },
  { value: 'debt_payoff', label: 'Debt Payoff' },
  { value: 'investment', label: 'Investment' },
  { value: 'other', label: 'Other' },
];

export const GoalsPage: React.FC = () => {
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalCategory, setGoalCategory] = useState('emergency_fund');
  const [targetAmount, setTargetAmount] = useState('5000');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [targetDate, setTargetDate] = useState('');
  const [linkedAccountId, setLinkedAccountId] = useState('');

  // Contribute modal
  const [contribGoal, setContribGoal] = useState<FinancialGoal | null>(null);
  const [sourceAccountId, setSourceAccountId] = useState('');
  const [contribAmount, setContribAmount] = useState('250');
  const [contribNote, setContribNote] = useState('');

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [gRes, aRes] = await Promise.all([
        apiRequest<{ goals: FinancialGoal[] }>('/goals'),
        apiRequest<{ accounts: Account[] }>('/accounts'),
      ]);
      setGoals(gRes.goals);
      setAccounts(aRes.accounts);
      if (aRes.accounts.length > 0 && !sourceAccountId) {
        setSourceAccountId(aRes.accounts[0].account_id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/goals', {
        method: 'POST',
        body: JSON.stringify({
          goalName,
          goalCategory,
          targetAmount: Number(targetAmount),
          currentAmount: Number(currentAmount || 0),
          targetDate: targetDate || null,
          linkedAccountId: linkedAccountId || null,
        }),
      });
      setCreateOpen(false);
      setGoalName('');
      setTargetAmount('5000');
      setCurrentAmount('0');
      setTargetDate('');
      showToast('Financial goal created.');
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to create goal');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    setFormError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ goal: FinancialGoal }>(`/goals/${contribGoal.goal_id}/contribute`, {
        method: 'POST',
        body: JSON.stringify({
          sourceAccountId: sourceAccountId || null,
          amount: Number(contribAmount),
          note: contribNote || 'Manual goal contribution',
        }),
      });
      setContribGoal(null);
      setContribNote('');
      if (res.goal.status === 'completed') {
        showToast(`"${res.goal.goal_name}" reached 100% and was auto-completed by SQL trigger!`);
      } else {
        showToast(`Allocated ${formatCurrency(contribAmount)} via sp_allocate_goal_contribution.`);
      }
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Contribution failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/goals/${id}`, { method: 'DELETE' });
    showToast('Goal deleted.');
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Financial Goals</h1>
          <p className="text-sm text-slate-500">
            Track milestones with <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">v_goal_progress</code>, stored procedure allocations, and auto-completion triggers
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError('');
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          New Goal
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      )}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {goals.map((g) => {
            const pct = Math.min(Number(g.progress_pct), 100);
            const isCompleted = g.status === 'completed';
            return (
              <div key={g.goal_id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-indigo-700">
                        {g.goal_category.replace('_', ' ')}
                      </span>
                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Completed
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-slate-900">{g.goal_name}</h3>
                    <p className="text-xs text-slate-500">
                      {g.linked_account_name ? `Linked to ${g.linked_account_name}` : 'Unlinked milestone'}
                      {g.target_date ? ` • Target ${formatDate(g.target_date)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(g.goal_id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete goal"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-5">
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono-num text-xl font-bold text-slate-900">
                      {formatCurrency(g.current_amount)}
                    </span>
                    <span className="font-mono-num text-xs font-semibold text-slate-500">
                      of {formatCurrency(g.target_amount)} ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${isCompleted ? 'bg-emerald-600' : 'bg-indigo-600'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
                  <div className="text-slate-600">
                    {isCompleted ? (
                      <span className="font-semibold text-emerald-700">Goal 100% funded</span>
                    ) : g.required_monthly_savings ? (
                      <span>
                        Required pace:{' '}
                        <strong className="font-mono-num text-slate-900">
                          {formatCurrency(g.required_monthly_savings)}/mo
                        </strong>
                      </span>
                    ) : (
                      <span>Remaining: {formatCurrency(g.remaining_amount)}</span>
                    )}
                  </div>
                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormError('');
                        setContribGoal(g);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <ArrowUpCircle className="h-3.5 w-3.5" />
                      Contribute Funds
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Goal Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Financial Goal">
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Goal Name</label>
            <input
              type="text"
              required
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              placeholder="e.g., Emergency Fund Reserve"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={goalCategory}
                onChange={(e) => setGoalCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                {GOAL_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Linked Account (optional)</label>
              <select
                value={linkedAccountId}
                onChange={(e) => setLinkedAccountId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                <option value="">None</option>
                {accounts.map((a) => (
                  <option key={a.account_id} value={a.account_id}>
                    {a.account_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Target ($)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Starting ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Target Date</label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
          </div>
          {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
              {submitting ? 'Creating...' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Contribute Modal */}
      <Modal
        open={Boolean(contribGoal)}
        onClose={() => setContribGoal(null)}
        title={`Contribute to ${contribGoal?.goal_name || ''}`}
        subtitle="Calls sp_allocate_goal_contribution & transfers funds if linked to a distinct account"
      >
        <form onSubmit={handleContribute} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Source Account</label>
            <select
              value={sourceAccountId}
              onChange={(e) => setSourceAccountId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            >
              <option value="">External / Direct Allocation</option>
              {accounts.map((a) => (
                <option key={a.account_id} value={a.account_id}>
                  {a.account_name} ({formatCurrency(a.current_balance)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Contribution Amount ($)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={contribAmount}
              onChange={(e) => setContribAmount(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Note (optional)</label>
            <input
              type="text"
              value={contribNote}
              onChange={(e) => setContribNote(e.target.value)}
              placeholder="Payday savings allocation"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            />
          </div>
          {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setContribGoal(null)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
              {submitting ? 'Allocating...' : 'Confirm Contribution'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
