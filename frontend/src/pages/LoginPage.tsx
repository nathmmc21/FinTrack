import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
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
  const [showDemos, setShowDemos] = useState(false);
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
        width: 340,
        shape: 'rectangular',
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F7F5] px-4 py-12">
      <div className="ft-animate-in w-full max-w-[400px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo theme="light" size="md" />
          <h1 className="mt-5 text-[22px] font-bold tracking-tight text-[#18181B]">
            {mode === 'login' ? 'Sign in to FinTrack' : 'Create your account'}
          </h1>
          <p className="mt-1 text-[13px] text-[#6B6963]">
            Track your accounts, budgets, and goals in one place.
          </p>
        </div>

        <div className="ft-card p-6 sm:p-7">
          {/* Google Sign-In */}
          {googleClientId ? (
            <div ref={googleBtnRef} className="flex min-h-[42px] w-full justify-center" />
          ) : (
            <div>
              <button
                type="button"
                onClick={() => setShowGoogleGuide((v) => !v)}
                className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#E5E3DC] bg-white px-4 py-2.5 text-[13px] font-medium text-[#18181B] transition hover:bg-[#FAF9F6]"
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
                <p className="mt-2.5 rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-2 text-[11px] leading-relaxed text-[#57534E]">
                  Set <code className="font-mono text-[#18181B]">GOOGLE_CLIENT_ID</code> in Render Environment Variables
                  (Authorized Origin: <code className="font-mono text-[#18181B]">https://fintrack-2mz2.onrender.com</code>)
                  to activate Google Sign-In.
                </p>
              )}
            </div>
          )}

          <div className="relative my-5 flex items-center">
            <div className="flex-grow border-t border-[#ECEAE3]" />
            <span className="mx-3 shrink-0 text-[11px] text-[#8A877F]">or</span>
            <div className="flex-grow border-t border-[#ECEAE3]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#18181B]">Full name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Taylor Morgan"
                  className="mt-1.5 w-full rounded-lg border border-[#DCD9D0] bg-white px-3 py-2 text-sm text-[#18181B] outline-none transition focus:border-[#14532D] focus:ring-2 focus:ring-[#15803D]/15"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#18181B]">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-lg border border-[#DCD9D0] bg-white px-3 py-2 text-sm text-[#18181B] outline-none transition focus:border-[#14532D] focus:ring-2 focus:ring-[#15803D]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-lg border border-[#DCD9D0] bg-white px-3 py-2 text-sm text-[#18181B] outline-none transition focus:border-[#14532D] focus:ring-2 focus:ring-[#15803D]/15"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#18181B] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#27272A] disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : mode === 'login' ? 'Sign in' : 'Create account'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[#6B6963]">
            {mode === 'login' ? (
              <>
                New to FinTrack?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="font-semibold text-[#14532D] hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="font-semibold text-[#14532D] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>

        {/* Quiet Collapsible Demo Accounts */}
        <div className="text-center">
          <button
            type="button"
            onClick={() => setShowDemos((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6B6963] hover:text-[#18181B]"
          >
            Try a demo account
            {showDemos ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {showDemos && (
            <div className="mt-3 divide-y divide-[#ECEAE3] overflow-hidden rounded-xl border border-[#E6E4DD] bg-white text-left">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('alex@fintrack.app', 'FinTrack!2026')}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs transition hover:bg-[#FAF9F6]"
              >
                <span className="font-medium text-[#18181B]">Alex Rivera · Portfolio &amp; Budgets</span>
                <span className="rounded bg-[#EAF4EE] px-2 py-0.5 text-[10px] font-semibold text-[#14532D]">User</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('analyst@fintrack.app', 'Analyst!2026')}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs transition hover:bg-[#FAF9F6]"
              >
                <span className="font-medium text-[#18181B]">Jordan Lee · Read-only Telemetry</span>
                <span className="rounded bg-[#F1F0EC] px-2 py-0.5 text-[10px] font-semibold text-[#57534E]">Analyst</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('admin@fintrack.app', 'Admin!2026')}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs transition hover:bg-[#FAF9F6]"
              >
                <span className="font-medium text-[#18181B]">Morgan Chen · RBAC &amp; Audit Logs</span>
                <span className="rounded bg-[#F1F0EC] px-2 py-0.5 text-[10px] font-semibold text-[#57534E]">Admin</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
