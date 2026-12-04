import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchMyGroups, createGroup, previewGroupInvite, joinGroupViaCode, fetchMyGroupRequests } from '../lib/data.js';
import { PendingApprovalsBadge } from '../components/PendingApprovalsBadge.js';

export function GroupsScreen({ nav, user, prefillCode }) {
  const [groups, setGroups] = useState(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinPreview, setJoinPreview] = useState(null);
  const [myRequests, setMyRequests] = useState([]);
  const [busy, setBusy] = useState(false);

  const reload = () => fetchMyGroups(user.id).then(setGroups).catch(console.error);
  useEffect(() => { reload(); }, [user.id]);
  const reloadMyRequests = () => fetchMyGroupRequests(user.id).then(setMyRequests).catch(console.error);
  useEffect(() => { reloadMyRequests(); }, [user.id]);

  const submitCreate = async () => {
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const group = await createGroup({ name: newName.trim(), userId: user.id });
      setNewName('');
      setCreating(false);
      nav.push('groupDetail', { group: { ...group, _role: 'contributor' } });
    } catch (err) {
      alert(err.message || 'Could not create group');
    } finally {
      setBusy(false);
    }
  };

  const doPreviewJoin = async (codeOverride) => {
    const code = (codeOverride ?? joinCode).trim();
    if (!code) return;
    setBusy(true);
    setJoinPreview(null);
    try {
      const name = await previewGroupInvite(code);
      setJoinPreview({ name });
    } catch (err) {
      alert(err.message || 'Could not look up that code');
    } finally {
      setBusy(false);
    }
  };

  // Arrived via a shared WhatsApp invite link — prefill and preview right away.
  useEffect(() => {
    if (prefillCode) {
      setJoinCode(prefillCode);
      doPreviewJoin(prefillCode);
    }
  }, [prefillCode]);

  const confirmJoin = async () => {
    setBusy(true);
    try {
      await joinGroupViaCode(joinCode);
      setJoinCode('');
      setJoinPreview(null);
      reloadMyRequests();
    } catch (err) {
      alert(err.message || 'Could not request to join that group');
    } finally {
      setBusy(false);
    }
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Groups</h1>
        <${PendingApprovalsBadge} user=${user} nav=${nav} />
      </div>
      <div class="content">
        <p class="hint">Groups are for shared lists with people who aren't in your household — a potluck, a trip, an event. Everyone keeps their own household too.</p>

        ${!groups && html`<p>Loading…</p>`}
        ${groups && groups.length === 0 && html`<div class="empty-state"><div class="big">🎉</div><p>No groups yet.</p></div>`}
        ${groups && groups.map((g) => html`
          <div class="card static-list-tile" key=${g.id} onClick=${() => nav.push('groupDetail', { group: g })}>
            <div>
              <div class="name">${g.name}</div>
              <div class="meta">
                ${g._role === 'contributor' ? 'Contributor' : 'Viewer'}
                ${g._memberCount != null && html` · ${g._memberCount} member${g._memberCount === 1 ? '' : 's'}`}
              </div>
            </div>
            ${g._pendingCount > 0 && html`
              <span class="badge" style=${{ background: 'var(--danger)', color: '#fff' }}>
                ${g._pendingCount} to approve
              </span>
            `}
          </div>
        `)}

        <div class="card" style=${{ marginTop: 16 }}>
          ${creating
            ? html`
              <input type="text" autoFocus placeholder="Group name, e.g. Friday Potluck" value=${newName} onInput=${(e) => setNewName(e.target.value)} />
              <div class="btn-row">
                <button class="btn btn-secondary" onClick=${() => setCreating(false)}>Cancel</button>
                <button class="btn btn-primary" onClick=${submitCreate} disabled=${busy || !newName.trim()}>${busy ? 'Creating…' : 'Create group'}</button>
              </div>
            `
            : html`<button class="btn btn-primary" onClick=${() => setCreating(true)}>+ Create a group</button>`}
        </div>

        <div class="card">
          <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Join a group</div>
          <div class="btn-row">
            <input
              type="text"
              placeholder="Enter invite code"
              value=${joinCode}
              onInput=${(e) => setJoinCode(e.target.value)}
              style=${{ flex: 2 }}
            />
            <button class="btn btn-primary" onClick=${() => doPreviewJoin()} disabled=${busy || !joinCode.trim()}>
              ${busy ? '…' : 'Preview'}
            </button>
          </div>
          ${joinPreview && html`
            <div style=${{ marginTop: 12 }}>
              <p>Request to join <strong>${joinPreview.name}</strong>? The creator (or a moderator) has to approve it first.</p>
              <div class="btn-row">
                <button class="btn btn-secondary" onClick=${() => setJoinPreview(null)}>Cancel</button>
                <button class="btn btn-primary" onClick=${confirmJoin} disabled=${busy}>${busy ? 'Sending…' : 'Send join request'}</button>
              </div>
            </div>
          `}
        </div>

        ${myRequests.filter((r) => r.status !== 'approved').length > 0 && html`
          <div class="card">
            <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Your join requests</div>
            ${myRequests.filter((r) => r.status !== 'approved').map((r) => html`
              <div class="item-row" key=${r.id}>
                <label style=${{ flex: 1 }}>${r.groups?.name || 'Group'}</label>
                <span class="badge">${r.status}</span>
              </div>
            `)}
          </div>
        `}
      </div>
    </div>
  `;
}
