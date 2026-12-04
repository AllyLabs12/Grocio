import React, { useState } from 'react';
import { html } from '../lib/html.js';

// Generic, app-level invite: "come try Grocio" — not a household invite
// and not a group invite. Those stay exactly where they were (inside
// Household and Groups respectively, each with its own join code), because
// joining your household or your event is a different action from just
// introducing someone to the app. This one carries no code at all — it's
// a plain intro message + link, for someone who isn't on Grocio yet.
function buildIntroMessage() {
  const url = window.location.origin;
  return [
    `Hey! I'd like to invite you to try *Grocio* — Your Groceries & Shopping Companion 🛒`,
    '',
    'It’s a free app for sharing grocery lists with your household, and for organizing lists for events or get-togethers with friends:',
    '• Shared, always up-to-date lists — everyone sees the same list, in real time',
    '• Separate spaces for your household vs. one-off events/parties',
    '• Quick-add from a big item catalog, with notes, brands and quantities',
    '• Check items off as you shop, and share any list over WhatsApp',
    '',
    `Get it here: ${url}`,
  ].join('\n');
}

export function InviteScreen({ nav }) {
  const message = buildIntroMessage();
  const [toast, setToast] = useState('');
  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1800); };

  const shareOnWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
  };

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      flash('Copied');
    } catch {
      // clipboard API unavailable — the message is already shown on screen to copy by hand
    }
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Invite Friends & Family</h1>
      </div>
      <div class="content">
        <p class="hint" style=${{ marginTop: 0 }}>
          Introduce someone to Grocio — this just shares the app itself, not a specific household or group.
          (To add someone to your household or a group, use the invite under Household or Groups instead.)
        </p>

        <div class="card">
          <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Preview</div>
          <p style=${{ whiteSpace: 'pre-wrap', margin: 0 }}>${message}</p>
        </div>

        <div class="btn-row" style=${{ marginTop: 12 }}>
          <button class="btn btn-whatsapp" onClick=${shareOnWhatsApp}>Share via WhatsApp</button>
          <button class="btn btn-secondary" onClick=${copyMessage}>Copy</button>
        </div>
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
