import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchMyProfile, updateMyProfile, changePasswordAndSignOut, validatePassword } from '../lib/data.js';
import { COUNTRIES, CURRENCIES, countryByCode } from '../lib/countries.js';

// Splits the stored "+<dial> <number>" phone string back into its two
// parts for the two separate controls (country-code select + number
// input). Falls back to the UAE dial code so the select always has a
// sensible default rather than sitting on a blank first option.
function splitPhone(phone) {
  if (!phone) return { dial: '+971', number: '' };
  const m = phone.match(/^(\+\d+)\s*(.*)$/);
  if (!m) return { dial: '+971', number: phone };
  return { dial: m[1], number: m[2] };
}

export function ProfileScreen({ nav }) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [displayName, setDisplayName] = useState('');
  const [dial, setDial] = useState('+971');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [country, setCountry] = useState('');
  const [currency, setCurrency] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    fetchMyProfile()
      .then((p) => {
        setProfile(p);
        setDisplayName(p.display_name || '');
        const { dial: d, number } = splitPhone(p.phone);
        setDial(d);
        setPhoneNumber(number);
        setCountry(p.country || '');
        setCurrency(p.currency || '');
      })
      .catch((err) => setError(err.message || 'Could not load your profile.'));
  }, []);

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 1800);
  };

  // Picking a country suggests its dial code and currency as a starting
  // point — not forced, since someone can live in one country on a SIM
  // from another, or want prices tracked in a currency other than their
  // country's default.
  const onCountryChange = (code) => {
    setCountry(code);
    const c = countryByCode(code);
    if (c) {
      setDial(c.dial);
      if (!currency) setCurrency(c.currency);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSavingProfile(true);
    try {
      const trimmedNumber = phoneNumber.trim();
      await updateMyProfile({
        display_name: displayName.trim() || null,
        phone: trimmedNumber ? `${dial} ${trimmedNumber}` : null,
        country: country || null,
        currency: currency || null,
      });
      flash('Saved');
    } catch (err) {
      setError(err.message || 'Could not save your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setError('');
    const badPassword = validatePassword(newPassword);
    if (badPassword) {
      setError(badPassword);
      return;
    }
    const ok = window.confirm(
      "This will sign you out, and you'll need to log in again with your new password. Continue?"
    );
    if (!ok) return;
    setSavingPassword(true);
    try {
      await changePasswordAndSignOut(newPassword);
      // changePasswordAndSignOut signs out; App.js's auth listener takes it
      // from here back to the sign-in screen.
    } catch (err) {
      setError(err.message || 'Could not change your password.');
      setSavingPassword(false);
    }
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Profile</h1>
      </div>
      <div class="content">
        ${!profile && !error && html`<p>Loading…</p>`}
        ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
        ${profile && html`
          <form class="card" onSubmit=${saveProfile}>
            <p class="hint" style=${{ marginTop: 0 }}>Signed in as <strong>${profile.display_name || profile.username || profile.email}</strong> (${profile.email})</p>

            <label class="hint">Full Name</label>
            <input
              type="text"
              placeholder="Your name"
              value=${displayName}
              onInput=${(e) => setDisplayName(e.target.value)}
            />

            <div style=${{ height: '10px' }} />
            <label class="hint">Contact number</label>
            <div class="qty-row-controls" style=${{ paddingLeft: 0 }}>
              <select class="unit-select control-sm" style=${{ maxWidth: '110px' }} value=${dial} onChange=${(e) => setDial(e.target.value)}>
                ${COUNTRIES.map((c) => html`<option value=${c.dial} key=${c.code}>${c.dial} ${c.code}</option>`)}
              </select>
              <input
                type="tel"
                placeholder="50 123 4567"
                value=${phoneNumber}
                onInput=${(e) => setPhoneNumber(e.target.value)}
                style=${{ flex: 1 }}
              />
            </div>
            <p class="hint" style=${{ marginTop: 4 }}>Used for WhatsApp/SMS notifications, if we add those later.</p>

            <div style=${{ height: '10px' }} />
            <label class="hint">Country</label>
            <select value=${country} onChange=${(e) => onCountryChange(e.target.value)}>
              <option value="">— Select —</option>
              ${COUNTRIES.map((c) => html`<option value=${c.code} key=${c.code}>${c.name}</option>`)}
            </select>
            <p class="hint" style=${{ marginTop: 4 }}>Used to record purchases in your local time zone.</p>

            <div style=${{ height: '10px' }} />
            <label class="hint">Currency</label>
            <select value=${currency} onChange=${(e) => setCurrency(e.target.value)}>
              <option value="">— Select —</option>
              ${CURRENCIES.map((cur) => html`<option value=${cur} key=${cur}>${cur}</option>`)}
            </select>
            <p class="hint" style=${{ marginTop: 4 }}>Prices you record will be shown in this currency.</p>

            <div style=${{ height: '14px' }} />
            <button class="btn btn-primary" type="submit" disabled=${savingProfile}>
              ${savingProfile ? 'Saving…' : 'Save profile'}
            </button>
          </form>

          <div class="card">
            <p class="hint" style=${{ marginTop: 0, fontWeight: 700, color: 'var(--text)' }}>Change password</p>
            <form onSubmit=${savePassword}>
              <label class="hint">New password</label>
              <input
                type="password"
                minlength="6"
                autoComplete="new-password"
                placeholder="At least 6 characters, no spaces"
                value=${newPassword}
                onInput=${(e) => setNewPassword(e.target.value)}
              />
              <div style=${{ height: '12px' }} />
              <button class="btn btn-secondary" type="submit" disabled=${savingPassword || newPassword.length === 0}>
                ${savingPassword ? 'Saving…' : 'Change password'}
              </button>
            </form>
          </div>
        `}
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
