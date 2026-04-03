/**
 * Persistence adapter: browser localStorage.
 * All storage access is isolated behind this module so the rest of the
 * application never touches localStorage directly.
 */

const PREFIX = 'lspa_';

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function load(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

export function remove(key) {
  localStorage.removeItem(PREFIX + key);
}

export function keys() {
  const result = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(PREFIX)) {
      result.push(k.slice(PREFIX.length));
    }
  }
  return result;
}

export function clear() {
  keys().forEach((k) => localStorage.removeItem(PREFIX + k));
}
