import React from 'react';
import { html } from './html.js';

// Small inline SVG icons (stroke-based, currentColor) used in place of emoji
// for the toolbar actions that need a specific, consistent look regardless
// of platform emoji rendering.

export function IconHouseHeart({ size = 20 }) {
  return html`
    <svg viewBox="0 0 24 24" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v9a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-9" />
      <path
        d="M12 17.3s-2.5-1.5-3.3-2.8a1.6 1.6 0 0 1 2.5-2.1l.8.9.8-.9a1.6 1.6 0 0 1 2.5 2.1c-.8 1.3-3.3 2.8-3.3 2.8z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  `;
}

export function IconGear({ size = 20 }) {
  return html`
    <svg viewBox="0 0 24 24" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 13a7.97 7.97 0 0 0 0-2l2-1.2-2-3.4-2.3.6a8 8 0 0 0-1.7-1l-.3-2.4H9.9l-.3 2.4a8 8 0 0 0-1.7 1l-2.3-.6-2 3.4L5.6 11a7.97 7.97 0 0 0 0 2l-2 1.2 2 3.4 2.3-.6a8 8 0 0 0 1.7 1l.3 2.4h4.2l.3-2.4a8 8 0 0 0 1.7-1l2.3.6 2-3.4-2-1.2Z" />
    </svg>
  `;
}

export function IconPower({ size = 20 }) {
  return html`
    <svg viewBox="0 0 24 24" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3v8" />
      <path d="M6.3 6.3a8 8 0 1 0 11.4 0" />
    </svg>
  `;
}

export function IconSun({ size = 20 }) {
  return html`
    <svg viewBox="0 0 24 24" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2 12h2M20 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
    </svg>
  `;
}

export function IconMoon({ size = 20 }) {
  return html`
    <svg viewBox="0 0 24 24" width=${size} height=${size} fill="currentColor" stroke="none">
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />
    </svg>
  `;
}

// Warning triangle with an exclamation mark — used only for "something
// needs your attention" (see PendingApprovalsBadge.js), never decorative.
export function IconAlertTriangle({ size = 20 }) {
  return html`
    <svg viewBox="0 0 24 24" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3.5 22 20.5H2Z" />
      <path d="M12 10v4.5" />
      <circle cx="12" cy="17.3" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  `;
}
