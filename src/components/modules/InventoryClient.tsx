'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Edit3, Plus, Search, SlidersHorizontal, Snowflake } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  useToast,
} from '@/components/ui/primitives';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import type {
  CriticalityLevel,
  Facility,
  InventoryBatch,
  InventoryTransaction,
  Medicine,
  StorageRequirement,
  Supplier,
  UserProfile,
} from '@/types/domain';

export function InventoryClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const { notify } = useToast();
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('');
  const [criticalityFilter, setCriticalityFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'stock' | 'cost'>('name');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Modals
  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [adjustModalBatch, setAdjustModalBatch] = useState<InventoryBatch | null>(null);

  // Form states
  const [medForm, setMedForm] = useState({
    sku: '',
    name: '',
    genericName: '',
    category: 'Essential Antibiotics',
    dosageForm: 'Vial',
    strength: '1 g',
    unitOfMeasure: 'units',
    unitCost: '10',
    criticality: 'high' as CriticalityLevel,
    storageRequirement: 'ambient' as StorageRequirement,
    coldChainRequired: false,
    defaultMinStock: '25',
    defaultSafetyStock: '15',
    supplierId: '',
  });

  const [batchForm, setBatchForm] = useState({
    facilityId: '',
    medicineId: '',
    batchNumber: '',
    quantityOnHand: '50',
    quantityReserved: '0',
    unitCost: '12.50',
    receivedAt: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 180 * 86_400_000).toISOString().slice(0, 10),
    storageZone: 'Main Pharmacy Vault',
  });

  const [adjustForm, setAdjustForm] = useState({
    quantityDelta: '-5',
    transactionType: 'consumption' as
      | 'receipt'
      | 'consumption'
      | 'adjustment'
      | 'quarantine'
      | 'expiry_writeoff',
    reason: 'Daily ward dispensing',
  });

  const canEditInventory = user.role === 'administrator' || user.role === 'inventory_manager';

  async function loadAll() {
    setLoading(true);
    try {
      const [medRes, facRes, batchRes] = await Promise.all([
        fetch('/api/medicines?includeArchived=true'),
        fetch('/api/facilities'),
        fetch('/api/inventory/batches'),
      ]);
      const medJson = await medRes.json();
      const facJson = await facRes.json();
      const batchJson = await batchRes.json();

      setMedicines(medJson.medicines ?? []);
      setSuppliers(medJson.suppliers ?? []);
      setFacilities(facJson.facilities ?? []);
      setBatches(batchJson.batches ?? []);
      setTransactions(batchJson.transactions ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const facilityMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medicineMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  const enrichedMedicines = useMemo(() => {
    return medicines
      .filter((m) => {
        if (!showArchived && m.isArchived) return false;
        if (criticalityFilter && m.criticality !== criticalityFilter) return false;
        if (search) {
          const q = search.toLowerCase();
          if (
            !m.name.toLowerCase().includes(q) &&
            !m.genericName.toLowerCase().includes(q) &&
            !m.sku.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .map((m) => {
        const medBatches = batches.filter(
          (b) =>
            b.medicineId === m.id &&
            (!facilityFilter || b.facilityId === facilityFilter)
        );
        const usableStock = medBatches
          .filter((b) => b.status === 'active')
          .reduce((s, b) => s + Math.max(0, b.quantityOnHand - b.quantityReserved), 0);
        return { medicine: m, batches: medBatches, usableStock };
      })
      .sort((a, b) => {
        if (sortBy === 'stock') return a.usableStock - b.usableStock;
        if (sortBy === 'cost') return b.medicine.unitCost - a.medicine.unitCost;
        return a.medicine.name.localeCompare(b.medicine.name);
      });
  }, [medicines, batches, showArchived, criticalityFilter, search, facilityFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(enrichedMedicines.length / pageSize));
  const pagedMedicines = enrichedMedicines.slice((page - 1) * pageSize, page * pageSize);

  function openNewMedicineModal() {
    setEditingMed(null);
    setMedForm({
      sku: '',
      name: '',
      genericName: '',
      category: 'Essential Antibiotics',
      dosageForm: 'Vial',
      strength: '1 g',
      unitOfMeasure: 'units',
      unitCost: '10',
      criticality: 'high',
      storageRequirement: 'ambient',
      coldChainRequired: false,
      defaultMinStock: '25',
      defaultSafetyStock: '15',
      supplierId: suppliers[0]?.id ?? '',
    });
    setMedModalOpen(true);
  }

  function openEditMedicineModal(med: Medicine) {
    setEditingMed(med);
    setMedForm({
      sku: med.sku,
      name: med.name,
      genericName: med.genericName,
      category: med.category,
      dosageForm: med.dosageForm,
      strength: med.strength,
      unitOfMeasure: med.unitOfMeasure,
      unitCost: String(med.unitCost),
      criticality: med.criticality,
      storageRequirement: med.storageRequirement,
      coldChainRequired: med.coldChainRequired,
      defaultMinStock: String(med.defaultMinStock),
      defaultSafetyStock: String(med.defaultSafetyStock),
      supplierId: med.supplierId ?? '',
    });
    setMedModalOpen(true);
  }

  async function handleSaveMedicine(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      ...medForm,
      unitCost: Number(medForm.unitCost),
      defaultMinStock: Number(medForm.defaultMinStock),
      defaultSafetyStock: Number(medForm.defaultSafetyStock),
      supplierId: medForm.supplierId || null,
    };

    const res = editingMed
      ? await fetch(`/api/medicines/${editingMed.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : await fetch('/api/medicines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

    const json = await res.json();
    if (!res.ok) {
      notify({ tone: 'error', title: 'Medicine save failed', description: json.error });
      return;
    }

    notify({
      tone: 'success',
      title: editingMed ? 'Medicine updated' : 'Medicine added to catalog',
    });
    setMedModalOpen(false);
    await loadAll();
  }

  async function handleArchiveMedicine(med: Medicine) {
    const res = await fetch(`/api/medicines/${med.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isArchived: !med.isArchived }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify({ tone: 'error', title: 'Action blocked', description: json.error });
      return;
    }
    notify({
      tone: 'info',
      title: med.isArchived ? 'Medicine restored' : 'Medicine archived',
    });
    await loadAll();
  }

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/inventory/batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...batchForm,
        quantityOnHand: Number(batchForm.quantityOnHand),
        quantityReserved: Number(batchForm.quantityReserved),
        unitCost: Number(batchForm.unitCost),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify({ tone: 'error', title: 'Batch creation blocked', description: json.error });
      return;
    }
    notify({ tone: 'success', title: `Batch ${json.batch.batchNumber} received` });
    setBatchModalOpen(false);
    await loadAll();
  }

  async function handleAdjustBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustModalBatch) return;
    const res = await fetch('/api/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        batchId: adjustModalBatch.id,
        quantityDelta: Number(adjustForm.quantityDelta),
        transactionType: adjustForm.transactionType,
        reason: adjustForm.reason,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify({ tone: 'error', title: 'Adjustment blocked', description: json.error });
      return;
    }
    notify({ tone: 'success', title: 'Inventory batch updated atomically' });
    setAdjustModalBatch(null);
    await loadAll();
  }

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Medicine Inventory"
      subtitle="Formulary catalog, lot-level batch tracking, cold-chain rules, and atomic stock ledger"
      actions={
        canEditInventory ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setBatchForm((prev) => ({
                  ...prev,
                  facilityId: user.facilityId ?? facilities[0]?.id ?? '',
                  medicineId: medicines.find((m) => !m.isArchived)?.id ?? '',
                }));
                setBatchModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add Batch
            </Button>
            <Button onClick={openNewMedicineModal}>
              <Plus className="h-4 w-4" /> Add Medicine
            </Button>
          </div>
        ) : undefined
      }
    >
      {/* Filters */}
      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label htmlFor="inv-search" className="mb-1 block text-xs font-medium text-slate-300">
              Search Medicine / SKU
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                id="inv-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, generic, or SKU..."
                className="pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inv-facility" className="mb-1 block text-xs font-medium text-slate-300">
              Facility
            </label>
            <Select
              id="inv-facility"
              value={facilityFilter}
              onChange={(e) => {
                setFacilityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Authorized Facilities</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="inv-crit" className="mb-1 block text-xs font-medium text-slate-300">
              Criticality
            </label>
            <Select
              id="inv-crit"
              value={criticalityFilter}
              onChange={(e) => {
                setCriticalityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Criticalities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="moderate">Moderate</option>
              <option value="low">Low</option>
            </Select>
          </div>

          <div>
            <label htmlFor="inv-sort" className="mb-1 block text-xs font-medium text-slate-300">
              Sort By
            </label>
            <Select
              id="inv-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'name' | 'stock' | 'cost')}
            >
              <option value="name">Name (A–Z)</option>
              <option value="stock">Lowest Usable Stock</option>
              <option value="cost">Highest Unit Cost</option>
            </Select>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <input
            id="show-archived"
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-4 w-4 rounded border-slate-700 bg-navy-950 text-teal-500"
          />
          <label htmlFor="show-archived" className="text-xs text-slate-300">
            Include archived medicines
          </label>
        </div>
      </Card>

      {/* Catalog Table */}
      {!loading && pagedMedicines.length === 0 ? (
        <EmptyState
          title="No medicines match your filters"
          description="Try clearing search keywords or switching facilities."
        />
      ) : (
        <Card className="mb-6 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="pb-3 pr-4">Medicine & SKU</th>
                <th className="pb-3 pr-4">Criticality</th>
                <th className="pb-3 pr-4">Storage</th>
                <th className="pb-3 pr-4">Unit Cost</th>
                <th className="pb-3 pr-4">Usable Stock</th>
                <th className="pb-3 pr-4">Min / Safety</th>
                <th className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pagedMedicines.map(({ medicine, batches: medBatches, usableStock }) => (
                <tr key={medicine.id} className="hover:bg-navy-800/40">
                  <td className="py-3.5 pr-4">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-white">{medicine.name}</p>
                      {medicine.isArchived && <Badge tone="neutral">Archived</Badge>}
                    </div>
                    <p className="text-xs text-slate-400">
                      <span className="font-mono">{medicine.sku}</span> • {medicine.genericName} •{' '}
                      {medBatches.length} lot(s)
                    </p>
                  </td>
                  <td className="py-3.5 pr-4">
                    <Badge tone={medicine.criticality}>{medicine.criticality}</Badge>
                  </td>
                  <td className="py-3.5 pr-4">
                    {medicine.coldChainRequired ? (
                      <Badge tone="moderate">
                        <Snowflake className="h-3 w-3" /> 2–8°C Cold-Chain
                      </Badge>
                    ) : (
                      <span className="text-xs text-slate-300">{medicine.storageRequirement}</span>
                    )}
                  </td>
                  <td className="py-3.5 pr-4 font-mono text-xs text-slate-200">
                    {formatCurrency(medicine.unitCost)}
                  </td>
                  <td className="py-3.5 pr-4">
                    <span
                      className={`font-semibold ${
                        usableStock < medicine.defaultMinStock ? 'text-rose-300' : 'text-teal-300'
                      }`}
                    >
                      {usableStock} {medicine.unitOfMeasure}
                    </span>
                  </td>
                  <td className="py-3.5 pr-4 font-mono text-xs text-slate-300">
                    {medicine.defaultMinStock} / {medicine.defaultSafetyStock}
                  </td>
                  <td className="py-3.5 text-right">
                    {canEditInventory ? (
                      <div className="inline-flex gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditMedicineModal(medicine)}
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleArchiveMedicine(medicine)}
                        >
                          <Archive className="h-3.5 w-3.5" />
                          {medicine.isArchived ? 'Restore' : 'Archive'}
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">Read-only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
            <span>
              Page {page} of {totalPages} ({enrichedMedicines.length} medicines)
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Active Lot / Batch Table */}
      <Card className="mb-6 overflow-x-auto">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Lot-Level Inventory Batches</h2>
            <p className="text-xs text-slate-400">
              Atomic batch balances, reserved quantities, expiry dates, and quarantine locks
            </p>
          </div>
        </div>
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 uppercase tracking-wider text-slate-400">
              <th className="pb-2.5 pr-4">Batch #</th>
              <th className="pb-2.5 pr-4">Facility</th>
              <th className="pb-2.5 pr-4">Medicine</th>
              <th className="pb-2.5 pr-4">On Hand (Reserved)</th>
              <th className="pb-2.5 pr-4">Expiry Date</th>
              <th className="pb-2.5 pr-4">Status</th>
              <th className="pb-2.5 text-right">Adjust</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {batches
              .filter((b) => !facilityFilter || b.facilityId === facilityFilter)
              .slice(0, 20)
              .map((batch) => {
                const fac = facilityMap.get(batch.facilityId);
                const med = medicineMap.get(batch.medicineId);
                return (
                  <tr key={batch.id} className="hover:bg-navy-800/40">
                    <td className="py-2.5 pr-4 font-mono font-semibold text-white">
                      {batch.batchNumber}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300">{fac?.name ?? batch.facilityId}</td>
                    <td className="py-2.5 pr-4 text-slate-200">{med?.name ?? batch.medicineId}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-100">
                      {batch.quantityOnHand}{' '}
                      <span className="text-slate-400">({batch.quantityReserved} res)</span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-300">{batch.expiryDate}</td>
                    <td className="py-2.5 pr-4">
                      <Badge
                        tone={
                          batch.status === 'active'
                            ? 'low'
                            : batch.status === 'quarantined'
                              ? 'high'
                              : 'critical'
                        }
                      >
                        {batch.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      {canEditInventory ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setAdjustModalBatch(batch);
                            setAdjustForm({
                              quantityDelta: '-5',
                              transactionType: 'consumption',
                              reason: 'Dispensed to clinical ward',
                            });
                          }}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust
                        </Button>
                      ) : (
                        <span className="text-slate-500">Locked</span>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </Card>

      {/* Transaction History */}
      <Card>
        <h2 className="mb-3 text-base font-semibold text-white">
          Immutable Inventory Transaction History
        </h2>
        <div className="space-y-2">
          {transactions.slice(0, 8).map((tx) => (
            <div
              key={tx.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-navy-950/60 px-3.5 py-2.5 text-xs"
            >
              <div>
                <p className="font-medium text-white">{tx.reason}</p>
                <p className="text-[11px] text-slate-400">
                  {tx.transactionType} • Balance After: {tx.balanceAfter} •{' '}
                  {formatDateTime(tx.createdAt)}
                </p>
              </div>
              <Badge tone={tx.quantityDelta > 0 ? 'low' : 'high'}>
                {tx.quantityDelta > 0 ? `+${tx.quantityDelta}` : tx.quantityDelta}
              </Badge>
            </div>
          ))}
        </div>
      </Card>

      {/* Medicine Create/Edit Modal */}
      <Modal
        open={medModalOpen}
        onClose={() => setMedModalOpen(false)}
        title={editingMed ? 'Edit Medicine' : 'Add New Medicine'}
        description="Configure clinical criticality, cold-chain storage rules, and safety thresholds."
      >
        <form onSubmit={handleSaveMedicine} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">SKU</label>
              <Input
                required
                value={medForm.sku}
                onChange={(e) => setMedForm({ ...medForm, sku: e.target.value })}
                placeholder="MED-NEW-001"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Category</label>
              <Input
                required
                value={medForm.category}
                onChange={(e) => setMedForm({ ...medForm, category: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">Medicine Name</label>
            <Input
              required
              value={medForm.name}
              onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
              placeholder="Meropenem 1g IV"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Generic Name</label>
              <Input
                required
                value={medForm.genericName}
                onChange={(e) => setMedForm({ ...medForm, genericName: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Dosage Form</label>
              <Input
                required
                value={medForm.dosageForm}
                onChange={(e) => setMedForm({ ...medForm, dosageForm: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Strength</label>
              <Input
                required
                value={medForm.strength}
                onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Unit Cost ($)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={medForm.unitCost}
                onChange={(e) => setMedForm({ ...medForm, unitCost: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Min Stock</label>
              <Input
                type="number"
                min="0"
                required
                value={medForm.defaultMinStock}
                onChange={(e) => setMedForm({ ...medForm, defaultMinStock: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Safety Stock</label>
              <Input
                type="number"
                min="0"
                required
                value={medForm.defaultSafetyStock}
                onChange={(e) => setMedForm({ ...medForm, defaultSafetyStock: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Criticality</label>
              <Select
                value={medForm.criticality}
                onChange={(e) =>
                  setMedForm({ ...medForm, criticality: e.target.value as CriticalityLevel })
                }
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Storage Requirement</label>
              <Select
                value={medForm.storageRequirement}
                onChange={(e) =>
                  setMedForm({
                    ...medForm,
                    storageRequirement: e.target.value as StorageRequirement,
                  })
                }
              >
                <option value="ambient">Ambient</option>
                <option value="refrigerated_2_8c">Refrigerated (2–8°C)</option>
                <option value="frozen_minus_20c">Frozen (-20°C)</option>
                <option value="controlled_humidity">Controlled Humidity</option>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="ghost" onClick={() => setMedModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingMed ? 'Save Changes' : 'Create Medicine'}</Button>
          </div>
        </form>
      </Modal>

      {/* Add Batch Modal */}
      <Modal
        open={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        title="Receive Inventory Batch"
        description="Cold-chain compatibility and expiry date constraints are strictly validated."
      >
        <form onSubmit={handleCreateBatch} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-300">Facility</label>
            <Select
              required
              value={batchForm.facilityId}
              onChange={(e) => setBatchForm({ ...batchForm, facilityId: e.target.value })}
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.coldChainCapable ? '(Cold-Chain)' : '(Ambient Only)'}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">Medicine</label>
            <Select
              required
              value={batchForm.medicineId}
              onChange={(e) => setBatchForm({ ...batchForm, medicineId: e.target.value })}
            >
              {medicines
                .filter((m) => !m.isArchived)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.coldChainRequired ? '[Cold-Chain Required]' : ''}
                  </option>
                ))}
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Batch Number</label>
              <Input
                required
                value={batchForm.batchNumber}
                onChange={(e) => setBatchForm({ ...batchForm, batchNumber: e.target.value })}
                placeholder="LOT-2026-99"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Quantity</label>
              <Input
                type="number"
                min="1"
                required
                value={batchForm.quantityOnHand}
                onChange={(e) => setBatchForm({ ...batchForm, quantityOnHand: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Received Date</label>
              <Input
                type="date"
                required
                value={batchForm.receivedAt}
                onChange={(e) => setBatchForm({ ...batchForm, receivedAt: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Expiry Date</label>
              <Input
                type="date"
                required
                value={batchForm.expiryDate}
                onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="ghost" onClick={() => setBatchModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Record Batch Receipt</Button>
          </div>
        </form>
      </Modal>

      {/* Adjust Batch Modal */}
      <Modal
        open={Boolean(adjustModalBatch)}
        onClose={() => setAdjustModalBatch(null)}
        title={`Adjust Batch ${adjustModalBatch?.batchNumber ?? ''}`}
        description="Atomic inventory update. Negative stock and breaching reserved stock are blocked."
      >
        <form onSubmit={handleAdjustBatch} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Transaction Type</label>
              <Select
                value={adjustForm.transactionType}
                onChange={(e) =>
                  setAdjustForm({
                    ...adjustForm,
                    transactionType: e.target.value as typeof adjustForm.transactionType,
                  })
                }
              >
                <option value="consumption">Consumption (-)</option>
                <option value="receipt">Receipt (+)</option>
                <option value="adjustment">Cycle Count Adjustment</option>
                <option value="quarantine">Quarantine Batch</option>
                <option value="expiry_writeoff">Expiry Write-off</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Quantity Delta</label>
              <Input
                type="number"
                required
                value={adjustForm.quantityDelta}
                onChange={(e) => setAdjustForm({ ...adjustForm, quantityDelta: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">Audit Reason</label>
            <Input
              required
              minLength={3}
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="ghost" onClick={() => setAdjustModalBatch(null)}>
              Cancel
            </Button>
            <Button type="submit">Commit Atomic Adjustment</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
