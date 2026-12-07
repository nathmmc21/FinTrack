import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Upload, Search, Sparkles, Trash2, ChevronLeft, ChevronRight, ScanLine } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { Account, Category, Transaction } from '../types';
import { formatCurrency, formatDate } from '../utils/format';
import { Modal } from '../components/Modal';

interface ImportPreviewItem {
  transactionDate: string;
  rawDescription: string;
  cleanedMerchant: string;
  amount: number;
  transactionType: 'income' | 'expense';
  suggestedCategoryId: number;
  suggestedCategoryName: string;
  confidence: number;
  source: string;
}

const SAMPLE_RAW_CSV = `date,description,amount,type
${new Date().toISOString().slice(0, 10)},POS DEBIT STARBUCKS STORE #8821 SEATTLE WA,7.45,expense
${new Date().toISOString().slice(0, 10)},CHECKCARD TRADER JOE'S #104 SAN FRANCISCO,94.30,expense
${new Date().toISOString().slice(0, 10)},ACH DEBIT NETFLIX.COM 800-555-1212,15.99,expense
${new Date().toISOString().slice(0, 10)},UBER *TRIP HELP.UBER.COM CA,28.50,expense
${new Date().toISOString().slice(0, 10)},AMZN MKTP US*7Q12X9 AMZN.COM/BILL,62.40,expense
${new Date().toISOString().slice(0, 10)},CVS/PHARMACY #04912,24.85,expense
${new Date().toISOString().slice(0, 10)},SHELL OIL 57442019204,48.10,expense
${new Date().toISOString().slice(0, 10)},STRIPE PAYOUT CONSULTING INV-204,850.00,income`;

export const TransactionsPage: React.FC = () => {
  const [items, setItems] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [txType, setTxType] = useState('');
  const [page, setPage] = useState(1);

  // Add modal
  const [addOpen, setAddOpen] = useState(false);
  const [newAccId, setNewAccId] = useState('');
  const [newType, setNewType] = useState<'expense' | 'income'>('expense');
  const [newRawDesc, setNewRawDesc] = useState('');
  const [newMerchant, setNewMerchant] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newCatId, setNewCatId] = useState('');
  const [aiPreviewText, setAiPreviewText] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importAccId, setImportAccId] = useState('');
  const [csvText, setCsvText] = useState(SAMPLE_RAW_CSV);
  const [importPreview, setImportPreview] = useState<ImportPreviewItem[] | null>(null);
  const [importing, setImporting] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadMeta = async () => {
    const [accRes, catRes] = await Promise.all([
      apiRequest<{ accounts: Account[] }>('/accounts'),
      apiRequest<{ categories: Category[] }>('/categories'),
    ]);
    setAccounts(accRes.accounts);
    setCategories(catRes.categories);
    if (accRes.accounts.length > 0) {
      setNewAccId((prev) => prev || accRes.accounts[0].account_id);
      setImportAccId((prev) => prev || accRes.accounts[0].account_id);
    }
  };

  const loadTransactions = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(targetPage));
      params.set('limit', '20');
      if (search.trim()) params.set('search', search.trim());
      if (accountId) params.set('accountId', accountId);
      if (categoryId) params.set('categoryId', categoryId);
      if (txType) params.set('type', txType);

      const res = await apiRequest<{ items: Transaction[]; pagination: typeof pagination }>(
        `/transactions?${params.toString()}`
      );
      setItems(res.items);
      setPagination(res.pagination);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeta();
  }, []);

  useEffect(() => {
    loadTransactions(page);
  }, [page, accountId, categoryId, txType]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadTransactions(1);
  };

  const handleAiPredictSingle = async () => {
    if (!newRawDesc.trim()) return;
    try {
      const res = await apiRequest<{
        categoryId: number;
        categoryName: string;
        confidence: number;
        cleanedMerchant: string;
        reasoning: string;
      }>('/ai/categorize', {
        method: 'POST',
        body: JSON.stringify({
          rawDescription: newRawDesc,
          amount: newAmount ? Number(newAmount) : undefined,
          transactionType: newType,
        }),
      });
      setNewCatId(String(res.categoryId));
      if (!newMerchant.trim()) setNewMerchant(res.cleanedMerchant);
      setAiPreviewText(
        `AI matched "${res.categoryName}" (${Math.round(res.confidence * 100)}% confidence) — ${res.reasoning}`
      );
    } catch (err: any) {
      setFormError(err.message || 'AI categorization failed');
    }
  };

  const handleCreateTx = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          accountId: newAccId,
          transactionType: newType,
          amount: Number(newAmount),
          transactionDate: newDate,
          rawDescription: newRawDesc || newMerchant,
          merchantName: newMerchant || undefined,
          categoryId: newCatId ? Number(newCatId) : null,
          autoCategorize: true,
        }),
      });
      setAddOpen(false);
      setNewRawDesc('');
      setNewMerchant('');
      setNewAmount('');
      setNewCatId('');
      setAiPreviewText('');
      showToast('Transaction recorded & account balance synced via trigger.');
      loadTransactions(1);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to create transaction');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInlineCategoryChange = async (tx: Transaction, nextCategoryId: number) => {
    try {
      const res = await apiRequest<{ learnedFeedback?: { learnedPattern: string } }>(`/transactions/${tx.transaction_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ categoryId: nextCategoryId }),
      });
      if (res.learnedFeedback) {
        showToast(`Category updated — AI learned rule "${res.learnedFeedback.learnedPattern}" for future imports.`);
      } else {
        showToast('Transaction category updated.');
      }
      loadTransactions(page);
    } catch (err: any) {
      showToast(err.message || 'Update failed');
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/transactions/${id}`, { method: 'DELETE' });
    showToast('Transaction deleted and account balance rolled back.');
    loadTransactions(page);
  };

  const handlePreviewImport = async () => {
    setFormError('');
    setImporting(true);
    try {
      const res = await apiRequest<{ items: ImportPreviewItem[] }>('/transactions/import', {
        method: 'POST',
        body: JSON.stringify({ accountId: importAccId, csvText, dryRun: true }),
      });
      setImportPreview(res.items);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not parse statement');
    } finally {
      setImporting(false);
    }
  };

  const handleCommitImport = async () => {
    setFormError('');
    setImporting(true);
    try {
      const res = await apiRequest<{ count: number }>('/transactions/import', {
        method: 'POST',
        body: JSON.stringify({ accountId: importAccId, csvText, dryRun: false }),
      });
      setImportOpen(false);
      setImportPreview(null);
      showToast(`Imported & AI-categorized ${res.count} transactions into PostgreSQL.`);
      loadTransactions(1);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Transactions Ledger</h1>
          <p className="text-sm text-slate-500">
            AI-categorized bank feed with instant feedback learning &amp; batch raw statement import
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/scanner"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
          >
            <ScanLine className="h-4 w-4" />
            Scan Receipt
          </Link>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setImportPreview(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
          >
            <Upload className="h-4 w-4" />
            Import Raw Statement (AI)
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setAiPreviewText('');
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Transaction
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      )}

      {/* Filter Bar */}
      <form onSubmit={handleSearchSubmit} className="ft-card grid grid-cols-1 gap-3 p-4 md:grid-cols-5">
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search merchant or raw bank description..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-600"
          />
        </div>
        <select
          value={accountId}
          onChange={(e) => {
            setAccountId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-600"
        >
          <option value="">All Accounts</option>
          {accounts.map((a) => (
            <option key={a.account_id} value={a.account_id}>
              {a.account_name}
            </option>
          ))}
        </select>
        <select
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-600"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.category_id} value={c.category_id}>
              {c.category_name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={txType}
            onChange={(e) => {
              setTxType(e.target.value);
              setPage(1);
            }}
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-600"
          >
            <option value="">All Types</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="transfer_in">Transfer In</option>
            <option value="transfer_out">Transfer Out</option>
          </select>
          <button type="submit" className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
            Search
          </button>
        </div>
      </form>

      {/* Table */}
      <div className="ft-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Merchant &amp; Raw Feed</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Category (Editable)</th>
                <th className="px-4 py-3">AI Confidence</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No transactions match your current filters.
                  </td>
                </tr>
              ) : (
                items.map((tx) => {
                  const isInflow = tx.transaction_type === 'income' || tx.transaction_type === 'transfer_in';
                  const confPct = tx.ai_confidence ? Math.round(Number(tx.ai_confidence) * 100) : null;
                  return (
                    <tr key={tx.transaction_id} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(tx.transaction_date)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{tx.merchant_name}</span>
                          {tx.is_recurring && (
                            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                              Recurring
                            </span>
                          )}
                        </div>
                        {tx.raw_description && tx.raw_description !== tx.merchant_name && (
                          <p className="mt-0.5 max-w-xs truncate font-mono text-[10px] text-slate-400">
                            {tx.raw_description}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{tx.account_name}</td>
                      <td className="px-4 py-3">
                        <select
                          value={tx.category_id ?? ''}
                          onChange={(e) => {
                            if (e.target.value) handleInlineCategoryChange(tx, Number(e.target.value));
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
                        >
                          <option value="">Uncategorized</option>
                          {categories.map((c) => (
                            <option key={c.category_id} value={c.category_id}>
                              {c.category_name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {confPct !== null ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            <Sparkles className="h-2.5 w-2.5" />
                            {confPct}% ({tx.categorization_source})
                          </span>
                        ) : (
                          <span className="text-slate-400">Manual</span>
                        )}
                      </td>
                      <td
                        className={`font-mono-num whitespace-nowrap px-4 py-3 text-right font-bold ${
                          isInflow ? 'text-emerald-600' : 'text-slate-900'
                        }`}
                      >
                        {isInflow ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(tx.transaction_id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete transaction"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>
            Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total records)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Add Transaction Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Record Transaction"
        subtitle="Leave category blank or click AI Predict to automatically classify raw bank text"
      >
        <form onSubmit={handleCreateTx} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Account</label>
              <select
                value={newAccId}
                onChange={(e) => setNewAccId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                {accounts.map((a) => (
                  <option key={a.account_id} value={a.account_id}>
                    {a.account_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Type</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as 'expense' | 'income')}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700">Raw Bank Description</label>
              <button
                type="button"
                onClick={handleAiPredictSingle}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                AI Auto-Categorize
              </button>
            </div>
            <input
              type="text"
              required
              value={newRawDesc}
              onChange={(e) => setNewRawDesc(e.target.value)}
              placeholder="e.g., POS DEBIT STARBUCKS STORE #4421"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
            />
            {aiPreviewText && (
              <p className="mt-1.5 rounded-lg bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-800">{aiPreviewText}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Cleaned Merchant (optional)</label>
              <input
                type="text"
                value={newMerchant}
                onChange={(e) => setNewMerchant(e.target.value)}
                placeholder="Auto-cleaned if empty"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={newCatId}
                onChange={(e) => setNewCatId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                <option value="">Auto-detect with AI</option>
                {categories
                  .filter((c) => c.category_type === newType)
                  .map((c) => (
                    <option key={c.category_id} value={c.category_id}>
                      {c.category_name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Amount ($)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                placeholder="42.50"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Date</label>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
              {submitting ? 'Saving...' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Batch Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Batch Import & AI Auto-Categorizer"
        subtitle="Paste raw bank CSV rows, preview AI merchant cleaning + categorization, then commit to PostgreSQL"
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Target Account</label>
              <select
                value={importAccId}
                onChange={(e) => setImportAccId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
              >
                {accounts.map((a) => (
                  <option key={a.account_id} value={a.account_id}>
                    {a.account_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setCsvText(SAMPLE_RAW_CSV)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Load Sample Raw Bank Statement
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">CSV Rows (date, description, amount, type)</label>
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs outline-none focus:border-indigo-600"
            />
          </div>

          {importPreview && (
            <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Raw Description</th>
                    <th className="px-3 py-2">Cleaned Merchant</th>
                    <th className="px-3 py-2">AI Category</th>
                    <th className="px-3 py-2">Conf.</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importPreview.map((row, idx) => (
                    <tr key={idx}>
                      <td className="max-w-[200px] truncate px-3 py-2 font-mono text-[10px] text-slate-500">
                        {row.rawDescription}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-900">{row.cleanedMerchant}</td>
                      <td className="px-3 py-2">
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {row.suggestedCategoryName}
                        </span>
                      </td>
                      <td className="font-mono-num px-3 py-2 text-slate-600">{Math.round(row.confidence * 100)}%</td>
                      <td className="font-mono-num px-3 py-2 text-right font-semibold">
                        {formatCurrency(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handlePreviewImport}
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {importing ? 'Analyzing...' : 'Preview AI Categorization'}
            </button>
            <button
              type="button"
              onClick={handleCommitImport}
              disabled={importing}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {importing ? 'Importing...' : 'Commit All to Database'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
