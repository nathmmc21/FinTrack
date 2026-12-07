import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Sparkles,
  Database,
  ArrowRight,
  Mail,
  Lock,
  User,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (res: { credential?: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export const LoginPage: React.FC = () => {
  const { login, loginWithGoogle, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('alex@fintrack.app');
  const [password, setPassword] = useState('FinTrack!2026');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [showGoogleGuide, setShowGoogleGuide] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ googleEnabled: boolean; googleClientId: string | null }>('/auth/providers')
      .then((res) => {
        if (active && res.googleEnabled && res.googleClientId) {
          setGoogleClientId(res.googleClientId);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    const initButton = () => {
      const gId = window.google?.accounts?.id;
      if (!gId || !googleBtnRef.current) return;
      gId.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setError('');
          setSubmitting(true);
          try {
            await loginWithGoogle(response.credential);
            navigate('/');
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Google sign-in failed');
          } finally {
            setSubmitting(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      gId.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        shape: 'pill',
        text: 'continue_with',
      });
    };

    if (window.google?.accounts?.id) {
      initButton();
      return;
    }

    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existingScript) {
      existingScript.addEventListener('load', initButton);
      return () => existingScript.removeEventListener('load', initButton);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initButton;
    document.head.appendChild(script);
  }, [googleClientId, loginWithGoogle, navigate]);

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
    <div className="flex min-h-screen bg-[#070D19]">
      {/* Left Brand & Showcase Panel */}
      <div className="relative hidden w-[52%] flex-col justify-between overflow-hidden bg-[#070D19] p-11 text-white lg:flex">
        {/* Atmospheric generated artwork + radial scrim */}
        <img
          src="/hero-bg.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 20% 18%, rgba(16,185,129,0.22), transparent 45%), radial-gradient(circle at 82% 78%, rgba(99,102,241,0.24), transparent 45%), linear-gradient(180deg, rgba(7,13,25,0.55) 0%, rgba(7,13,25,0.88) 100%)',
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <BrandLogo theme="dark" size="lg" showTagline />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            AI Forecasting Live
          </span>
        </div>

        <div className="relative z-10 my-auto max-w-xl space-y-6 py-8">
          <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight xl:text-[42px]">
            Command your{' '}
            <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
              net worth, budgets &amp; AI forecasts
            </span>{' '}
            in one ledger.
          </h1>
          <p className="max-w-lg text-sm leading-relaxed text-slate-300">
            Track multi-institution accounts, auto-categorize messy bank feeds with hybrid AI, and project 3-month
            spending trajectories backed by a normalized 3NF PostgreSQL engine.
          </p>

          {/* Glassmorphic Live Preview Showcase Card */}
          <div className="rounded-2xl border border-white/15 bg-slate-900/65 p-5 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Portfolio Snapshot
                </p>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <span className="font-mono-num text-2xl font-bold text-white">$74,355.20</span>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <TrendingUp className="h-3 w-3" /> +6.4% MoM
                  </span>
                </div>
              </div>
              <svg viewBox="0 0 110 38" className="h-10 w-28" aria-hidden="true">
                <defs>
                  <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M2 32 L20 26 L38 28 L56 18 L74 20 L92 10 L108 5 L108 38 L2 38 Z"
                  fill="url(#sparkFill)"
                />
                <path
                  d="M2 32 L20 26 L38 28 L56 18 L74 20 L92 10 L108 5"
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-white/10 px-2 py-1 font-mono text-[10px] text-slate-300">
                  POS DEBIT STARBUCKS #4421
                </span>
                <span className="text-slate-400">&rarr;</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                  <Sparkles className="h-3 w-3 text-indigo-300" />
                  Dining &amp; Coffee (97%)
                </span>
              </div>
              <span className="font-mono-num font-semibold text-slate-200">-$7.45</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur-sm">
              <Sparkles className="h-4 w-4 text-indigo-300" />
              <p className="mt-2 text-xs font-bold text-white">Hybrid AI</p>
              <p className="mt-0.5 text-[11px] text-slate-400">Naive Bayes + Holt Forecast</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur-sm">
              <Database className="h-4 w-4 text-emerald-300" />
              <p className="mt-2 text-xs font-bold text-white">3NF PostgreSQL</p>
              <p className="mt-0.5 text-[11px] text-slate-400">15 Tables, Views &amp; Triggers</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur-sm">
              <ShieldCheck className="h-4 w-4 text-cyan-300" />
              <p className="mt-2 text-xs font-bold text-white">Active RBAC</p>
              <p className="mt-0.5 text-[11px] text-slate-400">JWT + HttpOnly Rotation</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          FinTrack Institutional Web App &bull; Encrypted HTTPS &amp; Audited SQL Ledger
        </p>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex flex-1 items-center justify-center bg-[#F4F7FB] p-5 sm:p-10">
        <div className="ft-animate-in w-full max-w-md space-y-5">
          <div className="flex items-center justify-between lg:hidden">
            <BrandLogo theme="light" size="md" showTagline />
          </div>

          <div className="ft-card p-7 sm:p-8">
            <div className="mb-5">
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {mode === 'login'
                  ? 'Sign in to access your financial portfolio, budgets, and AI insights.'
                  : 'Start tracking accounts, budgets, and financial goals in seconds.'}
              </p>
            </div>

            {/* Google Sign-In Section */}
            <div className="mb-5">
              {googleClientId ? (
                <div ref={googleBtnRef} className="flex min-h-[42px] w-full justify-center" />
              ) : (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowGoogleGuide((v) => !v)}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-xs transition hover:bg-slate-50"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.245 0-5.995-2.19-6.975-5.14H1.01v3.14C3.035 21.19 7.205 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.025 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.01a11.98 11.98 0 0 0 0 10.34l4.015-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.795 0 3.405.62 4.675 1.835l3.505-3.505C18.075 1.19 15.295 0 12 0 7.205 0 3.035 2.81 1.01 6.83l4.015 3.14C6.005 6.94 8.755 4.75 12 4.75Z" />
                    </svg>
                    Continue with Google
                  </button>
                  {showGoogleGuide && (
                    <div className="mt-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-[11px] leading-relaxed text-indigo-950">
                      <p className="font-bold">1-Step Google OAuth Activation</p>
                      <p className="mt-1">
                        Set <code className="rounded bg-white px-1 py-0.5 font-mono">GOOGLE_CLIENT_ID</code> in Render
                        Environment Variables (or <code className="rounded bg-white px-1 py-0.5 font-mono">backend/.env</code>)
                        with Authorized JS Origins:{' '}
                        <code className="rounded bg-white px-1 py-0.5 font-mono">https://fintrack-2mz2.onrender.com</code>
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="relative my-4 flex items-center">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  or continue with email
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>
            </div>

            <div className="flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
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
                className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Full Name
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Taylor Morgan"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@fintrack.app"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B1426] to-[#162747] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-slate-900/15 transition hover:brightness-110 disabled:opacity-60"
              >
                {submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In to FinTrack' : 'Create Portfolio Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Quick Demo Accounts */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                One-Click Demo Workspaces (RBAC)
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('alex@fintrack.app', 'FinTrack!2026')}
                  className="group flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50"
                >
                  <div>
                    <p className="text-xs font-bold text-emerald-950">Alex Rivera — Portfolio Owner</p>
                    <p className="text-[11px] text-emerald-700">6 months of transactions, budgets, goals &amp; AI</p>
                  </div>
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white shadow-xs">
                    User
                  </span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('analyst@fintrack.app', 'Analyst!2026')}
                  className="group flex items-center justify-between rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3.5 py-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50"
                >
                  <div>
                    <p className="text-xs font-bold text-indigo-950">Jordan Lee — Financial Analyst</p>
                    <p className="text-[11px] text-indigo-700">Read-only Platform AI Telemetry &amp; SQL Catalog</p>
                  </div>
                  <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white shadow-xs">
                    Analyst
                  </span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('admin@fintrack.app', 'Admin!2026')}
                  className="group flex items-center justify-between rounded-xl border border-rose-200/80 bg-rose-50/60 px-3.5 py-2.5 text-left transition hover:border-rose-300 hover:bg-rose-50"
                >
                  <div>
                    <p className="text-xs font-bold text-rose-950">Morgan Chen — System Admin</p>
                    <p className="text-[11px] text-rose-700">RBAC user management, Audit Logs &amp; DB Overview</p>
                  </div>
                  <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white shadow-xs">
                    Admin
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
