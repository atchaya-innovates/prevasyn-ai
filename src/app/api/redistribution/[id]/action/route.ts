import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { transitionRedistributionOrder } from '@/lib/services/supply-chain-service';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    checkRateLimit(`redistribution-action:${user.id}`, 30, 60_000);
    const { id } = await context.params;
    const body = await req.json();
    const order = await transitionRedistributionOrder(user, id, body);
    return NextResponse.json({ order });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
