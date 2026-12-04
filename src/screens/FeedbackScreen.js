import React, { useState } from 'react';
import { html } from '../lib/html.js';
import { submitFeedback } from '../lib/data.js';

// Deliberately minimal: a text box and a submit button. Staff read these
// under Admin Portal -> Feedback (who submitted it and when — see
// AdminScreen.js); there's no category/rating/status here to keep this
// screen a 10-second thing to use.
export function FeedbackScreen({ nav, user }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    const trimmed = message.trim();
    if (!trimmed) return;
    setBusy(true);
    setError('');
    try {
      await submitFeedback(user.id, trimmed);
      setSent(true);
    } catch (err) {
      setError(err.message || 'Could not send feedback — try again.');
    } finally {
      setBusy(false);
    }
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Feedback</h1>
      </div>
      <div class="content">
        ${sent
          ? html`
            <div class="empty-state">
              <div class="big">🙏</div>
              <p>Thanks — your feedback has been sent.</p>
              <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => nav.pop()}>Back</button>
            </div>
          `
          : html`
            <p class="hint" style=${{ marginTop: 0 }}>
              Found a bug, or have an idea for Grocio? Let us know below.
            </p>
            <textarea
              rows="8"
              placeholder="What's on your mind?"
              value=${message}
              onInput=${(e) => setMessage(e.target.value)}
              style=${{ width: '100%', resize: 'vertical', fontFamily: 'inherit', fontSize: 'inherit' }}
            ></textarea>
            ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
            <div class="btn-row" style=${{ marginTop: 10 }}>
              <button class="btn btn-primary" onClick=${submit} disabled=${busy || !message.trim()}>
                ${busy ? 'Sending…' : 'Submit'}
              </button>
            </div>
          `}
      </div>
    </div>
  `;
}
