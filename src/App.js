import React, { useEffect, useState, useCallback } from 'react';
import { html } from './lib/html.js';
import { getSession, onAuthChange, ensureDefaultHousehold } from './lib/data.js';
import { AuthScreen } from './screens/AuthScreen.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { NewListScreen } from './screens/NewListScreen.js';
import { AddItemsScreen } from './screens/AddItemsScreen.js';
import { ListDetailScreen } from './screens/ListDetailScreen.js';

// Tiny stack-based router: { name, params }[]
export function App() {
  const [session, setSession] = useState(undefined); // undefined = loading
  const [householdId, setHouseholdId] = useState(null);
  const [stack, setStack] = useState([{ name: 'home', params: {} }]);

  useEffect(() => {
    getSession().then(setSession);
    return onAuthChange(setSession);
  }, []);

  useEffect(() => {
    if (session?.user?.id) {
      ensureDefaultHousehold(session.user.id).then(setHouseholdId).catch(console.error);
    } else {
      setHouseholdId(null);
    }
  }, [session?.user?.id]);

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
  } else {
    screen = html`<div class="content"><p>Unknown screen</p></div>`;
  }

  return screen;
}
