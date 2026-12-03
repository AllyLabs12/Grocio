import React, { useEffect, useMemo, useState } from 'react';
import { html } from '../lib/html.js';
import {
  fetchCategories,
  fetchItemsByCategory,
  searchItems,
  createCustomItem,
  addItemsToList,
} from '../lib/data.js';

export function AddItemsScreen({ nav, householdId, user, list }) {
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null); // category object or null
  const [categoryItems, setCategoryItems] = useState([]);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selected, setSelected] = useState(() => new Map()); // key -> { item_id, custom_name, category_id, unit, name }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchCategories().then(setCategories).catch(console.error);
  }, []);

  useEffect(() => {
    if (activeCategory) {
      fetchItemsByCategory(activeCategory.id).then(setCategoryItems).catch(console.error);
    }
  }, [activeCategory?.id]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(() => {
      searchItems(q).then(setSearchResults).catch(console.error);
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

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

  const addCustom = async () => {
    const name = query.trim();
    if (!name) return;
    try {
      const catId = activeCategory?.id ?? categories.find((c) => c.name === 'Other')?.id ?? null;
      const created = await createCustomItem({ name, categoryId: catId, defaultUnit: null, userId: user.id });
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
    } catch (err) {
      alert(err.message || 'Could not add item');
    }
  };

  const confirmAdd = async () => {
    if (selected.size === 0) return;
    setSaving(true);
    try {
      await addItemsToList(list.id, Array.from(selected.values()));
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
              </label>
            </div>
          `
        )}
        ${searchResults.length === 0 &&
          html`<div class="card">
            <p>No match for "<strong>${query}</strong>".</p>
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
              <label for=${`c-${it.id}`}>${it.name}</label>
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
              <span>${c.name}</span>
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
        ${selectedCount > 0 &&
          html`<div class="selected-bar" onClick=${confirmAdd}>
            <span>${selectedCount} item${selectedCount > 1 ? 's' : ''} selected</span>
            <span>${saving ? 'Adding…' : `Add →`}</span>
          </div>`}
      </div>
    </div>
  `;
}
