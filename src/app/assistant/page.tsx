import { requirePageSession } from '@/lib/auth-page';
import { AssistantClient } from '@/components/modules/AssistantClient';

export default async function AssistantPage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return <AssistantClient user={user} unreadNotifications={unreadNotifications} mode={mode} />;
}
