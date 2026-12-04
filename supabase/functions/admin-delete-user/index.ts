// Admin Portal "remove a user" action. Permanently deletes the auth.users
// row with the service role; profiles (and everything that cascades from
// it — household_members, group_members, user_roles, membership_requests,
// lists owned individually, etc.) is removed via the existing
// `on delete cascade` foreign keys. There is no undo.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { corsHeaders, jsonResponse, requireAdmin } from '../_shared/admin.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const admin = await requireAdmin(req);

    const { userId } = await req.json();
    if (!userId || typeof userId !== 'string') {
      return jsonResponse({ error: 'userId is required.' }, 400);
    }

    const authHeader = req.headers.get('Authorization')!;
    // A caller shouldn't be able to delete themselves through this
    // endpoint and lock themselves out of the Admin Portal mid-session.
    const { createClient } = await import('jsr:@supabase/supabase-js@2');
    const callerClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: me } = await callerClient.auth.getUser();
    if (me?.user?.id === userId) {
      return jsonResponse({ error: "You can't delete your own account from here." }, 400);
    }

    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) return jsonResponse({ error: error.message }, 400);

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    return jsonResponse({ error: (err as Error).message || 'Unexpected error.' }, 500);
  }
});
