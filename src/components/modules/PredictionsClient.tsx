'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Card, Input, Select, Skeleton } from '@/components/ui/primitives';
import type { ForecastPrediction, RiskLevel, UserProfile } from '@/types/domain';

export function PredictionsClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const [predictions, setPredictions] = useState<ForecastPrediction[]>([]);
  const [loading, setLoading] = useState(true);
  const [riskFilter, setRiskFilter] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch('/api/dashboard');
        if (res.ok) {
          const json = await res.json();
          setPredictions(json.predictions ?? []);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const filtered = useMemo(() => {
    return predictions.filter((p) => {
      if (riskFilter && p.riskLevel !== (riskFilter as RiskLevel)) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !p.medicineName.toLowerCase().includes(q) &&
          !p.facilityName.toLowerCase().includes(q) &&
          !p.medicineSku.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [predictions, riskFilter, search]);

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Stockout Predictions"
      subtitle="Deterministic weighted-moving-average demand, lead-time safety stock, and days-of-cover analysis"
    >
      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="pred-search" className="mb-1 block text-xs font-medium text-slate-300">
              Search Facility or Medicine
            </label>
            <Input
              id="pred-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. Facility A, Medicine X, Insulin..."
            />
          </div>
          <div>
            <label htmlFor="pred-risk" className="mb-1 block text-xs font-medium text-slate-300">
              Filter by Risk Level
            </label>
            <Select
              id="pred-risk"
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
        </div>
      </Card>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((p) => (
            <Card key={`${p.facilityId}-${p.medicineId}`} className="panel-card-hover">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={p.riskLevel}>{p.riskLevel.toUpperCase()}</Badge>
                    <h2 className="text-base font-semibold text-white">{p.medicineName}</h2>
                    <span className="font-mono text-xs text-slate-400">{p.medicineSku}</span>
                    {p.leadTimeRisk && <Badge tone="critical">Lead-Time Breach Risk</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-teal-300">{p.facilityName}</p>
                </div>

                <div className="flex flex-wrap gap-4 text-right text-xs">
                  <div>
                    <p className="text-slate-400">Usable / Incoming</p>
                    <p className="font-mono font-semibold text-white">
                      {p.currentUsableStock} / +{p.incomingStock}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Weighted Demand</p>
                    <p className="font-mono font-semibold text-white">
                      {p.weightedDailyDemand}/day
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Days of Cover</p>
                    <p className="font-mono font-semibold text-cyan-300">{p.daysOfCover}d</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Safety / Reorder Pt</p>
                    <p className="font-mono font-semibold text-slate-200">
                      {p.safetyStock} / {p.reorderPoint}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Stockout Date</p>
                    <p className="font-mono font-semibold text-amber-300">
                      {p.predictedStockoutDate ?? 'None projected'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-3 rounded-xl border border-slate-800/80 bg-navy-950/60 p-3.5 text-xs md:grid-cols-2">
                <div>
                  <p className="font-semibold text-slate-200">Transparent Calculation Basis</p>
                  <p className="mt-1 leading-relaxed text-slate-300">{p.explanation}</p>
                </div>
                <div>
                  <p className="font-semibold text-teal-300">Recommended Action</p>
                  <p className="mt-1 leading-relaxed text-slate-200">{p.recommendedAction}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
