/**
 * Application service: Authentication, authorization, session management.
 * Orchestrates domain auth rules and persistence adapters.
 */

import {
  authenticateUser, createSession, hasPermission, isInScope,
  allPermissionsForRole, ROLES,
} from '../domain-rules/auth.js';
import { validateTenantId } from '../domain-rules/validators.js';
import { createAuditEntry } from '../domain-rules/compliance.js';
import { loadSigningKey, allSigningKeyIds, loadSeedUsers } from '../persistence-adapters/seed-loader.js';
import * as storage from '../persistence-adapters/local-storage-adapter.js';
import * as cryptoAdapter from '../persistence-adapters/crypto-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import { encryptExistingMembers } from './member-service.js';

const SESSION_KEY = 'auth_session';
const USERS_KEY = 'users';
const PASSPHRASE_KEY = 'lspa_enc_passphrase';

/** Return the per-installation passphrase, generating it on first use. */
function getOrCreateInstallationPassphrase() {
  let p = localStorage.getItem(PASSPHRASE_KEY);
  if (!p) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    p = btoa(String.fromCharCode(...bytes));
    localStorage.setItem(PASSPHRASE_KEY, p);
  }
  return p;
}

function ensureUsersSeeded() {
  if (storage.load(USERS_KEY) === null) {
    storage.save(USERS_KEY, loadSeedUsers());
  }
}

/** Hash a password with a salt using SHA-256 via Web Crypto API. Returns hex string. */
async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const data = enc.encode(salt + password);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Sign in with username/password.
 * Password is hashed with the user's salt before comparison.
 * The password also serves as the encryption passphrase — a PBKDF2-derived
 * key is stored in sessionStorage for the duration of the session.
 */
export async function signIn(username, password) {
  ensureUsersSeeded();
  const users = storage.load(USERS_KEY) ?? [];
  const user = users.find((u) => u.username === username);
  if (!user) return { session: null, error: 'User not found' };

  const computedHash = await hashPassword(password, user.passwordSalt || '');
  const result = authenticateUser(user, computedHash);
  if (!result.ok) return { session: null, error: result.error };

  const session = createSession(user);
  storage.save(SESSION_KEY, session);

  // Derive encryption key using a per-installation randomly generated passphrase
  // so all authenticated users on the same device can decrypt shared data.
  // Both the passphrase and the PBKDF2 salt are per-installation, generated at
  // runtime on first use and stored locally — no external secrets needed.
  await cryptoAdapter.deriveKey(getOrCreateInstallationPassphrase());

  // Migrate any plaintext sensitive fields to encrypted at rest
  await encryptExistingMembers();

  await auditLog.appendEntry(createAuditEntry(
    'auth:sign-in', session.userId, session.tenantId,
    `User ${username} signed in`,
  ));

  return { session, error: null };
}

/** Sign out the current session. Clears sensitive cached state. */
export async function signOut() {
  const session = getSession();
  // Clear session state synchronously so callers see the cleared state immediately
  storage.remove(SESSION_KEY);
  cryptoAdapter.clearKey();
  sessionStorage.clear();
  if (session) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:sign-out', session.userId, session.tenantId,
      `User ${session.username} signed out`,
    ));
  }
}

/** Get the current session or null. */
export function getSession() {
  return storage.load(SESSION_KEY);
}

/** Check whether the current session has a specific permission. */
export function checkPermission(action) {
  const session = getSession();
  if (!session) return false;
  return hasPermission(session.role, action);
}

/** Check whether the current session's scope covers an entity. */
export function checkScope(entity) {
  const session = getSession();
  if (!session) return false;
  return isInScope(session, entity);
}

/** Combined permission + scope check. Returns { allowed, reason }. */
export function authorize(action, entity) {
  const session = getSession();
  if (!session) return { allowed: false, reason: 'Not signed in' };
  if (!hasPermission(session.role, action)) {
    return { allowed: false, reason: `Role "${session.role}" cannot perform "${action}"` };
  }
  if (entity && !isInScope(session, entity)) {
    return { allowed: false, reason: 'Entity is outside your scope' };
  }
  return { allowed: true, reason: null };
}

/**
 * Authorize and, on denial, append a standardized auth:denied audit entry.
 * Use this in every mutating service path so the audit trail is complete.
 * Returns the same { allowed, reason } shape as authorize().
 */
export async function authorizeWithLog(action, entity) {
  const session = getSession();
  const auth = authorize(action, entity);
  if (!auth.allowed && session) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied ${action}`,
    ));
  }
  return auth;
}

/** Get all permissions the current user has. */
export function currentPermissions() {
  const session = getSession();
  if (!session) return [];
  return allPermissionsForRole(session.role);
}

/** Signing key access — strictly scoped to the authenticated session's tenant. */
export function getSigningKey(tenantId) {
  const session = getSession();
  if (!session) return { key: null, error: 'Not signed in' };
  const auth = authorize('compliance:manage', { tenantId: session.tenantId });
  if (!auth.allowed) return { key: null, error: auth.reason };
  if (tenantId !== session.tenantId) {
    return { key: null, error: 'Cross-tenant signing key access denied' };
  }
  const check = validateTenantId(tenantId);
  if (!check.valid) return { key: null, error: check.error };
  const key = loadSigningKey(tenantId);
  if (!key) return { key: null, error: `No signing key found for ${tenantId}` };
  return { key, error: null };
}

export function listKeyIds() {
  const session = getSession();
  if (!session) return [];
  const auth = authorize('compliance:manage', { tenantId: session.tenantId });
  if (!auth.allowed) return [];
  return allSigningKeyIds().filter((id) => id === session.tenantId);
}

export { ROLES };
