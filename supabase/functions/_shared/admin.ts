// Shared helpers for the admin-only Edge Functions (admin-create-user,
// admin-delete-user). These two actions — creating an account outright and
// permanently deleting one — need the service role key (auth.admin.*), so
// they can't be done from the client with the anon key; that's the whole
// reason they're Edge Functions rather than RPCs.

import { createClient } from 'jsr:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Verifies the caller is signed in AND holds the 'admin' role (is_admin()),
// using their own JWT so the check runs under their RLS context rather than
// trusting anything the request body claims. Returns the service-role
// client (for the actual privileged operation) once verified, or throws a
// Response to short-circuit the handler.
export async function requireAdmin(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    throw jsonResponse({ error: 'Missing Authorization header.' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: isAdmin, error: roleErr } = await callerClient.rpc('is_admin');
  if (roleErr || !isAdmin) {
    throw jsonResponse({ error: 'Only admins can do this.' }, 403);
  }

  return createClient(supabaseUrl, serviceRoleKey);
}
