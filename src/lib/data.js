import { supabase, SUPABASE_FUNCTIONS_URL } from './supabaseClient.js';

// ---------- Auth ----------
//
// Day-to-day sign-in is email + password only (signIn below) — no username
// fallback, no OTP, no magic links, no social providers. Forgot-password /
// account recovery is email-link only (requestPasswordReset) — same as
// before. Supabase signs the person into a short-lived recovery session
// when they tap the link (see onAuthChange's PASSWORD_RECOVERY event below
// and RecoveryScreen in AuthScreen.js), and setNewPassword finishes it.
//
// Email verification is enforced by Supabase itself: with "Confirm email"
// on (Authentication → Settings in the dashboard), signInWithPassword
// already rejects an unconfirmed account, so there's nothing extra to
// check client-side beyond showing a clear message — see signIn below.

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

// Passes the event through (not just the session) so callers can tell a
// recovery-link sign-in (event === 'PASSWORD_RECOVERY') apart from an
// ordinary one — Supabase quietly authenticates the recovery link via
// detectSessionInUrl, and without checking the event it looks identical
// to a normal sign-in, dropping the person straight into the app with no
// chance to actually set a new password.
export function onAuthChange(cb) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => cb(session, event));
  return () => data.subscription.unsubscribe();
}

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

// Still used by the Admin Portal's "create account outright" tool
// (AdminScreen.js) — the only remaining place that collects a username.
export function validateUsername(username) {
  return USERNAME_RE.test((username || '').trim().toLowerCase());
}

// Full Name on the Create Account form: 2-100 characters, same bounds the
// spec gives. Returns an error string, or null if it's fine — same calling
// convention as validatePassword below.
export function validateFullName(name) {
  const trimmed = (name || '').trim();
  if (trimmed.length < 2) return 'Full name must be at least 2 characters.';
  if (trimmed.length > 100) return 'Full name must be 100 characters or fewer.';
  return null;
}

// Password rule, applied everywhere a password is set (sign-up, forgot-
// password recovery, profile change, admin-created accounts): 6 or more
// characters, any mix of letters/digits/symbols — no complexity
// requirements — just no spaces anywhere in it.
export function validatePassword(password) {
  const pw = password || '';
  if (pw.length < 6) return 'Password must be at least 6 characters.';
  if (/\s/.test(pw)) return 'Password cannot contain spaces.';
  return null;
}

// Full Name, Country, Mobile Number, Email, Password — the mandatory
// Create Account fields. country is the ISO-3166 alpha-2 code, phone is
// the complete international-format number (dial code + number, e.g.
// "+971 501234567"); both are passed through signUp's metadata so
// handle_new_user (migration 20261206000000) can seed them onto the new
// profile row in the same transaction, rather than needing a second
// Profile-screen save right after.
export async function signUp({ fullName, country, phone, email, password }) {
  const badPassword = validatePassword(password);
  if (badPassword) throw new Error(badPassword);
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        display_name: fullName.trim(),
        country: country || null,
        phone: phone || null,
      },
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) throw error;
  return data;
}

// Email + password, nothing else. If "Confirm email" is on in the Supabase
// dashboard (see migration 20261206000000's closing note), signInWithPassword
// itself rejects an unconfirmed account — the message below is rewritten
// for that case so it reads as "verify your email", not a wrong-password
// guess.
export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    if (/confirm/i.test(error.message || '')) {
      throw new Error('Please verify your email before logging in. Check your inbox for the link.');
    }
    throw error;
  }
  return data;
}

// Stamps the self-service last_login_at mirror (migration 20261206000000)
// right after a successful sign-in. Best-effort — a failure here should
// never block getting into the app, so callers fire-and-forget this.
export async function recordLogin(userId) {
  await supabase.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', userId);
}

// Re-sends the "confirm your account" email signUp() already triggered —
// for the fairly common case of it never arriving (spam folder, a slow
// provider, a typo caught after the fact by just trying again with the
// same address). Supabase's own rate limiting still applies underneath;
// the cooldown in AuthScreen.js is just to stop someone immediately
// hammering it needlessly.
export async function resendSignupConfirmation(email) {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: window.location.origin },
  });
  if (error) throw error;
}

// ---------- Password reset / account recovery (email-based only) ----------

export async function requestPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: window.location.origin,
  });
  if (error) throw error;
}

export async function setNewPassword(password) {
  const bad = validatePassword(password);
  if (bad) throw new Error(bad);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut() {
  await supabase.auth.signOut();
}

// ---------- Profile (self-service: name, contact, locale) ----------
//
// Only the columns granted in migration 20261204050000 (plus the older
// display_name/default_household_id) are actually writable here —
// username/email/disabled stay locked at the DB level no matter what a
// client sends, see the "revoke/grant" in 20261204030000.

export async function fetchMyProfile() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, email, display_name, phone, country, currency')
    .eq('id', user.id)
    .single();
  if (error) throw error;
  return data;
}

export async function updateMyProfile(patch) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
  if (error) throw error;
}

// Deliberately the one place a password change can happen (besides the
// forgot-password recovery flow) — signs the person out right after, so
// the password they just set is what actually gets used to get back in,
// rather than leaving their current session active on the old footing.
export async function changePasswordAndSignOut(newPassword) {
  await setNewPassword(newPassword);
  await signOut();
}

// Cheap self-check used right after sign-in to catch a disabled account
// early with a clear message, rather than letting it silently fail later
// as empty household/group data (which is what RLS alone would produce —
// see is_household_member etc. in migration 20261204030000).
export async function fetchMyAccountStatus(userId) {
  const { data, error } = await supabase.from('profiles').select('disabled, username').eq('id', userId).single();
  if (error) throw error;
  return data;
}

// ---------- Bootstrap: ensure the user has a default household ----------

export async function ensureDefaultHousehold(userId) {
  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('default_household_id')
    .eq('id', userId)
    .single();
  if (profileErr) throw profileErr;

  if (profile?.default_household_id) return profile.default_household_id;

  const { data: household, error: hhErr } = await supabase
    .from('households')
    .insert({ name: 'My Household', created_by: userId })
    .select()
    .single();
  if (hhErr) throw hhErr;

  await supabase.from('household_members').insert({
    household_id: household.id,
    user_id: userId,
    role: 'owner',
  });

  await supabase
    .from('profiles')
    .update({ default_household_id: household.id })
    .eq('id', userId);

  return household.id;
}

// ---------- Categories & items (shared catalog, with per-household overrides) ----------
//
// Visibility model: a category/item with household_id = null is the global
// seed catalog, visible to everyone. A household can:
//  - add its own categories/items (household_id = their household) — fully
//    theirs to edit/delete, invisible to everyone else unless shared.
//  - override a *global* item/category (rename, recategorize, change unit,
//    or hide it) without touching the shared row — recorded in
//    catalog_item_overrides / catalog_category_overrides, scoped to their
//    household only.
// The fetch functions below merge these three sources into one view.

function applyItemOverride(item, overridesByItemId) {
  const ov = overridesByItemId.get(item.id);
  if (!ov) return item;
  if (ov.hidden) return null;
  return {
    ...item,
    name: ov.override_name ?? item.name,
    category_id: ov.override_category_id ?? item.category_id,
    default_unit: ov.override_unit ?? item.default_unit,
    allowed_units: ov.override_allowed_units ?? item.allowed_units,
    _overridden: true,
  };
}

// Builds the "global or mine" OR-filter string for categories/items. When
// householdId is null (e.g. a group-scoped list, which has no catalog of
// its own) this collapses to "global only" — a plain `household_id.eq.null`
// is not valid PostgREST syntax, so it must be left out rather than
// stringified.
function householdOrGlobalFilter(householdId) {
  return householdId ? `household_id.is.null,household_id.eq.${householdId}` : 'household_id.is.null';
}

async function fetchItemOverridesMap(householdId) {
  if (!householdId) return new Map();
  const { data, error } = await supabase
    .from('catalog_item_overrides')
    .select('*')
    .eq('household_id', householdId);
  if (error) throw error;
  return new Map(data.map((o) => [o.item_id, o]));
}

async function fetchCategoryOverridesMap(householdId) {
  if (!householdId) return new Map();
  const { data, error } = await supabase
    .from('catalog_category_overrides')
    .select('*')
    .eq('household_id', householdId);
  if (error) throw error;
  return new Map(data.map((o) => [o.category_id, o]));
}

export async function fetchCategories(householdId) {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, sort_order, household_id, default_allowed_units')
    .or(householdOrGlobalFilter(householdId))
    .order('sort_order');
  if (error) throw error;

  const overrides = await fetchCategoryOverridesMap(householdId);
  return data
    .map((c) => {
      if (c.household_id) return { ...c, _own: true };
      const ov = overrides.get(c.id);
      if (!ov) return c;
      if (ov.hidden) return null;
      return { ...c, name: ov.override_name ?? c.name, _overridden: true };
    })
    .filter(Boolean);
}

export async function fetchItemsByCategory(categoryId, householdId) {
  const { data, error } = await supabase
    .from('items')
    .select('id, name, default_unit, category_id, household_id, allowed_units')
    .eq('category_id', categoryId)
    .or(householdOrGlobalFilter(householdId))
    .order('name');
  if (error) throw error;

  const overrides = await fetchItemOverridesMap(householdId);
  return data
    .map((it) => (it.household_id ? { ...it, _own: true } : applyItemOverride(it, overrides)))
    .filter(Boolean);
}

export async function searchItems(query, householdId) {
  const { data, error } = await supabase
    .from('items')
    .select('id, name, default_unit, category_id, household_id, allowed_units, categories(name)')
    .ilike('name', `%${query}%`)
    .or(householdOrGlobalFilter(householdId))
    .order('name')
    .limit(30);
  if (error) throw error;

  const overrides = await fetchItemOverridesMap(householdId);
  return data
    .map((it) => (it.household_id ? { ...it, _own: true } : applyItemOverride(it, overrides)))
    .filter(Boolean);
}

// Custom items created on the fly (e.g. from the Add Items search box) are
// now scoped to the household's own catalog, not the global one — they show
// up in that household's Master List Builder and can be shared from there.
export async function createCustomItem({ name, categoryId, defaultUnit, allowedUnits, userId, householdId }) {
  const { data, error } = await supabase
    .from('items')
    .insert({
      name,
      category_id: categoryId,
      default_unit: defaultUnit,
      allowed_units: allowedUnits ?? null,
      created_by: userId,
      household_id: householdId,
    })
    .select()
    .single();
  if (error) throw error;
  return { ...data, _own: !!householdId };
}

// ---------- Master List Builder (household catalog management) ----------

export async function fetchCatalogForBuilder(householdId) {
  const categories = await fetchCategories(householdId);
  const { data: items, error } = await supabase
    .from('items')
    .select('id, name, default_unit, allowed_units, category_id, household_id')
    .or(householdOrGlobalFilter(householdId))
    .order('name');
  if (error) throw error;

  const overrides = await fetchItemOverridesMap(householdId);
  const mergedItems = items
    .map((it) => (it.household_id ? { ...it, _own: true } : applyItemOverride(it, overrides)))
    .filter(Boolean);

  return categories.map((c) => ({
    ...c,
    items: mergedItems.filter((it) => it.category_id === c.id),
  }));
}

export async function createHouseholdCategory({ name, householdId, sortOrder, defaultAllowedUnits }) {
  const { data, error } = await supabase
    .from('categories')
    .insert({
      name,
      household_id: householdId,
      sort_order: sortOrder ?? 500,
      default_allowed_units: defaultAllowedUnits ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function createHouseholdItem({ name, categoryId, defaultUnit, allowedUnits, householdId, userId }) {
  return createCustomItem({ name, categoryId, defaultUnit, allowedUnits, userId, householdId });
}

// Editing: if the row is the household's own, patch it directly. If it's a
// global row, record the change as an override instead of touching the
// shared data.
export async function updateCatalogItem({ householdId, item, patch }) {
  if (item.household_id === householdId) {
    const { error } = await supabase
      .from('items')
      .update({
        name: patch.name ?? item.name,
        category_id: patch.category_id ?? item.category_id,
        default_unit: patch.default_unit ?? item.default_unit,
        allowed_units: patch.allowed_units ?? item.allowed_units,
      })
      .eq('id', item.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('catalog_item_overrides').upsert(
    {
      household_id: householdId,
      item_id: item.id,
      override_name: patch.name ?? null,
      override_category_id: patch.category_id ?? null,
      override_unit: patch.default_unit ?? null,
      override_allowed_units: patch.allowed_units ?? null,
      hidden: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'household_id,item_id' }
  );
  if (error) throw error;
}

export async function deleteCatalogItem({ householdId, item }) {
  if (item.household_id === householdId) {
    const { error } = await supabase.from('items').delete().eq('id', item.id);
    if (error) throw error;
    return;
  }
  // Global item: "delete" means hide it from this household only.
  const { error } = await supabase.from('catalog_item_overrides').upsert(
    {
      household_id: householdId,
      item_id: item.id,
      hidden: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'household_id,item_id' }
  );
  if (error) throw error;
}

export async function updateCatalogCategory({ householdId, category, patch }) {
  if (category.household_id === householdId) {
    const { error } = await supabase
      .from('categories')
      .update({
        name: patch.name ?? category.name,
        default_allowed_units: patch.default_allowed_units ?? category.default_allowed_units,
      })
      .eq('id', category.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('catalog_category_overrides').upsert(
    {
      household_id: householdId,
      category_id: category.id,
      override_name: patch.name ?? null,
      hidden: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'household_id,category_id' }
  );
  if (error) throw error;
}

export async function deleteCatalogCategory({ householdId, category }) {
  if (category.household_id === householdId) {
    const { error } = await supabase.from('categories').delete().eq('id', category.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('catalog_category_overrides').upsert(
    {
      household_id: householdId,
      category_id: category.id,
      hidden: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'household_id,category_id' }
  );
  if (error) throw error;
}

// ---------- Catalog sharing / import ----------

function randomShareCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36)).join('').slice(0, 7).toUpperCase();
}

export async function getOrCreateShareCode(householdId) {
  const { data, error } = await supabase
    .from('households')
    .select('share_code')
    .eq('id', householdId)
    .single();
  if (error) throw error;
  if (data.share_code) return data.share_code;

  const code = randomShareCode();
  // .select().single() here isn't just for the return value — it's what
  // turns a silently-blocked update (RLS denies it, 0 rows affected, no
  // error otherwise) into a thrown error instead of a code that looks
  // like it saved but never did. See 20261205010000_groups_update_policy
  // for the real-world case this caught (the equivalent group functions
  // below had exactly this failure mode with no RLS policy to block it).
  const { data: updated, error: updateErr } = await supabase
    .from('households')
    .update({ share_code: code })
    .eq('id', householdId)
    .select('share_code')
    .single();
  if (updateErr) throw updateErr;
  return updated.share_code;
}

export async function regenerateShareCode(householdId) {
  const code = randomShareCode();
  const { data, error } = await supabase
    .from('households')
    .update({ share_code: code })
    .eq('id', householdId)
    .select('share_code')
    .single();
  if (error) throw error;
  return data.share_code;
}

// Computes what importing a share code would change, without applying
// anything yet — the caller shows this summary and asks the user to confirm.
export async function previewImport(code, myHouseholdId) {
  const normalized = code.trim().toUpperCase();

  const [{ data: sourceName }, { data: sourceCategories }, { data: sourceItems }, { data: sourceOverrides }] =
    await Promise.all([
      supabase.rpc('household_name_for_share_code', { code: normalized }),
      supabase.rpc('shared_categories_for_code', { code: normalized }),
      supabase.rpc('shared_items_for_code', { code: normalized }),
      supabase.rpc('shared_item_overrides_for_code', { code: normalized }),
    ]).then((results) => results.map((r) => { if (r.error) throw r.error; return r; }));

  if (!sourceName) {
    throw new Error('No Grocio household found with that share code.');
  }

  const myCatalog = await fetchCatalogForBuilder(myHouseholdId);
  const myCategoryNames = new Set(myCatalog.map((c) => c.name.toLowerCase()));
  const myItemKeys = new Set(
    myCatalog.flatMap((c) => c.items.map((it) => `${it.name.toLowerCase()}|${c.name.toLowerCase()}`))
  );
  const myItemsById = new Map(myCatalog.flatMap((c) => c.items.map((it) => [it.id, it])));
  const myOverrideByItemId = new Map(
    myCatalog.flatMap((c) => c.items.filter((it) => it._overridden).map((it) => [it.id, it]))
  );

  const newCategories = (sourceCategories || []).filter(
    (c) => !myCategoryNames.has(c.name.toLowerCase())
  );
  const sourceCategoryById = new Map((sourceCategories || []).map((c) => [c.id, c]));

  const newItems = (sourceItems || []).filter((it) => {
    const catName = sourceCategoryById.get(it.category_id)?.name?.toLowerCase() ?? '';
    return !myItemKeys.has(`${it.name.toLowerCase()}|${catName}`);
  });

  const overridesToApply = (sourceOverrides || [])
    .filter((ov) => {
      if (!myItemsById.has(ov.item_id)) return false; // they overrode an item I don't have — skip
      const mine = myOverrideByItemId.get(ov.item_id);
      if (!mine) return true;
      return (
        mine.name !== (ov.override_name ?? mine.name) ||
        mine.default_unit !== (ov.override_unit ?? mine.default_unit)
      );
    })
    // Attach the item's own current (effective, post-my-override) values
    // so the import screen can show a real "X → Y" description per
    // change instead of a bare count — myItemsById always reflects what
    // I'd see today, whether or not I have an override of my own on it.
    .map((ov) => {
      const mine = myItemsById.get(ov.item_id);
      return {
        ...ov,
        itemName: mine?.name ?? 'Item',
        myCurrent: mine
          ? { name: mine.name, default_unit: mine.default_unit, category_id: mine.category_id }
          : null,
      };
    });

  return {
    sourceName,
    newCategories,
    newItems,
    overridesToApply,
    isEmpty: newCategories.length === 0 && newItems.length === 0 && overridesToApply.length === 0,
  };
}

export async function applyImport({ diff, myHouseholdId }) {
  const categoryIdMap = new Map();

  for (const cat of diff.newCategories) {
    const created = await createHouseholdCategory({
      name: cat.name,
      householdId: myHouseholdId,
      defaultAllowedUnits: cat.default_allowed_units,
    });
    categoryIdMap.set(cat.id, created.id);
  }

  for (const item of diff.newItems) {
    const targetCategoryId = categoryIdMap.get(item.category_id) ?? item.category_id;
    await createHouseholdItem({
      name: item.name,
      categoryId: targetCategoryId,
      defaultUnit: item.default_unit,
      allowedUnits: item.allowed_units,
      householdId: myHouseholdId,
    });
  }

  for (const ov of diff.overridesToApply) {
    const { error } = await supabase.from('catalog_item_overrides').upsert(
      {
        household_id: myHouseholdId,
        item_id: ov.item_id,
        override_name: ov.override_name,
        override_category_id: ov.override_category_id,
        override_unit: ov.override_unit,
        override_allowed_units: ov.override_allowed_units,
        hidden: ov.hidden,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'household_id,item_id' }
    );
    if (error) throw error;
  }
}

export async function fetchBrandsForItem(itemId) {
  const { data, error } = await supabase
    .from('brands')
    .select('id, name, item_id')
    .eq('item_id', itemId)
    .order('name');
  if (error) throw error;
  return data;
}

export async function addBrand({ itemId, name, userId, householdId }) {
  const { data, error } = await supabase
    .from('brands')
    .insert({ item_id: itemId, name, created_by: userId, household_id: householdId })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// ---------- Lists ----------
//
// `status` is 'active' or 'archived' (see migration 20261203170000). The
// everyday list screens (home, group detail) only ever show 'active' lists;
// an archived one only shows up on the Archived Lists screen (reached from
// the burger menu) until it's restored or permanently deleted.
//
// `sort_order` (migration 20261205000000) is a manual order the user sets
// by press-and-hold dragging a list tile on the home screen — see
// reorderLists() below. It's scoped per owner (household/group/individual)
// and status, backfilled to match each list's original created_at-desc
// position, so ordering by it is a no-op until someone actually reorders.
// `created_at` is kept as a secondary sort only to break ties deterministically
// (reorderLists always assigns unique 0..n-1 values per scope, so in practice
// ties shouldn't occur).

export async function fetchLists(householdId) {
  const { data, error } = await supabase
    .from('lists')
    .select('id, name, status, created_at, description, household_id, group_id, sort_order')
    .eq('household_id', householdId)
    .eq('status', 'active')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function fetchListsForGroup(groupId) {
  const { data, error } = await supabase
    .from('lists')
    .select('id, name, status, created_at, description, household_id, group_id, sort_order')
    .eq('group_id', groupId)
    .eq('status', 'active')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function fetchArchivedLists(householdId) {
  const { data, error } = await supabase
    .from('lists')
    .select('id, name, status, created_at, description, household_id, group_id, sort_order')
    .eq('household_id', householdId)
    .eq('status', 'archived')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Persists a new manual order for a set of lists after a press-and-hold
// drag reorder on the home screen — sort_order is just each list's
// 0-based position in the array the caller passes (the array already
// reflects the final drag result), so this always rewrites every row's
// order within that one scope rather than trying to compute a relative
// insert — simpler, and self-correcting if an earlier reorder ever left
// gaps or duplicate values.
export async function reorderLists(orderedIds) {
  const results = await Promise.all(
    orderedIds.map((id, index) => supabase.from('lists').update({ sort_order: index }).eq('id', id))
  );
  const failed = results.find((r) => r.error);
  if (failed) throw failed.error;
}

// Renames a list, or changes its description — the only two fields a
// list's own creator/household/group ever edits after it's made (the
// Master List Builder owns item/category naming; this is just the list
// itself). `patch` is whatever subset of { name, description } changed.
export async function updateList(id, patch) {
  const { data, error } = await supabase.from('lists').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function archiveList(id) {
  const { error } = await supabase.from('lists').update({ status: 'archived' }).eq('id', id);
  if (error) throw error;
}

export async function unarchiveList(id) {
  const { error } = await supabase.from('lists').update({ status: 'active' }).eq('id', id);
  if (error) throw error;
}

// Cascades to the list's own list_items via the FK's `on delete cascade`
// (see migration 20261203170000) — nothing else to clean up here.
export async function deleteList(id) {
  const { error } = await supabase.from('lists').delete().eq('id', id);
  if (error) throw error;
}

// Duplicates a list into a brand-new list — its own id, not a reference to
// the original — with fresh copies of every item, so editing or shopping
// the clone never touches the source list. Item status resets to 'pending'
// (a clone starts a new round, so nothing should already be checked off)
// and, for a group list, assignment resets to Unassigned (last time's
// "who's bringing what" doesn't carry over to a new round automatically).
export async function cloneList(list, userId) {
  const items = await fetchListItems(list.id);
  const { data: newList, error: listErr } = await supabase
    .from('lists')
    .insert({
      name: `${list.name} (Copy)`,
      list_type: 'ad_hoc',
      household_id: list.household_id ?? null,
      group_id: list.group_id ?? null,
      created_by: userId,
      description: list.description ?? null,
    })
    .select()
    .single();
  if (listErr) throw listErr;

  if (items.length > 0) {
    const rows = items.map((it) => ({
      list_id: newList.id,
      item_id: it.item_id,
      custom_name: it.custom_name,
      category_id: it.category_id,
      brand_id: it.brand_id,
      custom_brand_name: it.custom_brand_name,
      quantity: it.quantity,
      unit: it.unit,
      note: it.note,
      status: 'pending',
      added_by: userId,
      assigned_to: null,
    }));
    const { error: itemsErr } = await supabase.from('list_items').insert(rows);
    if (itemsErr) throw itemsErr;
  }
  return newList;
}

// Lists no longer ask the user for a type/frequency up front — every list is
// stored internally as 'ad_hoc' (the schema still supports 'recurring' for a
// future cycle-based view, just not surfaced in this UI). An optional free
// text description replaces it. A list belongs to exactly one of a
// household or a group — pass groupId instead of householdId for a
// group-scoped (e.g. event/potluck) list.
export async function createList({ name, householdId, groupId, userId, description }) {
  const { data, error } = await supabase
    .from('lists')
    .insert({
      name,
      list_type: 'ad_hoc',
      household_id: groupId ? null : householdId,
      group_id: groupId ?? null,
      created_by: userId,
      description: description?.trim() || null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function fetchListItems(listId) {
  const { data, error } = await supabase
    .from('list_items')
    .select(
      `id, list_id, item_id, custom_name, category_id, brand_id, custom_brand_name,
       quantity, unit, note, status, bought_at, added_by, assigned_to,
       items(name, default_unit, allowed_units),
       categories(name, sort_order, default_allowed_units),
       brands(name),
       added_by_profile:profiles!list_items_added_by_fkey(display_name),
       assigned_to_profile:profiles!list_items_assigned_to_fkey(display_name)`
    )
    .eq('list_id', listId)
    .order('created_at');
  if (error) throw error;
  return data;
}

// addedBy is stamped on every row from the signed-in user — who added an
// item is never something the person picks, it's just recorded. assignedTo
// is optional and only meaningful for group-scoped lists (event/potluck
// "who's bringing what" — see product-plan.md §4 Phase 2); it's null for
// an ordinary household add.
export async function addItemsToList(listId, items, { addedBy, assignedTo } = {}) {
  // items: [{ item_id, custom_name, category_id, unit }]
  const rows = items.map((it) => ({
    list_id: listId,
    item_id: it.item_id ?? null,
    custom_name: it.custom_name ?? null,
    category_id: it.category_id ?? null,
    unit: it.unit ?? null,
    added_by: addedBy ?? null,
    assigned_to: it.assigned_to ?? assignedTo ?? null,
  }));
  const { data, error } = await supabase.from('list_items').insert(rows).select();
  if (error) throw error;
  return data;
}

export async function updateListItem(id, patch) {
  const { data, error } = await supabase
    .from('list_items')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteListItem(id) {
  const { error } = await supabase.from('list_items').delete().eq('id', id);
  if (error) throw error;
}

// Checking an item off records when, so a future monthly report can look
// at "item X was bought on these dates" — see migration
// 20261204040000's bought_at column. Unchecking clears it back to null
// rather than keeping the old timestamp around as stale/misleading.
export async function toggleBought(id, currentStatus) {
  const nextStatus = currentStatus === 'bought' ? 'pending' : 'bought';
  return updateListItem(id, {
    status: nextStatus,
    bought_at: nextStatus === 'bought' ? new Date().toISOString() : null,
  });
}

// Purchase history for the little ⓘ info popover on a list row (View and
// Shopping modes only — see ListDetailScreen.js). For a catalog item, this
// looks across every list_items row for that item_id that RLS lets the
// current user see at all — which in practice means every list in their
// own households/groups, not just the one list they're looking at — so
// "last bought" and "purchase frequency" reflect the item's real history,
// not just this one list. A custom (non-catalog) item has no item_id to
// match on, so it falls back to matching the same custom_name within the
// same household/group as this list; still best-effort, since two
// different custom items with the same typed name aren't provably the
// same product.
export async function fetchItemHistory({ itemId, customName, householdId, groupId }) {
  const baseColumns = 'quantity, unit, bought_at, brand_id, custom_brand_name, brands(name)';
  let query;

  if (itemId) {
    query = supabase
      .from('list_items')
      .select(baseColumns)
      .eq('item_id', itemId);
  } else if (customName && householdId) {
    query = supabase
      .from('list_items')
      .select(`${baseColumns}, lists!inner(household_id)`)
      .is('item_id', null)
      .ilike('custom_name', customName)
      .eq('lists.household_id', householdId);
  } else if (customName && groupId) {
    query = supabase
      .from('list_items')
      .select(`${baseColumns}, lists!inner(group_id)`)
      .is('item_id', null)
      .ilike('custom_name', customName)
      .eq('lists.group_id', groupId);
  } else {
    return null;
  }

  const { data, error } = await query
    .eq('status', 'bought')
    .not('bought_at', 'is', null)
    .order('bought_at', { ascending: false })
    .limit(50);
  if (error) throw error;

  const result = {
    timesBought: data ? data.length : 0,
    lastBoughtAt: null,
    lastQuantity: null,
    lastUnit: null,
    lastBrand: null,
    avgDaysBetween: null,
    lastPrice: null,
  };
  if (!data || data.length === 0) return result;

  const last = data[0];
  result.lastBoughtAt = last.bought_at;
  result.lastQuantity = last.quantity;
  result.lastUnit = last.unit;
  result.lastBrand = last.brands?.name || last.custom_brand_name || null;
  if (data.length > 1) {
    const oldest = new Date(data[data.length - 1].bought_at).getTime();
    const newest = new Date(data[0].bought_at).getTime();
    const days = (newest - oldest) / 86400000;
    result.avgDaysBetween = days > 0 ? Math.round(days / (data.length - 1)) : null;
  }

  if (itemId) {
    const { data: priceRows } = await supabase
      .from('price_entries')
      .select('unit_price, unit, store, recorded_at')
      .eq('item_id', itemId)
      .order('recorded_at', { ascending: false })
      .limit(1);
    if (priceRows && priceRows[0]) result.lastPrice = priceRows[0];
  }

  return result;
}

// ---------- Item preferences (remember last qty/unit/brand) ----------

export async function getItemPreference(householdId, itemId) {
  const { data, error } = await supabase
    .from('item_preferences')
    .select('*')
    .eq('household_id', householdId)
    .eq('item_id', itemId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function upsertItemPreference({ householdId, itemId, lastUnit, lastQuantity, lastBrandId }) {
  const { error } = await supabase.from('item_preferences').upsert(
    {
      household_id: householdId,
      item_id: itemId,
      last_unit: lastUnit ?? null,
      last_quantity: lastQuantity ?? null,
      last_brand_id: lastBrandId ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'household_id,item_id' }
  );
  if (error) throw error;
}

// ---------- Household members & invites ----------
//
// Every sign-in bootstraps its own solo household (ensureDefaultHousehold
// above). To actually share lists with someone, one person invites the
// other: generate an invite code, the other person redeems it via
// join_household_via_code. That no longer joins outright, though — it
// files a pending row in membership_requests (see migration
// 20261204030000) that the household's owner, or any admin/moderator from
// the Admin Portal, has to approve first. Once approved, the requester
// still has to explicitly switch to it (switchToApprovedHousehold below) —
// approval only creates the household_members row, it doesn't change
// anyone's default household out from under them.

// Just the household's own name — used to personalize the WhatsApp invite
// message ("<name> invited you to join \"<household>\" on Grocio") rather
// than the generic "my household" wording it used to say.
export async function fetchHouseholdName(householdId) {
  const { data, error } = await supabase.from('households').select('name').eq('id', householdId).single();
  if (error) throw error;
  return data.name;
}

export async function fetchHouseholdMembers(householdId) {
  const { data, error } = await supabase
    .from('household_members')
    .select('user_id, role, joined_at, profiles(display_name)')
    .eq('household_id', householdId)
    .order('joined_at');
  if (error) throw error;
  return data;
}

export async function getOrCreateHouseholdInviteCode(householdId) {
  const { data, error } = await supabase
    .from('households')
    .select('invite_code')
    .eq('id', householdId)
    .single();
  if (error) throw error;
  if (data.invite_code) return data.invite_code;

  const code = randomShareCode();
  // See getOrCreateShareCode above for why this reads back via
  // .select().single() instead of trusting the local `code` variable.
  const { data: updated, error: updateErr } = await supabase
    .from('households')
    .update({ invite_code: code })
    .eq('id', householdId)
    .select('invite_code')
    .single();
  if (updateErr) throw updateErr;
  return updated.invite_code;
}

export async function regenerateHouseholdInviteCode(householdId) {
  const code = randomShareCode();
  const { data, error } = await supabase
    .from('households')
    .update({ invite_code: code })
    .eq('id', householdId)
    .select('invite_code')
    .single();
  if (error) throw error;
  return data.invite_code;
}

export async function previewHouseholdInvite(code) {
  const normalized = code.trim().toUpperCase();
  const { data, error } = await supabase.rpc('household_name_for_invite_code', { code: normalized });
  if (error) throw error;
  if (!data) throw new Error('No household found with that invite code.');
  return data; // household name
}

// Queues a request to join the household behind the code — it does NOT
// switch anyone's default household anymore; that only happens once the
// request is approved and the requester calls switchToApprovedHousehold.
export async function joinHouseholdViaCode(code) {
  const normalized = code.trim().toUpperCase();
  const { data: householdId, error } = await supabase.rpc('join_household_via_code', { code: normalized });
  if (error) throw error;
  return householdId;
}

// ---------- Moderator-approved membership requests ----------

export async function fetchMyHouseholdRequests(userId) {
  const { data, error } = await supabase
    .from('membership_requests')
    .select('id, status, requested_at, decided_at, household_id, households(name)')
    .eq('user_id', userId)
    .not('household_id', 'is', null)
    .order('requested_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function fetchMyGroupRequests(userId) {
  const { data, error } = await supabase
    .from('membership_requests')
    .select('id, status, requested_at, decided_at, group_id, groups(name)')
    .eq('user_id', userId)
    .not('group_id', 'is', null)
    .order('requested_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Once a household join request shows status 'approved', the
// household_members row already exists (the approving RPC created it) —
// this just switches the requester's own default/primary household to it.
export async function switchToApprovedHousehold(householdId, userId) {
  const { error } = await supabase.from('profiles').update({ default_household_id: householdId }).eq('id', userId);
  if (error) throw error;
  return householdId;
}

export async function fetchPendingRequestsForHousehold(householdId) {
  const { data, error } = await supabase
    .from('membership_requests')
    // profiles!user_id disambiguates which FK to embed through: this table
    // has two FKs into profiles (user_id — the requester — and decided_by,
    // who approved/rejected it), so a bare "profiles(...)" is ambiguous to
    // PostgREST and errors with PGRST201 ("more than one relationship was
    // found"). That error was silently swallowed by the caller's
    // .catch(console.error), which is why pending requests stopped showing
    // up anywhere in the app without ever surfacing an error on screen.
    .select('id, status, requested_at, user_id, profiles!user_id(username, display_name)')
    .eq('household_id', householdId)
    .eq('status', 'pending')
    .order('requested_at');
  if (error) throw error;
  return data;
}

export async function fetchPendingRequestsForGroup(groupId) {
  const { data, error } = await supabase
    .from('membership_requests')
    .select('id, status, requested_at, user_id, profiles!user_id(username, display_name)')
    .eq('group_id', groupId)
    .eq('status', 'pending')
    .order('requested_at');
  if (error) throw error;
  return data;
}

// Every pending request across the whole app, for the Admin Portal —
// RLS (membership_requests' "visible" policy) only returns rows at all if
// the caller is staff (admin/moderator), so this is naturally scoped.
export async function fetchAllPendingRequests() {
  const { data, error } = await supabase
    .from('membership_requests')
    .select('id, status, requested_at, user_id, household_id, group_id, profiles!user_id(username, display_name), households(name), groups(name)')
    .eq('status', 'pending')
    .order('requested_at');
  if (error) throw error;
  return data;
}

// Every pending request THIS user can personally act on — the owner of a
// household, or the creator of a group — across every household/group
// they own, in one place. This is what powers the global "needs your
// approval" indicator (see PendingApprovalsBadge.js) so a request never
// just sits invisible unless its one specific household/group screen
// happens to get revisited.
export async function fetchMyPendingApprovals(userId) {
  const [{ data: ownedHouseholds, error: hErr }, { data: ownedGroups, error: gErr }] = await Promise.all([
    supabase.from('household_members').select('household_id').eq('user_id', userId).eq('role', 'owner'),
    supabase.from('groups').select('id').eq('created_by', userId),
  ]);
  if (hErr) throw hErr;
  if (gErr) throw gErr;

  const householdIds = (ownedHouseholds || []).map((h) => h.household_id);
  const groupIds = (ownedGroups || []).map((g) => g.id);
  if (householdIds.length === 0 && groupIds.length === 0) return [];

  const orParts = [];
  if (householdIds.length > 0) orParts.push(`household_id.in.(${householdIds.join(',')})`);
  if (groupIds.length > 0) orParts.push(`group_id.in.(${groupIds.join(',')})`);

  const { data, error } = await supabase
    .from('membership_requests')
    .select('id, status, requested_at, user_id, household_id, group_id, profiles!user_id(username, display_name), households(name), groups(name)')
    .eq('status', 'pending')
    .or(orParts.join(','))
    .order('requested_at');
  if (error) throw error;
  return data;
}

export async function approveMembershipRequest(requestId) {
  const { error } = await supabase.rpc('approve_membership_request', { request_id: requestId });
  if (error) throw error;
}

export async function rejectMembershipRequest(requestId) {
  const { error } = await supabase.rpc('reject_membership_request', { request_id: requestId });
  if (error) throw error;
}

// Leaving your current default household would otherwise strand you with no
// working household at all, so this immediately bootstraps a fresh solo one
// and switches your default to it in the same step.
export async function leaveHousehold(householdId, userId) {
  const { error } = await supabase
    .from('household_members')
    .delete()
    .eq('household_id', householdId)
    .eq('user_id', userId);
  if (error) throw error;

  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('default_household_id')
    .eq('id', userId)
    .single();
  if (profileErr) throw profileErr;

  if (profile.default_household_id === householdId) {
    return ensureDefaultHousehold(userId);
  }
  return profile.default_household_id;
}

export async function removeHouseholdMember(householdId, userId) {
  const { error } = await supabase
    .from('household_members')
    .delete()
    .eq('household_id', householdId)
    .eq('user_id', userId);
  if (error) throw error;
}

// ---------- Groups (shared lists across people/households, e.g. a potluck
// or event, without merging anyone's actual household) ----------

// Join requests land on GroupDetailScreen (see membership_requests
// migration), but a group's creator doesn't necessarily revisit that
// screen — unlike a household, which is the one screen its owner is on
// all the time, a group is easy to create and forget. Without a signal on
// the groups list itself, a request can sit "pending" indefinitely with
// nobody ever seeing it to approve or reject. So this also fetches how
// many requests are waiting on each group this user created, and
// GroupsScreen surfaces it as a badge right on the list.
export async function fetchMyGroups(userId) {
  const { data, error } = await supabase
    .from('group_members')
    .select('role, joined_at, groups(id, name, created_by, created_at, group_members(count))')
    .eq('user_id', userId)
    .order('joined_at');
  if (error) throw error;

  const rows = data.filter((r) => r.groups);
  const ownedGroupIds = rows.filter((r) => r.groups.created_by === userId).map((r) => r.groups.id);

  let pendingCountByGroup = new Map();
  if (ownedGroupIds.length > 0) {
    const { data: pendingRows, error: pendingErr } = await supabase
      .from('membership_requests')
      .select('group_id')
      .in('group_id', ownedGroupIds)
      .eq('status', 'pending');
    if (pendingErr) throw pendingErr;
    pendingCountByGroup = (pendingRows || []).reduce((map, r) => {
      map.set(r.group_id, (map.get(r.group_id) ?? 0) + 1);
      return map;
    }, new Map());
  }

  return rows.map((r) => ({
    ...r.groups,
    _role: r.role,
    _memberCount: r.groups.group_members?.[0]?.count ?? null,
    _pendingCount: pendingCountByGroup.get(r.groups.id) ?? 0,
    group_members: undefined,
  }));
}

export async function createGroup({ name, userId }) {
  const { data: group, error } = await supabase
    .from('groups')
    .insert({ name, created_by: userId })
    .select()
    .single();
  if (error) throw error;

  const { error: memberErr } = await supabase
    .from('group_members')
    .insert({ group_id: group.id, user_id: userId, role: 'contributor' });
  if (memberErr) throw memberErr;
  return group;
}

export async function fetchGroupMembers(groupId) {
  const { data, error } = await supabase
    .from('group_members')
    .select('user_id, role, joined_at, profiles(display_name)')
    .eq('group_id', groupId)
    .order('joined_at');
  if (error) throw error;
  return data;
}

export async function getOrCreateGroupInviteCode(groupId) {
  const { data, error } = await supabase.from('groups').select('invite_code').eq('id', groupId).single();
  if (error) throw error;
  if (data.invite_code) return data.invite_code;

  const code = randomShareCode();
  // See getOrCreateShareCode's comment (above, households section) for why
  // this reads the update back via .select().single() instead of trusting
  // the local `code` variable — this exact call used to fail silently
  // (groups had no RLS UPDATE policy at all: 20261205010000 added one)
  // and every group in production ended up with invite_code stuck at
  // null, which is why joining/previewing a group invite always failed.
  const { data: updated, error: updateErr } = await supabase
    .from('groups')
    .update({ invite_code: code })
    .eq('id', groupId)
    .select('invite_code')
    .single();
  if (updateErr) throw updateErr;
  return updated.invite_code;
}

export async function regenerateGroupInviteCode(groupId) {
  const code = randomShareCode();
  const { data, error } = await supabase
    .from('groups')
    .update({ invite_code: code })
    .eq('id', groupId)
    .select('invite_code')
    .single();
  if (error) throw error;
  return data.invite_code;
}

export async function previewGroupInvite(code) {
  const normalized = code.trim().toUpperCase();
  const { data, error } = await supabase.rpc('group_name_for_invite_code', { code: normalized });
  if (error) throw error;
  if (!data) throw new Error('No group found with that invite code.');
  return data; // group name
}

// Queues a request to join the group behind the code (see
// join_household_via_code's comment above — same moderator-approval
// pattern). Once approved, the group just shows up in fetchMyGroups next
// time it's reloaded; there's no separate "default group" to switch to.
export async function joinGroupViaCode(code) {
  const normalized = code.trim().toUpperCase();
  const { data: groupId, error } = await supabase.rpc('join_group_via_code', { code: normalized });
  if (error) throw error;
  return groupId;
}

export async function leaveGroup(groupId, userId) {
  const { error } = await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', userId);
  if (error) throw error;
}

export async function removeGroupMember(groupId, userId) {
  const { error } = await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', userId);
  if (error) throw error;
}

// ---------- Admin Portal ----------
//
// Gated client-side on fetchMyRole returning 'admin' or 'moderator' (the
// Admin Portal entry in the burger menu only shows up then), and gated
// for real by RLS/RPC authorization on every call below — a non-staff user
// hitting these directly gets an empty read or a rejected write either way.

// ---------- Feedback (burger menu -> "Feedback"; staff see it all under
// the Admin Portal) ----------
export async function submitFeedback(userId, message) {
  const { error } = await supabase.from('feedback').insert({ user_id: userId, message: message.trim() });
  if (error) throw error;
}

// Staff-only in practice (RLS: a non-staff caller only ever gets their own
// rows back here, never anyone else's), newest first.
export async function fetchAllFeedback() {
  const { data, error } = await supabase
    .from('feedback')
    .select('id, message, created_at, profiles(display_name, username)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function fetchMyRole(userId) {
  const { data, error } = await supabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data?.role ?? null; // 'admin' | 'moderator' | null
}

// All profiles visible to staff (RLS's "profiles staff read" policy), with
// an optional search. Matches on username OR display name — new signups no
// longer have a username (the public Create Account form doesn't collect
// one anymore), so a username-only search would silently miss them.
// Role management is admin-only, so the caller also needs fetchUserRoles
// to know who already has one.
export async function fetchAllProfiles(search) {
  let q = supabase
    .from('profiles')
    .select('id, username, display_name, email, disabled, default_household_id, created_at')
    .order('created_at', { ascending: false });
  if (search?.trim()) {
    const term = search.trim();
    q = q.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`);
  }
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

export async function fetchUserRoles() {
  const { data, error } = await supabase.from('user_roles').select('user_id, role');
  if (error) throw error;
  return data;
}

// role: 'admin' | 'moderator' | null (null revokes whatever role they had).
// Admin-only — enforced by RLS on user_roles (migration 20261204030000).
export async function setUserRole(userId, role) {
  if (role === null) {
    const { error } = await supabase.from('user_roles').delete().eq('user_id', userId);
    if (error) throw error;
    return;
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('user_roles')
    .upsert({ user_id: userId, role, granted_by: user?.id ?? null }, { onConflict: 'user_id' });
  if (error) throw error;
}

// Admin-only — the RPC itself checks is_admin() and raises if not.
export async function setUserDisabled(userId, disabled) {
  const { error } = await supabase.rpc('admin_set_disabled', { target_user: userId, is_disabled: disabled });
  if (error) throw error;
}

async function callAdminFunction(name, body) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('Not signed in.');
  const res = await fetch(`${SUPABASE_FUNCTIONS_URL}/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(body),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(payload.error || `Request failed (${res.status})`);
  return payload;
}

// Creates a brand-new account outright (pre-confirmed) — needs the service
// role, hence the Edge Function rather than a plain RPC. Admin-only; the
// function re-checks is_admin() server-side regardless of what the client
// thinks.
export async function adminCreateUser({ username, email, password, displayName }) {
  return callAdminFunction('admin-create-user', { username, email, password, displayName });
}

// Permanently deletes the account (cascades to profile, memberships, roles,
// pending requests, etc.) — also needs the service role. There is no undo.
export async function adminDeleteUser(userId) {
  return callAdminFunction('admin-delete-user', { userId });
}
