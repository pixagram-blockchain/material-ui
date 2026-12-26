// How long what makeStyles makes for a pair of styles and theme lasts: as long as the theme is in use.
//
// It is made the first time a component needs it, and then kept. A ThemeProvider says when it starts and stops
// giving a theme out; when the last one stops, what was made for that theme goes. A theme that components fall back on
// without a provider is kept for good: nothing says when it is no longer needed. The same goes for the place all this
// is kept in, where a StylesProvider brings its own (`sheetsManager`).
//
// Whether a style sheet is in the document all that time is decided in makeStyles.

import { inBrowser } from './sheets';

const providers = new WeakMap(); // theme → how many ThemeProviders give it out
const fallbacks = new WeakSet(); // themes used without a provider
const sheets = new WeakMap(); // theme → what was made for it

const isKey = (theme) =>
  (typeof theme === 'object' && theme !== null) || typeof theme === 'function';

/** `owner.remove()` is called when the theme is no longer in use. */
export function remember(theme, owner) {
  let owners = sheets.get(theme);
  if (!owners) {
    owners = new Set();
    sheets.set(theme, owners);
  }
  owners.add(owner);
}

/** The owner was removed for another reason. */
export function forget(theme, owner) {
  const owners = sheets.get(theme);
  if (owners) {
    owners.delete(owner);
  }
}

/** A component used this theme without a ThemeProvider around it. */
export function keep(theme) {
  fallbacks.add(theme);
}

// A provider counts itself in when it is in the document, which is after the providers it replaces have counted
// themselves out: a page that goes and a page that comes, each with a provider for the theme of the application.
// So that the sheets are not taken away under the components of the second, a provider says while it renders what it
// is about to give out (a theme, or a sheets manager).
const coming = new Set();

/** For a provider while it renders: it is about to give `key` out, and will say so with provide() or provideManager(). */
export function announce(key) {
  // Not on a server: no provider counts itself in there, and a sheets manager that is announced holds everything
  // that was made for a request.
  if (!inBrowser()) {
    return;
  }
  if (coming.size === 0) {
    // A render that is thrown away never counts itself in: what it announced holds until this render is over.
    Promise.resolve().then(() => coming.clear());
  }
  coming.add(key);
}

function count(counts, key, leave) {
  coming.delete(key);
  counts.set(key, (counts.get(key) || 0) + 1);
  return () => {
    const left = counts.get(key) - 1;
    if (left > 0) {
      counts.set(key, left);
      return;
    }
    counts.delete(key);
    if (coming.has(key)) {
      // Another provider is on its way with the same: it has counted itself in when this render is over.
      Promise.resolve().then(() => {
        if (!counts.has(key)) {
          leave(key);
        }
      });
    } else {
      leave(key);
    }
  };
}

function leaveTheme(theme) {
  const owners = sheets.get(theme);
  if (owners && !fallbacks.has(theme)) {
    sheets.delete(theme);
    owners.forEach((owner) => owner.remove());
  }
}

/** For a ThemeProvider's effect: counts the theme in, and answers with the function that counts it out again. */
export function provide(theme) {
  return isKey(theme) ? count(providers, theme, leaveTheme) : undefined;
}

const managers = new WeakMap(); // sheets manager → how many StylesProviders hand it out

function leaveManager(manager) {
  manager.forEach((byTheme) => {
    if (byTheme && typeof byTheme.forEach === 'function') {
      byTheme.forEach((owner) => {
        if (owner && typeof owner.remove === 'function') {
          owner.remove();
        }
      });
    }
  });
}

/** For a StylesProvider that has a sheets manager of its own: what the manager holds goes with its last provider. */
export function provideManager(manager) {
  return manager && typeof manager.forEach === 'function'
    ? count(managers, manager, leaveManager)
    : undefined;
}
