import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { hasFacilityAccess } from '@/lib/security/rbac';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById, getDemoStore } from '@/lib/services/store';
import { createInventoryBatchRecord } from '@/lib/services/supply-chain-service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const store = getDemoStore();
    const facilityId = req.nextUrl.searchParams.get('facilityId');
    const medicineId = req.nextUrl.searchParams.get('medicineId');

    const batches = store.batches.filter(
      (b) =>
        hasFacilityAccess(user, b.facilityId) &&
        (!facilityId || b.facilityId === facilityId) &&
        (!medicineId || b.medicineId === medicineId)
    );

    const transactions = store.transactions.filter(
      (t) =>
        hasFacilityAccess(user, t.facilityId) &&
        (!facilityId || t.facilityId === facilityId) &&
        (!medicineId || t.medicineId === medicineId)
    );

    return NextResponse.json({ batches, transactions });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const body = await req.json();
    const batch = await createInventoryBatchRecord(user, body);
    return NextResponse.json({ batch }, { status: 201 });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
