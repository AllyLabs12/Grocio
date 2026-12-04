import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import {
  fetchGroupMembers,
  getOrCreateGroupInviteCode,
  regenerateGroupInviteCode,
  leaveGroup,
  removeGroupMember,
  fetchListsForGroup,
  fetchPendingRequestsForGroup,
  approveMembershipRequest,
  rejectMembershipRequest,
} from '../lib/data.js';

export function GroupDetailScreen({ nav, user, group }) {
  const [members, setMembers] = useState(null);
  const [lists, setLists] = useState(null);
  const [inviteCode, setInviteCode] = useState('');
  const [pendingToApprove, setPendingToApprove] = useState([]);
  const [toast, setToast] = useState('');

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1800); };

  const reloadMembers = () => fetchGroupMembers(group.id).then(setMembers).catch(console.error);
  const reloadLists = () => fetchListsForGroup(group.id).then(setLists).catch(console.error);
  const reloadPending = () => fetchPendingRequestsForGroup(group.id).then(setPendingToApprove).catch(console.error);
  useEffect(() => { reloadMembers(); reloadLists(); reloadPending(); }, [group.id]);
  useEffect(() => { getOrCreateGroupInviteCode(group.id).then(setInviteCode).catch(console.error); }, [group.id]);

  const isCreator = group.created_by === user.id;
  const me = members?.find((m) => m.user_id === user.id);

  const doApprove = async (reqId) => {
    try {
      await approveMembershipRequest(reqId);
      flash('Approved');
      reloadPending();
      reloadMembers();
    } catch (err) {
      alert(err.message || 'Could not approve that request');
    }
  };

  const doReject = async (reqId) => {
    if (!window.confirm('Reject this join request?')) return;
    try {
      await rejectMembershipRequest(reqId);
      flash('Rejected');
      reloadPending();
    } catch (err) {
      alert(err.message || 'Could not reject that request');
    }
  };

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
    const inviterName = me?.profiles?.display_name || null;
    const intro = inviterName
      ? `${inviterName} is inviting you to join *${group.name}* on Grocio`
      : `You're invited to join *${group.name}* on Grocio`;
    const approver = inviterName || 'the group organizer';
    const text = [
      `${intro} — Your Groceries & Shopping Companion 🛒`,
      `It's a shared list for this event/group, separate from anyone's household.`,
      '',
      url,
      '',
      `1. Open the link above.`,
      `2. Sign in — or tap *Sign up* if you're new to Grocio, it's free.`,
      `3. Your request to join will be sent to ${approver} to approve.`,
      '',
      `(Or open Grocio and enter code ${inviteCode} under Groups.)`,
    ].join('\n');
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
          <div class="card static-list-tile" key=${l.id} onClick=${() => nav.push('listDetail', { list: l })}>
            <div>
              <div class="name">${l.name}</div>
              <div class="meta">${l.description || new Date(l.created_at).toLocaleDateString()}</div>
            </div>
          </div>
        `)}
        <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${() => nav.push('newList', { groupId: group.id })}>+ New list for this group</button>

        <div class="hint" style=${{ fontWeight: 700, margin: '20px 0 4px' }}>Members${members ? ` (${members.length})` : ''}</div>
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
          <p class="hint">Invite friends and family for an event or a party to collaborate on the list of items to be bought or organized.</p>
          <div class="btn-row">
            <input type="text" readOnly value=${inviteCode} onClick=${copyInvite} style=${{ flex: 2, textAlign: 'center', fontWeight: 700, letterSpacing: '2px' }} />
            <button class="btn btn-secondary" onClick=${copyInvite}>Copy</button>
          </div>
          <div class="btn-row">
            <button class="btn btn-whatsapp" onClick=${shareInviteOnWhatsApp}>Share invite via WhatsApp</button>
          </div>
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${doRegenerate}>Regenerate code</button>
        </div>

        ${isCreator && pendingToApprove.length > 0 && html`
          <div class="card pending-request-card">
            <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Requests to join (${pendingToApprove.length})</div>
            ${pendingToApprove.map((r) => html`
              <div class="pending-request-row" key=${r.id}>
                <div style=${{ fontWeight: 600 }}>${r.profiles?.display_name || r.profiles?.username || 'Someone'}</div>
                <div class="hint">requested ${new Date(r.requested_at).toLocaleDateString()}</div>
                <div class="btn-row">
                  <button class="btn btn-secondary" onClick=${() => doReject(r.id)}>Reject</button>
                  <button class="btn btn-primary" onClick=${() => doApprove(r.id)}>Approve</button>
                </div>
              </div>
            `)}
          </div>
        `}

        <button class="btn btn-secondary" onClick=${doLeave}>Leave group</button>
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
