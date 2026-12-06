'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Edit3, Plus, Snowflake } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, Input, Modal, Select, useToast } from '@/components/ui/primitives';
import type { CriticalityLevel, Facility, FacilityType, ForecastPrediction, UserProfile } from '@/types/domain';

export function FacilitiesClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const { notify } = useToast();
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [predictions, setPredictions] = useState<ForecastPrediction[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Facility | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    facilityType: 'hospital' as FacilityType,
    region: 'Central Metro',
    address: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    storageCapacityUnits: '20000',
    coldChainCapable: true,
    defaultLeadTimeDays: '5',
    criticality: 'high' as CriticalityLevel,
  });

  const isAdmin = user.role === 'administrator';

  async function loadData() {
    const res = await fetch('/api/dashboard');
    if (res.ok) {
      const json = await res.json();
      setFacilities(json.facilities ?? []);
      setPredictions(json.predictions ?? []);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  function openNew() {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      facilityType: 'hospital',
      region: 'Central Metro',
      address: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      storageCapacityUnits: '20000',
      coldChainCapable: true,
      defaultLeadTimeDays: '5',
      criticality: 'high',
    });
    setModalOpen(true);
  }

  function openEdit(f: Facility) {
    setEditing(f);
    setForm({
      code: f.code,
      name: f.name,
      facilityType: f.facilityType,
      region: f.region,
      address: f.address,
      contactName: f.contactName,
      contactEmail: f.contactEmail,
      contactPhone: f.contactPhone,
      storageCapacityUnits: String(f.storageCapacityUnits),
      coldChainCapable: f.coldChainCapable,
      defaultLeadTimeDays: String(f.defaultLeadTimeDays),
      criticality: f.criticality,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      ...form,
      storageCapacityUnits: Number(form.storageCapacityUnits),
      defaultLeadTimeDays: Number(form.defaultLeadTimeDays),
    };
    const res = editing
      ? await fetch(`/api/facilities/${editing.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : await fetch('/api/facilities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
    const json = await res.json();
    if (!res.ok) {
      notify({ tone: 'error', title: 'Facility save blocked', description: json.error });
      return;
    }
    notify({ tone: 'success', title: editing ? 'Facility updated' : 'Facility created' });
    setModalOpen(false);
    await loadData();
  }

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Facility Management"
      subtitle="Healthcare network nodes, cold-chain certification, lead times, and storage capacity analytics"
      actions={
        isAdmin ? (
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" /> Add Facility
          </Button>
        ) : undefined
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        {facilities.map((fac) => {
          const facPreds = predictions.filter((p) => p.facilityId === fac.id);
          const totalUnits = facPreds.reduce((s, p) => s + p.currentUsableStock, 0);
          const criticalCount = facPreds.filter((p) => p.riskLevel === 'critical').length;
          return (
            <Card key={fac.id} className="panel-card-hover space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Building2 className="h-4 w-4 text-teal-400" />
                    <h2 className="text-base font-semibold text-white">{fac.name}</h2>
                    <Badge tone={fac.criticality}>{fac.facilityType.replace('_', ' ')}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {fac.code} • {fac.region} • {fac.address}
                  </p>
                </div>
                {isAdmin && (
                  <Button size="sm" variant="outline" onClick={() => openEdit(fac)}>
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Badge tone={fac.coldChainCapable ? 'moderate' : 'high'}>
                  <Snowflake className="h-3 w-3" />
                  {fac.coldChainCapable ? 'Cold-Chain Certified (2–8°C)' : 'Ambient Storage Only'}
                </Badge>
                <Badge tone="neutral">Lead Time: {fac.defaultLeadTimeDays}d</Badge>
                <Badge tone={criticalCount > 0 ? 'critical' : 'low'}>
                  {criticalCount} Critical Alerts
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs">
                <div>
                  <p className="text-slate-400">Active Stock / Capacity</p>
                  <p className="mt-0.5 font-mono font-semibold text-white">
                    {totalUnits.toLocaleString()} / {fac.storageCapacityUnits.toLocaleString()} units
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Pharmacy Contact</p>
                  <p className="mt-0.5 truncate text-slate-200">
                    {fac.contactName} ({fac.contactPhone})
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Facility' : 'Create Healthcare Facility'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Facility Code</label>
              <Input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="FAC-F"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Facility Type</label>
              <Select
                value={form.facilityType}
                onChange={(e) =>
                  setForm({ ...form, facilityType: e.target.value as FacilityType })
                }
              >
                <option value="hospital">Hospital</option>
                <option value="clinic">Clinic</option>
                <option value="regional_depot">Regional Depot</option>
                <option value="pharmacy">Pharmacy</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">Facility Name</label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Region</label>
              <Input
                required
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Address</label>
              <Input
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Contact Name</label>
              <Input
                required
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Contact Email</label>
              <Input
                type="email"
                required
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Phone</label>
              <Input
                required
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Storage Capacity</label>
              <Input
                type="number"
                min="100"
                required
                value={form.storageCapacityUnits}
                onChange={(e) => setForm({ ...form, storageCapacityUnits: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Lead Time (Days)</label>
              <Input
                type="number"
                min="1"
                max="90"
                required
                value={form.defaultLeadTimeDays}
                onChange={(e) => setForm({ ...form, defaultLeadTimeDays: e.target.value })}
              />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              id="fac-cold"
              type="checkbox"
              checked={form.coldChainCapable}
              onChange={(e) => setForm({ ...form, coldChainCapable: e.target.checked })}
            />
            <label htmlFor="fac-cold" className="text-xs text-slate-300">
              Certified 2–8°C Cold-Chain Storage Available
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Facility' : 'Create Facility'}</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
