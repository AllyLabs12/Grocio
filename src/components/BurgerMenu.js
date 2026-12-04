import React, { useEffect, useRef, useState } from 'react';
import { html } from '../lib/html.js';

// A ☰ button on the right of the topbar that opens a dropdown list of
// nav actions. Picking any item (or clicking outside, or pressing Escape)
// collapses it again — it never stays open across a navigation.
// items: [{ label, icon?, onSelect, danger? }]
export function BurgerMenu({ items }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const select = (item) => {
    setOpen(false);
    item.onSelect();
  };

  return html`
    <div class="burger-menu" ref=${rootRef}>
      <button class="icon-btn" title="Menu" aria-label="Menu" aria-expanded=${open} onClick=${() => setOpen((o) => !o)}>
        ☰
      </button>
      ${open && html`
        <div class="burger-dropdown" role="menu">
          ${items.map((item, i) => html`
            <button
              key=${i}
              role="menuitem"
              class=${`burger-item${item.danger ? ' danger' : ''}`}
              onClick=${() => select(item)}
            >
              ${item.icon && html`<span class="burger-item-icon">${item.icon}</span>`}
              <span>${item.label}</span>
            </button>
          `)}
        </div>
      `}
    </div>
  `;
}
