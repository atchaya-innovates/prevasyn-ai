import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { getSupplyChainAnalysisForUser } from '@/lib/services/supply-chain-service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const facilityId = req.nextUrl.searchParams.get('facilityId') || null;
    const medicineId = req.nextUrl.searchParams.get('medicineId') || null;

    const data = await getSupplyChainAnalysisForUser(user, { facilityId, medicineId });
    return NextResponse.json({
      user,
      ...data,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
