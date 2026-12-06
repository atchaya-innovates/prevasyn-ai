'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, PackageCheck, ShoppingBag, Truck, XCircle } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, EmptyState, Skeleton, useToast } from '@/components/ui/primitives';
import { formatCurrency } from '@/lib/utils';
import type {
  Facility,
  Medicine,
  ProcurementRecommendation,
  PurchaseRequest,
  UserProfile,
} from '@/types/domain';

export function ProcurementClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const { notify } = useToast();
  const [recommendations, setRecommendations] = useState<ProcurementRecommendation[]>([]);
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canCreate =
    user.role === 'administrator' ||
    user.role === 'procurement_officer' ||
    user.role === 'inventory_manager';
  const canApprove = user.role === 'administrator' || user.role === 'procurement_officer';

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch('/api/procurement');
      if (res.ok) {
        const json = await res.json();
        setRecommendations(json.recommendations ?? []);
        setRequests(json.purchaseRequests ?? []);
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

  async function handleCreateRequest(rec: ProcurementRecommendation) {
    setBusyId(rec.recommendationKey);
    try {
      const res = await fetch('/api/procurement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facilityId: rec.facilityId,
          medicineId: rec.medicineId,
          supplierId: rec.supplierId,
          requestedQuantity: rec.recommendedOrderQty,
          priority: rec.priority,
          recommendedOrderDate: rec.recommendedOrderDate,
          expectedDeliveryDate: rec.expectedDeliveryDate,
          reasoning: rec.reasoning,
          idempotencyKey: `pr:${rec.recommendationKey}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify({ tone: 'error', title: 'Request creation failed', description: json.error });
        return;
      }
      notify({
        tone: 'success',
        title: `Purchase request ${json.purchaseRequest.requestNumber} submitted`,
      });
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleTransition(
    id: string,
    action: 'approve' | 'reject' | 'mark_ordered' | 'receive'
  ) {
    setBusyId(`${id}:${action}`);
    try {
      const res = await fetch(`/api/procurement/${id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify({ tone: 'error', title: 'Procurement action blocked', description: json.error });
        return;
      }
      notify({
        tone: 'success',
        title: `${json.purchaseRequest.requestNumber} is now ${json.purchaseRequest.status}`,
      });
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Procurement Planner"
      subtitle="Net replenishment planning after inbound redistribution offsets, with officer approval gates"
    >
      {loading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="space-y-8">
          <section aria-label="Purchase requests">
            <h2 className="mb-3 text-base font-semibold text-white">
              Purchase Requests & Supplier Orders ({requests.length})
            </h2>
            {requests.length === 0 ? (
              <EmptyState
                title="No active purchase requests"
                description="Create a purchase request from the recommendations below."
              />
            ) : (
              <div className="space-y-3">
                {requests.map((pr) => (
                  <Card key={pr.id}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">
                            {pr.requestNumber}
                          </span>
                          <Badge
                            tone={
                              pr.status === 'received'
                                ? 'low'
                                : pr.status === 'rejected'
                                  ? 'critical'
                                  : pr.status === 'ordered' || pr.status === 'approved'
                                    ? 'moderate'
                                    : 'high'
                            }
                          >
                            {pr.status.replace('_', ' ')}
                          </Badge>
                          <Badge tone={pr.priority}>{pr.priority}</Badge>
                        </div>
                        <p className="text-sm font-semibold text-teal-300">
                          {medMap.get(pr.medicineId) ?? pr.medicineId} — {pr.requestedQuantity} units (
                          {formatCurrency(pr.estimatedCost)})
                        </p>
                        <p className="text-xs text-slate-300">
                          {facMap.get(pr.facilityId) ?? pr.facilityId} • Expected delivery{' '}
                          <span className="font-mono">{pr.expectedDeliveryDate}</span>
                        </p>
                        <p className="text-xs text-slate-400">{pr.reasoning}</p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {pr.status === 'pending_approval' && (
                          <>
                            <Button
                              size="sm"
                              disabled={!canApprove || busyId !== null}
                              onClick={() => handleTransition(pr.id, 'approve')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={!canApprove || busyId !== null}
                              onClick={() => handleTransition(pr.id, 'reject')}
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </Button>
                          </>
                        )}
                        {pr.status === 'approved' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={!canApprove || busyId !== null}
                            onClick={() => handleTransition(pr.id, 'mark_ordered')}
                          >
                            <Truck className="h-3.5 w-3.5" /> Issue PO
                          </Button>
                        )}
                        {(pr.status === 'ordered' || pr.status === 'approved') && (
                          <Button
                            size="sm"
                            disabled={!canCreate || busyId !== null}
                            onClick={() => handleTransition(pr.id, 'receive')}
                          >
                            <PackageCheck className="h-3.5 w-3.5" /> Record Stock Receipt
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section aria-label="Procurement recommendations">
            <h2 className="mb-3 text-base font-semibold text-white">
              Recommended Replenishment Orders ({recommendations.length})
            </h2>
            <div className="space-y-3">
              {recommendations.map((rec) => (
                <Card key={rec.recommendationKey} className="panel-card-hover">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={rec.priority}>{rec.priority.toUpperCase()}</Badge>
                        <h3 className="text-sm font-semibold text-white">{rec.medicineName}</h3>
                        <span className="text-xs text-teal-300">{rec.facilityName}</span>
                      </div>
                      <p className="text-xs text-slate-200">
                        Order <span className="font-mono font-bold">{rec.recommendedOrderQty}</span>{' '}
                        units via {rec.supplierName} • Est. Cost{' '}
                        <span className="font-mono">{formatCurrency(rec.estimatedCost)}</span> •
                        ETA <span className="font-mono">{rec.expectedDeliveryDate}</span>
                      </p>
                      <p className="text-xs leading-relaxed text-slate-300">{rec.reasoning}</p>
                    </div>
                    <Button
                      size="sm"
                      disabled={!canCreate || busyId === rec.recommendationKey}
                      onClick={() => handleCreateRequest(rec)}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" /> Create Purchase Request
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
