'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Card, Select, Skeleton } from '@/components/ui/primitives';
import { formatCurrency } from '@/lib/utils';
import type { ExpirySummary } from '@/lib/engine';
import type { UserProfile } from '@/types/domain';

export function ExpiryClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const [expiry, setExpiry] = useState<ExpirySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [bucketFilter, setBucketFilter] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch('/api/dashboard');
        if (res.ok) {
          const json = await res.json();
          setExpiry(json.expiry ?? null);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const filteredBatches = useMemo(() => {
    if (!expiry) return [];
    if (!bucketFilter) return expiry.batches;
    return expiry.batches.filter((b) => b.bucket === bucketFilter);
  }, [expiry, bucketFilter]);

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Expiry Intelligence (FEFO)"
      subtitle="First-Expiry-First-Out shelf-life tracking, wastage prevention, and batch eligibility guardrails"
    >
      {loading || !expiry ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs text-slate-400">Expired (Blocked)</p>
              <p className="mt-1 text-2xl font-bold text-rose-300">{expiry.expiredCount} lots</p>
              <p className="text-xs text-slate-400">{formatCurrency(expiry.expiredValue)} write-off</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-400">Expiring ≤ 30 Days</p>
              <p className="mt-1 text-2xl font-bold text-amber-300">{expiry.within30Count} lots</p>
              <p className="text-xs text-slate-400">{formatCurrency(expiry.within30Value)} at risk</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-400">Expiring 31–60 Days</p>
              <p className="mt-1 text-2xl font-bold text-cyan-300">{expiry.within60Count} lots</p>
              <p className="text-xs text-slate-400">{formatCurrency(expiry.within60Value)} at risk</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-400">Expiring 61–90 Days</p>
              <p className="mt-1 text-2xl font-bold text-teal-300">{expiry.within90Count} lots</p>
              <p className="text-xs text-slate-400">{formatCurrency(expiry.within90Value)} exposure</p>
            </Card>
          </div>

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">FEFO Batch Queue & Eligibility</h2>
                <p className="text-xs text-slate-400">
                  Expired, quarantined, and &le;14-day shelf-life batches are strictly blocked from redistribution
                </p>
              </div>
              <div className="w-56">
                <Select
                  aria-label="Filter by expiry bracket"
                  value={bucketFilter}
                  onChange={(e) => setBucketFilter(e.target.value)}
                >
                  <option value="">All Expiry Brackets</option>
                  <option value="expired">Expired</option>
                  <option value="within_30">Within 30 Days</option>
                  <option value="within_60">31–60 Days</option>
                  <option value="within_90">61–90 Days</option>
                  <option value="safe">Safe (&gt; 90 Days)</option>
                </Select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 uppercase tracking-wider text-slate-400">
                    <th className="pb-2.5 pr-4">FEFO</th>
                    <th className="pb-2.5 pr-4">Batch & Medicine</th>
                    <th className="pb-2.5 pr-4">Facility</th>
                    <th className="pb-2.5 pr-4">Days Left</th>
                    <th className="pb-2.5 pr-4">Qty / Projected Waste</th>
                    <th className="pb-2.5 pr-4">At-Risk Value</th>
                    <th className="pb-2.5">Safety & FEFO Recommendation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredBatches.map((b) => (
                    <tr key={b.batchId} className="hover:bg-navy-800/40">
                      <td className="py-3 pr-4 font-mono font-semibold text-teal-300">
                        {b.fefoRank < 999 ? `#${b.fefoRank}` : 'LOCK'}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-white">{b.medicineName}</p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {b.batchNumber} • exp {b.expiryDate}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-300">{b.facilityName}</td>
                      <td className="py-3 pr-4">
                        <Badge
                          tone={
                            b.bucket === 'expired'
                              ? 'critical'
                              : b.bucket === 'within_30'
                                ? 'high'
                                : b.bucket === 'within_60'
                                  ? 'moderate'
                                  : 'low'
                          }
                        >
                          {b.daysUntilExpiry <= 0 ? 'Expired' : `${b.daysUntilExpiry}d`}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 font-mono text-slate-200">
                        {b.quantityOnHand} ({b.projectedUnconsumedWasteUnits} waste risk)
                      </td>
                      <td className="py-3 pr-4 font-mono text-slate-200">
                        {formatCurrency(b.atRiskValue)}
                      </td>
                      <td className="py-3 text-slate-300">
                        <p>{b.recommendation}</p>
                        {b.ineligibilityReason && (
                          <p className="mt-0.5 text-[11px] text-rose-300">
                            {b.ineligibilityReason}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
