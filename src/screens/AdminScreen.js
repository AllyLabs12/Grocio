import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import {
  fetchAllPendingRequests,
  approveMembershipRequest,
  rejectMembershipRequest,
  fetchAllProfiles,
  fetchUserRoles,
  setUserRole,
  setUserDisabled,
  adminCreateUser,
  adminDeleteUser,
  fetchAllFeedback,
  validatePassword,
} from '../lib/data.js';

// Accessible to admins and moderators alike (the burger menu only shows the
// entry to those — see HomeScreen.js); role management, disabling, and
// create/delete accounts are further narrowed to admins only, both here
// (hiding the controls) and server-side (RLS / the RPC's own check / the
// Edge Functions' own check) — a moderator poking the API directly gets
// the same "only admins can do this" rejection the UI is hiding.
export function AdminScreen({ nav, user, role }) {
  const isAdmin = role === 'admin';
  const [tab, setTab] = useState('requests');

  const [requests, setRequests] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [profiles, setProfiles] = useState(null);
  const [roles, setRoles] = useState({});
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', displayName: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1800); };

  const reloadRequests = () => fetchAllPendingRequests().then(setRequests).catch(console.error);
  useEffect(() => { reloadRequests(); }, []);

  const reloadFeedback = () => fetchAllFeedback().then(setFeedback).catch(console.error);
  useEffect(() => { if (tab === 'feedback') reloadFeedback(); }, [tab]);

  const reloadUsers = () => {
    fetchAllProfiles(search).then(setProfiles).catch(console.error);
    fetchUserRoles()
      .then((rows) => setRoles(Object.fromEntries(rows.map((r) => [r.user_id, r.role]))))
      .catch(console.error);
  };
  useEffect(() => { reloadUsers(); }, [search]);

  const doApprove = async (id) => {
    try {
      await approveMembershipRequest(id);
      flash('Approved');
      reloadRequests();
    } catch (err) {
      alert(err.message || 'Could not approve');
    }
  };

  const doReject = async (id) => {
    if (!window.confirm('Reject this request?')) return;
    try {
      await rejectMembershipRequest(id);
      flash('Rejected');
      reloadRequests();
    } catch (err) {
      alert(err.message || 'Could not reject');
    }
  };

  const changeRole = async (userId, nextRole) => {
    try {
      await setUserRole(userId, nextRole);
      flash(nextRole ? `Made ${nextRole}` : 'Role removed');
      reloadUsers();
    } catch (err) {
      alert(err.message || 'Could not change role');
    }
  };

  const toggleDisabled = async (p) => {
    const next = !p.disabled;
    if (next && !window.confirm(`Disable ${p.username || p.display_name}? They'll immediately lose access to all household/group data.`)) return;
    try {
      await setUserDisabled(p.id, next);
      flash(next ? 'Disabled' : 'Re-enabled');
      reloadUsers();
    } catch (err) {
      alert(err.message || 'Could not update that account');
    }
  };

  const doDelete = async (p) => {
    if (!window.confirm(`Permanently delete ${p.username || p.display_name}'s account? This cannot be undone.`)) return;
    try {
      await adminDeleteUser(p.id);
      flash('Account deleted');
      reloadUsers();
    } catch (err) {
      alert(err.message || 'Could not delete that account');
    }
  };

  const submitCreate = async (e) => {
    e.preventDefault();
    setError('');
    const badPassword = validatePassword(newUser.password);
    if (badPassword) {
      setError(badPassword);
      return;
    }
    setBusy(true);
    try {
      await adminCreateUser(newUser);
      setNewUser({ username: '', displayName: '', email: '', password: '' });
      setCreating(false);
      flash('Account created');
      reloadUsers();
    } catch (err) {
      setError(err.message || 'Could not create that account');
    } finally {
      setBusy(false);
    }
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Admin Portal</h1>
      </div>
      <div class="content">
        <div class="btn-row" style=${{ marginBottom: 12 }}>
          <button class=${`btn ${tab === 'requests' ? 'btn-primary' : 'btn-secondary'}`} onClick=${() => setTab('requests')}>
            Join requests${requests?.length ? ` (${requests.length})` : ''}
          </button>
          <button class=${`btn ${tab === 'users' ? 'btn-primary' : 'btn-secondary'}`} onClick=${() => setTab('users')}>
            Users
          </button>
          <button class=${`btn ${tab === 'feedback' ? 'btn-primary' : 'btn-secondary'}`} onClick=${() => setTab('feedback')}>
            Feedback${feedback?.length ? ` (${feedback.length})` : ''}
          </button>
        </div>

        ${tab === 'requests' && html`
          <div>
            ${!requests && html`<p>Loading…</p>`}
            ${requests && requests.length === 0 && html`<p class="hint">No pending requests.</p>`}
            ${requests && requests.map((r) => html`
              <div class="card" key=${r.id}>
                <div style=${{ fontWeight: 600 }}>
                  ${r.profiles?.display_name || r.profiles?.username || 'Someone'}
                  ${r.profiles?.username && html`<span class="hint"> @${r.profiles.username}</span>`}
                </div>
                <div class="hint">
                  wants to join ${r.household_id ? 'household' : 'group'}
                  <strong>${r.households?.name || r.groups?.name || ''}</strong>
                </div>
                <div class="btn-row" style=${{ marginTop: 8 }}>
                  <button class="btn btn-secondary" onClick=${() => doReject(r.id)}>Reject</button>
                  <button class="btn btn-primary" onClick=${() => doApprove(r.id)}>Approve</button>
                </div>
              </div>
            `)}
          </div>
        `}

        ${tab === 'users' && html`
          <div>
            <input
              type="text"
              placeholder="Search by username"
              value=${search}
              onInput=${(e) => setSearch(e.target.value)}
              style=${{ marginBottom: 10 }}
            />

            ${isAdmin && html`
              <div class="card">
                ${creating
                  ? html`
                    <form onSubmit=${submitCreate}>
                      <label class="hint">Username</label>
                      <div class="field-sample-wrap">
                        <input type="text" required value=${newUser.username}
                          onInput=${(e) => setNewUser({ ...newUser, username: e.target.value.toLowerCase() })} />
                        ${!newUser.username && html`
                          <span class="field-sample">Mohammed14 <span class="hint-fine">(Sample User)</span></span>
                        `}
                      </div>
                      <div style=${{ height: '8px' }} />
                      <label class="hint">Display name</label>
                      <div class="field-sample-wrap">
                        <input type="text" value=${newUser.displayName}
                          onInput=${(e) => setNewUser({ ...newUser, displayName: e.target.value })} />
                        ${!newUser.displayName && html`
                          <span class="field-sample">Mohammed Hussain <span class="hint-fine">(Sample Name)</span></span>
                        `}
                      </div>
                      <div style=${{ height: '8px' }} />
                      <label class="hint">Email</label>
                      <input type="email" required placeholder="jane@example.com" value=${newUser.email}
                        onInput=${(e) => setNewUser({ ...newUser, email: e.target.value })} />
                      <div style=${{ height: '8px' }} />
                      <label class="hint">Temporary password</label>
                      <input type="text" required minlength="6" placeholder="At least 6 characters, no spaces" value=${newUser.password}
                        onInput=${(e) => setNewUser({ ...newUser, password: e.target.value })} />
                      <div style=${{ height: '10px' }} />
                      <div class="btn-row">
                        <button type="button" class="btn btn-secondary" onClick=${() => setCreating(false)}>Cancel</button>
                        <button class="btn btn-primary" type="submit" disabled=${busy}>${busy ? 'Creating…' : 'Create account'}</button>
                      </div>
                      ${error && html`<p class="hint" style=${{ color: 'var(--danger)' }}>${error}</p>`}
                    </form>`
                  : html`<button class="btn btn-primary" onClick=${() => setCreating(true)}>+ Add a user</button>`}
              </div>
            `}

            ${!profiles && html`<p>Loading…</p>`}
            ${profiles && profiles.map((p) => html`
              <div class="card" key=${p.id}>
                <div style=${{ fontWeight: 600 }}>
                  ${p.display_name || p.username || 'User'}
                  ${p.disabled && html`<span class="badge" style=${{ marginLeft: 6, color: 'var(--danger)' }}>disabled</span>`}
                  ${roles[p.id] && html`<span class="badge" style=${{ marginLeft: 6 }}>${roles[p.id]}</span>`}
                </div>
                <div class="hint">@${p.username || '—'} · ${p.email || 'no email on file'}</div>
                ${isAdmin && p.id !== user.id && html`
                  <div class="btn-row" style=${{ marginTop: 8, flexWrap: 'wrap' }}>
                    ${roles[p.id] === 'moderator'
                      ? html`<button class="btn btn-secondary" onClick=${() => changeRole(p.id, null)}>Remove moderator</button>`
                      : html`<button class="btn btn-secondary" onClick=${() => changeRole(p.id, 'moderator')}>Make moderator</button>`}
                    ${roles[p.id] === 'admin'
                      ? html`<button class="btn btn-secondary" onClick=${() => changeRole(p.id, null)}>Remove admin</button>`
                      : html`<button class="btn btn-secondary" onClick=${() => changeRole(p.id, 'admin')}>Make admin</button>`}
                    <button class="btn btn-secondary" onClick=${() => toggleDisabled(p)}>${p.disabled ? 'Re-enable' : 'Disable'}</button>
                    <button class="btn btn-secondary" style=${{ color: 'var(--danger)' }} onClick=${() => doDelete(p)}>Delete</button>
                  </div>
                `}
                ${p.id === user.id && html`<p class="hint" style=${{ marginTop: 6 }}>(you)</p>`}
              </div>
            `)}
          </div>
        `}

        ${tab === 'feedback' && html`
          <div>
            ${!feedback && html`<p>Loading…</p>`}
            ${feedback && feedback.length === 0 && html`<p class="hint">No feedback yet.</p>`}
            ${feedback && feedback.map((f) => html`
              <div class="card" key=${f.id}>
                <div style=${{ fontWeight: 600 }}>
                  ${f.profiles?.display_name || f.profiles?.username || 'Someone'}
                  ${f.profiles?.username && html`<span class="hint"> @${f.profiles.username}</span>`}
                </div>
                <div class="hint">${new Date(f.created_at).toLocaleString()}</div>
                <p style=${{ marginTop: 6, whiteSpace: 'pre-wrap' }}>${f.message}</p>
              </div>
            `)}
          </div>
        `}
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
