'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeftRight,
  Bell,
  Bot,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import { Badge, Button } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import type { UserProfile } from '@/types/domain';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Command Center', icon: LayoutDashboard },
  { href: '/inventory', label: 'Medicine Inventory', icon: Package },
  { href: '/predictions', label: 'Stockout Predictions', icon: Activity },
  { href: '/expiry', label: 'Expiry Intelligence', icon: Clock },
  { href: '/redistribution', label: 'Smart Redistribution', icon: ArrowLeftRight },
  { href: '/procurement', label: 'Procurement Planner', icon: ShoppingCart },
  { href: '/facilities', label: 'Facilities', icon: Building2 },
  { href: '/assistant', label: 'PREVASYN AI', icon: Bot },
  { href: '/reports', label: 'Reports & Audit', icon: FileBarChart2 },
  { href: '/notifications', label: 'Notifications', icon: Bell },
  { href: '/users', label: 'User Management', icon: Users, adminOnly: true },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  user,
  unreadNotifications = 0,
  mode = 'demo',
  title,
  subtitle,
  actions,
  children,
}: {
  user: UserProfile;
  unreadNotifications?: number;
  mode?: 'demo' | 'supabase';
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'administrator');

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-navy-950 text-slate-100">
      {/* Desktop Collapsible Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'no-print hidden border-r border-slate-800/80 bg-navy-900/95 transition-all duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-cyan-500 text-navy-950 shadow-md shadow-teal-500/20">
              <ShieldCheck className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-wider text-white">PREVASYN</p>
                <p className="truncate text-[11px] text-teal-400">Predict • Prevent • Preserve</p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-navy-800 hover:text-white"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150',
                  active
                    ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                    : 'text-slate-300 hover:bg-navy-800/80 hover:text-white border border-transparent'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && item.href === '/notifications' && unreadNotifications > 0 && (
                  <span className="ml-auto rounded-full bg-rose-500/25 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-3">
          {!collapsed && (
            <div className="mb-3 rounded-xl bg-navy-950/70 p-3 border border-slate-800/80">
              <p className="truncate text-xs font-semibold text-white">{user.fullName}</p>
              <p className="truncate text-[11px] text-slate-400">{user.email}</p>
              <div className="mt-2 flex items-center gap-1.5">
                <Badge tone="info">{user.role.replace('_', ' ')}</Badge>
              </div>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full justify-center"
          >
            <LogOut className="h-4 w-4" />
            {!collapsed && <span>{loggingOut ? 'Signing out...' : 'Sign out'}</span>}
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/80 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col border-r border-slate-800 bg-navy-900 p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-teal-400" />
                <span className="font-bold tracking-wider text-white">PREVASYN</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-navy-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                      active
                        ? 'bg-teal-500/15 text-teal-300'
                        : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="mt-4 border-t border-slate-800 pt-3">
              <p className="text-xs font-semibold text-white">{user.fullName}</p>
              <p className="mb-2 text-[11px] text-slate-400">{user.role.replace('_', ' ')}</p>
              <Button variant="outline" size="sm" onClick={handleLogout} className="w-full">
                <LogOut className="h-4 w-4" /> Sign out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-slate-800/80 bg-navy-950/90 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-navy-800 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
                    {title}
                  </h1>
                  <Badge tone={mode === 'demo' ? 'moderate' : 'low'}>
                    {mode === 'demo' ? 'Synthetic Demo Dataset' : 'Supabase Live'}
                  </Badge>
                </div>
                {subtitle && <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">{subtitle}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <Link
                href="/notifications"
                aria-label="View notifications"
                className="relative rounded-lg border border-slate-800 bg-navy-900 p-2 text-slate-300 hover:border-teal-500/40 hover:text-white"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
