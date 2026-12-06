import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { updateMedicineRecord } from '@/lib/services/supply-chain-service';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const { id } = await context.params;
    const body = await req.json();
    const medicine = await updateMedicineRecord(user, id, body);
    return NextResponse.json({ medicine });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
