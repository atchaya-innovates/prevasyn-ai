import { requirePageSession } from '@/lib/auth-page';
import { InventoryClient } from '@/components/modules/InventoryClient';

export default async function InventoryPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <InventoryClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
