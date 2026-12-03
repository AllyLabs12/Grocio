import { supabase } from './supabaseClient.js';

// ---------- Auth ----------

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthChange(cb) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session));
  return () => data.subscription.unsubscribe();
}

export async function sendMagicLink(email) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin },
  });
  if (error) throw error;
}

export async function signOut() {
  await supabase.auth.signOut();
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

// ---------- Categories & items (shared catalog) ----------

export async function fetchCategories() {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, sort_order')
    .order('sort_order');
  if (error) throw error;
  return data;
}

export async function fetchItemsByCategory(categoryId) {
  const { data, error } = await supabase
    .from('items')
    .select('id, name, default_unit, category_id')
    .eq('category_id', categoryId)
    .order('name');
  if (error) throw error;
  return data;
}

export async function searchItems(query) {
  const { data, error } = await supabase
    .from('items')
    .select('id, name, default_unit, category_id, categories(name)')
    .ilike('name', `%${query}%`)
    .order('name')
    .limit(30);
  if (error) throw error;
  return data;
}

export async function createCustomItem({ name, categoryId, defaultUnit, userId }) {
  const { data, error } = await supabase
    .from('items')
    .insert({ name, category_id: categoryId, default_unit: defaultUnit, created_by: userId })
    .select()
    .single();
  if (error) throw error;
  return data;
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

export async function fetchLists(householdId) {
  const { data, error } = await supabase
    .from('lists')
    .select('id, name, list_type, status, created_at, cycle_label')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function createList({ name, listType, householdId, userId, cycleLabel }) {
  const { data, error } = await supabase
    .from('lists')
    .insert({
      name,
      list_type: listType,
      household_id: householdId,
      created_by: userId,
      cycle_label: cycleLabel ?? null,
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
       quantity, unit, note, status,
       items(name, default_unit),
       categories(name, sort_order),
       brands(name)`
    )
    .eq('list_id', listId)
    .order('created_at');
  if (error) throw error;
  return data;
}

export async function addItemsToList(listId, items) {
  // items: [{ item_id, custom_name, category_id, unit }]
  const rows = items.map((it) => ({
    list_id: listId,
    item_id: it.item_id ?? null,
    custom_name: it.custom_name ?? null,
    category_id: it.category_id ?? null,
    unit: it.unit ?? null,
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

export async function toggleBought(id, currentStatus) {
  return updateListItem(id, { status: currentStatus === 'bought' ? 'pending' : 'bought' });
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
