import React, { useState } from 'react';
import { html } from '../lib/html.js';

// ============================================================================
// MAINTENANCE NOTE — read this before touching any other screen.
//
// This is the one place a user learns what Grocio can do. Whenever a
// user-facing feature is added, renamed, or changed (a new burger-menu
// entry, a new mode on a screen, a changed flow), add or update the
// matching section below in the SAME change — don't let this list drift
// out of date. Keep each section short: a sentence or two of what it is,
// then a few lines of how to use it. Order roughly follows the burger menu.
// ============================================================================
const HELP_SECTIONS = [
  {
    icon: '🧺',
    title: 'Lists',
    body: [
      'Tap "+ New list" on the home screen, give it a name and an optional description, then add items either by browsing categories or searching.',
      'Tap the ✏️ next to a list\'s name (inside the list, at the top) to rename it or change its description at any time.',
      'Each list has three modes, switched with the buttons at the top: View (the default) is a plain read-only list; Edit lets you change quantity, unit, brand and notes, add more items, or remove a row; Shopping adds a checkbox per item so you can tick things off as you buy them.',
      'Tap the ⓘ next to any item to see when it was last bought, the last quantity/brand, the last recorded price, and how often you tend to buy it.',
      'Use Export or Share via WhatsApp to send the list as a clean bullet list — it always reflects the real data, not whatever mode you happen to be viewing in.',
      'Each list on the home screen also has four quick icons: 📋 Clone makes a fresh copy of the list (new name ending in "(Copy)", same items, nothing marked bought or assigned yet) and opens it right away — handy for starting a new round of a list you use often; 📤 Share sends the same clean bullet list straight to WhatsApp; 🗄️ Archive tucks it out of the way without deleting it (find it again under Archived Lists in this menu); and 🗑️ Delete removes it — and all its items — for good.',
    ],
  },
  {
    icon: '🗄️',
    title: 'Archived Lists',
    body: [
      'Lists you’ve archived from the home screen live here instead of cluttering your everyday list — nothing is lost.',
      'Restore a list with ♻️ to bring it back to the home screen, or delete it for good with 🗑️.',
    ],
  },
  {
    icon: '⚙️',
    title: 'Master List Builder',
    body: [
      'Your household’s own catalog editor — add, edit, or hide items and categories for your household without affecting anyone else’s.',
      'Share your household’s customizations with another household using a share code, and preview exactly what would change before importing.',
    ],
  },
  {
    icon: '🏠',
    title: 'Household',
    body: [
      'Your household is the group of people you share everyday grocery lists and the catalog with (family, roommates).',
      'Generate an invite code from here and share it (or use the WhatsApp button) to bring someone in — joining requires your approval (or any moderator/admin’s) before they’re actually added.',
      'You can leave a household at any time; a fresh solo household is set up for you automatically so you’re never left without one.',
    ],
  },
  {
    icon: '🎉',
    title: 'Groups',
    body: [
      'Groups are for a one-off event, trip, or potluck — a shared list with people who aren’t in your household, without merging households.',
      'Create a group or join one with an invite code (same approval step as a household). The member count shows on each group’s card and at the top of its member list.',
      'When adding items to a group’s list, you can optionally assign an item to a specific member ("who’s bringing what") — leave it Unassigned if it doesn’t matter yet. You can change who an item is assigned to later from Edit mode.',
      'Use the "Group by assigned to" toggle on a group’s list to see it organized by person instead of by category. The ⓘ info popover on any item also shows who added it and who it’s assigned to.',
    ],
  },
  {
    icon: '✉️',
    title: 'Invite Friends & Family',
    body: [
      'A generic "come try Grocio" message for someone who isn’t on the app yet — no household or group code attached.',
      'For adding someone to your household or a specific group, use the invite under Household or Groups instead — those carry the code that gets them approved into that household/group.',
    ],
  },
  {
    icon: '👤',
    title: 'Profile',
    body: [
      'Set your display name, contact number, country, and currency, or change your password.',
      'Country/currency aren’t required — they’re there for future features (reports, prices in your own currency).',
    ],
  },
  {
    icon: '💬',
    title: 'Feedback',
    body: [
      'Found a bug or have an idea? Send it here — it’s just a text box, nothing to fill in or categorize.',
    ],
  },
  {
    icon: '🌓',
    title: 'Other things worth knowing',
    body: [
      'The sun/moon icon next to the burger menu switches between light and dark mode — your choice is remembered.',
      'Grocio works offline once you’ve loaded it at least once, though changes you make offline aren’t synced until you’re back online.',
    ],
  },
];

export function HelpScreen({ nav }) {
  const [openIndex, setOpenIndex] = useState(0);

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Help & How-To</h1>
      </div>
      <div class="content">
        <p class="hint" style=${{ marginTop: 0 }}>A quick guide to everything Grocio can do. Tap a section to expand it.</p>
        ${HELP_SECTIONS.map((section, i) => html`
          <div class="card" style=${{ padding: 0, overflow: 'hidden' }} key=${section.title}>
            <div class="category-row" style=${{ padding: '14px 16px', borderBottom: 'none' }} onClick=${() => setOpenIndex((cur) => (cur === i ? -1 : i))}>
              <span style=${{ fontWeight: 600 }}>${section.icon} ${section.title}</span>
              <span class="count">${openIndex === i ? '▾' : '▸'}</span>
            </div>
            ${openIndex === i && html`
              <div style=${{ padding: '0 16px 14px' }}>
                ${section.body.map((p, j) => html`<p class="hint" style=${{ color: 'var(--text)', marginTop: j === 0 ? 0 : 8 }} key=${j}>${p}</p>`)}
              </div>
            `}
          </div>
        `)}
      </div>
    </div>
  `;
}
