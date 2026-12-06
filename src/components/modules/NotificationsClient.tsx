'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Check } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import type { AppNotification, UserProfile } from '@/types/domain';

export function NotificationsClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const [items, setItems] = useState<AppNotification[]>([]);

  async function load() {
    const res = await fetch('/api/notifications');
    if (res.ok) {
      const json = await res.json();
      setItems(json.notifications ?? []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function markRead(id: string) {
    await fetch(`/api/notifications/${id}`, { method: 'PATCH' });
    await load();
  }

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Notifications & Alert History"
      subtitle="Role-scoped clinical stockout, expiry, redistribution, and procurement alerts"
    >
      {items.length === 0 ? (
        <EmptyState title="No notifications" description="All supply-chain alerts are clear." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card key={n.id} className={n.isRead ? 'opacity-75' : 'border-teal-500/35'}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Bell className="h-4 w-4 text-teal-400" />
                    <Badge
                      tone={
                        n.severity === 'critical'
                          ? 'critical'
                          : n.severity === 'high'
                            ? 'high'
                            : n.severity === 'success'
                              ? 'low'
                              : 'info'
                      }
                    >
                      {n.severity}
                    </Badge>
                    <h2 className="text-sm font-semibold text-white">{n.title}</h2>
                    {!n.isRead && <Badge tone="moderate">Unread</Badge>}
                  </div>
                  <p className="text-xs text-slate-300">{n.message}</p>
                  <p className="text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                </div>

                <div className="flex items-center gap-2">
                  {n.actionUrl && (
                    <Link
                      href={n.actionUrl}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-teal-300 hover:bg-navy-800"
                    >
                      Open Module →
                    </Link>
                  )}
                  {!n.isRead && (
                    <Button size="sm" variant="outline" onClick={() => markRead(n.id)}>
                      <Check className="h-3.5 w-3.5" /> Mark Read
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
