import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { createOrUpdateFacility } from '@/lib/services/supply-chain-service';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const { id } = await context.params;
    const body = await req.json();
    const facility = await createOrUpdateFacility(user, body, id);
    return NextResponse.json({ facility });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
