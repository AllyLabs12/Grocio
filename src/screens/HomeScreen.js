import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchLists, signOut } from '../lib/data.js';
import { IconHouseHeart, IconGear, IconPower } from '../lib/icons.js';
import { ThemeToggle } from '../components/ThemeToggle.js';

export function HomeScreen({ nav, householdId }) {
  const [lists, setLists] = useState(null);

  const reload = () => fetchLists(householdId).then(setLists).catch(console.error);
  useEffect(() => { reload(); }, [householdId]);

  return html`
    <div class="app-shell">
      <div class="topbar">
        <h1 style=${{ flex: 1, margin: 0 }}><img class="brand-logo" src="/assets/grocio-wordmark.png" alt="Grocio" /></h1>
        <button class="icon-btn" title="Household" onClick=${() => nav.push('household')}><${IconHouseHeart} /></button>
        <button class="icon-btn" title="Groups" onClick=${() => nav.push('groups')}>🎉</button>
        <button class="icon-btn" title="Master List Builder" onClick=${() => nav.push('catalog')}><${IconGear} /></button>
        <${ThemeToggle} />
        <button class="icon-btn" title="Sign out" onClick=${() => signOut()}><${IconPower} /></button>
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
