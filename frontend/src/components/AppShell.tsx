import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Landmark,
  ArrowLeftRight,
  PieChart,
  Target,
  TrendingUp,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Plus,
  ScanLine,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { BrandLogo } from './BrandLogo';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Overview',
  '/accounts': 'Accounts',
  '/transactions': 'Transactions',
  '/budgets': 'Budgets',
  '/goals': 'Goals',
  '/ai-insights': 'Forecasts & Insights',
  '/scanner': 'Receipt Scanner',
  '/admin': 'Admin Console',
};

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryNav = [
    { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/accounts', label: 'Accounts', icon: Landmark },
    { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
    { to: '/budgets', label: 'Budgets', icon: PieChart },
    { to: '/goals', label: 'Goals', icon: Target },
  ];

  const toolsNav = [
    { to: '/ai-insights', label: 'Forecasts', icon: TrendingUp },
    { to: '/scanner', label: 'Scan Receipt', icon: ScanLine },
  ];

  const adminNav =
    user?.role === 'admin' || user?.role === 'analyst'
      ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }]
      : [];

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

  const renderLink = (item: {
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    end?: boolean;
  }) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={() => setMobileOpen(false)}
        className={({ isActive }) =>
          `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
            isActive
              ? 'border border-[#E5E3DC] bg-white text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:border-[#34342F] dark:bg-[#242421] dark:text-[#FAF9F6]'
              : 'border border-transparent text-[#57534E] hover:bg-[#E8E6DF]/60 hover:text-[#18181B] dark:text-[#A19F99] dark:hover:bg-[#242421]/70 dark:hover:text-[#F4F3EF]'
          }`
        }
      >
        {({ isActive }) => (
          <>
            <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#14532D] dark:text-emerald-400' : 'text-[#78756E] dark:text-[#8A877F]'}`} />
            <span className="truncate">{item.label}</span>
          </>
        )}
      </NavLink>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between border-r border-[#E5E3DC] bg-[#F1F0EC] dark:border-[#2A2A27] dark:bg-[#171715]">
      <div>
        <div className="flex items-center justify-between px-5 py-5">
          <BrandLogo theme="light" size="sm" />
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-[#6B6963] hover:bg-[#E5E3DC] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-1 space-y-6 px-3">
          <nav className="space-y-0.5">{primaryNav.map(renderLink)}</nav>

          <div>
            <p className="mb-1.5 px-3 text-[11px] font-medium text-[#8A877F]">Tools</p>
            <nav className="space-y-0.5">{toolsNav.map(renderLink)}</nav>
          </div>

          {adminNav.length > 0 && (
            <div>
              <p className="mb-1.5 px-3 text-[11px] font-medium text-[#8A877F]">Workspace</p>
              <nav className="space-y-0.5">{adminNav.map(renderLink)}</nav>
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-[#E5E3DC] p-3.5">
        <div className="flex items-center gap-2.5 px-1.5 py-1">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#D6D3C9]"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E3E1D8] text-[11px] font-bold text-[#18181B]">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#18181B]">{user?.fullName}</p>
            <p className="truncate text-[11px] capitalize text-[#6B6963]">
              {user?.role} &middot; {user?.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#DCD9D0] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E] transition hover:bg-[#FAF9F6] hover:text-[#18181B]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F7F5] dark:bg-[#111110]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/35" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[82vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#E6E4DD] bg-[#F7F7F5]/90 px-4 py-3 backdrop-blur-sm dark:border-[#2A2A27] dark:bg-[#111110]/90 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#DCD9D0] bg-white p-1.5 text-[#18181B] hover:bg-[#FAF9F6] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo theme="light" size="sm" />
            </div>
            <h2 className="hidden text-sm font-semibold text-[#18181B] lg:block">{currentTitle}</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD9D0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181B] transition hover:bg-[#FAF9F6] dark:border-[#32322E] dark:bg-[#1B1B19] dark:text-[#F4F3EF] dark:hover:bg-[#252522]"
            >
              {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-[#57534E]" />}
              <span className="hidden md:inline">{isDark ? 'Light' : 'Dark'}</span>
            </button>
            <Link
              to="/scanner"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD9D0] bg-white px-3 py-1.5 text-xs font-medium text-[#18181B] transition hover:bg-[#FAF9F6]"
            >
              <ScanLine className="h-3.5 w-3.5 text-[#15803D]" />
              <span className="hidden sm:inline">Scan receipt</span>
              <span className="sm:hidden">Scan</span>
            </Link>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#27272A]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add transaction</span>
              <span className="sm:hidden">Add</span>
            </Link>
          </div>
        </header>

        <main className="ft-animate-in mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
