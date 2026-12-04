import React, { useState } from 'react';
import { html } from '../lib/html.js';
import { sendMagicLink } from '../lib/data.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { getRememberMe, setRememberMe } from '../lib/rememberMe.js';

export function AuthScreen() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(getRememberMe);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      // Recorded before the link is sent: this is read again once the
      // magic-link callback actually writes the session (after the user
      // taps the link in their email), to decide whether that session goes
      // into localStorage (stays signed in after closing the browser) or
      // sessionStorage (signed out once the browser/tab closes).
      setRememberMe(remember);
      await sendMagicLink(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message || 'Could not send link. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return html`
    <div class="auth-wrap">
      <div style=${{ position: 'absolute', top: 16, right: 16 }}><${ThemeToggle} /></div>
      <div class="hero">
        <img src="/assets/grocio-hero.jpg" alt="Grocio — Your Groceries & Shopping companion, by Shoppe5.com" />
      </div>
      ${sent
        ? html`<div class="card">
            <p>Check <strong>${email}</strong> for a sign-in link.</p>
            <p class="hint">Didn't get it? Check spam, or go back and try again.</p>
            <button class="btn btn-secondary" onClick=${() => setSent(false)}>Use a different email</button>
          </div>`
        : html`<form class="card" onSubmit=${submit}>
            <label class="hint">Email</label>
            <input
              type="email"
              required
              placeholder="you@example.com"
              value=${email}
              onInput=${(e) => setEmail(e.target.value)}
            />
            <label class="checkbox-row">
              <input type="checkbox" checked=${remember} onChange=${(e) => setRemember(e.target.checked)} />
              <span>Keep me signed in on this device</span>
            </label>
            <div style=${{ height: '12px' }} />
            <button class="btn btn-primary" type="submit" disabled=${busy}>
              ${busy ? 'Sending…' : 'Send sign-in link'}
            </button>
            ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
          </form>`}
    </div>
  `;
}
