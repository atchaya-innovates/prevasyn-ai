import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById, getDemoStore } from '@/lib/services/store';
import {
  createPurchaseRequestRecord,
  getSupplyChainAnalysisForUser,
} from '@/lib/services/supply-chain-service';

export async function GET() {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const store = getDemoStore();
    const data = await getSupplyChainAnalysisForUser(user);
    return NextResponse.json({
      recommendations: data.procurements,
      purchaseRequests: data.purchaseRequests,
      suppliers: store.suppliers,
      facilities: data.facilities,
      medicines: data.medicines,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    checkRateLimit(`procurement:${user.id}`, 30, 60_000);
    const body = await req.json();
    const purchaseRequest = await createPurchaseRequestRecord(user, body);
    return NextResponse.json({ purchaseRequest }, { status: 201 });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
