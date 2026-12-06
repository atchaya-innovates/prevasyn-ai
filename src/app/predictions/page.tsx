import { requirePageSession } from '@/lib/auth-page';
import { PredictionsClient } from '@/components/modules/PredictionsClient';

export default async function PredictionsPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <PredictionsClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
