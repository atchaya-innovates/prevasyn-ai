import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getEnv } from '@/lib/env';
import { AppError, toSafeErrorResponse } from '@/lib/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { createSignedSessionToken, SESSION_COOKIE_NAME } from '@/lib/security/session';
import { getDemoStore } from '@/lib/services/store';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { signupSchema } from '@/lib/validation/schemas';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') ?? 'local';
    checkRateLimit(`signup:${ip}`, 10, 60_000);

    const body = await req.json();
    const input = signupSchema.parse(body);
    const env = getEnv();

    if (env.appMode === 'supabase') {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new AppError('Supabase client unavailable.', 500, 'CONFIG_ERROR');
      const { error } = await supabase.auth.signUp({
        email: input.email,
        password: input.password,
        options: { data: { full_name: input.fullName } },
      });
      if (error) throw new AppError(error.message, 400, 'SIGNUP_FAILED');
      return NextResponse.json({ ok: true, mode: 'supabase' }, { status: 201 });
    }

    const store = getDemoStore();
    const exists = store.users.find(
      (u) => u.profile.email.toLowerCase() === input.email.toLowerCase()
    );
    if (exists) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    // Least-privilege: self-signup always provisions 'viewer' role
    const newUser = {
      profile: {
        id: crypto.randomUUID(),
        email: input.email,
        fullName: input.fullName,
        role: 'viewer' as const,
        facilityId: null,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      password: input.password,
      description: 'Self-registered read-only user.',
    };
    store.users.push(newUser);

    const token = createSignedSessionToken(newUser.profile.id);
    const isHttps =
      req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
    const res = NextResponse.json({ ok: true, mode: 'demo', user: newUser.profile }, { status: 201 });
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
