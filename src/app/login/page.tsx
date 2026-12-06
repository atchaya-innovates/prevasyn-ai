'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Lock, Mail, User, KeyRound, ArrowRight } from 'lucide-react';
import { Badge, Button, Card, Input, useToast } from '@/components/ui/primitives';

const DEMO_ACCOUNTS = [
  {
    label: 'Administrator',
    email: 'admin@prevasyn.demo',
    password: 'PrevasynAdmin!2026',
    scope: 'Full system access, all facilities, approvals & user management',
    tone: 'info' as const,
  },
  {
    label: 'Regional Inventory Manager',
    email: 'regional.inventory@prevasyn.demo',
    password: 'PrevasynManager!2026',
    scope: 'Inventory CRUD, FEFO quarantine & transfer approvals across facilities',
    tone: 'moderate' as const,
  },
  {
    label: 'Facility A Manager (Scoped)',
    email: 'facilityA.manager@prevasyn.demo',
    password: 'PrevasynFacA!2026',
    scope: 'Restricted to Facility A only — cross-facility edits blocked by RBAC',
    tone: 'high' as const,
  },
  {
    label: 'Procurement Officer',
    email: 'procurement@prevasyn.demo',
    password: 'PrevasynProcure!2026',
    scope: 'Purchase request creation, supplier approval & receipt logging',
    tone: 'low' as const,
  },
  {
    label: 'Viewer (Read-Only)',
    email: 'viewer@prevasyn.demo',
    password: 'PrevasynViewer!2026',
    scope: 'Read-only visibility — inventory edits, approvals & audit logs blocked',
    tone: 'neutral' as const,
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { notify } = useToast();
  const [tab, setTab] = useState<'login' | 'signup' | 'recover'>('login');
  const [email, setEmail] = useState('admin@prevasyn.demo');
  const [password, setPassword] = useState('PrevasynAdmin!2026');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function submitLogin(targetEmail: string, targetPassword: string) {
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Authentication failed.');
        return;
      }
      notify({ tone: 'success', title: 'Signed in to PREVASYN' });
      router.push('/');
      router.refresh();
    } catch {
      setErrorMsg('Network error during authentication.');
    } finally {
      setLoading(false);
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (tab === 'login') {
      await submitLogin(email, password);
      return;
    }

    setLoading(true);
    try {
      if (tab === 'signup') {
        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, fullName }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'Registration failed.');
          return;
        }
        notify({ tone: 'success', title: 'Account created (Viewer role)' });
        router.push('/');
        router.refresh();
      } else {
        const res = await fetch('/api/auth/recover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'Recovery request failed.');
          return;
        }
        setInfoMsg(data.message);
      }
    } catch {
      setErrorMsg('Unable to complete request.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-950 via-navy-900 to-navy-950 px-4 py-10"
    >
      <div className="grid w-full max-w-5xl gap-8 lg:grid-cols-12">
        {/* Brand & Mission Column */}
        <div className="flex flex-col justify-between space-y-6 lg:col-span-6">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-3.5 py-1.5 text-xs font-semibold text-teal-300">
              <ShieldCheck className="h-4 w-4" />
              PREVASYN • Healthcare Supply Chain Intelligence
            </div>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Predict • Prevent • Preserve
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Prevent essential medicine stockouts before they happen. PREVASYN unifies deterministic
              demand forecasting, FEFO expiry intelligence, constraint-verified redistribution, and
              human-in-the-loop procurement planning.
            </p>
          </div>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Evaluator Role Quick-Access (Synthetic Demo)
              </h2>
              <Badge tone="moderate">RBAC Active</Badge>
            </div>
            <p className="text-xs text-slate-400">
              Select any role below to verify server-side authorization, facility scoping, and approval
              workflows.
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setTab('login');
                    setEmail(acc.email);
                    setPassword(acc.password);
                    void submitLogin(acc.email, acc.password);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-800 bg-navy-950/70 px-3.5 py-2.5 text-left transition-colors hover:border-teal-500/40 hover:bg-navy-800/70"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white">{acc.label}</span>
                      <Badge tone={acc.tone}>{acc.email}</Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">{acc.scope}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-teal-400" />
                </button>
              ))}
            </div>
          </Card>
        </div>

        {/* Auth Form Column */}
        <div className="flex items-center lg:col-span-6">
          <Card className="w-full p-6 sm:p-8">
            <div
              role="tablist"
              aria-label="Authentication modes"
              className="mb-6 grid grid-cols-3 gap-1 rounded-xl bg-navy-950/90 p-1 border border-slate-800"
            >
              {(
                [
                  { id: 'login', label: 'Sign In' },
                  { id: 'signup', label: 'Create Account' },
                  { id: 'recover', label: 'Recover' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => {
                    setTab(item.id);
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    tab === item.id
                      ? 'bg-teal-500 text-navy-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {tab === 'signup' && (
                <div>
                  <label htmlFor="auth-fullname" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="auth-fullname"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Dr. Jordan Patel"
                      className="pl-9"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@hospital.org"
                    className="pl-9"
                  />
                </div>
              </div>

              {tab !== 'recover' && (
                <div>
                  <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="pl-9"
                    />
                  </div>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
                >
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="rounded-xl border border-teal-500/40 bg-teal-500/10 px-3.5 py-2.5 text-xs text-teal-200"
                >
                  {infoMsg}
                </div>
              )}

              <Button type="submit" size="lg" disabled={loading} className="w-full">
                <KeyRound className="h-4 w-4" />
                {loading
                  ? 'Processing...'
                  : tab === 'login'
                    ? 'Sign In to Command Center'
                    : tab === 'signup'
                      ? 'Register Least-Privilege Account'
                      : 'Send Recovery Instructions'}
              </Button>
            </form>

            <p className="mt-5 text-center text-[11px] text-slate-400">
              PREVASYN uses synthetic demonstration data only. Decision-support outputs require
              licensed pharmacist or administrator approval.
            </p>
          </Card>
        </div>
      </div>
    </main>
  );
}
