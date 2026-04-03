/**
 * Minimal hash-based SPA router (no external dependencies).
 * Exports a Svelte-compatible reactive store that tracks the current route.
 */

const subscribers = new Set();
let current = parseHash();

function parseHash() {
  const hash = window.location.hash.slice(1) || '/';
  const [path, qs] = hash.split('?');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  return { path, params };
}

function notify() {
  current = parseHash();
  subscribers.forEach((fn) => fn(current));
}

window.addEventListener('hashchange', notify);

/** Svelte store contract */
export const route = {
  subscribe(fn) {
    subscribers.add(fn);
    fn(current);
    return () => subscribers.delete(fn);
  }
};

export function navigate(path) {
  window.location.hash = '#' + path;
}
