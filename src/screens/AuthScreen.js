import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import {
  signInWithUsername,
  signUpWithUsername,
  resendSignupConfirmation,
  requestPasswordReset,
  setNewPassword,
  validateUsername,
  validatePassword,
  signOut,
} from '../lib/data.js';
import { getRememberMe, setRememberMe } from '../lib/rememberMe.js';

// Shown instead of the normal app when the person arrived via a password
// reset *link* (App.js tells them apart by the PASSWORD_RECOVERY auth
// event). Supabase already quietly signs them into a short-lived recovery
// session for this — there's nothing to enter but the new password
// (typed twice, to catch typos) — and once it's set we sign them back out
// so the fresh password is what they actually use to get in, rather than
// leaving the recovery session itself as their session.
export function RecoveryScreen({ onDone }) {
  const [newPassword, setNewPasswordValue] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const badPassword = validatePassword(newPassword);
    if (badPassword) {
      setError(badPassword);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Those two passwords don’t match.');
      return;
    }
    setBusy(true);
    try {
      await setNewPassword(newPassword);
      await signOut();
      onDone();
    } catch (err) {
      setError(err.message || 'Could not set your new password.');
    } finally {
      setBusy(false);
    }
  };

  return html`
    <div class="auth-wrap">
      <div class="hero">
        <img src="/assets/grocio-hero.png" alt="Grocio — Your Groceries & Shopping companion, by Shoppe5.com" />
      </div>
      <div class="auth-body">
        <form class="card" onSubmit=${submit}>
          <p class="hint" style=${{ marginTop: 0 }}>You followed a password reset link — set a new password to finish.</p>
          <label class="hint">New password</label>
          <input
            type="password"
            required
            minlength="6"
            autoComplete="new-password"
            autoFocus
            placeholder="At least 6 characters, no spaces"
            value=${newPassword}
            onInput=${(e) => setNewPasswordValue(e.target.value)}
          />
          <div style=${{ height: '10px' }} />
          <label class="hint">Re-enter new password</label>
          <input
            type="password"
            required
            minlength="6"
            autoComplete="new-password"
            placeholder="Same password again"
            value=${confirmPassword}
            onInput=${(e) => setConfirmPassword(e.target.value)}
          />
          <div style=${{ height: '12px' }} />
          <button class="btn btn-primary" type="submit" disabled=${busy}>
            ${busy ? 'Saving…' : 'Set new password & sign in again'}
          </button>
          ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
        </form>
      </div>
    </div>
  `;
}

// Three modes:
//  - signin: email (or username) + password — labeled "Email address"
//    since that's what most people will type without thinking, but a
//    username still works for anyone used to it (the day-to-day path;
//    browsers can offer to save this).
//  - signup: username + display name + email + password. Email is still
//    needed — it's how Supabase Auth actually identifies the account, and
//    it's where password-reset/recovery mail goes.
//  - forgot: enter the email on file; sends a password reset *link* only
//    (no OTP/code anywhere in this flow). Tapping the link brings them
//    back into Grocio and hands off to RecoveryScreen above, where the
//    new password is actually set (twice, to catch typos).
export function AuthScreen() {
  const [mode, setMode] = useState('signin');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Sign in
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(getRememberMe);

  // Sign up
  const [suUsername, setSuUsername] = useState('');
  const [suDisplayName, setSuDisplayName] = useState('');
  const [suEmail, setSuEmail] = useState('');
  const [suPassword, setSuPassword] = useState('');
  const [signedUp, setSignedUp] = useState(false);

  // Forgot password
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Resend (the signup-confirmation email and the forgot-password link
  // both use this — only one of those two screens is ever showing at
  // once, so one shared cooldown is enough). A plain countdown rather
  // than letting someone immediately re-trigger the same email, which
  // just invites hitting Supabase's own rate limit instead of a clear
  // "wait a moment" in the UI.
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNote, setResendNote] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const goTo = (m) => {
    setMode(m);
    setError('');
    setResendNote('');
  };

  const doResendSignup = async () => {
    setResendBusy(true);
    setResendNote('');
    try {
      await resendSignupConfirmation(suEmail);
      setResendNote('Sent again — check your inbox (and spam folder).');
      setResendCooldown(30);
    } catch (err) {
      setResendNote(err.message || "Couldn't resend that — try again shortly.");
    } finally {
      setResendBusy(false);
    }
  };

  const doResendReset = async () => {
    setResendBusy(true);
    setResendNote('');
    try {
      await requestPasswordReset(resetEmail.trim());
      setResendNote('Sent again — check your inbox (and spam folder).');
      setResendCooldown(30);
    } catch (err) {
      setResendNote(err.message || "Couldn't resend that — try again shortly.");
    } finally {
      setResendBusy(false);
    }
  };

  const submitSignIn = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      // Recorded before signing in: read again once the session is
      // actually written, to decide whether it goes into localStorage
      // (stays signed in after closing the browser) or sessionStorage
      // (signed out once the browser/tab closes).
      setRememberMe(remember);
      await signInWithUsername(username.trim(), password);
    } catch (err) {
      setError(err.message || 'Could not sign in. Check your email and password.');
    } finally {
      setBusy(false);
    }
  };

  const submitSignUp = async (e) => {
    e.preventDefault();
    setError('');
    if (!validateUsername(suUsername)) {
      setError('Username must be 3-20 characters: lowercase letters, numbers, underscore only.');
      return;
    }
    const badPassword = validatePassword(suPassword);
    if (badPassword) {
      setError(badPassword);
      return;
    }
    setBusy(true);
    try {
      setRememberMe(remember);
      const result = await signUpWithUsername({
        username: suUsername,
        email: suEmail.trim(),
        password: suPassword,
        displayName: suDisplayName,
      });
      // If email confirmation is on, there's no session yet until they
      // confirm; if it's off, signUp already returns a session and
      // App.js's auth listener moves on by itself.
      if (!result.session) { setSignedUp(true); setResendNote(''); setResendCooldown(0); }
    } catch (err) {
      setError(err.message || 'Could not create your account.');
    } finally {
      setBusy(false);
    }
  };

  const submitRequestReset = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await requestPasswordReset(resetEmail.trim());
      setResetSent(true);
      setResendNote('');
      setResendCooldown(0);
    } catch (err) {
      setError(err.message || 'Could not send a reset email.');
    } finally {
      setBusy(false);
    }
  };

  let body;

  if (mode === 'signup') {
    body = signedUp
      ? html`<div class="card">
          <p>Almost there — check <strong>${suEmail}</strong> to confirm your account, then sign in.</p>
          <p class="hint">Didn't get it? Check spam, or send it again.</p>
          <button class="btn btn-secondary" onClick=${doResendSignup} disabled=${resendBusy || resendCooldown > 0}>
            ${resendBusy ? 'Sending…' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend confirmation email'}
          </button>
          ${resendNote && html`<p class="hint" style=${{ marginTop: 6 }}>${resendNote}</p>`}
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => { setSignedUp(false); goTo('signin'); }}>Back to sign in</button>
        </div>`
      : html`<form class="card" onSubmit=${submitSignUp}>
          <label class="hint">Username</label>
          <div class="field-sample-wrap">
            <input
              type="text"
              required
              autoComplete="username"
              value=${suUsername}
              onInput=${(e) => setSuUsername(e.target.value.toLowerCase())}
            />
            ${!suUsername && html`
              <span class="field-sample">Mohammed14 <span class="hint-fine">(Sample User)</span></span>
            `}
          </div>
          <div style=${{ height: '10px' }} />
          <label class="hint">Display name</label>
          <div class="field-sample-wrap">
            <input
              type="text"
              autoComplete="name"
              value=${suDisplayName}
              onInput=${(e) => setSuDisplayName(e.target.value)}
            />
            ${!suDisplayName && html`
              <span class="field-sample">Mohammed Hussain <span class="hint-fine">(Sample Name)</span></span>
            `}
          </div>
          <div style=${{ height: '10px' }} />
          <label class="hint">Email</label>
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value=${suEmail}
            onInput=${(e) => setSuEmail(e.target.value)}
          />
          <p class="hint" style=${{ marginTop: 2 }}>Also used to sign in — your username works too.</p>
          <label class="hint">Password</label>
          <input
            type="password"
            required
            minlength="6"
            autoComplete="new-password"
            placeholder="At least 6 characters, no spaces"
            value=${suPassword}
            onInput=${(e) => setSuPassword(e.target.value)}
          />
          <div style=${{ height: '12px' }} />
          <button class="btn btn-primary" type="submit" disabled=${busy}>
            ${busy ? 'Creating account…' : 'Create account'}
          </button>
          ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
          <button type="button" class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => goTo('signin')}>
            Already have an account? Sign in
          </button>
        </form>`;
  } else if (mode === 'forgot') {
    body = resetSent
      ? html`<div class="card">
          <p>Check <strong>${resetEmail}</strong> for a password reset link.</p>
          <p class="hint">Tap it and you'll land back in Grocio to set a new password.</p>
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${doResendReset} disabled=${resendBusy || resendCooldown > 0}>
            ${resendBusy ? 'Sending…' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Didn't get it? Resend link"}
          </button>
          ${resendNote && html`<p class="hint" style=${{ marginTop: 6 }}>${resendNote}</p>`}
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => { setResetSent(false); setResendNote(''); setResendCooldown(0); }}>
            Use a different email
          </button>
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => goTo('signin')}>
            Back to sign in
          </button>
        </div>`
      : html`<form class="card" onSubmit=${submitRequestReset}>
          <label class="hint">Email on your account</label>
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value=${resetEmail}
            onInput=${(e) => setResetEmail(e.target.value)}
          />
          <div style=${{ height: '12px' }} />
          <button class="btn btn-primary" type="submit" disabled=${busy}>
            ${busy ? 'Sending…' : 'Send reset link'}
          </button>
          ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
          <button type="button" class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => goTo('signin')}>
            Back to sign in
          </button>
        </form>`;
  } else {
    body = html`<form class="card" onSubmit=${submitSignIn}>
      <label class="hint">Email address</label>
      <input
        type="text"
        required
        autoComplete="username"
        autoFocus
        placeholder="you@example.com"
        value=${username}
        onInput=${(e) => setUsername(e.target.value)}
      />
      <div style=${{ height: '10px' }} />
      <label class="hint">Password</label>
      <input
        type="password"
        required
        autoComplete="current-password"
        placeholder="Your password"
        value=${password}
        onInput=${(e) => setPassword(e.target.value)}
      />
      <label class="checkbox-row">
        <input type="checkbox" checked=${remember} onChange=${(e) => setRemember(e.target.checked)} />
        <span>Keep me signed in on this device</span>
      </label>
      <div style=${{ height: '12px' }} />
      <button class="btn btn-primary" type="submit" disabled=${busy}>
        ${busy ? 'Signing in…' : 'Sign in'}
      </button>
      ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
      <div class="btn-row" style=${{ marginTop: 10 }}>
        <button type="button" class="btn btn-secondary" onClick=${() => goTo('forgot')}>Forgot password?</button>
        <button type="button" class="btn btn-secondary" onClick=${() => goTo('signup')}>Create account</button>
      </div>
    </form>`;
  }

  return html`
    <div class="auth-wrap">
      <div class="hero">
        <img src="/assets/grocio-hero.png" alt="Grocio — Your Groceries & Shopping companion, by Shoppe5.com" />
      </div>
      <div class="auth-body">${body}</div>
    </div>
  `;
}
