import { createClient } from "@supabase/supabase-js";

export interface SupabaseOptions {
  url: string;
  /** Opens everything in the shared project. It must never reach an app. */
  secretKey: string;
}

/** A normal client looks after the session of one person and renews it. Our API has its own sessions, so that is off. */
export function connect({ url, secretKey }: SupabaseOptions) {
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      // Without a limit, a service that hangs would keep the request open until Vercel stops it.
      fetch: (address, options) => fetch(address, { ...options, signal: AbortSignal.timeout(10_000) }),
    },
  });
}
