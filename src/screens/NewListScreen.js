import React, { useState } from 'react';
import { html } from '../lib/html.js';
import { createList } from '../lib/data.js';

export function NewListScreen({ nav, householdId, user }) {
  const [name, setName] = useState('');
  const [listType, setListType] = useState('ad_hoc');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const cycleLabel =
        listType === 'recurring'
          ? new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })
          : null;
      const list = await createList({
        name: name.trim(),
        listType,
        householdId,
        userId: user.id,
        cycleLabel,
      });
      nav.replace('addItems', { list });
    } catch (err) {
      alert(err.message || 'Could not create list');
    } finally {
      setBusy(false);
    }
  };

  return html`
    <div class="app-shell">
      <div class="topbar">
        <button class="back-btn" onClick=${() => nav.pop()}>←</button>
        <h1>Name your list</h1>
      </div>
      <div class="content">
        <form class="card" onSubmit=${submit}>
          <label class="hint">List name</label>
          <input
            type="text"
            autoFocus
            placeholder="e.g. December groceries, Weekend top-up"
            value=${name}
            onInput=${(e) => setName(e.target.value)}
          />
          <div style=${{ height: '14px' }} />
          <label class="hint">Type</label>
          <select value=${listType} onChange=${(e) => setListType(e.target.value)}>
            <option value="ad_hoc">Ad-hoc (one-off run)</option>
            <option value="recurring">Recurring (this month, rolls over)</option>
          </select>
          <div style=${{ height: '16px' }} />
          <button class="btn btn-primary" type="submit" disabled=${busy || !name.trim()}>
            ${busy ? 'Creating…' : 'Continue → Add items'}
          </button>
        </form>
      </div>
    </div>
  `;
}
