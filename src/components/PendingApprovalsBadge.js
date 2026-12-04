import React, { useEffect, useState } from 'react';
import { html } from '../lib/html.js';
import { fetchMyPendingApprovals } from '../lib/data.js';
import { IconAlertTriangle } from '../lib/icons.js';

// A global "something needs your approval" signal — a join request to a
// household you own or a group you created. Lives in a few screens'
// topbars (wherever this is used) rather than only on the one specific
// household/group screen the request belongs to, because that screen is
// easy to never revisit once a group's been created — see the Grocio
// group-pending-visibility fix this mirrors, taken further: this is
// visible the moment you land on any screen that renders it, not just
// after drilling into the right group. Renders nothing at all when there's
// nothing pending, so it never becomes a permanent fixture to tune out.
export function PendingApprovalsBadge({ user, nav }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchMyPendingApprovals(user.id)
      .then((rows) => { if (!cancelled) setCount(rows.length); })
      .catch(console.error);
    return () => { cancelled = true; };
  }, [user.id]);

  if (count === 0) return null;

  return html`
    <button
      class="icon-btn pending-approvals-btn"
      title=${`${count} request${count === 1 ? '' : 's'} waiting for your approval`}
      aria-label="Pending approvals"
      onClick=${() => nav.push('approvals')}
    >
      <${IconAlertTriangle} />
      <span class="pending-approvals-count">${count}</span>
    </button>
  `;
}
