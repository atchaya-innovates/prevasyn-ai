import { NextResponse } from 'next/server';
import { getEnv } from '@/lib/env';
import { SESSION_COOKIE_NAME } from '@/lib/security/session';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST() {
  const env = getEnv();
  if (env.appMode === 'supabase') {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
