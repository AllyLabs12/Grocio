import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchArchivedLists } from '../lib/data.js';
import { ListCard } from '../components/ListCard.js';

// Reached from the burger menu — household-scoped, same as the home
// screen's own list. A list only ends up here after being archived from
// its card (see ListCard.js); from here it can be restored back to the
// home screen or permanently deleted.
export function ArchivedListsScreen({ nav, householdId, user }) {
  const [lists, setLists] = useState(null);

  const reload = () => fetchArchivedLists(householdId).then(setLists).catch(console.error);
  useEffect(() => { reload(); }, [householdId]);

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Archived Lists</h1>
      </div>
      <div class="content">
        ${lists === null && html`<p>Loading…</p>`}
        ${lists && lists.length === 0 &&
          html`<div class="empty-state">
            <div class="big">🗄️</div>
            <p>No archived lists. Archive a list from its card on the home screen to see it here.</p>
          </div>`}
        ${lists && lists.map(
          (l) => html`<${ListCard} key=${l.id} list=${l} nav=${nav} onChanged=${reload} archived=${true} userId=${user.id} />`
        )}
      </div>
    </div>
  `;
}
