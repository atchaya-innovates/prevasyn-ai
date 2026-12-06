import { requirePageSession } from '@/lib/auth-page';
import { UsersClient } from '@/components/modules/UsersClient';

export default async function UsersPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <UsersClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
