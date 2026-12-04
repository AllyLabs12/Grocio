import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { PendingApprovalsBadge } from '../components/PendingApprovalsBadge.js';
import {
  fetchHouseholdName,
  fetchHouseholdMembers,
  getOrCreateHouseholdInviteCode,
  regenerateHouseholdInviteCode,
  previewHouseholdInvite,
  joinHouseholdViaCode,
  leaveHousehold,
  removeHouseholdMember,
  fetchMyHouseholdRequests,
  switchToApprovedHousehold,
  fetchPendingRequestsForHousehold,
  approveMembershipRequest,
  rejectMembershipRequest,
} from '../lib/data.js';

export function HouseholdScreen({ nav, householdId, user, onHouseholdChange, prefillCode }) {
  const [members, setMembers] = useState(null);
  const [householdName, setHouseholdName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinPreview, setJoinPreview] = useState(null); // household name, awaiting confirm
  const [requested, setRequested] = useState(false); // just filed a join request
  const [myRequests, setMyRequests] = useState([]);
  const [pendingToApprove, setPendingToApprove] = useState([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1800); };

  const reload = () => fetchHouseholdMembers(householdId).then(setMembers).catch(console.error);
  useEffect(() => { reload(); }, [householdId]);
  useEffect(() => { getOrCreateHouseholdInviteCode(householdId).then(setInviteCode).catch(console.error); }, [householdId]);
  useEffect(() => { fetchHouseholdName(householdId).then(setHouseholdName).catch(console.error); }, [householdId]);
  const reloadMyRequests = () => fetchMyHouseholdRequests(user.id).then(setMyRequests).catch(console.error);
  useEffect(() => { reloadMyRequests(); }, [user.id]);
  const reloadPending = () => fetchPendingRequestsForHousehold(householdId).then(setPendingToApprove).catch(console.error);
  useEffect(() => { reloadPending(); }, [householdId]);

  const me = members?.find((m) => m.user_id === user.id);
  const isOwner = me?.role === 'owner';

  const doSwitch = async (reqHouseholdId) => {
    setBusy(true);
    try {
      const newId = await switchToApprovedHousehold(reqHouseholdId, user.id);
      onHouseholdChange(newId);
      nav.replace('home');
    } catch (err) {
      alert(err.message || 'Could not switch households');
    } finally {
      setBusy(false);
    }
  };

  const doApprove = async (reqId) => {
    try {
      await approveMembershipRequest(reqId);
      flash('Approved');
      reloadPending();
      reload();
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
    const code = await regenerateHouseholdInviteCode(householdId);
    setInviteCode(code);
    flash('New invite code generated');
  };

  const doPreviewJoin = async (codeOverride) => {
    const code = (codeOverride ?? joinCode).trim();
    if (!code) return;
    setBusy(true);
    setJoinPreview(null);
    try {
      const name = await previewHouseholdInvite(code);
      setJoinPreview({ name });
    } catch (err) {
      alert(err.message || 'Could not look up that code');
    } finally {
      setBusy(false);
    }
  };

  // Arrived via a shared WhatsApp invite link — the code is already known,
  // so prefill it and jump straight to the preview.
  useEffect(() => {
    if (prefillCode) {
      setJoinCode(prefillCode);
      doPreviewJoin(prefillCode);
    }
  }, [prefillCode]);

  const shareInviteOnWhatsApp = () => {
    const url = `${window.location.origin}/?hhCode=${encodeURIComponent(inviteCode)}`;
    const inviterName = me?.profiles?.display_name || null;
    const intro = inviterName
      ? `${inviterName} is inviting you to join the *${householdName || 'household'}* household on Grocio`
      : `You're invited to join the *${householdName || 'household'}* household on Grocio`;
    const approver = inviterName || 'the household owner';
    const text = [
      `${intro} — Your Groceries & Shopping Companion 🛒`,
      `You'll see and add to the same grocery lists together.`,
      '',
      url,
      '',
      `1. Open the link above.`,
      `2. Sign in — or tap *Sign up* if you're new to Grocio, it's free.`,
      `3. Your request to join will be sent to ${approver} to approve.`,
      '',
      `(Or open Grocio and enter code ${inviteCode} under Household.)`,
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const confirmJoin = async () => {
    setBusy(true);
    try {
      await joinHouseholdViaCode(joinCode);
      flash(`Request sent to ${joinPreview.name}`);
      setJoinCode('');
      setJoinPreview(null);
      setRequested(true);
      reloadMyRequests();
    } catch (err) {
      alert(err.message || 'Could not request to join that household');
    } finally {
      setBusy(false);
    }
  };

  const doLeave = async () => {
    const warn = isOwner && members.length > 1
      ? "You're the only owner here. Leaving hands full control to the remaining members. Leave anyway?"
      : 'Leave this household? Its lists will no longer be yours to see.';
    if (!window.confirm(warn)) return;
    setBusy(true);
    try {
      const newId = await leaveHousehold(householdId, user.id);
      flash('Left household');
      onHouseholdChange(newId);
      nav.replace('home');
    } catch (err) {
      alert(err.message || 'Could not leave household');
    } finally {
      setBusy(false);
    }
  };

  const doRemove = async (m) => {
    if (!window.confirm(`Remove ${m.profiles?.display_name || 'this member'} from the household?`)) return;
    try {
      await removeHouseholdMember(householdId, m.user_id);
      flash('Member removed');
      reload();
    } catch (err) {
      alert(err.message || 'Could not remove member');
    }
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Household</h1>
        <${PendingApprovalsBadge} user=${user} nav=${nav} />
      </div>
      <div class="content">
        <div class="hint" style=${{ fontWeight: 700, margin: '4px 0' }}>Members</div>
        ${!members && html`<p>Loading…</p>`}
        ${members && members.map((m) => html`
          <div class="item-row" key=${m.user_id}>
            <label style=${{ flex: 1 }}>
              ${m.profiles?.display_name || 'Member'} ${m.user_id === user.id && html`<span class="hint">(you)</span>`}
              ${m.role === 'owner' && html`<span class="badge">owner</span>`}
            </label>
            ${isOwner && m.user_id !== user.id && html`<button class="icon-btn" onClick=${() => doRemove(m)}>✕</button>`}
          </div>
        `)}

        <div class="card" style=${{ marginTop: 16 }}>
          <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Invite someone to this household</div>
          <p class="hint">They'll see and add to the same lists as you. Share this code with them.</p>
          <div class="btn-row" style=${{ marginTop: 6 }}>
            <input type="text" readOnly value=${inviteCode} onClick=${copyInvite} style=${{ flex: 2, textAlign: 'center', fontWeight: 700, letterSpacing: '2px' }} />
            <button class="btn btn-secondary" onClick=${copyInvite}>Copy</button>
          </div>
          <div class="btn-row">
            <button class="btn btn-whatsapp" onClick=${shareInviteOnWhatsApp}>Share invite via WhatsApp</button>
          </div>
          <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${doRegenerate}>Regenerate code</button>
        </div>

        <div class="card">
          <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Join a different household</div>
          <p class="hint">Got an invite code from someone else? This will switch your primary household to theirs.</p>
          <div class="btn-row">
            <input
              type="text"
              placeholder="Enter their invite code"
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
              <p>Request to join <strong>${joinPreview.name}</strong>'s household? Their owner (or a moderator) has to approve it before you start seeing their lists.</p>
              <div class="btn-row">
                <button class="btn btn-secondary" onClick=${() => setJoinPreview(null)}>Cancel</button>
                <button class="btn btn-primary" onClick=${confirmJoin} disabled=${busy}>${busy ? 'Sending…' : 'Send join request'}</button>
              </div>
            </div>
          `}
          ${requested && html`<p class="hint" style=${{ marginTop: 10 }}>Request sent — see status below once it's decided.</p>`}
        </div>

        ${myRequests.length > 0 && html`
          <div class="card">
            <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Your join requests</div>
            ${myRequests.map((r) => html`
              <div class="item-row" key=${r.id}>
                <label style=${{ flex: 1 }}>
                  ${r.households?.name || 'Household'}
                  <span class="badge" style=${r.status === 'approved' ? { background: 'var(--badge-bg)' } : {}}>${r.status}</span>
                </label>
                ${r.status === 'approved' && html`
                  <button class="btn btn-secondary" onClick=${() => doSwitch(r.household_id)} disabled=${busy}>Switch to this</button>
                `}
              </div>
            `)}
          </div>
        `}

        ${isOwner && pendingToApprove.length > 0 && html`
          <div class="card pending-request-card">
            <div class="hint" style=${{ fontWeight: 700, marginBottom: 6 }}>Requests to join your household (${pendingToApprove.length})</div>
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

        <button class="btn btn-secondary" style=${{ marginTop: 8 }} onClick=${doLeave}>Leave this household</button>
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
