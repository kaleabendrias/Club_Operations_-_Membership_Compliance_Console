/**
 * Application service: Lightweight UI preference persistence.
 * Uses localStorage for quick-restore state like last-used filters,
 * selected tabs, and last-viewed tenant.
 */

import * as storage from '../persistence-adapters/local-storage-adapter.js';

const PREFS_KEY = 'ui_prefs';

function loadAll() {
  return storage.load(PREFS_KEY) ?? {};
}

function saveAll(prefs) {
  storage.save(PREFS_KEY, prefs);
}

/** Get a single preference value (returns defaultValue if not set). */
export function getPref(key, defaultValue = null) {
  return loadAll()[key] ?? defaultValue;
}

/** Set a single preference value. */
export function setPref(key, value) {
  const prefs = loadAll();
  prefs[key] = value;
  saveAll(prefs);
}

/** Remove a single preference. */
export function removePref(key) {
  const prefs = loadAll();
  delete prefs[key];
  saveAll(prefs);
}

/** Clear all preferences. */
export function clearPrefs() {
  storage.remove(PREFS_KEY);
}
