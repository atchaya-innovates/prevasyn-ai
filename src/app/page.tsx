import { requirePageSession } from '@/lib/auth-page';
import { CommandCenterClient } from '@/components/dashboard/CommandCenterClient';

export default async function HomePage() {
  const { user, unreadNotifications, mode } = await requirePageSession();
  return (
    <CommandCenterClient
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
    />
  );
}
