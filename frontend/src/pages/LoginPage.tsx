import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, ShieldCheck, Sparkles, Database, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../api/client';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('alex@fintrack.app');
  const [password, setPassword] = useState('FinTrack!2026');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(email, password, fullName);
      }
      navigate('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string, demoPass: string) => {
    setError('');
    setSubmitting(true);
    try {
      await login(demoEmail, demoPass);
      navigate('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0B1220]">
      {/* Left Brand Panel */}
      <div className="hidden w-1/2 flex-col justify-between bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#162544] p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-indigo-600 shadow-lg">
            <TrendingUp className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">FinTrack</h1>
            <p className="text-xs text-slate-400">Financial Portfolio &amp; Budget Tracker</p>
          </div>
        </div>

        <div className="max-w-lg space-y-6">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Institutional clarity for your personal portfolio and spending.
          </h2>
          <p className="text-base text-slate-300">
            Track multi-institution accounts, categorize raw bank feeds automatically with hybrid AI, and forecast your
            next 3 months of cashflow with confidence intervals.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-2">
            <div className="flex items-start gap-3.5 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-indigo-400" />
              <div>
                <p className="text-sm font-semibold">AI Categorization &amp; Holt-Regression Forecasting</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Cleans messy bank strings, learns from your corrections, and flags Z-score anomalies &amp; overspend risks.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <Database className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="text-sm font-semibold">3NF PostgreSQL Engine with Triggers &amp; Procedures</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  15 normalized tables, 5 analytical views, PL/pgSQL transfer &amp; goal procedures, and real-time audit triggers.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
              <div>
                <p className="text-sm font-semibold">JWT + Rotating HttpOnly Tokens &amp; RBAC</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Role-based access control across User, Analyst, and Admin workspaces with bcrypt cost-12 hashing.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">FinTrack Web Application &bull; PostgreSQL + TypeScript + React</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-indigo-600 text-white">
              <TrendingUp className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold text-slate-900">FinTrack</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Taylor Morgan"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@fintrack.app"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In to FinTrack' : 'Create Portfolio Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Quick Demo Accounts */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">One-Click Demo Workspaces (RBAC)</p>
              <div className="mt-3 grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('alex@fintrack.app', 'FinTrack!2026')}
                  className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-left transition hover:bg-emerald-100/70"
                >
                  <div>
                    <p className="text-xs font-bold text-emerald-950">Alex Rivera — Portfolio Owner</p>
                    <p className="text-[11px] text-emerald-700">6 months of rich transactions, budgets, goals &amp; AI</p>
                  </div>
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">User</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('analyst@fintrack.app', 'Analyst!2026')}
                  className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-left transition hover:bg-indigo-100/70"
                >
                  <div>
                    <p className="text-xs font-bold text-indigo-950">Jordan Lee — Financial Analyst</p>
                    <p className="text-[11px] text-indigo-700">Read-only Platform AI Telemetry &amp; SQL Catalog</p>
                  </div>
                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Analyst</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('admin@fintrack.app', 'Admin!2026')}
                  className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2 text-left transition hover:bg-rose-100/70"
                >
                  <div>
                    <p className="text-xs font-bold text-rose-950">Morgan Chen — System Admin</p>
                    <p className="text-[11px] text-rose-700">Full RBAC user management, Audit Logs &amp; DB Overview</p>
                  </div>
                  <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Admin</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
