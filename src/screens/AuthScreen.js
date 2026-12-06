import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import {
  signIn,
  signUp,
  resendSignupConfirmation,
  requestPasswordReset,
  setNewPassword,
  validateFullName,
  validatePassword,
  signOut,
} from '../lib/data.js';
import { getRememberMe, setRememberMe } from '../lib/rememberMe.js';
import { COUNTRIES, countryByCode } from '../lib/countries.js';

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

// Shown once, right after a Create Account confirmation link is clicked
// (App.js detects this via the "grocio-just-verified-email" flag — see
// lib/emailVerification.js — and signs the person back out first, the
// same way RecoveryScreen above does for password resets). Nothing to do
// here but confirm it worked and hand them to the Login form.
export function EmailVerifiedScreen({ onDone }) {
  return html`
    <div class="auth-wrap">
      <div class="hero">
        <img src="/assets/grocio-hero.png" alt="Grocio — Your Groceries & Shopping companion, by Shoppe5.com" />
      </div>
      <div class="auth-body">
        <div class="card">
          <p style=${{ fontWeight: 700, marginTop: 0 }}>Email Verified Successfully</p>
          <p class="hint">Your account is now ready to use.</p>
          <button class="btn btn-primary" style=${{ marginTop: 8 }} onClick=${onDone}>Login</button>
        </div>
      </div>
    </div>
  `;
}

// Three modes:
//  - signin: Login — Email Address + Password only. No username, no OTP,
//    no magic links, no social providers.
//  - signup: Create Account — Full Name, Country, Mobile Number (with
//    country code), Email Address, Password, Confirm Password. Account
//    can't log in until the email is verified (enforced by Supabase itself
//    when "Confirm email" is on — see signIn in data.js).
//  - forgot: enter the email on file; sends a password reset *link* only
//    (no OTP/code anywhere in this flow). Tapping the link brings them
//    back into Grocio and hands off to RecoveryScreen above, where the
//    new password is actually set (twice, to catch typos).
export function AuthScreen() {
  const [mode, setMode] = useState('signin');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Login
  const [loginEmail, setLoginEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(getRememberMe);

  // Create Account
  const [suFullName, setSuFullName] = useState('');
  const [suCountry, setSuCountry] = useState('');
  const [suDial, setSuDial] = useState('+971');
  const [suPhoneNumber, setSuPhoneNumber] = useState('');
  const [suEmail, setSuEmail] = useState('');
  const [suPassword, setSuPassword] = useState('');
  const [suConfirmPassword, setSuConfirmPassword] = useState('');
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

  // Picking a country suggests its dial code as a starting point (same
  // pattern as ProfileScreen.js) — not forced, since a SIM from one
  // country and residence in another both happen.
  const onCountryChange = (code) => {
    setSuCountry(code);
    const c = countryByCode(code);
    if (c) setSuDial(c.dial);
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
      await signIn(loginEmail.trim(), password);
    } catch (err) {
      setError(err.message || 'Could not sign in. Check your email and password.');
    } finally {
      setBusy(false);
    }
  };

  const submitSignUp = async (e) => {
    e.preventDefault();
    setError('');
    const badName = validateFullName(suFullName);
    if (badName) {
      setError(badName);
      return;
    }
    if (!suCountry) {
      setError('Please select your country.');
      return;
    }
    if (!suPhoneNumber.trim()) {
      setError('Please enter your mobile number.');
      return;
    }
    const badPassword = validatePassword(suPassword);
    if (badPassword) {
      setError(badPassword);
      return;
    }
    if (suPassword !== suConfirmPassword) {
      setError('Those two passwords don’t match.');
      return;
    }
    setBusy(true);
    try {
      setRememberMe(remember);
      const result = await signUp({
        fullName: suFullName,
        country: suCountry,
        phone: `${suDial} ${suPhoneNumber.trim()}`,
        email: suEmail.trim(),
        password: suPassword,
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
          <p style=${{ fontWeight: 700, marginTop: 0 }}>Check your email.</p>
          <p>We've sent a verification link to <strong>${suEmail}</strong>.</p>
          <p class="hint">Please verify your email before logging in.</p>
          <button class="btn btn-secondary" onClick=${doResendSignup} disabled=${resendBusy || resendCooldown > 0}>
            ${resendBusy ? 'Sending…' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Verification Email'}
          </button>
          ${resendNote && html`<p class="hint" style=${{ marginTop: 6 }}>${resendNote}</p>`}
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => { setSignedUp(false); goTo('signin'); }}>Back to Login</button>
        </div>`
      : html`<form class="card" onSubmit=${submitSignUp}>
          <label class="hint">Full Name</label>
          <input
            type="text"
            required
            minlength="2"
            maxlength="100"
            autoComplete="name"
            placeholder="Your full name"
            value=${suFullName}
            onInput=${(e) => setSuFullName(e.target.value)}
          />
          <div style=${{ height: '10px' }} />
          <label class="hint">Country</label>
          <select required value=${suCountry} onChange=${(e) => onCountryChange(e.target.value)}>
            <option value="">— Select —</option>
            ${COUNTRIES.map((c) => html`<option value=${c.code} key=${c.code}>${c.name}</option>`)}
          </select>
          <div style=${{ height: '10px' }} />
          <label class="hint">Mobile Number</label>
          <div class="qty-row-controls" style=${{ paddingLeft: 0 }}>
            <select class="unit-select control-sm" style=${{ maxWidth: '110px' }} value=${suDial} onChange=${(e) => setSuDial(e.target.value)}>
              ${COUNTRIES.map((c) => html`<option value=${c.dial} key=${c.code}>${c.dial} ${c.code}</option>`)}
            </select>
            <input
              type="tel"
              required
              autoComplete="tel-national"
              placeholder="50 123 4567"
              value=${suPhoneNumber}
              onInput=${(e) => setSuPhoneNumber(e.target.value)}
              style=${{ flex: 1 }}
            />
          </div>
          <div style=${{ height: '10px' }} />
          <label class="hint">Email Address</label>
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value=${suEmail}
            onInput=${(e) => setSuEmail(e.target.value)}
          />
          <div style=${{ height: '10px' }} />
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
          <div style=${{ height: '10px' }} />
          <label class="hint">Confirm Password</label>
          <input
            type="password"
            required
            minlength="6"
            autoComplete="new-password"
            placeholder="Same password again"
            value=${suConfirmPassword}
            onInput=${(e) => setSuConfirmPassword(e.target.value)}
          />
          <div style=${{ height: '12px' }} />
          <button class="btn btn-primary" type="submit" disabled=${busy}>
            ${busy ? 'Creating account…' : 'Create Account'}
          </button>
          ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
          <button type="button" class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => goTo('signin')}>
            Already have an account? Login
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
            Back to Login
          </button>
        </div>`
      : html`<form class="card" onSubmit=${submitRequestReset}>
          <label class="hint">Email Address</label>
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
            ${busy ? 'Sending…' : 'Send Reset Link'}
          </button>
          ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
          <button type="button" class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => goTo('signin')}>
            Back to Login
          </button>
        </form>`;
  } else {
    body = html`<form class="card" onSubmit=${submitSignIn}>
      <label class="hint">Email Address</label>
      <input
        type="email"
        required
        autoComplete="username"
        autoFocus
        placeholder="you@example.com"
        value=${loginEmail}
        onInput=${(e) => setLoginEmail(e.target.value)}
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
        ${busy ? 'Logging in…' : 'Login'}
      </button>
      ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
      <div class="btn-row" style=${{ marginTop: 10 }}>
        <button type="button" class="btn btn-secondary" onClick=${() => goTo('forgot')}>Forgot Password?</button>
        <button type="button" class="btn btn-secondary" onClick=${() => goTo('signup')}>Create Account</button>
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
