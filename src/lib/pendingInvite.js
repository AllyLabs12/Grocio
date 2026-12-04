// Lets a shared WhatsApp link (?hhCode=XXXXX for a household invite, or
// ?grpCode=XXXXX for a group invite) carry its invite code through sign-in.
//
// The magic-link email redirect always lands back on the plain app origin
// (no query string — see sendMagicLink's emailRedirectTo), so a code that
// only lived in the URL would be lost the moment a new user has to sign in
// before they can redeem it. Capturing it into localStorage as soon as the
// link is opened means it survives that round trip; consumePendingInvite()
// is then checked once the user is actually signed in and has a working
// household, and clears it so it doesn't re-trigger on a later visit.

const KEY = 'grocio-pending-invite';

export function capturePendingInviteFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const hhCode = params.get('hhCode');
    const grpCode = params.get('grpCode');
    if (hhCode) {
      localStorage.setItem(KEY, JSON.stringify({ type: 'household', code: hhCode }));
    } else if (grpCode) {
      localStorage.setItem(KEY, JSON.stringify({ type: 'group', code: grpCode }));
    }
    if (hhCode || grpCode) {
      // Strip the query string so it doesn't linger in the address bar or
      // get treated as part of the in-app history baseline.
      window.history.replaceState({}, '', window.location.pathname);
    }
  } catch {}
}

export function consumePendingInvite() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
