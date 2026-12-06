import { NextRequest, NextResponse } from 'next/server';
import { getEnv } from '@/lib/env';
import { AppError, toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { createSignedSessionToken, SESSION_COOKIE_NAME } from '@/lib/security/session';
import { getDemoStore } from '@/lib/services/store';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { loginSchema } from '@/lib/validation/schemas';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') ?? 'local';
    checkRateLimit(`login:${ip}`, 20, 60_000);

    const body = await req.json();
    const input = loginSchema.parse(body);
    const env = getEnv();

    if (env.appMode === 'supabase') {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new AppError('Supabase client unavailable.', 500, 'CONFIG_ERROR');
      const { data, error } = await supabase.auth.signInWithPassword({
        email: input.email,
        password: input.password,
      });
      if (error || !data.user) {
        throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
      }
      return NextResponse.json({ ok: true, mode: 'supabase' });
    }

    const store = getDemoStore();
    const matched = store.users.find(
      (u) => u.profile.email.toLowerCase() === input.email.toLowerCase() && u.password === input.password
    );
    if (!matched) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }
    if (!matched.profile.isActive) {
      throw new AppError('User account is deactivated.', 403, 'ACCOUNT_INACTIVE');
    }

    const token = createSignedSessionToken(matched.profile.id);
    const res = NextResponse.json({
      ok: true,
      mode: 'demo',
      user: matched.profile,
    });
    const isHttps =
      req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
