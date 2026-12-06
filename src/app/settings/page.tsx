import { requirePageSession } from '@/lib/auth-page';
import { getEnv } from '@/lib/env';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Card } from '@/components/ui/primitives';

export default async function SettingsPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  const env = getEnv();

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="Platform Settings & Safety Guardrails"
      subtitle="Runtime environment configuration, security posture, and healthcare supply-chain safety policies"
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-white">Runtime Environment Status</h2>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">Active Data Mode</span>
              <Badge tone={env.appMode === 'supabase' ? 'low' : 'moderate'}>
                {env.appMode === 'supabase' ? 'Supabase PostgreSQL' : 'Synthetic Demo Mode'}
              </Badge>
            </div>
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">Supabase Credentials</span>
              <Badge tone={env.supabaseConfigured ? 'low' : 'neutral'}>
                {env.supabaseConfigured ? 'Configured' : 'Not Configured'}
              </Badge>
            </div>
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">Gemini Server-Side AI</span>
              <Badge tone={env.geminiConfigured ? 'low' : 'moderate'}>
                {env.geminiConfigured ? `Enabled (${env.geminiModel})` : 'Deterministic Fallback'}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Current Session Role</span>
              <Badge tone="info">{user.role}</Badge>
            </div>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-white">Enforced Healthcare Safety Rules</h2>
          <ul className="space-y-2 text-xs text-slate-300">
            <li>• Expired and quarantined lots are strictly blocked from clinical use and redistribution.</li>
            <li>• Redistribution transfers never breach source facility minimum safety reserves.</li>
            <li>• Cold-chain medicines (2–8°C) are blocked from facilities lacking certified cold storage.</li>
            <li>• Human authorization is mandatory before transfer dispatch or supplier purchase orders.</li>
            <li>• Audit logs and inventory transaction ledgers are immutable and append-only.</li>
          </ul>
        </Card>
      </div>
    </AppShell>
  );
}
