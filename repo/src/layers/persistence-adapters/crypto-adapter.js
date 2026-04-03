/**
 * Persistence adapter: Web Crypto API wrapper.
 * Encrypts/decrypts sensitive fields and backup payloads.
 *
 * Key derivation: PBKDF2 with a per-device salt and 600 000 iterations.
 * The derived CryptoKey is non-extractable and held in memory only —
 * raw key bytes never leave the Web Crypto subsystem.
 */

const ALGO = 'AES-GCM';
const KEY_USAGE = ['encrypt', 'decrypt'];
const SALT_STORAGE_KEY = 'lspa_crypto_salt';
const KEY_FLAG_KEY = 'lspa_crypto_active';
const PBKDF2_ITERATIONS = 600_000;

/** Module-scoped CryptoKey — never exported as raw bytes. */
let _derivedKey = null;

/** The passphrase used for last derivation, kept for re-derivation on restore. */
let _lastPassphrase = null;

/** Get or create a persistent salt (stored in localStorage, survives sessions). */
function getOrCreateSalt() {
  const stored = localStorage.getItem(SALT_STORAGE_KEY);
  if (stored) {
    return Uint8Array.from(atob(stored), (c) => c.charCodeAt(0));
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(SALT_STORAGE_KEY, btoa(String.fromCharCode(...salt)));
  return salt;
}

/**
 * Derive an AES-256-GCM key from a passphrase using PBKDF2.
 * The key is non-extractable and held in module scope only.
 */
export async function deriveKey(passphrase) {
  const salt = getOrCreateSalt();
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'],
  );
  _derivedKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: ALGO, length: 256 },
    false,          // non-extractable
    KEY_USAGE,
  );
  _lastPassphrase = passphrase;
  // Flag in sessionStorage so hasKey() survives module re-evaluation
  sessionStorage.setItem(KEY_FLAG_KEY, '1');
  return _derivedKey;
}

/** Check whether a derived key is available in the current session. */
export function hasKey() {
  return _derivedKey !== null || sessionStorage.getItem(KEY_FLAG_KEY) !== null;
}

/**
 * Retrieve the in-memory derived key.
 * If the module was re-evaluated (e.g. HMR) but the session flag persists,
 * re-derive from the stored passphrase and salt.
 */
async function getKey() {
  if (_derivedKey) return _derivedKey;
  // Module was reloaded but session is still active — re-derive
  if (sessionStorage.getItem(KEY_FLAG_KEY) && _lastPassphrase) {
    await deriveKey(_lastPassphrase);
    return _derivedKey;
  }
  throw new Error('No encryption key — sign in first');
}

/** Clear the in-memory key and session flag (call on sign-out). */
export function clearKey() {
  _derivedKey = null;
  _lastPassphrase = null;
  sessionStorage.removeItem(KEY_FLAG_KEY);
}

/** Encrypt a string. Returns { iv, ciphertext } both base64-encoded. */
export async function encrypt(plaintext) {
  const key = await getKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ct = await crypto.subtle.encrypt({ name: ALGO, iv }, key, encoded);
  return {
    iv: btoa(String.fromCharCode(...iv)),
    ciphertext: btoa(String.fromCharCode(...new Uint8Array(ct))),
  };
}

/** Decrypt from { iv, ciphertext } base64 pair. Returns plaintext string. */
export async function decrypt(ivB64, ciphertextB64) {
  const key = await getKey();
  const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0));
  const ct = Uint8Array.from(atob(ciphertextB64), (c) => c.charCodeAt(0));
  const decrypted = await crypto.subtle.decrypt({ name: ALGO, iv }, key, ct);
  return new TextDecoder().decode(decrypted);
}

/** Encrypt a full backup payload (JSON stringified). */
export async function encryptBackup(data) {
  const json = JSON.stringify(data);
  return encrypt(json);
}

/** Decrypt a backup payload back to an object. */
export async function decryptBackup(ivB64, ciphertextB64) {
  const json = await decrypt(ivB64, ciphertextB64);
  return JSON.parse(json);
}

/**
 * Encrypt a single sensitive field value.
 * Returns { __encrypted: true, iv, ct } for storage.
 */
export async function encryptField(value) {
  const plaintext = String(value);
  const { iv, ciphertext } = await encrypt(plaintext);
  return { __encrypted: true, iv, ct: ciphertext };
}

/**
 * Decrypt a single sensitive field envelope.
 * Accepts { __encrypted, iv, ct }. Returns the original string.
 */
export async function decryptField(envelope) {
  if (!envelope || !envelope.__encrypted) return envelope;
  return decrypt(envelope.iv, envelope.ct);
}

/**
 * Check whether a value is an encrypted envelope.
 */
export function isEncryptedEnvelope(value) {
  return value !== null && typeof value === 'object' && value.__encrypted === true;
}
