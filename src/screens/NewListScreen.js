import React, { useState } from 'react';
import { html } from '../lib/html.js';
import { createList } from '../lib/data.js';

export function NewListScreen({ nav, householdId, groupId, user }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const list = await createList({
        name: name.trim(),
        description,
        householdId,
        groupId,
        userId: user.id,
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
          <label class="hint">Description (optional)</label>
          <input
            type="text"
            placeholder="e.g. for the family dinner on Friday"
            value=${description}
            onInput=${(e) => setDescription(e.target.value)}
          />
          <div style=${{ height: '16px' }} />
          <button class="btn btn-primary" type="submit" disabled=${busy || !name.trim()}>
            ${busy ? 'Saving…' : 'Save & continue → Add items'}
          </button>
        </form>
      </div>
    </div>
  `;
}
