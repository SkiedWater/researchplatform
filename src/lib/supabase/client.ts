import { createBrowserClient } from '@supabase/ssr'

// Browser Supabase client — safe to use in Client Components.
// Uses only the public anon key; RLS protects all data.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
