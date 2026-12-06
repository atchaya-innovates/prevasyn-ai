import crypto from 'crypto';
import { cookies } from 'next/headers';
import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { UserProfile } from '@/types/domain';

export const SESSION_COOKIE_NAME = 'prevasyn_session';

interface SignedSessionPayload {
  userId: string;
  exp: number;
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

export function createSignedSessionToken(userId: string, ttlSeconds = 60 * 60 * 12): string {
  const env = getEnv();
  const payload: SignedSessionPayload = {
    userId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64, env.sessionSecret);
  return `${payloadB64}.${sig}`;
}

export function verifySignedSessionToken(token: string | undefined | null): SignedSessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const env = getEnv();
  const expectedSig = signPayload(payloadB64, env.sessionSecret);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (!parsed.userId || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getAuthenticatedUser(
  resolveDemoUserById: (id: string) => UserProfile | null
): Promise<UserProfile | null> {
  const env = getEnv();

  if (env.appMode === 'supabase') {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, facility_id, is_active, created_at')
      .eq('id', user.id)
      .single();

    if (!profile || !profile.is_active) return null;
    return {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role,
      facilityId: profile.facility_id,
      isActive: profile.is_active,
      createdAt: profile.created_at,
    };
  }

  let rawToken: string | undefined;
  try {
    const cookieStore = await cookies();
    rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  } catch {
    return null;
  }
  const verified = verifySignedSessionToken(rawToken);
  if (!verified) return null;
  const profile = resolveDemoUserById(verified.userId);
  if (!profile || !profile.isActive) return null;
  return profile;
}

export async function requireAuthenticatedUser(
  resolveDemoUserById: (id: string) => UserProfile | null
): Promise<UserProfile> {
  const user = await getAuthenticatedUser(resolveDemoUserById);
  if (!user) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }
  return user;
}
