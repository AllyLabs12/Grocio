# Grocio

**Your Groceries & Shopping Companion** — by Shoppe5 · [grocio.shoppe5.com](https://grocio.shoppe5.com)

A fast, shared grocery list builder: make a list, pick items by category or search (multi-select checkboxes), add quantity/unit/brand only where it matters, then export as a bullet list or share straight to WhatsApp.

## Stack

- **Frontend**: Plain ES modules, no build step. React + [`htm`](https://github.com/developit/htm) (JSX-like tagged templates) loaded via CDN (`esm.sh`) through an import map in `index.html`. This was a deliberate substitution for Vite — the sandbox this was first built in couldn't reach npm — but it also means **zero build pipeline to maintain**: edit a file, refresh the browser, done. A real Vite + npm setup can be layered on later without changing the app's structure; see "Migrating to a bundler" below.
- **Backend**: [Supabase](https://supabase.com) (Postgres + Auth + Row Level Security). Project `grocio` under the AllyLabs12 org, region `ap-south-1`.
- **PWA**: `manifest.webmanifest` + `sw.js` service worker (cache-first app shell, network-first for Supabase calls) so it installs on a phone home screen and the shell loads instantly.

## Project structure

```
index.html              entry HTML + import map
manifest.webmanifest    PWA manifest
sw.js                   service worker
src/
  main.js               mounts <App/>
  App.js                tiny stack-based router + auth/household bootstrap
  styles.css
  lib/
    html.js             htm bound to React.createElement
    supabaseClient.js   Supabase client (publishable anon key — safe client-side, RLS enforces access)
    data.js             all data-access functions (auth, lists, items, categories, brands, preferences)
  screens/
    AuthScreen.js        email-address (username fallback) sign in/up; email reset *link* only for password reset (no OTP/code anywhere in auth); also exports RecoveryScreen (set-new-password screen shown on a PASSWORD_RECOVERY auth event)
    AdminScreen.js        admin/moderator portal: join-request approvals, user management
    ProfileScreen.js       name, contact number + country code, country, currency, change password
    HomeScreen.js         list of the household's lists
    NewListScreen.js      name a list, pick recurring/ad-hoc
    AddItemsScreen.js     browse by category OR search, multi-select checkboxes, add custom items
    ListDetailScreen.js   quantity/unit/brand per item, mark bought, export bullet list, WhatsApp share
```

## Data model

See `product-plan.md` and `item-category-master-list.md` in the project's Claude docs for the full rationale. Summary of what's live in Supabase (`supabase/migrations` — applied via MCP, re-exported below for version control):

- `households`, `household_members`, `groups`, `group_members` — sharing contexts
- `categories`, `items`, `brands` — shared catalog (seeded from `item-category-master-list.md`)
- `item_preferences` — remembers each household's last-used qty/unit/brand per item, so quick-add gets smarter over time
- `price_entries` — append-only price log, separate from `items` (prices move trip to trip; see product-plan.md §2a)
- `lists`, `list_items` — the lists themselves; `list_items.item_id` is nullable so custom one-off items work without touching the catalog
- `recipes`, `recipe_ingredients` — seeded for Phase 1+, not yet wired into the UI

All tables have Row Level Security: household data is scoped to household members, event-group data to group members/contributors, and the shared catalog (categories/items/brands/prices) is readable and appendable by any signed-in user.

- `user_roles` — marks a profile as `admin` or `moderator`; gates the Admin Portal
- `membership_requests` — a household/group invite code now files a pending request here instead of joining outright; an owner/creator or any admin/moderator has to approve it (see "Auth & admin model" below)

Two Edge Functions (`supabase/functions/`) back the Admin Portal's account creation/deletion, since those need the service role key: `admin-create-user`, `admin-delete-user`. Both re-verify the caller is an admin server-side regardless of what the client sends.

## Auth & admin model

- **Sign-in is username + password.** Signup collects a username, display name, email, and password; `email_for_username` (a Postgres RPC) resolves a username to its email so `signInWithPassword` can run. The actual `<input>` fields use `autoComplete="username"`/`"current-password"`/`"new-password"` so the browser can offer to save/fill them.
- **Password reset/recovery is email-link only** — no OTP/code anywhere in the auth flow. "Forgot password?" sends a reset link to the account's email; tapping it signs the person into a short-lived recovery session (the `PASSWORD_RECOVERY` auth event) and brings them back into the app, where they set a new password (entered twice, to catch typos).
- **Password rule**: 6+ characters, any mix of letters/digits/symbols, no other complexity requirements — just no spaces. Enforced client-side (`validatePassword` in `src/lib/data.js`) and server-side in the `admin-create-user` Edge Function; Supabase Auth's own project-level minimum length should also be checked (see "Manual Supabase Dashboard steps outstanding" below).
- **Moderator-approved membership**: redeeming a household/group invite code no longer joins immediately. It creates a pending row in `membership_requests`; the household's owner or the group's creator (or any admin/moderator, from the Admin Portal) approves or rejects it. This is what stops someone with a passed-along code from joining unchecked.
- **Admin Portal** (burger menu → Admin Portal, shown only to admins/moderators): review pending join requests app-wide; browse/search users by username; admins can additionally grant/revoke moderator or admin, disable/re-enable an account (RLS locks a disabled account out of all household/group data immediately), and create or permanently delete accounts.

## Running locally

No `npm install` needed for the app itself (everything loads from CDN at runtime). You just need a static file server:

```bash
npx serve .
# or
python3 -m http.server 5173
```

Then open the printed URL. Sign up with a username, email and password (the email is only used for password reset), then sign in with that username/password going forward.

## Environment / secrets

The Supabase URL and **publishable (anon)** key are inlined in `src/lib/supabaseClient.js`. This is intentional and safe — Supabase's anon key is meant to be public; actual access control is enforced by the Postgres RLS policies, not by hiding this key. Never put the Supabase **service role** key in this repo or any client code — the two Edge Functions that need it (`admin-create-user`, `admin-delete-user`) read it from `SUPABASE_SERVICE_ROLE_KEY`, which Supabase injects into every Edge Function's environment automatically.

### Manual Supabase Dashboard steps outstanding

- **Leaked password protection is off** (flagged by Supabase's security advisor, now that password auth is live) — worth turning on under Authentication → Policies / Password settings, so Supabase can reject passwords found in known breach lists at signup/reset.
- **Confirm Auth → Policies → Password settings allow a 6-character minimum** (Supabase's own project-level floor can reject a password the app's client/server checks already accepted) and that OTP expiry settings aren't relevant anymore now that OTP is gone from the app's own flows.
- **Check the "Reset Password" email template** (Authentication → Email Templates) — if it still references `{{ .Token }}` (the 6-digit code) alongside `{{ .ConfirmationURL }}`, drop the token line so the email only shows the reset link.

## Deploying to grocio.shoppe5.com

This is a static site — any static host works (Netlify, Vercel, Cloudflare Pages, GitHub Pages). Point the `shoppe5.com` DNS `CNAME` for `grocio` at your chosen host, then set that as the custom domain there. No build command is required; the publish directory is the repo root.

## Migrating to a bundler later

If/when you want a real Vite build (minification, code-splitting, TypeScript, etc.) with local network access:

1. `npm create vite@latest . -- --template react`
2. Move `src/` screens/lib over, convert `html\`...\`` templates back to JSX (mechanical find/replace), add `@supabase/supabase-js` and `htm`/drop `htm` if going full JSX.
3. Keep the same Supabase schema and RLS — nothing there needs to change.

## Roadmap (from product-plan.md)

- **Phase 2**: event/potluck groups with item claiming, viewer-only invites
- **Phase 3**: purchase-pattern nudges, meal-planning calendar, budget/price tracking on top of `price_entries`, receipt OCR import
