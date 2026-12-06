'use client';

import React, { useEffect, useState } from 'react';
import { Download, Printer, Shield } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, Select } from '@/components/ui/primitives';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import type {
  AuditLogEntry,
  Facility,
  ForecastPrediction,
  InventoryTransaction,
  Medicine,
  ProcurementRecommendation,
  RedistributionRecommendation,
  UserProfile,
} from '@/types/domain';
import type { ExpirySummary } from '@/lib/engine';

type ReportTab = 'stockout' | 'expiry' | 'redistribution' | 'procurement' | 'transactions' | 'audit';

export function ReportsClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const [tab, setTab] = useState<ReportTab>('stockout');
  const [facilityId, setFacilityId] = useState('');
  const [medicineId, setMedicineId] = useState('');
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [predictions, setPredictions] = useState<ForecastPrediction[]>([]);
  const [expiry, setExpiry] = useState<ExpirySummary | null>(null);
  const [redistributions, setRedistributions] = useState<RedistributionRecommendation[]>([]);
  const [procurements, setProcurements] = useState<ProcurementRecommendation[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    async function load() {
      const qs = new URLSearchParams();
      if (facilityId) qs.set('facilityId', facilityId);
      if (medicineId) qs.set('medicineId', medicineId);
      const [dashRes, auditRes] = await Promise.all([
        fetch(`/api/dashboard?${qs.toString()}`),
        user.role !== 'viewer' ? fetch('/api/audit-logs') : Promise.resolve(null),
      ]);
      if (dashRes.ok) {
        const j = await dashRes.json();
        setFacilities(j.facilities ?? []);
        setMedicines(j.medicines ?? []);
        setPredictions(j.predictions ?? []);
        setExpiry(j.expiry ?? null);
        setRedistributions(j.redistributions ?? []);
        setProcurements(j.procurements ?? []);
        setTransactions(j.transactions ?? []);
      }
      if (auditRes && auditRes.ok) {
        const aj = await auditRes.json();
        setAuditLogs(aj.auditLogs ?? []);
      }
    }
    void load();
  }, [facilityId, medicineId, user.role]);

  const exportUrl = `/api/reports/export?type=${tab === 'audit' ? 'transactions' : tab}&facilityId=${facilityId}&medicineId=${medicineId}`;

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Reports, Analytics & Audit Logs"
      subtitle="Exportable operational reports, print-ready summaries, and immutable compliance audit trails"
      actions={
        <div className="no-print flex gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Report
          </Button>
          <a
            href={exportUrl}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal-500 px-4 text-sm font-semibold text-navy-950 hover:bg-teal-400"
          >
            <Download className="h-4 w-4" /> Export CSV
          </a>
        </div>
      }
    >
      <Card className="no-print mb-6 space-y-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'stockout', label: 'Stockout Risk' },
              { id: 'expiry', label: 'Expiry Exposure' },
              { id: 'redistribution', label: 'Redistribution' },
              { id: 'procurement', label: 'Procurement' },
              { id: 'transactions', label: 'Transactions' },
              ...(user.role !== 'viewer' ? [{ id: 'audit', label: 'Immutable Audit Logs' }] : []),
            ] as Array<{ id: ReportTab; label: string }>
          ).map((t) => (
            <Button
              key={t.id}
              size="sm"
              variant={tab === t.id ? 'primary' : 'outline'}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </Button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            aria-label="Filter report by facility"
            value={facilityId}
            onChange={(e) => setFacilityId(e.target.value)}
          >
            <option value="">All Authorized Facilities</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter report by medicine"
            value={medicineId}
            onChange={(e) => setMedicineId(e.target.value)}
          >
            <option value="">All Medicines</option>
            {medicines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <Card className="overflow-x-auto">
        {tab === 'stockout' && (
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 uppercase text-slate-400">
                <th className="pb-2.5 pr-4">Facility</th>
                <th className="pb-2.5 pr-4">Medicine</th>
                <th className="pb-2.5 pr-4">Usable</th>
                <th className="pb-2.5 pr-4">Daily Demand</th>
                <th className="pb-2.5 pr-4">Cover</th>
                <th className="pb-2.5">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {predictions.map((p) => (
                <tr key={`${p.facilityId}-${p.medicineId}`}>
                  <td className="py-2.5 pr-4">{p.facilityName}</td>
                  <td className="py-2.5 pr-4 font-medium text-white">{p.medicineName}</td>
                  <td className="py-2.5 pr-4 font-mono">{p.currentUsableStock}</td>
                  <td className="py-2.5 pr-4 font-mono">{p.weightedDailyDemand}</td>
                  <td className="py-2.5 pr-4 font-mono">{p.daysOfCover}d</td>
                  <td className="py-2.5">
                    <Badge tone={p.riskLevel}>{p.riskLevel}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'expiry' && expiry && (
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 uppercase text-slate-400">
                <th className="pb-2.5 pr-4">Batch</th>
                <th className="pb-2.5 pr-4">Medicine</th>
                <th className="pb-2.5 pr-4">Facility</th>
                <th className="pb-2.5 pr-4">Expiry</th>
                <th className="pb-2.5 pr-4">Qty</th>
                <th className="pb-2.5">At Risk Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {expiry.batches.map((b) => (
                <tr key={b.batchId}>
                  <td className="py-2.5 pr-4 font-mono">{b.batchNumber}</td>
                  <td className="py-2.5 pr-4 text-white">{b.medicineName}</td>
                  <td className="py-2.5 pr-4">{b.facilityName}</td>
                  <td className="py-2.5 pr-4 font-mono">{b.expiryDate}</td>
                  <td className="py-2.5 pr-4 font-mono">{b.quantityOnHand}</td>
                  <td className="py-2.5 font-mono">{formatCurrency(b.atRiskValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'redistribution' && (
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 uppercase text-slate-400">
                <th className="pb-2.5 pr-4">Medicine</th>
                <th className="pb-2.5 pr-4">From</th>
                <th className="pb-2.5 pr-4">To</th>
                <th className="pb-2.5 pr-4">Qty</th>
                <th className="pb-2.5">Value Saved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {redistributions.map((r) => (
                <tr key={r.recommendationKey}>
                  <td className="py-2.5 pr-4 text-white">{r.medicineName}</td>
                  <td className="py-2.5 pr-4">{r.sourceFacilityName}</td>
                  <td className="py-2.5 pr-4">{r.destinationFacilityName}</td>
                  <td className="py-2.5 pr-4 font-mono">{r.recommendedTransferQty}</td>
                  <td className="py-2.5 font-mono">{formatCurrency(r.estimatedSavingsValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'procurement' && (
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 uppercase text-slate-400">
                <th className="pb-2.5 pr-4">Facility</th>
                <th className="pb-2.5 pr-4">Medicine</th>
                <th className="pb-2.5 pr-4">Qty</th>
                <th className="pb-2.5 pr-4">Est. Cost</th>
                <th className="pb-2.5">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {procurements.map((p) => (
                <tr key={p.recommendationKey}>
                  <td className="py-2.5 pr-4">{p.facilityName}</td>
                  <td className="py-2.5 pr-4 text-white">{p.medicineName}</td>
                  <td className="py-2.5 pr-4 font-mono">{p.recommendedOrderQty}</td>
                  <td className="py-2.5 pr-4 font-mono">{formatCurrency(p.estimatedCost)}</td>
                  <td className="py-2.5">
                    <Badge tone={p.priority}>{p.priority}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'transactions' && (
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 uppercase text-slate-400">
                <th className="pb-2.5 pr-4">Timestamp</th>
                <th className="pb-2.5 pr-4">Type</th>
                <th className="pb-2.5 pr-4">Delta</th>
                <th className="pb-2.5 pr-4">Balance After</th>
                <th className="pb-2.5">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-4 font-mono">{formatDateTime(t.createdAt)}</td>
                  <td className="py-2.5 pr-4">{t.transactionType}</td>
                  <td className="py-2.5 pr-4 font-mono">{t.quantityDelta}</td>
                  <td className="py-2.5 pr-4 font-mono">{t.balanceAfter}</td>
                  <td className="py-2.5 text-slate-200">{t.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'audit' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-teal-300">
              <Shield className="h-4 w-4" />
              <span>Audit logs are append-only and protected against UPDATE/DELETE mutations.</span>
            </div>
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 uppercase text-slate-400">
                  <th className="pb-2.5 pr-4">Timestamp</th>
                  <th className="pb-2.5 pr-4">Actor</th>
                  <th className="pb-2.5 pr-4">Role</th>
                  <th className="pb-2.5 pr-4">Action</th>
                  <th className="pb-2.5">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4 font-mono">{formatDateTime(log.createdAt)}</td>
                    <td className="py-2.5 pr-4">{log.userEmail}</td>
                    <td className="py-2.5 pr-4">
                      <Badge tone="neutral">{log.userRole}</Badge>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-teal-300">{log.action}</td>
                    <td className="py-2.5 font-mono text-slate-300">
                      {log.entityType} ({log.entityId.slice(0, 8)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
