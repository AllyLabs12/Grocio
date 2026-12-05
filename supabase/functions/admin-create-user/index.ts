// Admin Portal "add a user" action. Creates the auth.users row directly
// with the service role (auth.admin.createUser), pre-confirmed so the new
// person can sign in with username+password right away — no invite email
// round trip needed for an admin-provisioned account. The existing
// handle_new_user trigger still fires on this insert, so the profiles row
// (with username/email) is created the normal way.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { corsHeaders, jsonResponse, requireAdmin } from '../_shared/admin.ts';

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const admin = await requireAdmin(req);

    const { username, email, password, displayName } = await req.json();

    if (!email || typeof email !== 'string') {
      return jsonResponse({ error: 'Email is required.' }, 400);
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return jsonResponse({ error: 'Password must be at least 6 characters.' }, 400);
    }
    if (/\s/.test(password)) {
      return jsonResponse({ error: 'Password cannot contain spaces.' }, 400);
    }
    const uname = (username || '').toString().trim().toLowerCase();
    if (!USERNAME_RE.test(uname)) {
      return jsonResponse({ error: 'Username must be 3-20 characters: lowercase letters, numbers, underscore.' }, 400);
    }

    const { data: existing, error: lookupErr } = await admin
      .from('profiles')
      .select('id')
      .ilike('username', uname)
      .maybeSingle();
    if (lookupErr) return jsonResponse({ error: lookupErr.message }, 500);
    if (existing) return jsonResponse({ error: 'That username is already taken.' }, 409);

    const { data, error } = await admin.auth.admin.createUser({
      email: email.trim(),
      password,
      email_confirm: true,
      user_metadata: {
        username: uname,
        display_name: (displayName || uname).toString().trim(),
      },
    });

    if (error) return jsonResponse({ error: error.message }, 400);

    return jsonResponse({ id: data.user?.id, username: uname });
  } catch (err) {
    if (err instanceof Response) return err;
    return jsonResponse({ error: (err as Error).message || 'Unexpected error.' }, 500);
  }
});
