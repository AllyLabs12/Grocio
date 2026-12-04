import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchLists, signOut } from '../lib/data.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { BurgerMenu } from '../components/BurgerMenu.js';

export function HomeScreen({ nav, householdId, role }) {
  const [lists, setLists] = useState(null);

  const reload = () => fetchLists(householdId).then(setLists).catch(console.error);
  useEffect(() => { reload(); }, [householdId]);

  const menuItems = [
    { label: 'Profile', icon: '👤', onSelect: () => nav.push('profile') },
    { label: 'Invite Friends & Family', icon: '✉️', onSelect: () => nav.push('invite') },
    { label: 'Household', icon: '🏠', onSelect: () => nav.push('household') },
    { label: 'Groups', icon: '🎉', onSelect: () => nav.push('groups') },
    { label: 'Master List Builder', icon: '⚙️', onSelect: () => nav.push('catalog') },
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
            <p>No lists yet. Start your first one.</p>
          </div>`}
        ${lists && lists.map(
          (l) => html`
            <div class="card list-card" key=${l.id} onClick=${() => nav.push('listDetail', { list: l })}>
              <div>
                <div class="name">${l.name}</div>
                <div class="meta">${l.description || new Date(l.created_at).toLocaleDateString()}</div>
              </div>
            </div>
          `
        )}
      </div>
      <button class="fab" onClick=${() => nav.push('newList')}>+ New list</button>
    </div>
  `;
}
