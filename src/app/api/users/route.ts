import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { listUsersForAdmin, updateUserRoleForAdmin } from '@/lib/services/supply-chain-service';

export async function GET() {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const users = await listUsersForAdmin(user);
    return NextResponse.json({ users });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const body = await req.json();
    const updated = await updateUserRoleForAdmin(user, body);
    return NextResponse.json({ user: updated });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
