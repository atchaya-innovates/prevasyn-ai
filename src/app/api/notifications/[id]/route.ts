import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { markNotificationRead } from '@/lib/services/supply-chain-service';

export async function PATCH(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const { id } = await context.params;
    const notification = await markNotificationRead(user, id);
    return NextResponse.json({ notification });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
