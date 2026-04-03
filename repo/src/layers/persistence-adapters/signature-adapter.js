/**
 * Persistence adapter: HMAC-SHA256 signature verification via Web Crypto API.
 * Used to verify integrity of signed config imports.
 */

/**
 * Parse a signing key file and extract the base64-encoded secret.
 * Key file format: PEM-like block with "Secret: <base64>" line.
 */
export function parseSigningSecret(keyFileContent) {
  const match = keyFileContent.match(/Secret:\s*(\S+)/);
  return match ? match[1] : null;
}

/**
 * Import an HMAC signing key from a base64-encoded secret.
 * Returns a non-extractable CryptoKey for HMAC-SHA256.
 */
async function importHmacKey(secretB64) {
  const raw = Uint8Array.from(atob(secretB64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    'raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'],
  );
}

/**
 * Compute the signable payload from a config object.
 * Strips the `signature` field and produces a deterministic JSON string.
 */
function signablePayload(configObj) {
  const { signature: _, ...rest } = configObj;
  return JSON.stringify(rest);
}

/**
 * Sign a config object with HMAC-SHA256.
 * Returns the base64-encoded signature string.
 */
export async function signConfig(configObj, secretB64) {
  const key = await importHmacKey(secretB64);
  const payload = new TextEncoder().encode(signablePayload(configObj));
  const sig = await crypto.subtle.sign('HMAC', key, payload);
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

/**
 * Verify a config object's HMAC-SHA256 signature.
 * Returns true if the signature in configObj.signature matches.
 */
export async function verifyConfigSignature(configObj, secretB64) {
  if (!configObj?.signature || typeof configObj.signature !== 'string') return false;
  try {
    const key = await importHmacKey(secretB64);
    const payload = new TextEncoder().encode(signablePayload(configObj));
    const sig = Uint8Array.from(atob(configObj.signature), (c) => c.charCodeAt(0));
    return crypto.subtle.verify('HMAC', key, sig, payload);
  } catch {
    return false;
  }
}
