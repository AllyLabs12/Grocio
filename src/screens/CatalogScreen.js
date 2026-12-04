import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import {
  fetchCatalogForBuilder,
  createHouseholdCategory,
  createHouseholdItem,
  updateCatalogItem,
  deleteCatalogItem,
  updateCatalogCategory,
  deleteCatalogCategory,
  getOrCreateShareCode,
  regenerateShareCode,
  previewImport,
  applyImport,
} from '../lib/data.js';
import { allowedUnitsFor } from '../lib/units.js';

export function CatalogScreen({ nav, householdId, user }) {
  const [catalog, setCatalog] = useState(null);
  const [expanded, setExpanded] = useState(() => new Set());
  const [editingItem, setEditingItem] = useState(null); // { item, categoryId } | null
  const [addingItemTo, setAddingItemTo] = useState(null); // categoryId | null
  const [newItemForm, setNewItemForm] = useState({ name: '', unit: '' });
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const [shareCode, setShareCode] = useState('');
  const [importCode, setImportCode] = useState('');
  const [importDiff, setImportDiff] = useState(null);
  // What the person has actually chosen to bring in, out of everything the
  // diff found — defaults to "everything", but every category/item/change
  // can be unchecked individually before confirming (see the checklist
  // below). { categories: Set<id>, items: Set<id>, overrides: Set<item_id> }
  const [importSelection, setImportSelection] = useState(null);
  const [importBusy, setImportBusy] = useState(false);
  const [toast, setToast] = useState('');

  const reload = () => fetchCatalogForBuilder(householdId).then(setCatalog).catch(console.error);
  useEffect(() => { reload(); }, [householdId]);
  useEffect(() => { getOrCreateShareCode(householdId).then(setShareCode).catch(console.error); }, [householdId]);

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1600); };

  const toggleExpand = (catId) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(catId) ? next.delete(catId) : next.add(catId);
      return next;
    });
  };

  const saveCategoryName = async (category, name) => {
    if (!name.trim() || name.trim() === category.name) return;
    await updateCatalogCategory({ householdId, category, patch: { name: name.trim() } });
    flash('Category updated');
    reload();
  };

  const removeCategory = async (category) => {
    if (!window.confirm(`${category._own ? 'Delete' : 'Hide'} category "${category.name}"?`)) return;
    await deleteCatalogCategory({ householdId, category });
    flash(category._own ? 'Category deleted' : 'Category hidden');
    reload();
  };

  const startAddItem = (categoryId) => {
    setAddingItemTo(categoryId);
    setNewItemForm({ name: '', unit: '' });
  };

  const submitAddItem = async (category) => {
    if (!newItemForm.name.trim()) return;
    await createHouseholdItem({
      name: newItemForm.name.trim(),
      categoryId: category.id,
      defaultUnit: newItemForm.unit || null,
      householdId,
      userId: user.id,
    });
    setAddingItemTo(null);
    flash('Item added');
    reload();
  };

  const submitAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    await createHouseholdCategory({ name: newCategoryName.trim(), householdId });
    setNewCategoryName('');
    setAddingCategory(false);
    flash('Category added');
    reload();
  };

  const startEdit = (item, categoryId) => setEditingItem({ item: { ...item }, categoryId });

  const saveEdit = async () => {
    const { item, categoryId } = editingItem;
    await updateCatalogItem({
      householdId,
      item,
      patch: { name: item.name, category_id: categoryId, default_unit: item.default_unit || null },
    });
    setEditingItem(null);
    flash('Item updated');
    reload();
  };

  const removeItem = async (item) => {
    if (!window.confirm(`${item._own ? 'Delete' : 'Hide'} "${item.name}"?`)) return;
    await deleteCatalogItem({ householdId, item });
    flash(item._own ? 'Item deleted' : 'Item hidden');
    reload();
  };

  const copyShareCode = async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
      flash('Share code copied');
    } catch {
      flash(shareCode);
    }
  };

  const doRegenerate = async () => {
    if (!window.confirm('Regenerate your share code? Anyone with the old code will no longer be able to import from you.')) return;
    const code = await regenerateShareCode(householdId);
    setShareCode(code);
    flash('New share code generated');
  };

  const doPreviewImport = async () => {
    if (!importCode.trim()) return;
    setImportBusy(true);
    setImportDiff(null);
    setImportSelection(null);
    try {
      const diff = await previewImport(importCode, householdId);
      setImportDiff(diff);
      // Default: everything found is selected — unchecking is the
      // exception, not something you have to opt into to get anything.
      setImportSelection({
        categories: new Set(diff.newCategories.map((c) => c.id)),
        items: new Set(diff.newItems.map((it) => it.id)),
        overrides: new Set(diff.overridesToApply.map((ov) => ov.item_id)),
      });
    } catch (err) {
      alert(err.message || 'Could not look up that code');
    } finally {
      setImportBusy(false);
    }
  };

  // A new item that belongs to a *new* category can't be imported without
  // that category — there'd be nothing on my side for it to point at.
  // Unchecking the category drops any of its new items from the
  // selection too, rather than leaving them checked-but-impossible.
  const newCategoryIds = importDiff ? new Set(importDiff.newCategories.map((c) => c.id)) : new Set();

  const toggleImportCategory = (catId) => {
    setImportSelection((sel) => {
      const categories = new Set(sel.categories);
      const items = new Set(sel.items);
      if (categories.has(catId)) {
        categories.delete(catId);
        importDiff.newItems
          .filter((it) => it.category_id === catId)
          .forEach((it) => items.delete(it.id));
      } else {
        categories.add(catId);
      }
      return { ...sel, categories, items };
    });
  };

  const toggleImportItem = (item) => {
    if (newCategoryIds.has(item.category_id) && !importSelection.categories.has(item.category_id)) return; // see note above
    setImportSelection((sel) => {
      const items = new Set(sel.items);
      items.has(item.id) ? items.delete(item.id) : items.add(item.id);
      return { ...sel, items };
    });
  };

  const toggleImportOverride = (itemId) => {
    setImportSelection((sel) => {
      const overrides = new Set(sel.overrides);
      overrides.has(itemId) ? overrides.delete(itemId) : overrides.add(itemId);
      return { ...sel, overrides };
    });
  };

  const setImportSelectionAll = (on) => {
    setImportSelection(
      on
        ? {
            categories: new Set(importDiff.newCategories.map((c) => c.id)),
            items: new Set(importDiff.newItems.map((it) => it.id)),
            overrides: new Set(importDiff.overridesToApply.map((ov) => ov.item_id)),
          }
        : { categories: new Set(), items: new Set(), overrides: new Set() }
    );
  };

  const importSelectionCount = importSelection
    ? importSelection.categories.size + importSelection.items.size + importSelection.overrides.size
    : 0;

  // A short, human description of what a shared override would actually
  // change for me — not just "N item changes" but which field and to what.
  const describeOverride = (ov) => {
    const parts = [];
    const mine = ov.myCurrent;
    if (ov.override_name != null && ov.override_name !== mine?.name) {
      parts.push(`rename to "${ov.override_name}"`);
    }
    if (ov.override_unit != null && ov.override_unit !== mine?.default_unit) {
      parts.push(`unit → ${ov.override_unit}`);
    }
    if (ov.override_category_id != null && ov.override_category_id !== mine?.category_id) {
      parts.push('move to a different category');
    }
    if (ov.hidden) parts.push('hide it');
    return parts.length > 0 ? parts.join(', ') : 'minor change';
  };

  const confirmImport = async () => {
    setImportBusy(true);
    try {
      const selectedDiff = {
        newCategories: importDiff.newCategories.filter((c) => importSelection.categories.has(c.id)),
        newItems: importDiff.newItems.filter((it) => importSelection.items.has(it.id)),
        overridesToApply: importDiff.overridesToApply.filter((ov) => importSelection.overrides.has(ov.item_id)),
      };
      await applyImport({ diff: selectedDiff, myHouseholdId: householdId });
      const total = selectedDiff.newCategories.length + selectedDiff.newItems.length + selectedDiff.overridesToApply.length;
      flash(`Imported ${total} change${total === 1 ? '' : 's'}`);
      setImportDiff(null);
      setImportSelection(null);
      setImportCode('');
      reload();
    } catch (err) {
      alert(err.message || 'Import failed');
    } finally {
      setImportBusy(false);
    }
  };

  if (!catalog) {
    return html`<div class="app-shell"><div class="content"><p>Loading…</p></div></div>`;
  }

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Master List Builder</h1>
      </div>
      <div class="content">
        <div class="card">
          <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Share your catalog</div>
          <p class="hint">Give this code to another Grocio household so they can import your custom categories, items, and edits.</p>
          <div class="btn-row" style=${{ marginTop: 6 }}>
            <input type="text" readOnly value=${shareCode} onClick=${copyShareCode} style=${{ flex: 2, textAlign: 'center', fontWeight: 700, letterSpacing: '2px' }} />
            <button class="btn btn-secondary" onClick=${copyShareCode}>Copy</button>
          </div>
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${doRegenerate}>Regenerate code</button>
        </div>

        <div class="card">
          <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Import from another household</div>
          <div class="btn-row">
            <input
              type="text"
              placeholder="Enter their share code"
              value=${importCode}
              onInput=${(e) => setImportCode(e.target.value)}
              style=${{ flex: 2 }}
            />
            <button class="btn btn-primary" onClick=${doPreviewImport} disabled=${importBusy || !importCode.trim()}>
              ${importBusy ? '…' : 'Preview'}
            </button>
          </div>

          ${importDiff && importSelection && html`
            <div style=${{ marginTop: 12 }}>
              <p><strong>${importDiff.sourceName}</strong>'s catalog:</p>
              ${importDiff.isEmpty
                ? html`<p class="hint">Nothing new to import — your catalog already covers everything they've customized.</p>`
                : html`
                  <div class="btn-row" style=${{ marginTop: 0, marginBottom: 4 }}>
                    <button class="note-toggle" style=${{ fontSize: 13 }} onClick=${() => setImportSelectionAll(true)}>Select all</button>
                    <button class="note-toggle" style=${{ fontSize: 13 }} onClick=${() => setImportSelectionAll(false)}>Select none</button>
                  </div>

                  ${importDiff.newCategories.length > 0 && html`
                    <div class="hint" style=${{ fontWeight: 700, margin: '10px 0 2px' }}>New categories</div>
                    ${importDiff.newCategories.map((c) => html`
                      <label class="item-row" key=${c.id} style=${{ padding: '6px 4px' }}>
                        <input type="checkbox" checked=${importSelection.categories.has(c.id)} onChange=${() => toggleImportCategory(c.id)} />
                        <span style=${{ marginLeft: 10 }}>${c.name}</span>
                      </label>
                    `)}
                  `}

                  ${importDiff.newItems.length > 0 && html`
                    <div class="hint" style=${{ fontWeight: 700, margin: '10px 0 2px' }}>New items</div>
                    ${importDiff.newItems.map((it) => {
                      const blockedByCategory = newCategoryIds.has(it.category_id) && !importSelection.categories.has(it.category_id);
                      return html`
                        <label class="item-row" key=${it.id} style=${{ padding: '6px 4px', opacity: blockedByCategory ? 0.5 : 1 }}>
                          <input
                            type="checkbox"
                            checked=${importSelection.items.has(it.id)}
                            disabled=${blockedByCategory}
                            onChange=${() => toggleImportItem(it)}
                          />
                          <span style=${{ marginLeft: 10 }}>
                            ${it.name}
                            ${blockedByCategory && html`<span class="hint" style=${{ fontSize: 12 }}> — needs its new category checked above</span>`}
                          </span>
                        </label>
                      `;
                    })}
                  `}

                  ${importDiff.overridesToApply.length > 0 && html`
                    <div class="hint" style=${{ fontWeight: 700, margin: '10px 0 2px' }}>Item changes</div>
                    ${importDiff.overridesToApply.map((ov) => html`
                      <label class="item-row" key=${ov.item_id} style=${{ padding: '6px 4px' }}>
                        <input type="checkbox" checked=${importSelection.overrides.has(ov.item_id)} onChange=${() => toggleImportOverride(ov.item_id)} />
                        <span style=${{ marginLeft: 10 }}>
                          <strong>${ov.itemName}</strong>: ${describeOverride(ov)}
                        </span>
                      </label>
                    `)}
                  `}
                `}
              <div class="btn-row">
                <button class="btn btn-secondary" onClick=${() => { setImportDiff(null); setImportSelection(null); }}>Cancel</button>
                ${!importDiff.isEmpty && html`<button class="btn btn-primary" onClick=${confirmImport} disabled=${importBusy || importSelectionCount === 0}>${importBusy ? 'Importing…' : `Import ${importSelectionCount} selected`}</button>`}
              </div>
            </div>
          `}
        </div>

        <div class="hint" style=${{ fontWeight: 700, margin: '16px 0 4px' }}>Categories & items</div>

        ${catalog.map((cat) => html`
          <div class="card" key=${cat.id}>
            <div class="category-row" style=${{ borderBottom: 'none', padding: '4px 0', cursor: 'pointer' }} onClick=${() => toggleExpand(cat.id)}>
              <span>
                ${cat.name} ${cat._own && html`<span class="badge">yours</span>`}
                <span class="hint"> (${cat.items.length})</span>
              </span>
              <span class="count">${expanded.has(cat.id) ? '▾' : '›'}</span>
            </div>

            ${expanded.has(cat.id) && html`
              <div>
                <div class="btn-row" style=${{ margin: '6px 0' }}>
                  <button class="btn btn-secondary" onClick=${(e) => { e.stopPropagation(); const name = window.prompt('Rename category', cat.name); if (name) saveCategoryName(cat, name); }}>Rename</button>
                  <button class="btn btn-secondary" onClick=${(e) => { e.stopPropagation(); removeCategory(cat); }}>${cat._own ? 'Delete' : 'Hide'}</button>
                </div>

                ${cat.items.map((item) => {
                  const isEditing = editingItem?.item.id === item.id;
                  if (isEditing) {
                    const unitOptions = allowedUnitsFor(null, cat);
                    return html`
                      <div class="item-row" key=${item.id} style=${{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                        <input
                          type="text"
                          value=${editingItem.item.name}
                          onInput=${(e) => setEditingItem({ ...editingItem, item: { ...editingItem.item, name: e.target.value } })}
                        />
                        <select
                          value=${editingItem.item.default_unit ?? ''}
                          onChange=${(e) => setEditingItem({ ...editingItem, item: { ...editingItem.item, default_unit: e.target.value } })}
                        >
                          <option value="">No default unit</option>
                          ${unitOptions.map((u) => html`<option value=${u} key=${u}>${u}</option>`)}
                        </select>
                        <div class="btn-row">
                          <button class="btn btn-secondary" onClick=${() => setEditingItem(null)}>Cancel</button>
                          <button class="btn btn-primary" onClick=${saveEdit}>Save</button>
                        </div>
                      </div>
                    `;
                  }
                  return html`
                    <div class="item-row" key=${item.id}>
                      <label style=${{ flex: 1 }}>
                        ${item.name} ${item._own && html`<span class="badge">yours</span>`} ${item._overridden && html`<span class="hint">· edited</span>`}
                        ${item.default_unit && html`<span class="hint"> · ${item.default_unit}</span>`}
                      </label>
                      <button class="icon-btn" onClick=${() => startEdit(item, cat.id)}>✎</button>
                      <button class="icon-btn" onClick=${() => removeItem(item)}>✕</button>
                    </div>
                  `;
                })}

                ${addingItemTo === cat.id
                  ? html`
                    <div class="item-row" style=${{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                      <input
                        type="text"
                        autoFocus
                        placeholder="Item name"
                        value=${newItemForm.name}
                        onInput=${(e) => setNewItemForm({ ...newItemForm, name: e.target.value })}
                      />
                      <select value=${newItemForm.unit} onChange=${(e) => setNewItemForm({ ...newItemForm, unit: e.target.value })}>
                        <option value="">No default unit</option>
                        ${allowedUnitsFor(null, cat).map((u) => html`<option value=${u} key=${u}>${u}</option>`)}
                      </select>
                      <div class="btn-row">
                        <button class="btn btn-secondary" onClick=${() => setAddingItemTo(null)}>Cancel</button>
                        <button class="btn btn-primary" onClick=${() => submitAddItem(cat)}>Add</button>
                      </div>
                    </div>
                  `
                  : html`<button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => startAddItem(cat.id)}>+ Add item</button>`}
              </div>
            `}
          </div>
        `)}

        ${addingCategory
          ? html`<div class="card">
              <input type="text" autoFocus placeholder="Category name" value=${newCategoryName} onInput=${(e) => setNewCategoryName(e.target.value)} />
              <div class="btn-row" style=${{ marginTop: 8 }}>
                <button class="btn btn-secondary" onClick=${() => setAddingCategory(false)}>Cancel</button>
                <button class="btn btn-primary" onClick=${submitAddCategory}>Add category</button>
              </div>
            </div>`
          : html`<button class="btn btn-secondary" onClick=${() => setAddingCategory(true)}>+ Add category</button>`}
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
