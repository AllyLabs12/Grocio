import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchLists, signOut } from '../lib/data.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { BurgerMenu } from '../components/BurgerMenu.js';
import { ListCard } from '../components/ListCard.js';

export function HomeScreen({ nav, householdId, user, role }) {
  const [lists, setLists] = useState(null);

  const reload = () => fetchLists(householdId).then(setLists).catch(console.error);
  useEffect(() => { reload(); }, [householdId]);

  const menuItems = [
    { label: 'Profile', icon: '👤', onSelect: () => nav.push('profile') },
    { label: 'Invite Friends & Family', icon: '✉️', onSelect: () => nav.push('invite') },
    { label: 'Household', icon: '🏠', onSelect: () => nav.push('household') },
    { label: 'Groups', icon: '🎉', onSelect: () => nav.push('groups') },
    { label: 'Master List Builder', icon: '⚙️', onSelect: () => nav.push('catalog') },
    { label: 'Archived Lists', icon: '🗄️', onSelect: () => nav.push('archivedLists') },
    { label: 'Feedback', icon: '💬', onSelect: () => nav.push('feedback') },
    { label: 'Help & How-To', icon: '❓', onSelect: () => nav.push('help') },
    ...(role === 'admin' || role === 'moderator'
      ? [{ label: 'Admin Portal', icon: '🛡️', onSelect: () => nav.push('admin') }]
      : []),
    { label: 'Sign out', icon: '⏻', onSelect: () => signOut(), danger: true },
  ];

  return html`
    <div class="app-shell">
      <div class="topbar">
        <div class="brand-block" style=${{ flex: 1 }}>
          <h1 class="brand-wordmark">Grocio <span class="brand-byline">by Shoppe5.com</span></h1>
          <div class="brand-tagline">Your Groceries & Shopping companion.</div>
        </div>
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
            <p>New to Grocio? Check <a onClick=${() => nav.push('help')}>Help &amp; How-To</a> in the menu for a quick walkthrough of everything it can do.</p>
          </div>`}
        ${lists && lists.map(
          (l) => html`<${ListCard} key=${l.id} list=${l} nav=${nav} onChanged=${reload} userId=${user.id} />`
        )}
      </div>
      <button class="fab" onClick=${() => nav.push('newList')}>+ New list</button>
    </div>
  `;
}
