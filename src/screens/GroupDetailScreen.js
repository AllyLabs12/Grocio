import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import {
  fetchGroupMembers,
  getOrCreateGroupInviteCode,
  regenerateGroupInviteCode,
  leaveGroup,
  removeGroupMember,
  fetchListsForGroup,
} from '../lib/data.js';

export function GroupDetailScreen({ nav, user, group }) {
  const [members, setMembers] = useState(null);
  const [lists, setLists] = useState(null);
  const [inviteCode, setInviteCode] = useState('');
  const [toast, setToast] = useState('');

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1800); };

  const reloadMembers = () => fetchGroupMembers(group.id).then(setMembers).catch(console.error);
  const reloadLists = () => fetchListsForGroup(group.id).then(setLists).catch(console.error);
  useEffect(() => { reloadMembers(); reloadLists(); }, [group.id]);
  useEffect(() => { getOrCreateGroupInviteCode(group.id).then(setInviteCode).catch(console.error); }, [group.id]);

  const isCreator = group.created_by === user.id;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode);
      flash('Invite code copied');
    } catch {
      flash(inviteCode);
    }
  };

  const doRegenerate = async () => {
    if (!window.confirm('Regenerate your invite code? The old code will stop working.')) return;
    const code = await regenerateGroupInviteCode(group.id);
    setInviteCode(code);
    flash('New invite code generated');
  };

  const shareInviteOnWhatsApp = () => {
    const url = `${window.location.origin}/?grpCode=${encodeURIComponent(inviteCode)}`;
    const text = `Join "${group.name}" on Grocio so we can share a list!\n${url}\n\n(Or open Grocio and enter code ${inviteCode} under Groups.)`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const doLeave = async () => {
    if (!window.confirm(`Leave "${group.name}"?`)) return;
    try {
      await leaveGroup(group.id, user.id);
      nav.pop();
    } catch (err) {
      alert(err.message || 'Could not leave group');
    }
  };

  const doRemove = async (m) => {
    if (!window.confirm(`Remove ${m.profiles?.display_name || 'this person'} from the group?`)) return;
    try {
      await removeGroupMember(group.id, m.user_id);
      flash('Removed');
      reloadMembers();
    } catch (err) {
      alert(err.message || 'Could not remove member');
    }
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>${group.name}</h1>
      </div>
      <div class="content">
        <div class="hint" style=${{ fontWeight: 700, margin: '4px 0' }}>Lists</div>
        ${!lists && html`<p>Loading…</p>`}
        ${lists && lists.length === 0 && html`<p class="hint">No lists yet for this group.</p>`}
        ${lists && lists.map((l) => html`
          <div class="card list-card" key=${l.id} onClick=${() => nav.push('listDetail', { list: l })}>
            <div>
              <div class="name">${l.name}</div>
              <div class="meta">${l.description || new Date(l.created_at).toLocaleDateString()}</div>
            </div>
          </div>
        `)}
        <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => nav.push('newList', { groupId: group.id })}>+ New list for this group</button>

        <div class="hint" style=${{ fontWeight: 700, margin: '20px 0 4px' }}>Members</div>
        ${!members && html`<p>Loading…</p>`}
        ${members && members.map((m) => html`
          <div class="item-row" key=${m.user_id}>
            <label style=${{ flex: 1 }}>
              ${m.profiles?.display_name || 'Member'} ${m.user_id === user.id && html`<span class="hint">(you)</span>`}
              ${m.user_id === group.created_by && html`<span class="badge">creator</span>`}
            </label>
            ${isCreator && m.user_id !== user.id && html`<button class="icon-btn" onClick=${() => doRemove(m)}>✕</button>`}
          </div>
        `)}

        <div class="card" style=${{ marginTop: 16 }}>
          <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Invite to this group</div>
          <div class="btn-row">
            <input type="text" readOnly value=${inviteCode} onClick=${copyInvite} style=${{ flex: 2, textAlign: 'center', fontWeight: 700, letterSpacing: '2px' }} />
            <button class="btn btn-secondary" onClick=${copyInvite}>Copy</button>
          </div>
          <div class="btn-row">
            <button class="btn btn-whatsapp" onClick=${shareInviteOnWhatsApp}>Share invite via WhatsApp</button>
          </div>
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${doRegenerate}>Regenerate code</button>
        </div>

        <button class="btn btn-secondary" onClick=${doLeave}>Leave group</button>
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
