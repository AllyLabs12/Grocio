import React, { useEffect, useMemo, useRef, useState } from 'react';
import { html } from '../lib/html.js';
import {
  fetchListItems,
  updateListItem,
  deleteListItem,
  fetchBrandsForItem,
  addBrand,
  upsertItemPreference,
} from '../lib/data.js';
import { allowedUnitsFor } from '../lib/units.js';

function groupByCategory(items) {
  const groups = new Map();
  for (const it of items) {
    const catName = it.categories?.name || 'Other';
    const sort = it.categories?.sort_order ?? 999;
    if (!groups.has(catName)) groups.set(catName, { sort, items: [] });
    groups.get(catName).items.push(it);
  }
  return Array.from(groups.entries())
    .sort((a, b) => a[1].sort - b[1].sort)
    .map(([name, v]) => ({
      name,
      // Checked-off items sink to the bottom of their category instead of
      // staying put — a stable sort keeps everything else in place.
      items: [...v.items].sort((a, b) => (a.status === 'bought' ? 1 : 0) - (b.status === 'bought' ? 1 : 0)),
    }));
}

function buildExportText(listName, description, items) {
  const groups = groupByCategory(items);
  const lines = [`*${listName}*`];
  if (description) lines.push(`_${description}_`);
  lines.push('');
  for (const g of groups) {
    lines.push(`_${g.name}_`);
    for (const it of g.items) {
      const name = it.items?.name || it.custom_name;
      const brand = it.brands?.name || it.custom_brand_name;
      const qty = [it.quantity, it.unit].filter(Boolean).join(' ');
      let line = `• ${name}`;
      if (brand) line += ` (${brand})`;
      if (qty) line += ` — ${qty}`;
      if (it.note && it.note.trim()) line += ` [${it.note.trim()}]`;
      lines.push(line);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

export function ListDetailScreen({ nav, list }) {
  // Household-scoped list: householdId is set and item preferences ("last
  // used" qty/unit/brand) are tracked per household. Group-scoped list:
  // household_id is null, so preference tracking is simply skipped — there's
  // no single household to attribute "usual" quantities to.
  const householdId = list.household_id ?? null;
  const [items, setItems] = useState(null);
  const [brandCache, setBrandCache] = useState({});
  const [showExport, setShowExport] = useState(false);
  const [toast, setToast] = useState('');
  const [openNotes, setOpenNotes] = useState(() => new Set());
  const toastTimer = useRef(null);

  const reload = () => fetchListItems(list.id).then(setItems).catch(console.error);
  useEffect(() => { reload(); }, [list.id]);

  const groups = useMemo(() => (items ? groupByCategory(items) : []), [items]);

  const flashToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 1400);
  };

  const patchRow = async (row, patch) => {
    setItems((prev) => prev.map((r) => (r.id === row.id ? { ...r, ...patch } : r)));
    try {
      await updateListItem(row.id, patch);
      flashToast('Saved');
      if (householdId && row.item_id && (patch.quantity !== undefined || patch.unit !== undefined || patch.brand_id !== undefined)) {
        await upsertItemPreference({
          householdId,
          itemId: row.item_id,
          lastUnit: patch.unit ?? row.unit,
          lastQuantity: patch.quantity ?? row.quantity,
          lastBrandId: patch.brand_id ?? row.brand_id,
        });
      }
    } catch (err) {
      console.error(err);
      flashToast('Could not save — reverting');
      reload();
    }
  };

  const removeRow = async (row) => {
    setItems((prev) => prev.filter((r) => r.id !== row.id));
    try {
      await deleteListItem(row.id);
      flashToast('Removed');
    } catch (err) {
      console.error(err);
      reload();
    }
  };

  const loadBrands = async (row) => {
    if (!row.item_id || brandCache[row.item_id]) return;
    const brands = await fetchBrandsForItem(row.item_id);
    setBrandCache((prev) => ({ ...prev, [row.item_id]: brands }));
  };

  const onNoteInput = (row, value) => {
    setItems((prev) => prev.map((r) => (r.id === row.id ? { ...r, note: value } : r)));
  };

  const onNoteBlur = async (row) => {
    try {
      await updateListItem(row.id, { note: row.note ? row.note.trim() || null : null });
      flashToast('Saved');
    } catch (err) {
      console.error(err);
      flashToast('Could not save note');
    }
  };

  const openNoteEditor = (rowId) => {
    setOpenNotes((prev) => new Set(prev).add(rowId));
  };

  const onBrandChange = async (row, value) => {
    if (value === '__add__') {
      const name = window.prompt('Brand name:');
      if (!name) return;
      const created = await addBrand({ itemId: row.item_id, name, householdId });
      setBrandCache((prev) => ({ ...prev, [row.item_id]: [...(prev[row.item_id] || []), created] }));
      patchRow(row, { brand_id: created.id });
      return;
    }
    patchRow(row, { brand_id: value || null });
  };

  const shareOnWhatsApp = () => {
    const text = buildExportText(list.name, list.description, items || []);
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>${list.name}</h1>
      </div>
      <div class="content">
        ${list.description && html`<p class="hint" style=${{ marginTop: 0 }}>${list.description}</p>`}
        ${items === null && html`<p>Loading…</p>`}
        ${items && items.length === 0 &&
          html`<div class="empty-state">
            <div class="big">📝</div>
            <p>No items yet.</p>
          </div>`}

        ${groups.map(
          (g) => html`
            <div key=${g.name}>
              <div class="hint" style=${{ margin: '14px 0 4px', fontWeight: 700, color: 'var(--green-dark)' }}>
                ${g.name}
              </div>
              ${g.items.map((row) => {
                const name = row.items?.name || row.custom_name;
                const brands = row.item_id ? brandCache[row.item_id] : null;
                const unitOptions = allowedUnitsFor(row.items, row.categories);
                const noteOpen = openNotes.has(row.id) || !!(row.note && row.note.trim());
                return html`
                  <div class=${`qty-row ${row.status === 'bought' ? 'bought' : ''}`} key=${row.id}>
                    <div class="qty-row-top">
                      <input
                        type="checkbox"
                        class="item-checkbox"
                        checked=${row.status === 'bought'}
                        onChange=${() => patchRow(row, { status: row.status === 'bought' ? 'pending' : 'bought' })}
                      />
                      <span class="item-name">${name}</span>
                      <button class="icon-btn" onClick=${() => removeRow(row)}>✕</button>
                    </div>
                    <div class="qty-row-controls">
                      <input
                        class="qty-input control-sm"
                        type="number"
                        placeholder="qty"
                        value=${row.quantity ?? ''}
                        onInput=${(e) => patchRow(row, { quantity: e.target.value === '' ? null : Number(e.target.value) })}
                      />
                      <select class="unit-select control-sm" value=${row.unit ?? ''} onChange=${(e) => patchRow(row, { unit: e.target.value || null })}>
                        <option value="">—</option>
                        ${unitOptions.map((u) => html`<option value=${u} key=${u}>${u}</option>`)}
                      </select>
                      ${row.item_id &&
                        html`<select
                          class="brand-select-sm control-sm"
                          onFocus=${() => loadBrands(row)}
                          value=${row.brand_id ?? ''}
                          onChange=${(e) => onBrandChange(row, e.target.value)}
                        >
                          <option value="">No brand</option>
                          ${(brands || []).map((b) => html`<option value=${b.id} key=${b.id}>${b.name}</option>`)}
                          <option value="__add__">+ Add brand…</option>
                        </select>`}
                    </div>
                    <div class="qty-row-note">
                      ${noteOpen
                        ? html`<input
                            class="note-input control-sm"
                            type="text"
                            placeholder="Add a note…"
                            value=${row.note ?? ''}
                            onInput=${(e) => onNoteInput(row, e.target.value)}
                            onBlur=${() => onNoteBlur(row)}
                          />`
                        : html`<button class="note-toggle" onClick=${() => openNoteEditor(row.id)}>+ note</button>`}
                    </div>
                  </div>
                `;
              })}
            </div>
          `
        )}

        <button class="btn btn-secondary" style=${{ marginTop: '16px' }} onClick=${() => nav.push('addItems', { list })}>
          + Add more items
        </button>

        <div class="btn-row">
          <button class="btn btn-secondary" onClick=${() => setShowExport((v) => !v)}>
            ${showExport ? 'Hide' : 'Export'} list
          </button>
          <button class="btn btn-whatsapp" onClick=${shareOnWhatsApp}>Share via WhatsApp</button>
        </div>

        ${showExport &&
          html`<div class="export-sheet" style=${{ marginTop: '12px' }}>
            ${buildExportText(list.name, list.description, items || [])}
          </div>`}
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
