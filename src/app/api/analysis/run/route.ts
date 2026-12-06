import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { executeSupplyChainAnalysisRun } from '@/lib/services/supply-chain-service';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    checkRateLimit(`analysis:${user.id}`, 20, 60_000);
    const _reqUrl = req.nextUrl.pathname;
    void _reqUrl;

    const runSummary = await executeSupplyChainAnalysisRun(user);
    return NextResponse.json({ runSummary }, { status: 201 });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
