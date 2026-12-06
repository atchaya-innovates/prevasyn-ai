import { NextResponse } from 'next/server';
import { getEnv } from '@/lib/env';

export async function GET() {
  const env = getEnv();
  return NextResponse.json({
    status: 'ok',
    service: 'prevasyn-ai',
    version: '1.0.0',
    mode: env.appMode,
    supabaseConfigured: env.supabaseConfigured,
    geminiConfigured: env.geminiConfigured,
    timestamp: new Date().toISOString(),
  });
}
