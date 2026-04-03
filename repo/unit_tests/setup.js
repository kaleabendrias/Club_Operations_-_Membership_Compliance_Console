/**
 * Unit test setup — provides browser-like globals for jsdom environment.
 */
import 'fake-indexeddb/auto';

// Provide a minimal crypto.subtle for Web Crypto tests in jsdom
if (!globalThis.crypto?.subtle) {
  const { webcrypto } = await import('node:crypto');
  globalThis.crypto = webcrypto;
}
