import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { transitionPurchaseRequest } from '@/lib/services/supply-chain-service';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    checkRateLimit(`procurement-action:${user.id}`, 30, 60_000);
    const { id } = await context.params;
    const body = await req.json();
    const purchaseRequest = await transitionPurchaseRequest(user, id, body);
    return NextResponse.json({ purchaseRequest });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
