import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { adjustInventoryBatchRecord } from '@/lib/services/supply-chain-service';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const body = await req.json();
    const batch = await adjustInventoryBatchRecord(user, body);
    return NextResponse.json({ batch });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
