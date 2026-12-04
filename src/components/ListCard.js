import React, { useEffect, useRef, useState } from 'react';
import { html } from '../lib/html.js';
import { archiveList, unarchiveList, deleteList, cloneList } from '../lib/data.js';
import { shareListOnWhatsApp } from '../lib/share.js';

const DELETE_WIDTH = 76; // px revealed by a full swipe-left
const SLOP = 8; // px of movement before we commit to a gesture direction
const LONG_PRESS_MS = 450;

// A list's row on the home screen / group detail screen / archived-lists
// screen. Two gestures live here, both driven by raw Pointer Events (no
// extra library — this is a buildless, dependency-free build):
//
// - Swipe left reveals a red "Delete" action clipped to the tile's own
//   rounded corners (the outer `.card.list-card` is `position: relative;
//   overflow: hidden`, so the red layer never draws square corners over
//   a rounded tile). This replaces what used to be a permanent 🗑️
//   icon-button — always available here, on every screen that renders a
//   ListCard (home, group detail, archived).
// - Press-and-hold (only when the caller passes `reorderable`, i.e. the
//   home screen's own active lists) arms a long-press timer; if the
//   finger/pointer hasn't moved more than SLOP by the time it fires, the
//   tile is "picked up" and the gesture is handed to the parent via
//   onReorderStart/onReorderMove/onReorderEnd, which owns the actual
//   array reordering and the floating "ghost" tile (see HomeScreen.js).
//
// Both gestures start from the same onPointerDown and are disambiguated
// in onPointerMove by comparing horizontal vs. vertical movement (or by
// the long-press timer firing first) — see the `mode` state machine
// below. `touch-action: pan-y` on `.list-card` (styles.css) is what lets
// an ordinary vertical scroll of the list pass straight to the browser
// whenever neither gesture claims the touch.
export function ListCard({
  list, nav, onChanged, archived = false, userId,
  reorderable = false, registerRef, onReorderStart, onReorderMove, onReorderEnd,
  ghost = false,
}) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false); // swipe-open (delete revealed), resting state
  const rowRef = useRef(null);
  const gestureRef = useRef(null); // in-flight pointer-gesture bookkeeping; not state, to avoid a re-render per pixel

  // If another row announces it just swiped open, close this one — only
  // one row's delete action should ever be visible at a time.
  useEffect(() => {
    if (ghost) return;
    const onOtherOpen = (e) => { if (e.detail !== list.id) closeSwipe(); };
    document.addEventListener('grocio:swipe-open', onOtherOpen);
    return () => document.removeEventListener('grocio:swipe-open', onOtherOpen);
    // eslint-disable-next-line
  }, [list.id, ghost]);

  const setContentTransform = (px, animate) => {
    const el = rowRef.current;
    if (!el) return;
    const inner = el.querySelector('.list-card-content');
    if (!inner) return;
    inner.style.transition = animate ? 'transform .2s cubic-bezier(0.2,0.8,0.2,1)' : 'none';
    inner.style.transform = `translateX(${px}px)`;
  };

  const closeSwipe = () => { setContentTransform(0, true); setOpen(false); };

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

  const stopRow = (e) => e.stopPropagation();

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

  const onPointerDown = (e) => {
    if (ghost || busy) return;
    // Don't start a row gesture for presses that land on the action
    // buttons — those already have their own click handlers.
    if (e.target.closest?.('.list-card-actions')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const startOpenPx = open ? -DELETE_WIDTH : 0;
    const gesture = {
      startX: e.clientX, startY: e.clientY, startOpenPx,
      mode: null, pointerId: e.pointerId, timer: null,
    };
    gestureRef.current = gesture;
    rowRef.current?.setPointerCapture?.(e.pointerId);

    if (reorderable && !open) {
      gesture.timer = setTimeout(() => {
        if (gestureRef.current === gesture && gesture.mode === null) {
          gesture.mode = 'reorder';
          navigator.vibrate?.(10);
          rowRef.current && (rowRef.current.style.touchAction = 'none');
          onReorderStart?.(list, e);
        }
      }, LONG_PRESS_MS);
    }
  };

  const onPointerMove = (e) => {
    const gesture = gestureRef.current;
    if (!gesture || ghost) return;
    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;

    if (gesture.mode === null) {
      if (Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy)) {
        gesture.mode = 'swipe';
        clearTimeout(gesture.timer);
      } else if (Math.abs(dy) > SLOP) {
        // Looks like an ordinary scroll (or not enough hold time yet for
        // reorder) — hand the touch back to the browser and stop tracking.
        clearTimeout(gesture.timer);
        gestureRef.current = null;
        rowRef.current?.releasePointerCapture?.(e.pointerId);
        return;
      } else {
        return; // still within slop, not yet determined
      }
    }

    if (gesture.mode === 'swipe') {
      const px = Math.max(-DELETE_WIDTH, Math.min(0, gesture.startOpenPx + dx));
      gesture.lastPx = px;
      setContentTransform(px, false);
    } else if (gesture.mode === 'reorder') {
      e.preventDefault?.();
      onReorderMove?.(e.clientY);
    }
  };

  const onPointerUp = (e) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    clearTimeout(gesture.timer);
    rowRef.current?.releasePointerCapture?.(e.pointerId);
    rowRef.current && (rowRef.current.style.touchAction = '');

    if (gesture.mode === 'swipe') {
      const finalPx = gesture.lastPx ?? gesture.startOpenPx;
      if (finalPx <= -DELETE_WIDTH / 2) {
        setContentTransform(-DELETE_WIDTH, true);
        setOpen(true);
        document.dispatchEvent(new CustomEvent('grocio:swipe-open', { detail: list.id }));
      } else {
        closeSwipe();
      }
    } else if (gesture.mode === 'reorder') {
      onReorderEnd?.();
    }
    gestureRef.current = null;
  };

  const onRowClick = (e) => {
    if (open) {
      // First tap while swiped open just closes it, same as iOS — it
      // doesn't also navigate into the list.
      e.preventDefault();
      e.stopPropagation();
      closeSwipe();
      return;
    }
    nav.push('listDetail', { list });
  };

  return html`
    <div
      class="card list-card ${ghost ? 'list-card-ghost-tile' : ''}"
      ref=${(el) => { rowRef.current = el; if (!ghost) registerRef?.(el); }}
      onClick=${ghost ? undefined : onRowClick}
      onPointerDown=${ghost ? undefined : onPointerDown}
      onPointerMove=${ghost ? undefined : onPointerMove}
      onPointerUp=${ghost ? undefined : onPointerUp}
      onPointerCancel=${ghost ? undefined : onPointerUp}
    >
      <div class="list-card-delete-action" onClick=${ghost ? undefined : doDelete}>
        <span class="list-card-delete-icon">🗑️</span>
        <span class="list-card-delete-label">Delete</span>
      </div>
      <div class="list-card-content">
        <div>
          <div class="name">${list.name}</div>
          <div class="meta">${list.description || new Date(list.created_at).toLocaleDateString()}</div>
        </div>
        ${!ghost && html`
          <div class="list-card-actions" onClick=${stopRow}>
            ${!archived && html`
              <button class="icon-btn" title="Clone" aria-label="Clone" disabled=${busy} onClick=${doClone}>📋</button>
              <button class="icon-btn" title="Share via WhatsApp" aria-label="Share" disabled=${busy} onClick=${doShare}>📤</button>
              <button class="icon-btn" title="Archive" aria-label="Archive" disabled=${busy} onClick=${doArchive}>🗄️</button>
            `}
            ${archived && html`
              <button class="icon-btn" title="Restore" aria-label="Restore" disabled=${busy} onClick=${doRestore}>♻️</button>
            `}
          </div>
        `}
      </div>
    </div>
  `;
}
