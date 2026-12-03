// "Remember me" preference, chosen on the sign-in screen before the magic
// link is sent. This flag itself is just a small UI preference (not the
// session), so it's fine to always keep it in localStorage — it's what
// supabaseClient.js's storage adapter checks to decide whether the actual
// session token goes into localStorage (survives closing the browser —
// auto sign-in next visit) or sessionStorage (cleared when the browser/tab
// closes — sign in again next time).

const KEY = 'grocio-remember-me';

export function getRememberMe() {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? true : v === 'true'; // default: remembered
  } catch {
    return true;
  }
}

export function setRememberMe(value) {
  try {
    localStorage.setItem(KEY, value ? 'true' : 'false');
  } catch {}
}
