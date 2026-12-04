import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import {
  fetchCategories,
  fetchItemsByCategory,
  searchItems,
  createCustomItem,
  addItemsToList,
  fetchGroupMembers,
} from '../lib/data.js';
import { allowedUnitsFor } from '../lib/units.js';

export function AddItemsScreen({ nav, user, list }) {
  // A list belongs to exactly one of a household or a group. For a
  // group-scoped list there's no household catalog to draw on, so this
  // resolves to null and the catalog functions fall back to the global
  // (shared) catalog only.
  const householdId = list.household_id ?? null;
  const groupId = list.group_id ?? null;
  const [categories, setCategories] = useState([]);
  // Group lists only: who these items are being added for (sign-up-sheet
  // style "who's bringing what" — see product-plan.md §4 Phase 2).
  // Defaults to unassigned; the person adding can leave it that way or
  // hand the item to a specific member right here.
  const [groupMembers, setGroupMembers] = useState([]);
  const [assignedTo, setAssignedTo] = useState('');
  const [activeCategory, setActiveCategory] = useState(null); // category object or null
  const [categoryItems, setCategoryItems] = useState([]);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selected, setSelected] = useState(() => new Map()); // key -> { item_id, custom_name, category_id, unit, name }
  const [saving, setSaving] = useState(false);

  // New-custom-item form state (shown inline when a search has no match)
  const [newItemCategoryId, setNewItemCategoryId] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('');

  useEffect(() => {
    fetchCategories(householdId).then(setCategories).catch(console.error);
  }, [householdId]);

  useEffect(() => {
    if (groupId) fetchGroupMembers(groupId).then(setGroupMembers).catch(console.error);
  }, [groupId]);

  useEffect(() => {
    if (activeCategory) {
      fetchItemsByCategory(activeCategory.id, householdId).then(setCategoryItems).catch(console.error);
    }
  }, [activeCategory?.id, householdId]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(() => {
      searchItems(q, householdId).then(setSearchResults).catch(console.error);
    }, 200);
    return () => clearTimeout(t);
  }, [query, householdId]);

  useEffect(() => {
    // Default the new-item category to wherever the user already is, or "Other"
    const fallback = categories.find((c) => c.name === 'Other');
    setNewItemCategoryId(activeCategory?.id ?? fallback?.id ?? categories[0]?.id ?? '');
  }, [activeCategory?.id, categories]);

  const toggle = (it, categoryId) => {
    setSelected((prev) => {
      const next = new Map(prev);
      const key = it.id;
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.set(key, {
          item_id: it.id,
          custom_name: null,
          category_id: it.category_id ?? categoryId,
          unit: it.default_unit ?? null,
          name: it.name,
        });
      }
      return next;
    });
  };

  const newItemCategory = categories.find((c) => c.id === newItemCategoryId);
  const newItemUnitOptions = allowedUnitsFor(null, newItemCategory);

  const addCustom = async () => {
    const name = query.trim();
    if (!name) return;
    try {
      const created = await createCustomItem({
        name,
        categoryId: newItemCategoryId || null,
        defaultUnit: newItemUnit || null,
        userId: user.id,
        householdId,
      });
      setSelected((prev) => {
        const next = new Map(prev);
        next.set(created.id, {
          item_id: created.id,
          custom_name: null,
          category_id: created.category_id,
          unit: created.default_unit,
          name: created.name,
        });
        return next;
      });
      setQuery('');
      setNewItemUnit('');
    } catch (err) {
      alert(err.message || 'Could not add item');
    }
  };

  const confirmAdd = async () => {
    if (selected.size === 0) return;
    setSaving(true);
    try {
      await addItemsToList(list.id, Array.from(selected.values()), {
        addedBy: user.id,
        assignedTo: assignedTo || null,
      });
      nav.replace('listDetail', { list });
    } catch (err) {
      alert(err.message || 'Could not add items');
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = selected.size;
  const showingSearch = query.trim().length > 0;

  let body;
  if (showingSearch) {
    body = html`
      <div>
        ${searchResults.map(
          (it) => html`
            <div class="item-row" key=${it.id}>
              <input
                type="checkbox"
                id=${`i-${it.id}`}
                checked=${selected.has(it.id)}
                onChange=${() => toggle(it, it.category_id)}
              />
              <label for=${`i-${it.id}`}>
                ${it.name}
                ${it.categories?.name && html`<span class="hint"> · ${it.categories.name}</span>`}
                ${it._own && html`<span class="hint"> · yours</span>`}
              </label>
            </div>
          `
        )}
        ${searchResults.length === 0 &&
          html`<div class="card">
            <p>No match for "<strong>${query}</strong>".</p>
            <label class="hint">Category</label>
            <select value=${newItemCategoryId} onChange=${(e) => { setNewItemCategoryId(e.target.value); setNewItemUnit(''); }}>
              ${categories.map((c) => html`<option value=${c.id} key=${c.id}>${c.name}</option>`)}
            </select>
            <div style=${{ height: '8px' }} />
            <label class="hint">Unit (optional)</label>
            <select value=${newItemUnit} onChange=${(e) => setNewItemUnit(e.target.value)}>
              <option value="">No default unit</option>
              ${newItemUnitOptions.map((u) => html`<option value=${u} key=${u}>${u}</option>`)}
            </select>
            <div style=${{ height: '12px' }} />
            <button class="btn btn-secondary" onClick=${addCustom}>+ Add "${query}" as a new item</button>
          </div>`}
      </div>
    `;
  } else if (activeCategory) {
    body = html`
      <div>
        <div class="category-row" onClick=${() => setActiveCategory(null)} style=${{ cursor: 'pointer' }}>
          <span>← ${activeCategory.name}</span>
        </div>
        ${categoryItems.map(
          (it) => html`
            <div class="item-row" key=${it.id}>
              <input
                type="checkbox"
                id=${`c-${it.id}`}
                checked=${selected.has(it.id)}
                onChange=${() => toggle(it, activeCategory.id)}
              />
              <label for=${`c-${it.id}`}>${it.name}${it._own && html` <span class="hint">· yours</span>`}</label>
            </div>
          `
        )}
      </div>
    `;
  } else {
    body = html`
      <div>
        ${categories.map(
          (c) => html`
            <div class="category-row" key=${c.id} onClick=${() => setActiveCategory(c)}>
              <span>${c.name}${c._own && html` <span class="hint">· yours</span>`}</span>
              <span class="count">›</span>
            </div>
          `
        )}
      </div>
    `;
  }

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => (activeCategory ? setActiveCategory(null) : nav.pop())}>←</button>
        <h1>Add items</h1>
      </div>
      <div class="content">
        <div class="search-bar">
          <input
            type="text"
            placeholder="Search any item…"
            value=${query}
            onInput=${(e) => setQuery(e.target.value)}
          />
        </div>
        ${body}
        ${selectedCount > 0 && groupId &&
          html`<div class="card" style=${{ marginTop: 10 }} onClick=${(e) => e.stopPropagation()}>
            <label class="hint">Assign to</label>
            <select value=${assignedTo} onChange=${(e) => setAssignedTo(e.target.value)}>
              <option value="">Unassigned</option>
              ${groupMembers.map((m) => html`<option value=${m.user_id} key=${m.user_id}>${m.profiles?.display_name || 'Member'}${m.user_id === user.id ? ' (you)' : ''}</option>`)}
            </select>
          </div>`}
        ${selectedCount > 0 &&
          html`<div class="selected-bar" onClick=${confirmAdd}>
            <span>${selectedCount} item${selectedCount > 1 ? 's' : ''} selected</span>
            <span>${saving ? 'Adding…' : `Add →`}</span>
          </div>`}
      </div>
    </div>
  `;
}
