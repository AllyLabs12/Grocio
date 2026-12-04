import React from 'react';
import { html } from '../lib/html.js';

// A single, clearly-labeled "Invite friends & family" entry point off the
// burger menu. It doesn't do any inviting itself — a household invite and
// a group invite are genuinely different things (who gets to see your
// day-to-day shared lists vs. who's helping with one event), each with
// its own code/flow already built into its own screen (HouseholdScreen /
// GroupDetailScreen). This screen just makes the two choices visible and
// discoverable in one place, named the way people actually think about
// the action ("invite someone"), rather than requiring them to already
// know that invites live inside "Household" or "Groups".
export function InviteScreen({ nav }) {
  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Invite friends & family</h1>
      </div>
      <div class="content">
        <p class="hint" style=${{ marginTop: 0 }}>Choose who you're inviting and what for.</p>

        <div class="card list-card" onClick=${() => nav.push('household')}>
          <div>
            <div class="name">🏠 Invite to your household</div>
            <div class="meta">For family you live with or share groceries with every day — they'll see and add to the same lists as you.</div>
          </div>
          <span class="count">›</span>
        </div>

        <div class="card list-card" style=${{ marginTop: 12 }} onClick=${() => nav.push('groups')}>
          <div>
            <div class="name">🎉 Invite to an event or group</div>
            <div class="meta">For a party, potluck, or trip — friends or other households who just need to collaborate on one shared list, without joining your household.</div>
          </div>
          <span class="count">›</span>
        </div>
      </div>
    </div>
  `;
}
