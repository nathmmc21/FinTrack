import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Landmark,
  ArrowLeftRight,
  PieChart,
  Target,
  Sparkles,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Plus,
  ScanLine,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Financial Overview',
  '/accounts': 'Portfolio & Accounts',
  '/transactions': 'Transactions Ledger',
  '/budgets': 'Categorized Budgets',
  '/goals': 'Financial Goals',
  '/ai-insights': 'AI Insights & Forecaster',
  '/scanner': 'Smart Receipt Scanner',
  '/admin': 'Governance & SQL Console',
};

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const portfolioNav = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/accounts', label: 'Accounts', icon: Landmark },
    { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
    { to: '/budgets', label: 'Budgets', icon: PieChart },
    { to: '/goals', label: 'Goals', icon: Target },
  ];

  const intelligenceNav = [
    { to: '/ai-insights', label: 'AI Insights & Forecast', icon: Sparkles },
    { to: '/scanner', label: 'Receipt Scanner', icon: ScanLine },
  ];

  const governanceNav =
    user?.role === 'admin' || user?.role === 'analyst'
      ? [{ to: '/admin', label: 'Admin & DB Console', icon: ShieldCheck }]
      : [];

  const roleBadgeColor =
    user?.role === 'admin'
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      : user?.role === 'analyst'
        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

  const initials = (user?.fullName || 'FT')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const currentTitle = PAGE_TITLES[location.pathname] || 'FinTrack';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderLink = (item: { to: string; label: string; icon: React.ComponentType<{ className?: string }>; end?: boolean }) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={() => setMobileOpen(false)}
        className={({ isActive }) =>
          `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-all ${
            isActive
              ? 'bg-gradient-to-r from-emerald-500/15 via-cyan-500/10 to-transparent text-white ring-1 ring-emerald-400/25'
              : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
          }`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-emerald-400 to-cyan-400" />
            )}
            <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-400' : 'text-slate-400 group-hover:text-slate-200'}`} />
            <span className="truncate">{item.label}</span>
          </>
        )}
      </NavLink>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between border-r border-slate-800/80 bg-[#070D19] text-slate-200">
      <div>
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-5">
          <BrandLogo theme="dark" size="md" showTagline />
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5 px-3">
          <div>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Portfolio</p>
            <nav className="space-y-1">{portfolioNav.map(renderLink)}</nav>
          </div>

          <div>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Intelligence</p>
            <nav className="space-y-1">{intelligenceNav.map(renderLink)}</nav>
          </div>

          {governanceNav.length > 0 && (
            <div>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Governance</p>
              <nav className="space-y-1">{governanceNav.map(renderLink)}</nav>
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-white/[0.07] p-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-white/20"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/30 to-indigo-500/30 text-xs font-extrabold text-emerald-200 ring-1 ring-white/15">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <p className="truncate text-xs font-bold text-white">{user?.fullName}</p>
                <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${roleBadgeColor}`}>
                  {user?.role}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.1]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F7FB]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-68 max-w-[82vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo theme="light" size="sm" />
            </div>
            <div className="hidden lg:block">
              <p className="text-xs font-semibold text-slate-400">FinTrack Workspace</p>
              <h2 className="text-sm font-bold text-slate-900">{currentTitle}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/ai-insights"
              className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 sm:inline-flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              AI Engine Active
            </Link>
            <Link
              to="/scanner"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
            >
              <ScanLine className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Scan Receipt</span>
              <span className="sm:hidden">Scan</span>
            </Link>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Record Transaction</span>
              <span className="sm:hidden">Add</span>
            </Link>
          </div>
        </header>

        <main className="ft-animate-in mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
