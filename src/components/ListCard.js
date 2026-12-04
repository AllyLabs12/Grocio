import React, { useState } from 'react';
import { html } from '../lib/html.js';
import { archiveList, unarchiveList, deleteList, cloneList } from '../lib/data.js';
import { shareListOnWhatsApp } from '../lib/share.js';

// A list's row on the home screen / group detail screen, with a row of
// quick actions (Clone / Share / Archive / Delete, or Restore / Delete
// once archived) — all of which stop the row's own onClick from also
// firing and opening the list. `onChanged` is called after any action
// that changes which lists should still be showing (archive/restore/
// delete/clone), so the caller can just reload its list. `userId` is
// only needed for Clone, which creates a brand-new list under that user.
export function ListCard({ list, nav, onChanged, archived = false, userId }) {
  const [busy, setBusy] = useState(false);

  const stopRow = (e) => e.stopPropagation();

  const run = async (action, failMessage) => {
    setBusy(true);
    try {
      await action();
      onChanged?.();
    } catch (err) {
      alert(err.message || failMessage);
      setBusy(false);
    }
  };

  const doShare = (e) => {
    stopRow(e);
    shareListOnWhatsApp(list).catch((err) => alert(err.message || 'Could not share this list'));
  };
  const doArchive = (e) => { stopRow(e); run(() => archiveList(list.id), 'Could not archive this list'); };
  const doRestore = (e) => { stopRow(e); run(() => unarchiveList(list.id), 'Could not restore this list'); };
  const doDelete = (e) => {
    stopRow(e);
    if (!window.confirm(`Delete "${list.name}"? This removes all its items and can't be undone.`)) return;
    run(() => deleteList(list.id), 'Could not delete this list');
  };
  // Clones straight to the new (distinctly id'd) list rather than just
  // reloading in place, since the point of cloning is usually to start
  // working on the fresh copy right away.
  const doClone = async (e) => {
    stopRow(e);
    setBusy(true);
    try {
      const newList = await cloneList(list, userId);
      onChanged?.();
      nav.push('listDetail', { list: newList });
    } catch (err) {
      alert(err.message || 'Could not clone this list');
    } finally {
      setBusy(false);
    }
  };

  return html`
    <div class="card list-card" onClick=${() => nav.push('listDetail', { list })}>
      <div>
        <div class="name">${list.name}</div>
        <div class="meta">${list.description || new Date(list.created_at).toLocaleDateString()}</div>
      </div>
      <div class="list-card-actions" onClick=${stopRow}>
        ${!archived && html`
          <button class="icon-btn" title="Clone" aria-label="Clone" disabled=${busy} onClick=${doClone}>📋</button>
          <button class="icon-btn" title="Share via WhatsApp" aria-label="Share" disabled=${busy} onClick=${doShare}>📤</button>
          <button class="icon-btn" title="Archive" aria-label="Archive" disabled=${busy} onClick=${doArchive}>🗄️</button>
        `}
        ${archived && html`
          <button class="icon-btn" title="Restore" aria-label="Restore" disabled=${busy} onClick=${doRestore}>♻️</button>
        `}
        <button class="icon-btn danger" title="Delete" aria-label="Delete" disabled=${busy} onClick=${doDelete}>🗑️</button>
      </div>
    </div>
  `;
}
