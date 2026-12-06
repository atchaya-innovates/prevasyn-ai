'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Send, ShieldCheck, Truck, XCircle } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, EmptyState, Skeleton, useToast } from '@/components/ui/primitives';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import type {
  Facility,
  Medicine,
  RedistributionOrder,
  RedistributionRecommendation,
  UserProfile,
} from '@/types/domain';

export function RedistributionClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const { notify } = useToast();
  const [recommendations, setRecommendations] = useState<RedistributionRecommendation[]>([]);
  const [orders, setOrders] = useState<RedistributionOrder[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const canPropose = user.role === 'administrator' || user.role === 'inventory_manager';

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch('/api/redistribution');
      if (res.ok) {
        const json = await res.json();
        setRecommendations(json.recommendations ?? []);
        setOrders(json.orders ?? []);
        setFacilities(json.facilities ?? []);
        setMedicines(json.medicines ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const facMap = useMemo(() => new Map(facilities.map((f) => [f.id, f.name])), [facilities]);
  const medMap = useMemo(() => new Map(medicines.map((m) => [m.id, m.name])), [medicines]);

  async function handlePropose(rec: RedistributionRecommendation) {
    setBusyKey(rec.recommendationKey);
    try {
      const res = await fetch('/api/redistribution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceFacilityId: rec.sourceFacilityId,
          destinationFacilityId: rec.destinationFacilityId,
          medicineId: rec.medicineId,
          sourceBatchId: rec.sourceBatchId,
          quantity: rec.recommendedTransferQty,
          estimatedTransitHours: rec.estimatedTransitHours,
          reasoning: rec.explanation,
          idempotencyKey: `ro:${rec.recommendationKey}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify({ tone: 'error', title: 'Transfer proposal blocked', description: json.error });
        return;
      }
      notify({
        tone: 'success',
        title: `Transfer ${json.order.orderNumber} queued for human approval`,
      });
      await loadData();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleOrderAction(
    orderId: string,
    action: 'approve' | 'reject' | 'dispatch' | 'receive'
  ) {
    setBusyKey(`${orderId}:${action}`);
    try {
      const res = await fetch(`/api/redistribution/${orderId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify({ tone: 'error', title: 'Workflow action blocked', description: json.error });
        return;
      }
      notify({
        tone: 'success',
        title: `Order ${json.order.orderNumber} transitioned to ${json.order.status}`,
      });
      await loadData();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Smart Redistribution Optimizer"
      subtitle="Constraint-verified surplus-to-deficit transfers with mandatory human approval & atomic reconciliation"
    >
      {loading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="space-y-8">
          {/* Active Redistribution Workflow Queue */}
          <section aria-label="Redistribution workflow queue">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Transfer Orders & Human Approval Queue ({orders.length})
              </h2>
              <Badge tone="info">Human Approval Required</Badge>
            </div>
            {orders.length === 0 ? (
              <EmptyState
                title="No active transfer orders"
                description="Propose a transfer from the optimizer recommendations below."
              />
            ) : (
              <div className="space-y-3">
                {orders.map((order) => (
                  <Card key={order.id}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">
                            {order.orderNumber}
                          </span>
                          <Badge
                            tone={
                              order.status === 'received'
                                ? 'low'
                                : order.status === 'rejected'
                                  ? 'critical'
                                  : order.status === 'approved' || order.status === 'dispatched'
                                    ? 'moderate'
                                    : 'high'
                            }
                          >
                            {order.status.replace('_', ' ')}
                          </Badge>
                          <Badge tone="info">Score {order.priorityScore}</Badge>
                        </div>
                        <p className="text-sm font-semibold text-teal-300">
                          {medMap.get(order.medicineId) ?? order.medicineId} — {order.quantity} units
                        </p>
                        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                          <span>{facMap.get(order.sourceFacilityId)}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-teal-400" />
                          <span>{facMap.get(order.destinationFacilityId)}</span>
                          <span className="text-slate-400">
                            • Transit ~{order.estimatedTransitHours}h • Created{' '}
                            {formatDateTime(order.createdAt)}
                          </span>
                        </p>
                        <p className="pt-1 text-xs leading-relaxed text-slate-300">
                          {order.reasoning}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {order.status === 'pending_approval' && (
                          <>
                            <Button
                              size="sm"
                              disabled={!canPropose || busyKey !== null}
                              onClick={() => handleOrderAction(order.id, 'approve')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={!canPropose || busyKey !== null}
                              onClick={() => handleOrderAction(order.id, 'reject')}
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </Button>
                          </>
                        )}
                        {order.status === 'approved' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={!canPropose || busyKey !== null}
                            onClick={() => handleOrderAction(order.id, 'dispatch')}
                          >
                            <Truck className="h-3.5 w-3.5" /> Dispatch Stock
                          </Button>
                        )}
                        {order.status === 'dispatched' && (
                          <Button
                            size="sm"
                            disabled={!canPropose || busyKey !== null}
                            onClick={() => handleOrderAction(order.id, 'receive')}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" /> Confirm Receipt & Reconcile
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Optimizer Recommendations */}
          <section aria-label="Optimizer recommendations">
            <div className="mb-3">
              <h2 className="text-base font-semibold text-white">
                Deterministic Optimizer Recommendations ({recommendations.length})
              </h2>
              <p className="text-xs text-slate-400">
                Every pair enforces source minimum reserves, FEFO shelf-life safety, and cold-chain
                facility compatibility.
              </p>
            </div>

            {recommendations.length === 0 ? (
              <EmptyState
                title="No pending redistribution recommendations"
                description="All eligible surplus-to-deficit matches are already queued or no deficits have transferable surplus."
              />
            ) : (
              <div className="space-y-3">
                {recommendations.map((rec) => (
                  <Card key={rec.recommendationKey} className="panel-card-hover">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="info">Priority {rec.priorityScore}/100</Badge>
                          <h3 className="text-sm font-semibold text-white">{rec.medicineName}</h3>
                          <span className="font-mono text-xs text-slate-400">
                            Lot {rec.sourceBatchNumber} (exp {rec.daysUntilExpiry}d)
                          </span>
                          {rec.coldChainRequired && (
                            <Badge tone="moderate">Cold-Chain Verified</Badge>
                          )}
                        </div>
                        <p className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
                          <span className="font-medium text-teal-300">{rec.sourceFacilityName}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                          <span className="font-medium text-amber-300">
                            {rec.destinationFacilityName}
                          </span>
                          <span className="font-mono text-slate-300">
                            • Transfer {rec.recommendedTransferQty} units • Value{' '}
                            {formatCurrency(rec.estimatedSavingsValue)}
                          </span>
                        </p>
                        <p className="text-xs leading-relaxed text-slate-300">{rec.explanation}</p>
                      </div>

                      <Button
                        size="sm"
                        disabled={!canPropose || busyKey === rec.recommendationKey}
                        onClick={() => handlePropose(rec)}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {busyKey === rec.recommendationKey
                          ? 'Submitting...'
                          : 'Propose Transfer Order'}
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
