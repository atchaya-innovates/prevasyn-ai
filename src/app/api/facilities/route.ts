import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById, getDemoStore } from '@/lib/services/store';
import { createOrUpdateFacility } from '@/lib/services/supply-chain-service';

export async function GET() {
  try {
    await requireAuthenticatedUser(findDemoUserById);
    const store = getDemoStore();
    return NextResponse.json({ facilities: store.facilities });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const body = await req.json();
    const facility = await createOrUpdateFacility(user, body);
    return NextResponse.json({ facility }, { status: 201 });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
