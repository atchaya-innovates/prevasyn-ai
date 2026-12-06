import { z } from 'zod';

const envSchema = z.object({
  NEXT_PUBLIC_APP_MODE: z.enum(['demo', 'supabase']).optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  PREVASYN_SESSION_SECRET: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  PREVASYN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().optional(),
  PREVASYN_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().optional(),
});

export interface AppEnvironment {
  appMode: 'demo' | 'supabase';
  supabaseConfigured: boolean;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  supabaseServiceRoleKey: string | null;
  sessionSecret: string;
  geminiConfigured: boolean;
  geminiApiKey: string | null;
  geminiModel: string;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
}

let cachedEnv: AppEnvironment | null = null;

export function getEnv(): AppEnvironment {
  if (cachedEnv && process.env.NODE_ENV !== 'test') {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  const raw = parsed.success ? parsed.data : {};

  const supabaseUrl = raw.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const supabaseAnonKey = raw.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;
  const supabaseServiceRoleKey = raw.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
  const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

  const requestedMode = raw.NEXT_PUBLIC_APP_MODE;
  const appMode: 'demo' | 'supabase' =
    requestedMode === 'supabase' && supabaseConfigured ? 'supabase' : 'demo';

  const geminiApiKey = raw.GEMINI_API_KEY?.trim() || null;

  const env: AppEnvironment = {
    appMode,
    supabaseConfigured,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    sessionSecret:
      raw.PREVASYN_SESSION_SECRET?.trim() ||
      'prevasyn-dev-demo-session-secret-change-in-production-32c',
    geminiConfigured: Boolean(geminiApiKey),
    geminiApiKey,
    geminiModel: raw.GEMINI_MODEL?.trim() || 'gemini-2.0-flash',
    rateLimitWindowMs: raw.PREVASYN_RATE_LIMIT_WINDOW_MS ?? 60_000,
    rateLimitMaxRequests: raw.PREVASYN_RATE_LIMIT_MAX_REQUESTS ?? 60,
  };

  cachedEnv = env;
  return env;
}
