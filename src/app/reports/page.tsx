import { requirePageSession } from '@/lib/auth-page';
import { ReportsClient } from '@/components/modules/ReportsClient';

export default async function ReportsPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <ReportsClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
