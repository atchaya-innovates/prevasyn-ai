import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getEnv } from '@/lib/env';
import { toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const recoverSchema = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') ?? 'local';
    checkRateLimit(`recover:${ip}`, 10, 60_000);

    const body = await req.json();
    const { email } = recoverSchema.parse(body);
    const env = getEnv();

    if (env.appMode === 'supabase') {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        await supabase.auth.resetPasswordForEmail(email);
      }
    }

    // Always return non-enumerating confirmation
    return NextResponse.json({
      ok: true,
      message: `If an account exists for ${email}, password recovery instructions have been dispatched.`,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
