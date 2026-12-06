import { NextRequest, NextResponse } from 'next/server';
import { querySupplyChainAssistant } from '@/lib/ai/assistant';
import { toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { getSupplyChainAnalysisForUser } from '@/lib/services/supply-chain-service';
import { aiQuerySchema } from '@/lib/validation/schemas';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    checkRateLimit(`ai:${user.id}`, 15, 60_000);

    const body = await req.json();
    const input = aiQuerySchema.parse(body);

    const analysis = await getSupplyChainAnalysisForUser(user, {
      facilityId: input.facilityId ?? null,
    });

    const insight = await querySupplyChainAssistant({
      question: input.question,
      analysis,
    });

    return NextResponse.json({ insight });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
