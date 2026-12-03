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
    AuthScreen.js        email magic-link sign-in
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

## Running locally

No `npm install` needed for the app itself (everything loads from CDN at runtime). You just need a static file server:

```bash
npx serve .
# or
python3 -m http.server 5173
```

Then open the printed URL. Sign in with an email magic link (Supabase Auth → check your inbox).

## Environment / secrets

The Supabase URL and **publishable (anon)** key are inlined in `src/lib/supabaseClient.js`. This is intentional and safe — Supabase's anon key is meant to be public; actual access control is enforced by the Postgres RLS policies, not by hiding this key. Never put the Supabase **service role** key in this repo or any client code.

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
