import { NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { getNotificationsForUser } from '@/lib/services/supply-chain-service';

export async function GET() {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const notifications = await getNotificationsForUser(user);
    return NextResponse.json({ notifications });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
