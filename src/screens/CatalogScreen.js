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

  // Bulk move: select items across one or more (expanded) categories, then
  // move them all to a different existing category or a brand-new one.
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState(() => new Map()); // id -> item
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState('');
  const [moveNewName, setMoveNewName] = useState('');
  const [moveBusy, setMoveBusy] = useState(false);

  const [shareCode, setShareCode] = useState('');
  const [importCode, setImportCode] = useState('');
  const [importDiff, setImportDiff] = useState(null);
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

  const toggleSelectMode = () => {
    setSelectMode((prev) => !prev);
    setSelected(new Map());
    setMoveOpen(false);
  };

  const toggleSelected = (item) => {
    setSelected((prev) => {
      const next = new Map(prev);
      next.has(item.id) ? next.delete(item.id) : next.set(item.id, item);
      return next;
    });
  };

  const openMove = () => {
    setMoveTarget('');
    setMoveNewName('');
    setMoveOpen(true);
  };

  const confirmMove = async () => {
    if (moveTarget === '__new__' ? !moveNewName.trim() : !moveTarget) return;
    setMoveBusy(true);
    try {
      let targetId = moveTarget;
      let targetName;
      if (moveTarget === '__new__') {
        const created = await createHouseholdCategory({ name: moveNewName.trim(), householdId });
        targetId = created.id;
        targetName = created.name;
      } else {
        targetName = catalog.find((c) => c.id === moveTarget)?.name;
      }
      const items = Array.from(selected.values());
      for (const item of items) {
        await updateCatalogItem({ householdId, item, patch: { category_id: targetId } });
      }
      flash(`Moved ${items.length} item${items.length === 1 ? '' : 's'} to ${targetName}`);
      setMoveOpen(false);
      setSelectMode(false);
      setSelected(new Map());
      reload();
    } catch (err) {
      alert(err.message || 'Could not move items');
    } finally {
      setMoveBusy(false);
    }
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
    try {
      const diff = await previewImport(importCode, householdId);
      setImportDiff(diff);
    } catch (err) {
      alert(err.message || 'Could not look up that code');
    } finally {
      setImportBusy(false);
    }
  };

  const confirmImport = async () => {
    setImportBusy(true);
    try {
      await applyImport({ diff: importDiff, myHouseholdId: householdId });
      flash('Imported');
      setImportDiff(null);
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

          ${importDiff && html`
            <div style=${{ marginTop: 12 }}>
              <p><strong>${importDiff.sourceName}</strong>'s catalog:</p>
              ${importDiff.isEmpty
                ? html`<p class="hint">Nothing new to import — your catalog already covers everything they've customized.</p>`
                : html`
                  <ul style=${{ paddingLeft: 18, margin: '8px 0' }}>
                    ${importDiff.newCategories.length > 0 && html`<li>${importDiff.newCategories.length} new categor${importDiff.newCategories.length === 1 ? 'y' : 'ies'}: ${importDiff.newCategories.map((c) => c.name).join(', ')}</li>`}
                    ${importDiff.newItems.length > 0 && html`<li>${importDiff.newItems.length} new item${importDiff.newItems.length === 1 ? '' : 's'}: ${importDiff.newItems.map((i) => i.name).join(', ')}</li>`}
                    ${importDiff.overridesToApply.length > 0 && html`<li>${importDiff.overridesToApply.length} item change${importDiff.overridesToApply.length === 1 ? '' : 's'} (rename/unit/category/hide)</li>`}
                  </ul>
                `}
              <div class="btn-row">
                <button class="btn btn-secondary" onClick=${() => setImportDiff(null)}>Cancel</button>
                ${!importDiff.isEmpty && html`<button class="btn btn-primary" onClick=${confirmImport} disabled=${importBusy}>${importBusy ? 'Importing…' : 'Confirm import'}</button>`}
              </div>
            </div>
          `}
        </div>

        <div class="btn-row" style=${{ margin: '16px 0 4px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div class="hint" style=${{ fontWeight: 700 }}>Categories & items</div>
          <button class="btn btn-secondary" style=${{ padding: '6px 10px' }} onClick=${toggleSelectMode}>
            ${selectMode ? 'Cancel' : 'Select items'}
          </button>
        </div>

        ${selectMode && selected.size > 0 && html`
          <div class="card" style=${{ background: 'var(--green)', color: '#fff', padding: '10px 14px' }}>
            <div class="btn-row" style=${{ alignItems: 'center', justifyContent: 'space-between' }}>
              <span>${selected.size} item${selected.size === 1 ? '' : 's'} selected</span>
              <button class="btn btn-secondary" style=${{ padding: '6px 10px' }} onClick=${openMove}>Move to…</button>
            </div>
            ${moveOpen && html`
              <div style=${{ marginTop: 10, background: 'var(--card)', color: 'var(--text)', borderRadius: 10, padding: 10 }}>
                <select value=${moveTarget} onChange=${(e) => setMoveTarget(e.target.value)} style=${{ width: '100%' }}>
                  <option value="">Choose a category…</option>
                  ${catalog.map((c) => html`<option value=${c.id} key=${c.id}>${c.name}</option>`)}
                  <option value="__new__">+ Create new category…</option>
                </select>
                ${moveTarget === '__new__' && html`
                  <input
                    type="text"
                    autoFocus
                    placeholder="New category name"
                    value=${moveNewName}
                    onInput=${(e) => setMoveNewName(e.target.value)}
                    style=${{ marginTop: 8 }}
                  />
                `}
                <div class="btn-row" style=${{ marginTop: 8 }}>
                  <button class="btn btn-secondary" onClick=${() => setMoveOpen(false)}>Cancel</button>
                  <button
                    class="btn btn-primary"
                    disabled=${moveBusy || (moveTarget === '__new__' ? !moveNewName.trim() : !moveTarget)}
                    onClick=${confirmMove}
                  >
                    ${moveBusy ? 'Moving…' : 'Move'}
                  </button>
                </div>
              </div>
            `}
          </div>
        `}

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
                    if (selectMode) return null;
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
                      ${selectMode && html`
                        <input
                          type="checkbox"
                          class="item-checkbox"
                          checked=${selected.has(item.id)}
                          onChange=${() => toggleSelected(item)}
                        />
                      `}
                      <label style=${{ flex: 1 }} onClick=${() => selectMode && toggleSelected(item)}>
                        ${item.name} ${item._own && html`<span class="badge">yours</span>`} ${item._overridden && html`<span class="hint">· edited</span>`}
                        ${item.default_unit && html`<span class="hint"> · ${item.default_unit}</span>`}
                      </label>
                      ${!selectMode && html`
                        <button class="icon-btn" onClick=${() => startEdit(item, cat.id)}>✎</button>
                        <button class="icon-btn" onClick=${() => removeItem(item)}>✕</button>
                      `}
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
