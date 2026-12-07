import React, { useEffect, useState } from 'react';
import { Plus, ArrowLeftRight, Building2, CreditCard, Landmark, Wallet } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { Account, NetWorthSummary } from '../types';
import { formatCurrency } from '../utils/format';
import { Modal } from '../components/Modal';

interface AccountsResponse {
  accounts: Account[];
  netWorth: NetWorthSummary;
  metadata: {
    institutions: Array<{ institution_id: number; institution_name: string; institution_type: string }>;
    accountTypes: Array<{ account_type_id: number; type_code: string; display_name: string; is_liability: boolean }>;
  };
}

export const AccountsPage: React.FC = () => {
  const [data, setData] = useState<AccountsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState('');

  // Add account state
  const [accountName, setAccountName] = useState('');
  const [institutionId, setInstitutionId] = useState<string>('');
  const [accountTypeId, setAccountTypeId] = useState<string>('');
  const [accountMask, setAccountMask] = useState('');
  const [initialBalance, setInitialBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('');

  // Transfer state
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [transferDesc, setTransferDesc] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const res = await apiRequest<AccountsResponse>('/accounts');
      setData(res);
      if (res.metadata.accountTypes.length > 0 && !accountTypeId) {
        setAccountTypeId(String(res.metadata.accountTypes[0].account_type_id));
      }
      if (res.accounts.length >= 2 && !fromId) {
        setFromId(res.accounts[0].account_id);
        setToId(res.accounts[1].account_id);
      }
      setError('');
    } catch (err: any) {
      setError(err.message || 'Failed to load accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/accounts', {
        method: 'POST',
        body: JSON.stringify({
          accountName,
          institutionId: institutionId ? Number(institutionId) : null,
          accountTypeId: Number(accountTypeId),
          accountMask: accountMask || null,
          initialBalance: Number(initialBalance || 0),
          creditLimit: creditLimit ? Number(creditLimit) : null,
        }),
      });
      setAddOpen(false);
      setAccountName('');
      setAccountMask('');
      setInitialBalance('0');
      setCreditLimit('');
      showToast('Account added to your portfolio.');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create account');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/accounts/transfer', {
        method: 'POST',
        body: JSON.stringify({
          fromAccountId: fromId,
          toAccountId: toId,
          amount: Number(transferAmount),
          date: transferDate,
          description: transferDesc || 'Internal account transfer',
        }),
      });
      setTransferOpen(false);
      setTransferAmount('');
      setTransferDesc('');
      showToast('Transfer executed atomically via sp_transfer_funds.');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Transfer failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  }

  if (error || !data) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">{error}</div>;
  }

  const assets = data.accounts.filter((a) => !a.is_liability);
  const liabilities = data.accounts.filter((a) => a.is_liability);

  const selectedType = data.metadata.accountTypes.find((t) => String(t.account_type_id) === accountTypeId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Portfolio &amp; Accounts</h1>
          <p className="text-sm text-slate-500">
            Bank accounts, brokerage holdings, and credit cards synced automatically via SQL triggers
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={data.accounts.length < 2}
            onClick={() => {
              setFormError('');
              setTransferOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowLeftRight className="h-4 w-4 text-indigo-600" />
            Transfer Funds
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Account
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      )}

      {/* Net Worth Summary Banner */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="ft-card p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Assets</span>
          <p className="font-mono-num mt-2 text-2xl font-extrabold text-emerald-600">
            {formatCurrency(data.netWorth.totalAssets)}
          </p>
        </div>
        <div className="ft-card p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Liabilities</span>
          <p className="font-mono-num mt-2 text-2xl font-extrabold text-rose-600">
            {formatCurrency(data.netWorth.totalLiabilities)}
          </p>
        </div>
        <div className="ft-obsidian p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">Net Portfolio Worth</span>
          <p className="font-mono-num mt-2 text-2xl font-extrabold text-white">{formatCurrency(data.netWorth.netWorth)}</p>
        </div>
      </div>

      {/* Assets */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
          <Landmark className="h-4 w-4 text-emerald-600" />
          Asset Accounts ({assets.length})
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {assets.map((acc) => (
            <div key={acc.account_id} className="ft-card relative overflow-hidden p-5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                    {acc.account_type_name}
                  </span>
                  <h3 className="mt-2.5 text-base font-bold text-slate-900">{acc.account_name}</h3>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <Building2 className="h-3.5 w-3.5" />
                    {acc.institution_name || 'Personal'} {acc.account_mask ? `•••• ${acc.account_mask}` : ''}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 text-slate-500 ring-1 ring-slate-100">
                  <Wallet className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Available Balance</p>
                <p className="font-mono-num mt-1 text-2xl font-extrabold text-slate-900">
                  {formatCurrency(acc.current_balance, acc.currency)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Liabilities (Virtual Credit Card Design) */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
          <CreditCard className="h-4 w-4 text-rose-600" />
          Credit &amp; Liability Accounts ({liabilities.length})
        </h2>
        {liabilities.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No credit cards or liabilities linked.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {liabilities.map((acc) => {
              const bal = Number(acc.current_balance);
              const limit = Number(acc.credit_limit || 0);
              const util = limit > 0 ? Math.min((bal / limit) * 100, 100) : 0;
              return (
                <div key={acc.account_id} className="ft-obsidian relative overflow-hidden p-5">
                  <div
                    className="pointer-events-none absolute -right-10 -bottom-10 h-36 w-36 rounded-full opacity-25 blur-2xl"
                    style={{ background: 'radial-gradient(circle, #6366F1 0%, transparent 70%)' }}
                  />
                  <div className="relative flex items-start justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                        {acc.account_type_name}
                      </span>
                      <h3 className="mt-2.5 text-base font-bold text-white">{acc.account_name}</h3>
                      <p className="mt-0.5 font-mono text-xs text-slate-400">
                        {acc.institution_name || 'Card Issuer'} {acc.account_mask ? `•••• ${acc.account_mask}` : ''}
                      </p>
                    </div>
                    {/* Subtle EMV Chip Graphic */}
                    <div className="h-7 w-9 rounded-md border border-amber-300/40 bg-gradient-to-br from-amber-200/30 to-amber-500/20" />
                  </div>
                  <div className="relative mt-5 border-t border-white/10 pt-4">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Current Balance</p>
                        <p className="font-mono-num mt-1 text-2xl font-extrabold text-white">
                          {formatCurrency(bal, acc.currency)}
                        </p>
                      </div>
                      {limit > 0 && (
                        <span className="font-mono-num text-xs font-semibold text-slate-300">
                          {util.toFixed(1)}% of {formatCurrency(limit)}
                        </span>
                      )}
                    </div>
                    {limit > 0 && (
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${util > 50 ? 'bg-rose-400' : util > 30 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                          style={{ width: `${util}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Account Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Link New Account" subtitle="Add a bank, brokerage, or credit card account">
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Account Name</label>
            <input
              type="text"
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="e.g., Marcus Emergency Savings"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Account Type</label>
              <select
                value={accountTypeId}
                onChange={(e) => setAccountTypeId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                {data.metadata.accountTypes.map((t) => (
                  <option key={t.account_type_id} value={t.account_type_id}>
                    {t.display_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Institution</label>
              <select
                value={institutionId}
                onChange={(e) => setInstitutionId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                <option value="">Personal / Other</option>
                {data.metadata.institutions.map((i) => (
                  <option key={i.institution_id} value={i.institution_id}>
                    {i.institution_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Opening Balance ($)</label>
              <input
                type="number"
                step="0.01"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Last 4 Digits (optional)</label>
              <input
                type="text"
                maxLength={4}
                pattern="\d{4}"
                placeholder="4821"
                value={accountMask}
                onChange={(e) => setAccountMask(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
          </div>
          {selectedType?.is_liability && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Credit Limit ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                placeholder="10000"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
          )}
          {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
              {submitting ? 'Saving...' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Funds Modal */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Atomic Fund Transfer"
        subtitle="Executes PostgreSQL stored procedure sp_transfer_funds with balance validation"
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">From Account</label>
            <select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            >
              {data.accounts.map((a) => (
                <option key={a.account_id} value={a.account_id}>
                  {a.account_name} ({formatCurrency(a.current_balance)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">To Account</label>
            <select
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            >
              {data.accounts.map((a) => (
                <option key={a.account_id} value={a.account_id}>
                  {a.account_name} ({formatCurrency(a.current_balance)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Amount ($)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="250.00"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Date</label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Memo</label>
            <input
              type="text"
              value={transferDesc}
              onChange={(e) => setTransferDesc(e.target.value)}
              placeholder="Monthly savings sweep"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            />
          </div>
          {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTransferOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
              {submitting ? 'Transferring...' : 'Execute Transfer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
