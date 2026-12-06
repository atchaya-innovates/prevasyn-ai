'use client';

import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Card, Select, useToast } from '@/components/ui/primitives';
import type { Facility, UserProfile, UserRole } from '@/types/domain';

export function UsersClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const { notify } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [forbidden, setForbidden] = useState(false);

  async function load() {
    const [uRes, fRes] = await Promise.all([fetch('/api/users'), fetch('/api/facilities')]);
    if (uRes.status === 403) {
      setForbidden(true);
      return;
    }
    if (uRes.ok) {
      const j = await uRes.json();
      setUsers(j.users ?? []);
    }
    if (fRes.ok) {
      const fj = await fRes.json();
      setFacilities(fj.facilities ?? []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function updateRole(target: UserProfile, role: UserRole, facilityId: string | null) {
    const res = await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: target.id,
        role,
        facilityId,
        isActive: target.isActive,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify({ tone: 'error', title: 'Role update blocked', description: json.error });
      return;
    }
    notify({ tone: 'success', title: `Updated ${target.fullName}` });
    await load();
  }

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="User Management & RBAC"
      subtitle="Administrator-only role assignment and facility-level access scoping"
    >
      {forbidden ? (
        <Card className="border-rose-500/40">
          <div className="flex items-center gap-3 text-rose-200">
            <ShieldAlert className="h-5 w-5" />
            <p className="text-sm font-medium">
              403 Forbidden: Only Administrators may access User & Role Management.
            </p>
          </div>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 uppercase text-slate-400">
                <th className="pb-2.5 pr-4">User</th>
                <th className="pb-2.5 pr-4">Role</th>
                <th className="pb-2.5 pr-4">Facility Scope</th>
                <th className="pb-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-white">{u.fullName}</p>
                    <p className="text-slate-400">{u.email}</p>
                  </td>
                  <td className="py-3 pr-4">
                    <Select
                      aria-label={`Role for ${u.email}`}
                      value={u.role}
                      onChange={(e) => updateRole(u, e.target.value as UserRole, u.facilityId)}
                    >
                      <option value="administrator">Administrator</option>
                      <option value="inventory_manager">Inventory Manager</option>
                      <option value="procurement_officer">Procurement Officer</option>
                      <option value="viewer">Viewer</option>
                    </Select>
                  </td>
                  <td className="py-3 pr-4">
                    <Select
                      aria-label={`Facility scope for ${u.email}`}
                      value={u.facilityId ?? ''}
                      onChange={(e) => updateRole(u, u.role, e.target.value || null)}
                    >
                      <option value="">Global / All Facilities</option>
                      {facilities.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="py-3">
                    <Badge tone={u.isActive ? 'low' : 'critical'}>
                      {u.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </AppShell>
  );
}
