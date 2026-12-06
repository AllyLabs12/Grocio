import React, { useEffect, useState, useCallback } from 'react';
import { html } from './lib/html.js';
import { getSession, onAuthChange, ensureDefaultHousehold, fetchMyRole, fetchMyAccountStatus, recordLogin, signOut } from './lib/data.js';
import { capturePendingInviteFromUrl, consumePendingInvite } from './lib/pendingInvite.js';
import { consumeJustVerifiedEmailFlag } from './lib/emailVerification.js';
import { AuthScreen, RecoveryScreen, EmailVerifiedScreen } from './screens/AuthScreen.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { NewListScreen } from './screens/NewListScreen.js';
import { AddItemsScreen } from './screens/AddItemsScreen.js';
import { ListDetailScreen } from './screens/ListDetailScreen.js';
import { CatalogScreen } from './screens/CatalogScreen.js';
import { HouseholdScreen } from './screens/HouseholdScreen.js';
import { InviteScreen } from './screens/InviteScreen.js';
import { FeedbackScreen } from './screens/FeedbackScreen.js';
import { HelpScreen } from './screens/HelpScreen.js';
import { GroupsScreen } from './screens/GroupsScreen.js';
import { GroupDetailScreen } from './screens/GroupDetailScreen.js';
import { AdminScreen } from './screens/AdminScreen.js';
import { ProfileScreen } from './screens/ProfileScreen.js';
import { ArchivedListsScreen } from './screens/ArchivedListsScreen.js';
import { ApprovalsScreen } from './screens/ApprovalsScreen.js';

// Tiny stack-based router: { name, params }[]
export function App() {
  const [session, setSession] = useState(undefined); // undefined = loading
  const [householdId, setHouseholdId] = useState(null);
  const [householdError, setHouseholdError] = useState(null);
  const [retryTick, setRetryTick] = useState(0);
  const [stack, setStack] = useState([{ name: 'home', params: {} }]);
  const [role, setRole] = useState(null); // 'admin' | 'moderator' | null
  const [disabled, setDisabled] = useState(false);
  // True while the current session came from a password-reset *link*
  // rather than an ordinary sign-in — see onAuthChange in data.js. Takes
  // over the whole screen until a new password is set, instead of
  // silently dropping the person into the app on a recovery session.
  const [recoveryMode, setRecoveryMode] = useState(false);
  // True for the one render right after a Create Account confirmation link
  // is clicked — see lib/emailVerification.js for how this is detected
  // (there's no dedicated auth event for it the way PASSWORD_RECOVERY is
  // for password resets, so it's a URL-hash flag instead). Takes over the
  // whole screen the same way recoveryMode does, and signs the person back
  // out immediately so "Email Verified Successfully" ends with an actual
  // Login step rather than silently leaving them signed in.
  const [justVerifiedEmail, setJustVerifiedEmail] = useState(false);

  // Capture a shared invite code from the URL immediately, before sign-in
  // might whisk it away (see pendingInvite.js for why).
  useEffect(() => {
    capturePendingInviteFromUrl();
  }, []);

  useEffect(() => {
    getSession().then(setSession);
    return onAuthChange((sess, event) => {
      if (event === 'SIGNED_IN' && sess?.user && consumeJustVerifiedEmailFlag()) {
        setJustVerifiedEmail(true);
        signOut();
        return;
      }
      setSession(sess);
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      if (event === 'SIGNED_OUT') setRecoveryMode(false);
      if (event === 'SIGNED_IN' && sess?.user) recordLogin(sess.user.id).catch(() => {});
    });
  }, []);

  useEffect(() => {
    if (!session?.user?.id) {
      setHouseholdId(null);
      setRole(null);
      setDisabled(false);
      return;
    }
    let cancelled = false;
    setHouseholdError(null);
    // Checked first: a disabled account otherwise just sees confusingly
    // empty households/groups (RLS quietly denies it everything) rather
    // than a clear reason why.
    fetchMyAccountStatus(session.user.id)
      .then((status) => {
        if (cancelled) return;
        if (status?.disabled) {
          setDisabled(true);
          return;
        }
        ensureDefaultHousehold(session.user.id)
          .then((id) => !cancelled && setHouseholdId(id))
          .catch((err) => {
            if (cancelled) return;
            console.error(err);
            setHouseholdError(err.message || 'Could not set up your household.');
          });
      })
      .catch((err) => {
        if (!cancelled) {
          console.error(err);
          setHouseholdError(err.message || 'Could not load your account.');
        }
      });
    // Decides whether the burger menu shows an Admin Portal entry at
    // all — the portal itself still re-checks every action server-side,
    // this is just so a non-staff user never sees the door.
    fetchMyRole(session.user.id)
      .then((r) => !cancelled && setRole(r))
      .catch(() => !cancelled && setRole(null));
    return () => {
      cancelled = true;
    };
  }, [session?.user?.id, retryTick]);

  // Once the household is bootstrapped (i.e. the user is fully signed in and
  // ready to navigate), redeem any invite code captured above by jumping
  // straight to the Household or Groups screen with it pre-filled.
  useEffect(() => {
    if (!householdId) return;
    const pending = consumePendingInvite();
    if (!pending) return;
    // Mirrors push()'s one pushState call, so the back button stays in sync
    // (see the hardware-back-button effect above).
    window.history.pushState({ grocio: true }, '');
    if (pending.type === 'household') {
      setStack([{ name: 'home', params: {} }, { name: 'household', params: { prefillCode: pending.code } }]);
    } else if (pending.type === 'group') {
      setStack([{ name: 'home', params: {} }, { name: 'groups', params: { prefillCode: pending.code } }]);
    }
  }, [householdId]);

  // Keep the phone's hardware/gesture back button (and the browser's own
  // back button) in sync with our in-app screen stack. Without this, the
  // stack only exists in React state — the browser has no history entries
  // for it, so the very first back press exits the PWA / returns to
  // whatever site or home screen was open before it, instead of unwinding
  // one in-app screen at a time. Every push() now also pushes a real
  // history entry; popstate (fired by back, from any source) pops our
  // stack by one. Once the stack is back down to the root screen, there
  // are no more of our entries left, so the next back press falls through
  // to normal browser/OS behavior — which is exactly what should happen.
  useEffect(() => {
    window.history.replaceState({ grocio: true }, '');
    const onPopState = () => {
      setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const push = useCallback((name, params = {}) => {
    window.history.pushState({ grocio: true }, '');
    setStack((s) => [...s, { name, params }]);
  }, []);
  const pop = useCallback(() => {
    // Drive the actual state change through the popstate listener above,
    // so an in-app back button and the hardware back button behave
    // identically.
    window.history.back();
  }, []);
  // Replaces just the top of the stack (e.g. NewList -> AddItems -> ListDetail
  // as one flow), rather than wiping the whole history — otherwise "back"
  // from the finished list would have nowhere left to go. Uses
  // replaceState (not pushState) so it doesn't add an extra back-press.
  const replace = useCallback((name, params = {}) => {
    window.history.replaceState({ grocio: true }, '');
    setStack((s) => [...s.slice(0, -1), { name, params }]);
  }, []);

  if (justVerifiedEmail) {
    return html`<${EmailVerifiedScreen} onDone=${() => setJustVerifiedEmail(false)} />`;
  }
  if (session === undefined) {
    return html`<div class="app-shell"><div class="content"><p>Loading…</p></div></div>`;
  }
  if (recoveryMode) {
    return html`<${RecoveryScreen} onDone=${() => setRecoveryMode(false)} />`;
  }
  if (!session) {
    return html`<${AuthScreen} />`;
  }
  if (disabled) {
    return html`<div class="app-shell"><div class="content">
      <div class="card">
        <p>This account has been disabled.</p>
        <p class="hint">If you think that's a mistake, contact whoever administers your household's Grocio.</p>
        <button class="btn btn-secondary" onClick=${() => signOut()}>Sign out</button>
      </div>
    </div></div>`;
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
    screen = html`<${HomeScreen} nav=${nav} householdId=${householdId} user=${user} role=${role} />`;
  } else if (top.name === 'newList') {
    screen = html`<${NewListScreen} nav=${nav} householdId=${householdId} groupId=${top.params.groupId ?? null} user=${user} />`;
  } else if (top.name === 'addItems') {
    screen = html`<${AddItemsScreen} nav=${nav} user=${user} list=${top.params.list} />`;
  } else if (top.name === 'listDetail') {
    screen = html`<${ListDetailScreen} nav=${nav} user=${user} list=${top.params.list} />`;
  } else if (top.name === 'catalog') {
    screen = html`<${CatalogScreen} nav=${nav} householdId=${householdId} user=${user} />`;
  } else if (top.name === 'invite') {
    screen = html`<${InviteScreen} nav=${nav} />`;
  } else if (top.name === 'feedback') {
    screen = html`<${FeedbackScreen} nav=${nav} user=${user} />`;
  } else if (top.name === 'help') {
    screen = html`<${HelpScreen} nav=${nav} />`;
  } else if (top.name === 'household') {
    screen = html`<${HouseholdScreen} nav=${nav} householdId=${householdId} user=${user} onHouseholdChange=${setHouseholdId} prefillCode=${top.params.prefillCode ?? null} />`;
  } else if (top.name === 'groups') {
    screen = html`<${GroupsScreen} nav=${nav} user=${user} prefillCode=${top.params.prefillCode ?? null} />`;
  } else if (top.name === 'groupDetail') {
    screen = html`<${GroupDetailScreen} nav=${nav} user=${user} group=${top.params.group} />`;
  } else if (top.name === 'admin') {
    screen = html`<${AdminScreen} nav=${nav} user=${user} role=${role} />`;
  } else if (top.name === 'profile') {
    screen = html`<${ProfileScreen} nav=${nav} user=${user} />`;
  } else if (top.name === 'archivedLists') {
    screen = html`<${ArchivedListsScreen} nav=${nav} householdId=${householdId} user=${user} />`;
  } else if (top.name === 'approvals') {
    screen = html`<${ApprovalsScreen} nav=${nav} user=${user} />`;
  } else {
    screen = html`<div class="content"><p>Unknown screen</p></div>`;
  }

  return screen;
}
