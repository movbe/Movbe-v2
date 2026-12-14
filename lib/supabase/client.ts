import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

function create(options: { persist: boolean }): SupabaseClient {
  return createClient(
    // Placeholders keep builds and local pages working before Supabase is configured
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'not-configured',
    {
      auth: options.persist
        ? { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        : {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
            storageKey: 'movbe-identity-check',
          },
    }
  )
}

/** Browser client, used only to sign in. Data goes through /api/v1 (see authFetch). */
export function getSupabase(): SupabaseClient {
  return (client ??= create({ persist: true }))
}

/** A separate, unsaved session, to check a password without touching the current one. */
export function createTemporarySupabase(): SupabaseClient {
  return create({ persist: false })
}
