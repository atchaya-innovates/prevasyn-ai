import { NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';

export async function GET() {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    return NextResponse.json({ user });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
