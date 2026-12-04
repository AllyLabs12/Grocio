import { createClient } from '@supabase/supabase-js';
import { getRememberMe } from './rememberMe.js';

// Publishable (anon) key — safe to ship client-side; access is enforced by
// Postgres Row Level Security policies (see supabase/migrations in this repo's history).
const SUPABASE_URL = 'https://cngngidmylonsqbuabix.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_djidAa_c703a66OjShGF_g_3qeaLlKX';

// Base URL for the admin-only Edge Functions (admin-create-user,
// admin-delete-user) — these need the service role, so they can't be plain
// RPCs; see supabase/functions/.
export const SUPABASE_FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;

// "Remember me" (set on the sign-in screen) decides where Supabase keeps the
// session token: localStorage survives closing the browser entirely (auto
// signed-in next visit); sessionStorage is wiped when the browser/tab closes
// (sign in again next time). Checked per read/write so it reflects whatever
// was chosen at the moment the session is actually written, right after the
// magic-link callback completes.
const rememberAwareStorage = {
  getItem: (key) => {
    try {
      return (getRememberMe() ? localStorage : sessionStorage).getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      (getRememberMe() ? localStorage : sessionStorage).setItem(key, value);
    } catch {}
  },
  removeItem: (key) => {
    // Clear from both on sign-out, regardless of which one holds it.
    try { localStorage.removeItem(key); } catch {}
    try { sessionStorage.removeItem(key); } catch {}
  },
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storage: rememberAwareStorage },
});
