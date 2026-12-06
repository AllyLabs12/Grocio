// Detects a "you just clicked the email verification link" page load, so
// App.js can show a dedicated "Email Verified Successfully" screen instead
// of silently dropping the person straight into the app signed in (which
// is what Supabase's detectSessionInUrl would otherwise do on its own).
//
// Supabase's confirmation-link redirect lands back on the plain app origin
// with the session tokens in the URL *hash*, e.g.
// "#access_token=...&type=signup". There's no dedicated auth event for
// this the way there is for a password-recovery link (PASSWORD_RECOVERY) —
// it just looks like an ordinary SIGNED_IN. So the hash itself is the only
// signal, and it has to be read before the Supabase client's own
// detectSessionInUrl consumes/clears it.
//
// That's why this capture happens in an inline <script> in index.html
// (see the "grocio-just-verified-email" flag there) rather than here as a
// normal ES module — module execution isn't guaranteed to run before the
// Supabase client (created at import time in supabaseClient.js) starts
// processing the URL. This file just reads the flag the inline script left
// behind, the same hand-off pattern pendingInvite.js uses for invite codes.

const KEY = 'grocio-just-verified-email';

export function consumeJustVerifiedEmailFlag() {
  try {
    const flagged = sessionStorage.getItem(KEY) === '1';
    if (flagged) sessionStorage.removeItem(KEY);
    return flagged;
  } catch {
    return false;
  }
}
