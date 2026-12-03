import { createClient } from '@supabase/supabase-js';

// Publishable (anon) key — safe to ship client-side; access is enforced by
// Postgres Row Level Security policies (see supabase/migrations in this repo's history).
const SUPABASE_URL = 'https://cngngidmylonsqbuabix.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_djidAa_c703a66OjShGF_g_3qeaLlKX';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});
