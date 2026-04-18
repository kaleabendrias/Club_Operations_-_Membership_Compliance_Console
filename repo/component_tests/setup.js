import 'fake-indexeddb/auto';
import { vi } from 'vitest';

// Direct path bypasses conditional exports and loads the browser Svelte build,
// which provides a working mount() instead of the server stub that throws.
vi.mock('svelte', async () => {
  return await import('../node_modules/svelte/src/index-client.js');
});

if (!globalThis.crypto?.subtle) {
  const { webcrypto } = await import('node:crypto');
  globalThis.crypto = webcrypto;
}

if (typeof URL !== 'undefined') {
  if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:mock';
  if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
