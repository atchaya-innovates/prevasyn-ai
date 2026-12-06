import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import {
  createRedistributionOrderRecord,
  getSupplyChainAnalysisForUser,
} from '@/lib/services/supply-chain-service';

export async function GET() {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const data = await getSupplyChainAnalysisForUser(user);
    return NextResponse.json({
      recommendations: data.redistributions,
      orders: data.redistributionOrders,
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
    checkRateLimit(`redistribution:${user.id}`, 30, 60_000);
    const body = await req.json();
    const order = await createRedistributionOrderRecord(user, body);
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
