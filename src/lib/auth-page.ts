import { redirect } from 'next/navigation';
import { getEnv } from '@/lib/env';
import { getAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { getNotificationsForUser } from '@/lib/services/supply-chain-service';
import type { UserProfile } from '@/types/domain';

export async function requirePageSession(): Promise<{
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}> {
  const user = await getAuthenticatedUser(findDemoUserById);
  if (!user) {
    redirect('/login');
  }
  const notifications = await getNotificationsForUser(user);
  const unreadNotifications = notifications.filter((n) => !n.isRead).length;
  const env = getEnv();
  return {
    user,
    unreadNotifications,
    mode: env.appMode,
  };
}
