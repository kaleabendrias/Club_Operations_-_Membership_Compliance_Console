/**
 * API test setup — provides browser-like globals and resets state between tests.
 */
import 'fake-indexeddb/auto';

if (!globalThis.crypto?.subtle) {
  const { webcrypto } = await import('node:crypto');
  globalThis.crypto = webcrypto;
}

// jsdom Blob.prototype may lack arrayBuffer — polyfill for chunked upload tests
if (typeof Blob !== 'undefined' && !Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function () {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsArrayBuffer(this);
    });
  };
}

// jsdom lacks URL.createObjectURL / revokeObjectURL
if (typeof URL !== 'undefined') {
  if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:mock';
  if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
}

// Reset localStorage before each test to avoid cross-contamination
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
