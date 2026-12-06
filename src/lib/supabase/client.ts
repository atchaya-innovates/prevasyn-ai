import { createBrowserClient } from '@supabase/ssr';
import { getEnv } from '@/lib/env';

export function createSupabaseBrowserClient() {
  const env = getEnv();
  if (!env.supabaseConfigured || !env.supabaseUrl || !env.supabaseAnonKey) {
    return null;
  }
  return createBrowserClient(env.supabaseUrl, env.supabaseAnonKey);
}
