import { requirePageSession } from '@/lib/auth-page';
import { NotificationsClient } from '@/components/modules/NotificationsClient';

export default async function NotificationsPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <NotificationsClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
