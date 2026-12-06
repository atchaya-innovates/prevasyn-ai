'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Clock,
  DollarSign,
  Package,
  Play,
  ShieldAlert,
  ShoppingCart,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, Select, Skeleton, useToast } from '@/components/ui/primitives';
import { formatCurrency, formatDateTime, formatNumber } from '@/lib/utils';
import type {
  Facility,
  ForecastPrediction,
  ForecastRunSummary,
  InventoryTransaction,
  Medicine,
  RiskLevel,
  UserProfile,
} from '@/types/domain';
import type { ExpirySummary } from '@/lib/engine';

interface DashboardPayload {
  referenceDate: string;
  predictions: ForecastPrediction[];
  expiry: ExpirySummary;
  kpis: {
    totalMedicinesTracked: number;
    totalFacilities: number;
    medicinesAtRisk: number;
    criticalShortageAlerts: number;
    medicinesExpiringSoon: number;
    estimatedExpiryExposure: number;
    redistributionOpportunities: number;
    pendingTransferApprovals: number;
    procurementRecommendationsCount: number;
  };
  facilities: Facility[];
  medicines: Medicine[];
  transactions: InventoryTransaction[];
  latestRun: ForecastRunSummary | null;
}

export function CommandCenterClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const { notify } = useToast();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [consumptionSeries, setConsumptionSeries] = useState<Array<{ date: string; consumed: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [runningAnalysis, setRunningAnalysis] = useState(false);

  const [facilityFilter, setFacilityFilter] = useState<string>('');
  const [medicineFilter, setMedicineFilter] = useState<string>('');
  const [riskFilter, setRiskFilter] = useState<string>('');
  const [horizonDays, setHorizonDays] = useState<number>(30);

  async function loadDashboard(facId: string, medId: string) {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (facId) qs.set('facilityId', facId);
      if (medId) qs.set('medicineId', medId);
      const [dashRes, consRes] = await Promise.all([
        fetch(`/api/dashboard?${qs.toString()}`),
        fetch(`/api/consumption?${qs.toString()}`),
      ]);
      if (dashRes.ok) {
        const json = await dashRes.json();
        setData(json);
      }
      if (consRes.ok) {
        const consJson = await consRes.json();
        setConsumptionSeries(consJson.series ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard(facilityFilter, medicineFilter);
  }, [facilityFilter, medicineFilter]);

  async function handleRunAnalysis() {
    setRunningAnalysis(true);
    try {
      const res = await fetch('/api/analysis/run', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        notify({ tone: 'error', title: 'Analysis blocked', description: json.error });
        return;
      }
      notify({
        tone: 'success',
        title: 'Supply chain analysis completed',
        description: `Analyzed ${json.runSummary.recordsAnalyzed} records with ${json.runSummary.criticalCount} critical findings.`,
      });
      await loadDashboard(facilityFilter, medicineFilter);
    } finally {
      setRunningAnalysis(false);
    }
  }

  const filteredPredictions = useMemo(() => {
    if (!data) return [];
    if (!riskFilter) return data.predictions;
    return data.predictions.filter((p) => p.riskLevel === (riskFilter as RiskLevel));
  }, [data, riskFilter]);

  const forecastChartData = useMemo(() => {
    if (!data) return [];
    const avgDailyProjected = filteredPredictions.reduce((s, p) => s + p.weightedDailyDemand, 0);
    const totalUsable = filteredPredictions.reduce((s, p) => s + p.currentUsableStock, 0);

    const hist = consumptionSeries.slice(-14).map((pt) => ({
      label: pt.date.slice(5),
      historical: pt.consumed,
      projected: null as number | null,
      usableStock: null as number | null,
    }));

    const proj: Array<{
      label: string;
      historical: number | null;
      projected: number | null;
      usableStock: number | null;
    }> = [];
    let runningStock = totalUsable;
    const stepDays = Math.max(1, Math.floor(horizonDays / 10));
    for (let d = stepDays; d <= horizonDays; d += stepDays) {
      runningStock = Math.max(0, Math.round(runningStock - avgDailyProjected * stepDays));
      proj.push({
        label: `+${d}d`,
        historical: null,
        projected: Math.round(avgDailyProjected),
        usableStock: runningStock,
      });
    }

    return [...hist, ...proj];
  }, [data, filteredPredictions, consumptionSeries, horizonDays]);

  const expiryChartData = useMemo(() => {
    if (!data) return [];
    return [
      { bucket: 'Expired', value: data.expiry.expiredValue, count: data.expiry.expiredCount },
      { bucket: '≤ 30 Days', value: data.expiry.within30Value, count: data.expiry.within30Count },
      { bucket: '31–60 Days', value: data.expiry.within60Value, count: data.expiry.within60Count },
      { bucket: '61–90 Days', value: data.expiry.within90Value, count: data.expiry.within90Count },
    ];
  }, [data]);

  const facilityComparisonData = useMemo(() => {
    if (!data) return [];
    return data.facilities.map((fac) => {
      const facPreds = data.predictions.filter((p) => p.facilityId === fac.id);
      const usable = facPreds.reduce((s, p) => s + p.currentUsableStock, 0);
      const atRisk = facPreds.filter((p) => p.riskLevel === 'critical' || p.riskLevel === 'high').length;
      return {
        name: fac.code,
        usableStock: usable,
        atRiskItems: atRisk,
      };
    });
  }, [data]);

  const kpiCards = data
    ? [
        {
          label: 'Total Medicines Tracked',
          value: formatNumber(data.kpis.totalMedicinesTracked),
          href: '/inventory',
          icon: Package,
          tone: 'text-cyan-300',
        },
        {
          label: 'Total Facilities',
          value: formatNumber(data.kpis.totalFacilities),
          href: '/facilities',
          icon: Building2,
          tone: 'text-teal-300',
        },
        {
          label: 'Medicines at Risk',
          value: formatNumber(data.kpis.medicinesAtRisk),
          href: '/predictions',
          icon: Activity,
          tone: 'text-amber-300',
        },
        {
          label: 'Critical Shortage Alerts',
          value: formatNumber(data.kpis.criticalShortageAlerts),
          href: '/predictions?risk=critical',
          icon: ShieldAlert,
          tone: 'text-rose-300',
        },
        {
          label: 'Medicines Expiring Soon',
          value: formatNumber(data.kpis.medicinesExpiringSoon),
          href: '/expiry',
          icon: Clock,
          tone: 'text-amber-300',
        },
        {
          label: 'Estimated Expiry Exposure',
          value: formatCurrency(data.kpis.estimatedExpiryExposure),
          href: '/expiry',
          icon: DollarSign,
          tone: 'text-rose-300',
        },
        {
          label: 'Redistribution Opportunities',
          value: formatNumber(data.kpis.redistributionOpportunities),
          href: '/redistribution',
          icon: ArrowLeftRight,
          tone: 'text-teal-300',
        },
        {
          label: 'Pending Transfer Approvals',
          value: formatNumber(data.kpis.pendingTransferApprovals),
          href: '/redistribution',
          icon: AlertTriangle,
          tone: 'text-amber-300',
        },
        {
          label: 'Procurement Recommendations',
          value: formatNumber(data.kpis.procurementRecommendationsCount),
          href: '/procurement',
          icon: ShoppingCart,
          tone: 'text-cyan-300',
        },
      ]
    : [];

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Command Center"
      subtitle="Real-time predictive healthcare supply chain visibility & intervention console"
      actions={
        <Button
          onClick={handleRunAnalysis}
          disabled={runningAnalysis || user.role === 'viewer'}
          title={
            user.role === 'viewer'
              ? 'Viewers cannot execute persisted analysis runs'
              : 'Execute deterministic forecasting, expiry, redistribution, and procurement engines'
          }
        >
          <Play className="h-4 w-4" />
          {runningAnalysis ? 'Running Analysis...' : 'Run Supply Chain Analysis'}
        </Button>
      }
    >
      {/* Filters Bar */}
      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-facility" className="mb-1 block text-xs font-medium text-slate-300">
              Facility
            </label>
            <Select
              id="filter-facility"
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value)}
            >
              <option value="">All Authorized Facilities</option>
              {data?.facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="filter-medicine" className="mb-1 block text-xs font-medium text-slate-300">
              Medicine
            </label>
            <Select
              id="filter-medicine"
              value={medicineFilter}
              onChange={(e) => setMedicineFilter(e.target.value)}
            >
              <option value="">All Tracked Medicines</option>
              {data?.medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="filter-risk" className="mb-1 block text-xs font-medium text-slate-300">
              Risk Level
            </label>
            <Select
              id="filter-risk"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
            >
              <option value="">All Risk Levels</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="moderate">Moderate</option>
              <option value="low">Low</option>
            </Select>
          </div>
          <div>
            <label htmlFor="filter-horizon" className="mb-1 block text-xs font-medium text-slate-300">
              Forecast Horizon
            </label>
            <Select
              id="filter-horizon"
              value={String(horizonDays)}
              onChange={(e) => setHorizonDays(Number(e.target.value))}
            >
              <option value="14">14-Day Horizon</option>
              <option value="30">30-Day Horizon</option>
              <option value="60">60-Day Horizon</option>
            </Select>
          </div>
        </div>
      </Card>

      {loading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* 9 KPI Cards */}
          <section aria-label="Key performance indicators">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {kpiCards.map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <Link
                    key={kpi.label}
                    href={kpi.href}
                    className="panel-surface panel-card-hover flex items-center justify-between rounded-2xl p-5"
                  >
                    <div>
                      <p className="text-xs font-medium text-slate-400">{kpi.label}</p>
                      <p className="mt-1.5 text-2xl font-bold tracking-tight text-white">
                        {kpi.value}
                      </p>
                    </div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-950/90 border border-slate-800">
                      <Icon className={`h-5 w-5 ${kpi.tone}`} />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Latest Analysis Run Panel */}
          {data.latestRun && (
            <Card className="border-teal-500/35">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-white">
                      Latest Deterministic Analysis Execution
                    </h2>
                    <Badge tone="info">Executed</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Timestamp: <span className="font-mono">{formatDateTime(data.latestRun.runTimestamp)}</span> • Dataset:{' '}
                    {data.latestRun.datasetLabel} • Records Analyzed:{' '}
                    <span className="font-semibold text-teal-300">{data.latestRun.recordsAnalyzed}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="critical">{data.latestRun.criticalCount} Critical</Badge>
                  <Badge tone="high">{data.latestRun.highCount} High</Badge>
                  <Badge tone="moderate">{data.latestRun.redistributionOpportunities} Transfers</Badge>
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {data.latestRun.findingsSummary.map((finding, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800 bg-navy-950/70 p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <Badge tone={finding.severity === 'critical' ? 'critical' : 'high'}>
                        {finding.severity}
                      </Badge>
                      <p className="text-xs font-semibold text-white">{finding.title}</p>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{finding.detail}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Charts Grid */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Historical Consumption vs. Projected Usable Stock
                  </h2>
                  <p className="text-xs text-slate-400">
                    Daily historical dispensing paired with deterministic depletion curve
                  </p>
                </div>
                <Badge tone="info">{horizonDays}-Day Window</Badge>
              </div>
              <div className="h-72 w-full" role="img" aria-label="Stockout forecast area chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={forecastChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0a1628',
                        borderColor: 'rgba(148,163,184,0.2)',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="historical"
                      name="Historical Daily Consumption"
                      stroke="#22d3ee"
                      fill="rgba(34,211,238,0.2)"
                    />
                    <Area
                      type="monotone"
                      dataKey="usableStock"
                      name="Projected Usable Stock"
                      stroke="#14b8a6"
                      fill="rgba(20,184,166,0.18)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-5">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-white">
                  Expiry Exposure (Expired / 30 / 60 / 90 Days)
                </h2>
                <p className="text-xs text-slate-400">
                  Inventory capital at risk across shelf-life brackets
                </p>
              </div>
              <div className="h-72 w-full" role="img" aria-label="Expiry exposure bar chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={expiryChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0a1628',
                        borderColor: 'rgba(148,163,184,0.2)',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                      }}
                    />
                    <Bar dataKey="value" name="At-Risk Value ($)" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Facility Comparison & Recent Activity */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-6">
              <h2 className="text-sm font-semibold text-white">Facility Usable Stock & Risk Comparison</h2>
              <p className="mb-4 text-xs text-slate-400">
                Usable units held vs. high/critical stockout alerts per facility
              </p>
              <div className="h-64 w-full" role="img" aria-label="Facility comparison bar chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={facilityComparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0a1628',
                        borderColor: 'rgba(148,163,184,0.2)',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                      }}
                    />
                    <Bar dataKey="usableStock" name="Usable Units" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Recent Inventory Transactions</h2>
                <Link href="/reports" className="text-xs font-medium text-teal-400 hover:text-teal-300">
                  Full Ledger →
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.transactions.slice(0, 5).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-navy-950/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">{tx.reason}</p>
                      <p className="text-[11px] text-slate-400">
                        {tx.transactionType.replace('_', ' ')} • {formatDateTime(tx.createdAt)}
                      </p>
                    </div>
                    <Badge tone={tx.quantityDelta > 0 ? 'low' : 'high'}>
                      {tx.quantityDelta > 0 ? `+${tx.quantityDelta}` : tx.quantityDelta}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}
