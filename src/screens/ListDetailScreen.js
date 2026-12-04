import React, { useEffect, useMemo, useRef, useState } from 'react';
import { html } from '../lib/html.js';
import {
  fetchListItems,
  updateListItem,
  deleteListItem,
  fetchBrandsForItem,
  addBrand,
  upsertItemPreference,
  toggleBought,
  fetchItemHistory,
  fetchGroupMembers,
  updateList,
} from '../lib/data.js';
import { allowedUnitsFor } from '../lib/units.js';
import { buildExportText } from '../lib/share.js';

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

// Group-scoped lists only (event/potluck "who's bringing what" — see
// product-plan.md §4 Phase 2): an alternative to the default category
// grouping that buckets items by who they're assigned to instead, so
// everyone can see their own share of the list at a glance. "Unassigned"
// always sinks to the bottom rather than sorting alphabetically with
// everyone's name, since it's the leftover bucket, not a person.
function groupByAssignee(items) {
  const groups = new Map();
  for (const it of items) {
    const name = it.assigned_to_profile?.display_name || null;
    const key = it.assigned_to || '__unassigned__';
    if (!groups.has(key)) groups.set(key, { name, items: [] });
    groups.get(key).items.push(it);
  }
  return Array.from(groups.entries())
    .sort((a, b) => {
      if (a[0] === '__unassigned__') return 1;
      if (b[0] === '__unassigned__') return -1;
      return (a[1].name || '').localeCompare(b[1].name || '');
    })
    .map(([key, v]) => ({
      name: key === '__unassigned__' ? 'Unassigned' : v.name || 'Member',
      items: [...v.items].sort((a, b) => (a.status === 'bought' ? 1 : 0) - (b.status === 'bought' ? 1 : 0)),
    }));
}

// Sharing always goes out as the same clean bullet list regardless of
// which screen mode (view/edit/shopping) you happened to be in when you
// hit Share — it reads straight from the underlying item data, not from
// whatever inputs/checkboxes are currently on screen. buildExportText
// itself now lives in lib/share.js so the quick Share icon on a list card
// (home screen, group detail) can produce the exact same text.

function formatBoughtAt(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatHistoryDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Builds the lines shown inside the ⓘ info popover — only ever the pieces
// that are actually known, never a placeholder for what isn't (an empty
// qty/brand/price is just left out, same reasoning as renderDetails).
function historyLines(h, row) {
  const whoLines = [];
  if (row?.added_by_profile?.display_name) whoLines.push(`Added by ${row.added_by_profile.display_name}`);
  if (row?.assigned_to_profile?.display_name) whoLines.push(`Assigned to ${row.assigned_to_profile.display_name}`);
  if (!h) return [...whoLines, 'Loading…'];
  if (h.timesBought === 0) return [...whoLines, 'No purchase history yet.'];
  const lines = [...whoLines];
  const lastBits = [];
  if (h.lastQuantity) lastBits.push([h.lastQuantity, h.lastUnit].filter(Boolean).join(' '));
  if (h.lastBrand) lastBits.push(h.lastBrand);
  lines.push(`Last bought ${formatHistoryDate(h.lastBoughtAt)}${lastBits.length ? ' — ' + lastBits.join(', ') : ''}`);
  if (h.lastPrice) {
    const unit = h.lastPrice.unit ? `/${h.lastPrice.unit}` : '';
    const store = h.lastPrice.store ? ` at ${h.lastPrice.store}` : '';
    lines.push(`Last price: ${h.lastPrice.unit_price}${unit}${store}`);
  }
  if (h.timesBought > 1) {
    lines.push(
      h.avgDaysBetween
        ? `Bought ${h.timesBought} times — about every ${h.avgDaysBetween} day${h.avgDaysBetween === 1 ? '' : 's'}`
        : `Bought ${h.timesBought} times`
    );
  } else {
    lines.push('Bought once');
  }
  return lines;
}

export function ListDetailScreen({ nav, list }) {
  // Household-scoped list: householdId is set and item preferences ("last
  // used" qty/unit/brand) are tracked per household. Group-scoped list:
  // household_id is null, so preference tracking is simply skipped — there's
  // no single household to attribute "usual" quantities to.
  const householdId = list.household_id ?? null;
  const groupId = list.group_id ?? null;
  // Tracked locally (rather than read straight off the `list` prop every
  // render) so a rename/description edit shows up immediately here without
  // waiting for the home screen to reload and hand down a fresh `list`.
  const [name, setName] = useState(list.name);
  const [description, setDescription] = useState(list.description || '');
  const [editingName, setEditingName] = useState(false);
  const [items, setItems] = useState(null);
  const [brandCache, setBrandCache] = useState({});
  const [showExport, setShowExport] = useState(false);
  const [toast, setToast] = useState('');
  const [openNotes, setOpenNotes] = useState(() => new Set());
  // Which row's ⓘ history popover is open (one at a time), and the fetched
  // history per row id, loaded lazily the first time its popover opens.
  const [openInfoRowId, setOpenInfoRowId] = useState(null);
  const [historyCache, setHistoryCache] = useState({});
  // Three mutually exclusive modes:
  //  - 'view': read-only simple list (the default) — all details shown as
  //    plain text, no checkboxes, no inputs.
  //  - 'edit': a bulleted list where every field (qty/unit/brand/note, and
  //    the name itself for custom items) is editable, plus add/remove —
  //    but never checkboxes.
  //  - 'shopping': the view-mode layout plus checkboxes, for actually
  //    working through the list in-store; checking one off records when
  //    (bought_at), for a future usage report. Nothing is editable here.
  const [mode, setMode] = useState('view');
  const toastTimer = useRef(null);
  // Group-scoped lists only: the default view stays the plain
  // category-grouped list (who-contributed/who's-assigned lives in the ⓘ
  // popover instead) — this lets anyone switch to seeing the list bucketed
  // by who each item is assigned to, for an at-a-glance "who's bringing
  // what" view.
  const [groupByMode, setGroupByMode] = useState('category');
  const [groupMembers, setGroupMembers] = useState([]);

  const reload = () => fetchListItems(list.id).then(setItems).catch(console.error);
  useEffect(() => { reload(); }, [list.id]);
  useEffect(() => {
    if (groupId) fetchGroupMembers(groupId).then(setGroupMembers).catch(console.error);
  }, [groupId]);

  const groups = useMemo(
    () => (items ? (groupId && groupByMode === 'assignee' ? groupByAssignee(items) : groupByCategory(items)) : []),
    [items, groupId, groupByMode]
  );

  // "Tap anywhere it goes" — any click/tap outside an open popover (and
  // outside the ⓘ button that opened it) closes it. Only attached while a
  // popover is actually open, so it's not doing extra work the rest of the
  // time.
  useEffect(() => {
    if (!openInfoRowId) return;
    const onDocClick = (e) => {
      if (e.target.closest('.info-popover') || e.target.closest('.info-icon-btn')) return;
      setOpenInfoRowId(null);
    };
    document.addEventListener('click', onDocClick, true);
    return () => document.removeEventListener('click', onDocClick, true);
  }, [openInfoRowId]);

  const toggleInfo = (row) => {
    setOpenInfoRowId((cur) => (cur === row.id ? null : row.id));
    if (historyCache[row.id]) return;
    const key = row.id;
    fetchItemHistory({
      itemId: row.item_id || null,
      customName: row.item_id ? null : row.custom_name,
      householdId,
      groupId,
    })
      .then((h) => setHistoryCache((prev) => ({ ...prev, [key]: h || { timesBought: 0 } })))
      .catch((err) => {
        console.error(err);
        setHistoryCache((prev) => ({ ...prev, [key]: { timesBought: 0 } }));
      });
  };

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

  const toggleRowBought = async (row) => {
    const nextStatus = row.status === 'bought' ? 'pending' : 'bought';
    const nextBoughtAt = nextStatus === 'bought' ? new Date().toISOString() : null;
    setItems((prev) => prev.map((r) => (r.id === row.id ? { ...r, status: nextStatus, bought_at: nextBoughtAt } : r)));
    try {
      await toggleBought(row.id, row.status);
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

  const onCustomNameBlur = async (row) => {
    const trimmed = (row.custom_name || '').trim();
    if (!trimmed) return; // don't let it be blanked out
    try {
      await updateListItem(row.id, { custom_name: trimmed });
      flashToast('Saved');
    } catch (err) {
      console.error(err);
      flashToast('Could not save');
    }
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
    const text = buildExportText(name, description, items || []);
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  const [nameDraft, setNameDraft] = useState(name);
  const [descriptionDraft, setDescriptionDraft] = useState(description);
  const startEditingName = () => {
    setNameDraft(name);
    setDescriptionDraft(description);
    setEditingName(true);
  };
  const cancelEditingName = () => setEditingName(false);
  const saveEditingName = async () => {
    const trimmedName = nameDraft.trim();
    if (!trimmedName) return; // a list always needs a name
    const trimmedDescription = descriptionDraft.trim();
    if (trimmedName === name && trimmedDescription === description) {
      setEditingName(false);
      return;
    }
    try {
      await updateList(list.id, { name: trimmedName, description: trimmedDescription || null });
      setName(trimmedName);
      setDescription(trimmedDescription);
      setEditingName(false);
      flashToast('Saved');
    } catch (err) {
      alert(err.message || 'Could not save those changes');
    }
  };

  const renderDetails = (row) => {
    const brand = row.brands?.name || row.custom_brand_name;
    // A unit alone (quantity not set) is worse than useless — "kg" with no
    // number tells you nothing — so the whole qty piece is dropped unless
    // there's an actual quantity to go with it.
    const qty = row.quantity ? [row.quantity, row.unit].filter(Boolean).join(' ') : '';
    return [qty, brand].filter(Boolean).join(' · ');
  };

  const renderViewRow = (row) => {
    const name = row.items?.name || row.custom_name;
    const note = row.note && row.note.trim();
    const details = renderDetails(row);
    const infoOpen = openInfoRowId === row.id;
    return html`
      <div class=${`view-row ${row.status === 'bought' ? 'bought' : ''}`} key=${row.id}>
        <div class="view-row-top">
          ${mode === 'shopping' &&
            html`<input
              type="checkbox"
              class="view-row-checkbox"
              checked=${row.status === 'bought'}
              onChange=${() => toggleRowBought(row)}
            />`}
          <span class="item-name">${name}</span>
          ${details && html`<span class="view-row-details">${details}</span>`}
          <span class="info-icon-wrap">
            <button
              type="button"
              class="info-icon-btn"
              aria-label="Purchase history"
              onClick=${() => toggleInfo(row)}
            >ⓘ</button>
            ${infoOpen &&
              html`<div class="info-popover">
                ${historyLines(historyCache[row.id], row).map((line, i) => html`<p key=${i}>${line}</p>`)}
              </div>`}
          </span>
        </div>
        ${note && html`<div class="view-row-note">${note}</div>`}
        ${mode === 'shopping' && row.status === 'bought' && row.bought_at &&
          html`<div class="view-row-bought-at">Bought ${formatBoughtAt(row.bought_at)}</div>`}
      </div>
    `;
  };

  const renderEditRow = (row) => {
    const brands = row.item_id ? brandCache[row.item_id] : null;
    const unitOptions = allowedUnitsFor(row.items, row.categories);
    const noteOpen = openNotes.has(row.id) || !!(row.note && row.note.trim());
    const isCustom = !row.item_id;
    return html`
      <div class="edit-row" key=${row.id}>
        <span class="edit-row-bullet">•</span>
        <div class="edit-row-body">
          ${isCustom
            ? html`<input
                class="edit-row-name-input control-sm"
                type="text"
                value=${row.custom_name ?? ''}
                onInput=${(e) => setItems((prev) => prev.map((r) => (r.id === row.id ? { ...r, custom_name: e.target.value } : r)))}
                onBlur=${() => onCustomNameBlur(row)}
              />`
            : html`<div class="edit-row-name">${row.items?.name}</div>`}
          <div class="qty-row-controls" style=${{ paddingLeft: 0 }}>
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
            <button class="icon-btn" onClick=${() => removeRow(row)}>✕</button>
          </div>
          <div class="qty-row-note" style=${{ paddingLeft: 0 }}>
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
          ${groupId &&
            html`<div class="qty-row-controls" style=${{ paddingLeft: 0 }}>
              <select
                class="unit-select control-sm"
                value=${row.assigned_to ?? ''}
                onChange=${(e) => patchRow(row, { assigned_to: e.target.value || null })}
              >
                <option value="">Unassigned</option>
                ${groupMembers.map((m) => html`<option value=${m.user_id} key=${m.user_id}>${m.profiles?.display_name || 'Member'}</option>`)}
              </select>
            </div>`}
        </div>
      </div>
    `;
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1 style=${{ flex: 1 }}>${editingName ? 'Rename list' : name}</h1>
        ${!editingName && html`
          <button class="icon-btn" title="Rename list" aria-label="Rename list" onClick=${startEditingName}>✏️</button>
        `}
      </div>
      <div class="content">
        ${editingName
          ? html`
            <div class="card" style=${{ marginBottom: 12 }}>
              <input
                type="text"
                value=${nameDraft}
                onInput=${(e) => setNameDraft(e.target.value)}
                placeholder="List name"
              />
              <input
                type="text"
                value=${descriptionDraft}
                onInput=${(e) => setDescriptionDraft(e.target.value)}
                placeholder="Description (optional)"
                style=${{ marginTop: 8 }}
              />
              <div class="btn-row" style=${{ marginTop: 10 }}>
                <button class="btn btn-primary" onClick=${saveEditingName} disabled=${!nameDraft.trim()}>Save</button>
                <button class="btn btn-secondary" onClick=${cancelEditingName}>Cancel</button>
              </div>
            </div>
          `
          : description && html`<p class="hint" style=${{ marginTop: 0 }}>${description}</p>`}

        <div class="mode-switch">
          <button class=${mode === 'edit' ? 'active' : ''} onClick=${() => setMode((m) => (m === 'edit' ? 'view' : 'edit'))}>
            ✏️ Edit
          </button>
          <button class=${mode === 'shopping' ? 'active' : ''} onClick=${() => setMode((m) => (m === 'shopping' ? 'view' : 'shopping'))}>
            🛒 Shopping
          </button>
        </div>

        ${groupId &&
          html`<div class="mode-switch">
            <button class=${groupByMode === 'category' ? 'active' : ''} onClick=${() => setGroupByMode('category')}>
              Group by category
            </button>
            <button class=${groupByMode === 'assignee' ? 'active' : ''} onClick=${() => setGroupByMode('assignee')}>
              Group by assigned to
            </button>
          </div>`}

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
              ${g.items.map((row) => (mode === 'edit' ? renderEditRow(row) : renderViewRow(row)))}
            </div>
          `
        )}

        ${mode === 'edit' &&
          html`<button class="btn btn-secondary" style=${{ marginTop: '16px' }} onClick=${() => nav.push('addItems', { list })}>
            + Add more items
          </button>`}

        <div class="btn-row">
          <button class="btn btn-secondary" onClick=${() => setShowExport((v) => !v)}>
            ${showExport ? 'Hide' : 'Export'} list
          </button>
          <button class="btn btn-whatsapp" onClick=${shareOnWhatsApp}>Share via WhatsApp</button>
        </div>

        ${showExport &&
          html`<div class="export-sheet" style=${{ marginTop: '12px' }}>
            ${buildExportText(name, description, items || [])}
          </div>`}
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
