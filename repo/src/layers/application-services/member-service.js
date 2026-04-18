/**
 * Application service: Member lifecycle operations.
 * All state mutations go through this service — never from components directly.
 *
 * Members are stored in IndexedDB (entity_store).
 * Sensitive fields (dob, storedValue) are encrypted at rest via the crypto adapter.
 */

import {
  createMember, memberMatchesQuery, canChangeTier,
  validateStoredValue, hasRiskBlock, TIERS, STATUSES, ID_TYPES,
} from '../domain-rules/member.js';
import { SENSITIVE_FIELDS, createAuditEntry } from '../domain-rules/compliance.js';
import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as cryptoAdapter from '../persistence-adapters/crypto-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import { loadSeedMembers } from '../persistence-adapters/seed-loader.js';
import { maskValue } from '../domain-rules/compliance.js';
import { authorize, authorizeWithLog, getSession, checkPermission } from './auth-service.js';

const ENTITY_KEY = 'members';

/** Apply masking to sensitive fields. idNumber is always masked regardless of role. */
function applyMaskingPolicy(member) {
  const hasWriteAccess = checkPermission('member:write');
  const masked = { ...member };
  for (const field of SENSITIVE_FIELDS) {
    if (masked[field] !== null && masked[field] !== undefined) {
      if (field === 'idNumber') {
        masked[field] = maskValue(field, masked[field]);
      } else if (!hasWriteAccess) {
        masked[field] = field === 'storedValue' ? 0 : maskValue(field, masked[field]);
      }
    }
  }
  return masked;
}

async function ensureSeeded() {
  const existing = await idb.loadEntity(ENTITY_KEY);
  if (existing === null) {
    await idb.saveEntity(ENTITY_KEY, loadSeedMembers());
  }
}

async function loadAllRaw() {
  await ensureSeeded();
  return (await idb.loadEntity(ENTITY_KEY)) ?? [];
}

async function saveAll(members) {
  await idb.saveEntity(ENTITY_KEY, members);
}

/** Encrypt sensitive fields on a raw member object before persisting. */
async function encryptSensitiveFields(member) {
  if (!cryptoAdapter.hasKey()) return member;
  const out = { ...member };
  for (const field of SENSITIVE_FIELDS) {
    const val = out[field];
    if (val !== null && val !== undefined && !cryptoAdapter.isEncryptedEnvelope(val)) {
      out[field] = await cryptoAdapter.encryptField(val);
    }
  }
  return out;
}

/** Decrypt sensitive fields on a raw member object after loading. */
async function decryptSensitiveFields(member) {
  if (!cryptoAdapter.hasKey()) return member;
  const out = { ...member };
  for (const field of SENSITIVE_FIELDS) {
    if (cryptoAdapter.isEncryptedEnvelope(out[field])) {
      try {
        const decrypted = await cryptoAdapter.decryptField(out[field]);
        out[field] = field === 'storedValue' ? Number(decrypted) : decrypted;
      } catch {
        out[field] = null;
      }
    }
  }
  return out;
}

async function decryptAll(members) {
  return Promise.all(members.map(decryptSensitiveFields));
}

/** Get all members visible to the current session (scope-filtered). */
export async function getMembers() {
  const raw = await loadAllRaw();
  const session = getSession();
  if (!session) return [];
  const scoped = raw.filter((m) => {
    const auth = authorize('member:read', m);
    return auth.allowed;
  });
  const decrypted = await decryptAll(scoped);
  return decrypted.map(createMember).map(applyMaskingPolicy);
}

/** Search members by query string across all searchable fields. */
export async function searchMembers(query) {
  const all = await getMembers();
  if (!query) return all;
  return all.filter((m) => memberMatchesQuery(m, query));
}

/** Get a single member by ID (with scope check). */
export async function getMemberById(id) {
  const raw = await loadAllRaw();
  const item = raw.find((m) => m.id === id);
  if (!item) return { member: null, error: 'Member not found' };
  const auth = authorize('member:read', item);
  if (!auth.allowed) {
    const s = getSession();
    if (s) await auditLog.appendEntry(createAuditEntry('auth:denied', s.userId, s.tenantId, `Denied member:read for member ${id}`));
    return { member: null, error: auth.reason };
  }
  const decrypted = await decryptSensitiveFields(item);
  return { member: applyMaskingPolicy(createMember(decrypted)), error: null };
}

/** Update member profile fields (name, DOB, idType, status). */
export async function updateMemberProfile(id, updates) {
  const raw = await loadAllRaw();
  const idx = raw.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: 'Member not found' };
  const auth = await authorizeWithLog('member:write', raw[idx]);
  if (!auth.allowed) return { ok: false, error: auth.reason };

  const allowed = ['firstName', 'lastName', 'dob', 'idType', 'idNumber', 'status'];
  for (const key of Object.keys(updates)) {
    if (allowed.includes(key)) {
      raw[idx][key] = updates[key];
    }
  }
  raw[idx] = await encryptSensitiveFields(raw[idx]);
  await saveAll(raw);
  return { ok: true, error: null };
}

/** Change member tier with rule enforcement. */
export async function changeMemberTier(id, newTier) {
  const raw = await loadAllRaw();
  const idx = raw.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: 'Member not found' };
  const auth = await authorizeWithLog('member:change-tier', raw[idx]);
  if (!auth.allowed) return { ok: false, error: auth.reason };

  const m = await decryptSensitiveFields(raw[idx]);
  const check = canChangeTier(m.tier, newTier, m.points);
  if (!check.ok) return { ok: false, error: check.error };

  raw[idx].tier = newTier;
  await saveAll(raw);
  return { ok: true, error: null };
}

/** Adjust points balance. */
export async function adjustPoints(id, delta) {
  const raw = await loadAllRaw();
  const idx = raw.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: 'Member not found' };
  const auth = await authorizeWithLog('balance:adjust', raw[idx]);
  if (!auth.allowed) return { ok: false, error: auth.reason };

  const newVal = raw[idx].points + delta;
  if (newVal < 0) return { ok: false, error: 'Points cannot go below zero' };
  raw[idx].points = newVal;
  await saveAll(raw);
  return { ok: true, error: null };
}

/**
 * Adjust stored-value balance. Blocked by risk flags unless admin override.
 */
export async function adjustStoredValue(id, delta, adminOverride = false) {
  const session = getSession();
  const raw = await loadAllRaw();
  const idx = raw.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: 'Member not found' };
  const auth = authorize('balance:adjust', raw[idx]);
  if (!auth.allowed) {
    if (session) {
      await auditLog.appendEntry(createAuditEntry(
        'auth:denied', session.userId, session.tenantId,
        `Denied balance:adjust for member ${id}`,
      ));
    }
    return { ok: false, error: auth.reason };
  }

  const m = await decryptSensitiveFields(raw[idx]);
  if (hasRiskBlock(createMember(m)) && delta < 0) {
    if (!adminOverride) {
      return {
        ok: false,
        error: 'RISK_BLOCK',
        riskFlags: m.riskFlags,
        blacklisted: m.blacklisted,
      };
    }
    const overrideAuth = authorize('risk:override', raw[idx]);
    if (!overrideAuth.allowed) {
      await auditLog.appendEntry(createAuditEntry(
        'auth:denied', session.userId, session.tenantId,
        `Denied risk:override for member ${id}`,
      ));
      return { ok: false, error: overrideAuth.reason };
    }
  }

  const check = validateStoredValue(m.tier, m.storedValue, delta);
  if (!check.ok) return { ok: false, error: check.error };

  raw[idx].storedValue = m.storedValue + delta;
  raw[idx] = await encryptSensitiveFields(raw[idx]);
  await saveAll(raw);
  return { ok: true, error: null };
}

/** Check risk status for a member. */
export async function checkMemberRisk(id) {
  const session = getSession();
  if (!session) return { blocked: false, flags: [], blacklisted: false };
  const raw = await loadAllRaw();
  const m = raw.find((r) => r.id === id);
  if (!m) return { blocked: false, flags: [], blacklisted: false };
  const authCheck = authorize('member:read', m);
  if (!authCheck.allowed) return { blocked: false, flags: [], blacklisted: false };
  const member = createMember(m);
  return {
    blocked: hasRiskBlock(member),
    flags: [...member.riskFlags],
    blacklisted: member.blacklisted,
  };
}

/** Toggle blacklist flag. Admin only. */
export async function setBlacklisted(id, blacklisted) {
  const raw = await loadAllRaw();
  const idx = raw.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: 'Member not found' };
  const auth = await authorizeWithLog('risk:override', raw[idx]);
  if (!auth.allowed) return { ok: false, error: auth.reason };
  raw[idx].blacklisted = blacklisted;
  await saveAll(raw);
  return { ok: true, error: null };
}

/** Update risk flags. Admin only. */
export async function setRiskFlags(id, flags) {
  const raw = await loadAllRaw();
  const idx = raw.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: 'Member not found' };
  const auth = await authorizeWithLog('risk:override', raw[idx]);
  if (!auth.allowed) return { ok: false, error: auth.reason };
  raw[idx].riskFlags = [...flags];
  await saveAll(raw);
  return { ok: true, error: null };
}

/**
 * Encrypt all currently-plaintext sensitive fields for all members.
 * Called after key derivation to migrate existing data.
 */
export async function encryptExistingMembers() {
  if (!cryptoAdapter.hasKey()) return;
  const raw = await loadAllRaw();
  let changed = false;
  for (let i = 0; i < raw.length; i++) {
    for (const field of SENSITIVE_FIELDS) {
      const val = raw[i][field];
      if (val !== null && val !== undefined && !cryptoAdapter.isEncryptedEnvelope(val)) {
        raw[i][field] = await cryptoAdapter.encryptField(val);
        changed = true;
      }
    }
  }
  if (changed) await saveAll(raw);
}

/** Reset members to seed data. */
export async function resetMembers() {
  await idb.saveEntity(ENTITY_KEY, loadSeedMembers());
}

export { TIERS, STATUSES, ID_TYPES };
