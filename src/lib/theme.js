// Off-white (light) / midnight blue-black (dark) theme, toggled via a
// data-theme attribute on <html> (see styles.css) and remembered across
// visits. Wrapped in try/catch since localStorage can throw in some
// contexts (private browsing, etc.) — theme switching should never crash
// the app over that.

const KEY = 'grocio-theme';

export function getInitialTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  try {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {}
  return 'light';
}

export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
}

export function setTheme(theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {}
}
