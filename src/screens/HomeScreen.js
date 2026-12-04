import React, { useEffect, useRef, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchLists, reorderLists, signOut } from '../lib/data.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { BurgerMenu } from '../components/BurgerMenu.js';
import { PendingApprovalsBadge } from '../components/PendingApprovalsBadge.js';
import { ListCard } from '../components/ListCard.js';

export function HomeScreen({ nav, householdId, user, role }) {
  const [lists, setLists] = useState(null);

  const reload = () => fetchLists(householdId).then(setLists).catch(console.error);
  useEffect(() => { reload(); }, [householdId]);

  // Press-and-hold drag reorder. The dragged tile is rendered twice: a
  // plain-height placeholder in its normal spot in the `lists.map` below
  // (so the rest of the list makes room), and a real `ListCard` floating
  // at fixed viewport coordinates driven by `dragPointerY` (see the
  // `.list-card-ghost-tile` render further down). `rowRefs`/`dragIdRef`/
  // `dragMetaRef` are plain refs rather than state because they're read
  // and written on every pointermove — putting them in state would mean
  // a stale closure or an extra render per pixel of drag movement.
  const rowRefs = useRef(new Map());
  const dragIdRef = useRef(null);
  const dragMetaRef = useRef(null); // { grabOffsetY, height, width, left }
  const [draggingId, setDraggingId] = useState(null);
  const [dragPointerY, setDragPointerY] = useState(null);

  const startReorder = (list, pointerEvent) => {
    const el = rowRefs.current.get(list.id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragIdRef.current = list.id;
    dragMetaRef.current = {
      grabOffsetY: pointerEvent.clientY - rect.top,
      height: rect.height,
      width: rect.width,
      left: rect.left,
    };
    setDraggingId(list.id);
    setDragPointerY(pointerEvent.clientY);
  };

  const moveReorder = (clientY) => {
    if (!dragIdRef.current) return;
    setDragPointerY(clientY);
    const meta = dragMetaRef.current;
    const floatingCenter = (clientY - meta.grabOffsetY) + meta.height / 2;
    setLists((prev) => {
      const ids = prev.map((l) => l.id);
      const idx = ids.indexOf(dragIdRef.current);
      if (idx === -1) return prev;
      if (idx > 0) {
        const aboveEl = rowRefs.current.get(ids[idx - 1]);
        if (aboveEl) {
          const r = aboveEl.getBoundingClientRect();
          if (floatingCenter < r.top + r.height / 2) {
            const next = prev.slice();
            const [item] = next.splice(idx, 1);
            next.splice(idx - 1, 0, item);
            return next;
          }
        }
      }
      if (idx < prev.length - 1) {
        const belowEl = rowRefs.current.get(ids[idx + 1]);
        if (belowEl) {
          const r = belowEl.getBoundingClientRect();
          if (floatingCenter > r.top + r.height / 2) {
            const next = prev.slice();
            const [item] = next.splice(idx, 1);
            next.splice(idx + 1, 0, item);
            return next;
          }
        }
      }
      return prev;
    });
  };

  const endReorder = async () => {
    const id = dragIdRef.current;
    dragIdRef.current = null;
    dragMetaRef.current = null;
    setDraggingId(null);
    setDragPointerY(null);
    if (!id) return;
    try {
      await reorderLists(lists.map((l) => l.id));
    } catch (err) {
      console.error(err);
      reload(); // resync with the server's order if the persist failed
    }
  };

  const menuItems = [
    { label: 'Profile', icon: '👤', onSelect: () => nav.push('profile') },
    { label: 'Invite Friends & Family', icon: '✉️', onSelect: () => nav.push('invite') },
    { label: 'Household', icon: '🏠', onSelect: () => nav.push('household') },
    { label: 'Groups', icon: '🎉', onSelect: () => nav.push('groups') },
    { label: 'Master List Builder', icon: '⚙️', onSelect: () => nav.push('catalog') },
    { label: 'Archived Lists', icon: '🗄️', onSelect: () => nav.push('archivedLists') },
    { label: 'Feedback', icon: '💬', onSelect: () => nav.push('feedback') },
    { label: 'Help', icon: '❓', onSelect: () => nav.push('help') },
    ...(role === 'admin' || role === 'moderator'
      ? [{ label: 'Admin Portal', icon: '🛡️', onSelect: () => nav.push('admin') }]
      : []),
    {
      label: 'Sign out',
      icon: html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 2v10" />
        <path d="M18.36 6.64a9 9 0 1 1-12.72 0" />
      </svg>`,
      onSelect: () => signOut(),
      danger: true,
    },
  ];

  return html`
    <div class="app-shell">
      <div class="topbar">
        <div class="brand-block" style=${{ flex: 1 }}>
          <h1 class="brand-wordmark">Grocio <span class="brand-byline">by Shoppe5.com</span></h1>
          <div class="brand-tagline">Your Groceries & Shopping companion.</div>
        </div>
        <${PendingApprovalsBadge} user=${user} nav=${nav} />
        <${ThemeToggle} />
        <${BurgerMenu} items=${menuItems} />
      </div>
      <div class="content">
        ${lists === null && html`<p>Loading…</p>`}
        ${lists && lists.length === 0 &&
          html`<div class="empty-state">
            <div class="big">🧺</div>
            <p class="empty-state-title">Welcome to Grocio 👋</p>
            <p>No lists yet — let's fix that. Tap <strong>+ New list</strong> below to create your first shared shopping list, then add items from the catalog or type in your own.</p>
            <p>New to Grocio? Check <a onClick=${() => nav.push('help')}>Help</a> in the menu for a quick walkthrough of everything it can do.</p>
          </div>`}
        ${lists && lists.map((l) => (
          draggingId === l.id
            ? html`<div class="list-card-placeholder" key=${l.id} style=${{ height: (dragMetaRef.current?.height || 0) + 'px' }}></div>`
            : html`<${ListCard}
                key=${l.id} list=${l} nav=${nav} onChanged=${reload} userId=${user.id}
                reorderable=${true}
                registerRef=${(el) => rowRefs.current.set(l.id, el)}
                onReorderStart=${(list, e) => startReorder(list, e)}
                onReorderMove=${(clientY) => moveReorder(clientY)}
                onReorderEnd=${() => endReorder()}
              />`
        ))}
      </div>
      ${draggingId && dragMetaRef.current && html`
        <div
          class="list-card-ghost"
          style=${{
            position: 'fixed',
            left: dragMetaRef.current.left + 'px',
            top: (dragPointerY - dragMetaRef.current.grabOffsetY) + 'px',
            width: dragMetaRef.current.width + 'px',
            zIndex: 100,
            pointerEvents: 'none',
          }}
        >
          <${ListCard} list=${lists.find((l) => l.id === draggingId)} nav=${nav} userId=${user.id} ghost=${true} />
        </div>
      `}
      <button class="fab" onClick=${() => nav.push('newList')}>+ New list</button>
    </div>
  `;
}
