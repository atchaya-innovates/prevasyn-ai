import { requirePageSession } from '@/lib/auth-page';
import { ExpiryClient } from '@/components/modules/ExpiryClient';

export default async function ExpiryPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <ExpiryClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
