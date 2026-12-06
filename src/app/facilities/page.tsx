import { requirePageSession } from '@/lib/auth-page';
import { FacilitiesClient } from '@/components/modules/FacilitiesClient';

export default async function FacilitiesPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <FacilitiesClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
