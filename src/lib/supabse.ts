import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Shared Supabase client. Credentials are provisioned by the environment.
 * Falls back to a no-op-safe pair when env vars are absent (local dev only).
 */
export const supabase = createClient(
  supabaseUrl ?? 'https://placeholder.supabase.co',
  supabaseAnonKey ?? 'placeholder-anon-key',
  {
    auth: { persistSession: false },
  }
);

export const supabaseEnabled = Boolean(supabaseUrl && supabaseAnonKey);
