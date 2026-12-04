import React, { useState } from 'react';
import { html } from '../lib/html.js';
import { sendMagicLink, verifyEmailCode } from '../lib/data.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { getRememberMe, setRememberMe } from '../lib/rememberMe.js';

export function AuthScreen() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [codeError, setCodeError] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [remember, setRemember] = useState(getRememberMe);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      // Recorded before the link/code is sent: read again once the session
      // actually gets written (either right here after verifying the code,
      // or later from the magic-link callback if the link is tapped
      // instead), to decide whether it goes into localStorage (stays
      // signed in after closing the browser) or sessionStorage (signed out
      // once the browser/tab closes).
      setRememberMe(remember);
      await sendMagicLink(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message || 'Could not send sign-in email. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    setCodeError('');
    setVerifying(true);
    try {
      // Succeeding here signs the user in immediately, right in this tab —
      // App.js's auth listener picks it up and moves on from this screen.
      await verifyEmailCode(email.trim(), code);
    } catch (err) {
      setCodeError(err.message || 'That code didn\'t work — check it and try again.');
    } finally {
      setVerifying(false);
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
            <p>Check <strong>${email}</strong> — we sent a 6-digit code (and a sign-in link, if you'd rather tap that instead).</p>
            <form onSubmit=${verify}>
              <label class="hint">Enter the code</label>
              <input
                type="text"
                inputmode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxlength="8"
                placeholder="123456"
                value=${code}
                onInput=${(e) => setCode(e.target.value)}
                style=${{ textAlign: 'center', fontSize: '22px', fontWeight: 700, letterSpacing: '4px' }}
              />
              <div style=${{ height: '12px' }} />
              <button class="btn btn-primary" type="submit" disabled=${verifying || !code.trim()}>
                ${verifying ? 'Verifying…' : 'Verify & sign in'}
              </button>
              ${codeError && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${codeError}</p>`}
            </form>
            <p class="hint" style=${{ marginTop: 14 }}>Didn't get it? Check spam, or go back and try again.</p>
            <button class="btn btn-secondary" onClick=${() => { setSent(false); setCode(''); setCodeError(''); }}>Use a different email</button>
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
              ${busy ? 'Sending…' : 'Send sign-in code'}
            </button>
            ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
          </form>`}
    </div>
  `;
}
