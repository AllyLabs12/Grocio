import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchMyPendingApprovals, approveMembershipRequest, rejectMembershipRequest } from '../lib/data.js';

// The one place every pending request waiting on THIS user shows up —
// household join requests (if they own it) and group join requests (for
// groups they created) together, with the requester's name and what
// they're asking to join right on the row. Reached from the global
// triangle-exclamation icon (PendingApprovalsBadge.js) on whichever screen
// it's showing on, rather than only from that one specific household/
// group's own screen.
export function ApprovalsScreen({ nav, user }) {
  const [requests, setRequests] = useState(null);
  const [toast, setToast] = useState('');

  const reload = () => fetchMyPendingApprovals(user.id).then(setRequests).catch(console.error);
  useEffect(() => { reload(); }, [user.id]);

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1800); };

  const doApprove = async (r) => {
    try {
      await approveMembershipRequest(r.id);
      flash('Approved');
      reload();
    } catch (err) {
      alert(err.message || 'Could not approve that request');
    }
  };

  const doReject = async (r) => {
    if (!window.confirm('Reject this join request?')) return;
    try {
      await rejectMembershipRequest(r.id);
      flash('Rejected');
      reload();
    } catch (err) {
      alert(err.message || 'Could not reject that request');
    }
  };

  const nameFor = (r) => r.profiles?.display_name || r.profiles?.username || 'Someone';
  const targetFor = (r) => (r.household_id ? `household "${r.households?.name || 'yours'}"` : `group "${r.groups?.name || 'yours'}"`);

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Approvals</h1>
      </div>
      <div class="content">
        ${!requests && html`<p>Loading…</p>`}
        ${requests && requests.length === 0 && html`
          <div class="empty-state">
            <div class="big">✅</div>
            <p>Nothing waiting on you right now.</p>
          </div>
        `}
        ${requests && requests.map((r) => html`
          <div class="card" key=${r.id}>
            <div style=${{ fontWeight: 700 }}>${nameFor(r)}</div>
            <p class="hint" style=${{ margin: '2px 0 0' }}>
              wants to join your ${targetFor(r)} · requested ${new Date(r.requested_at).toLocaleDateString()}
            </p>
            <div class="btn-row">
              <button class="btn btn-secondary" onClick=${() => doReject(r)}>Reject</button>
              <button class="btn btn-primary" onClick=${() => doApprove(r)}>Approve</button>
            </div>
          </div>
        `)}
      </div>
      ${toast && html`<div class="toast">${toast}</div>`}
    </div>
  `;
}
