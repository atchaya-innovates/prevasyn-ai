import { requirePageSession } from '@/lib/auth-page';
import { RedistributionClient } from '@/components/modules/RedistributionClient';

export default async function RedistributionPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <RedistributionClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
