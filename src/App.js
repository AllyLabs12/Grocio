import React, { useEffect, useState, useCallback } from 'react';
import { html } from './lib/html.js';
import { getSession, onAuthChange, ensureDefaultHousehold } from './lib/data.js';
import { AuthScreen } from './screens/AuthScreen.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { NewListScreen } from './screens/NewListScreen.js';
import { AddItemsScreen } from './screens/AddItemsScreen.js';
import { ListDetailScreen } from './screens/ListDetailScreen.js';
import { CatalogScreen } from './screens/CatalogScreen.js';

// Tiny stack-based router: { name, params }[]
export function App() {
  const [session, setSession] = useState(undefined); // undefined = loading
  const [householdId, setHouseholdId] = useState(null);
  const [householdError, setHouseholdError] = useState(null);
  const [retryTick, setRetryTick] = useState(0);
  const [stack, setStack] = useState([{ name: 'home', params: {} }]);

  useEffect(() => {
    getSession().then(setSession);
    return onAuthChange(setSession);
  }, []);

  useEffect(() => {
    if (session?.user?.id) {
      setHouseholdError(null);
      ensureDefaultHousehold(session.user.id)
        .then(setHouseholdId)
        .catch((err) => {
          console.error(err);
          setHouseholdError(err.message || 'Could not set up your household.');
        });
    } else {
      setHouseholdId(null);
    }
  }, [session?.user?.id, retryTick]);

  const push = useCallback((name, params = {}) => {
    setStack((s) => [...s, { name, params }]);
  }, []);
  const pop = useCallback(() => {
    setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  }, []);
  const replace = useCallback((name, params = {}) => {
    setStack(() => [{ name, params }]);
  }, []);

  if (session === undefined) {
    return html`<div class="app-shell"><div class="content"><p>Loading…</p></div></div>`;
  }
  if (!session) {
    return html`<${AuthScreen} />`;
  }
  if (householdError) {
    return html`<div class="app-shell"><div class="content">
      <div class="card">
        <p>Something went wrong setting up your household:</p>
        <p class="hint" style=${{ color: 'var(--danger)' }}>${householdError}</p>
        <button class="btn btn-primary" onClick=${() => setRetryTick((t) => t + 1)}>Try again</button>
      </div>
    </div></div>`;
  }
  if (!householdId) {
    return html`<div class="app-shell"><div class="content"><p>Setting up your household…</p></div></div>`;
  }

  const top = stack[stack.length - 1];
  const nav = { push, pop, replace, canGoBack: stack.length > 1 };
  const user = session.user;

  let screen;
  if (top.name === 'home') {
    screen = html`<${HomeScreen} nav=${nav} householdId=${householdId} user=${user} />`;
  } else if (top.name === 'newList') {
    screen = html`<${NewListScreen} nav=${nav} householdId=${householdId} user=${user} />`;
  } else if (top.name === 'addItems') {
    screen = html`<${AddItemsScreen} nav=${nav} householdId=${householdId} user=${user} list=${top.params.list} />`;
  } else if (top.name === 'listDetail') {
    screen = html`<${ListDetailScreen} nav=${nav} householdId=${householdId} user=${user} list=${top.params.list} />`;
  } else if (top.name === 'catalog') {
    screen = html`<${CatalogScreen} nav=${nav} householdId=${householdId} user=${user} />`;
  } else {
    screen = html`<div class="content"><p>Unknown screen</p></div>`;
  }

  return screen;
}
