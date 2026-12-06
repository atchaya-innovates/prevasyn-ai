import { requirePageSession } from '@/lib/auth-page';
import { ProcurementClient } from '@/components/modules/ProcurementClient';

export default async function ProcurementPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <ProcurementClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
