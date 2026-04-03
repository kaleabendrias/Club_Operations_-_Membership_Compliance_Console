/**
 * Application service: Business configuration management.
 * Rate plans, payment methods, tax/fee tables, and dictionaries.
 * Supports signed versioned hot-update via importBusinessConfig.
 * Data stored in IndexedDB entity_store.
 */

import {
  validateBusinessConfigImport,
  getActiveRatePlans, getActivePaymentMethods, getActiveTaxAndFees,
  getRatePlanById, getDictionary, computeTotalWithTaxes,
} from '../domain-rules/business-config.js';
import { createAuditEntry } from '../domain-rules/compliance.js';
import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import { verifyConfigSignature, parseSigningSecret } from '../persistence-adapters/signature-adapter.js';
import { loadSeedBusinessConfig, loadChannelKey } from '../persistence-adapters/seed-loader.js';
import { authorize, getSession } from './auth-service.js';

const ENTITY_KEY = 'business_config';

async function loadConfig() {
  const cfg = await idb.loadEntity(ENTITY_KEY);
  if (cfg) return cfg;
  const seed = loadSeedBusinessConfig();
  await idb.saveEntity(ENTITY_KEY, seed);
  return seed;
}

/** Get the full business config. */
export async function getBusinessConfig() {
  return loadConfig();
}

/**
 * Import a signed business config update (hot-update).
 * Requires compliance:manage permission. Validates signature and version.
 */
export async function importBusinessConfig(jsonString) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const auth = authorize('compliance:manage', { tenantId: session.tenantId });
  if (!auth.allowed) return { ok: false, error: auth.reason };

  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, error: 'Invalid JSON' };
  }

  const current = await loadConfig();
  const check = validateBusinessConfigImport(parsed, current.version);
  if (!check.ok) return { ok: false, error: check.error };

  const keyFile = loadChannelKey('business-config');
  const secret = keyFile ? parseSigningSecret(keyFile) : null;
  if (!secret || !(await verifyConfigSignature(parsed, secret))) {
    return { ok: false, error: 'Business config signature verification failed' };
  }

  await idb.saveEntity(ENTITY_KEY, parsed);

  auditLog.appendEntry(createAuditEntry(
    'compliance:biz-config-import', session.userId, session.tenantId,
    `Imported business config v${parsed.version} (was v${current.version})`,
  ));

  return { ok: true, error: null };
}

/** Get active rate plans. */
export async function getRatePlans() {
  return getActiveRatePlans(await loadConfig());
}

/** Get a specific rate plan by ID. */
export async function getRatePlan(planId) {
  return getRatePlanById(await loadConfig(), planId);
}

/** Get active payment methods. */
export async function getPaymentMethods() {
  return getActivePaymentMethods(await loadConfig());
}

/** Get active tax/fee table entries. */
export async function getTaxAndFees() {
  return getActiveTaxAndFees(await loadConfig());
}

/** Compute amount with applicable taxes/fees. */
export async function computeTotal(baseAmount, context) {
  const config = await loadConfig();
  return computeTotalWithTaxes(baseAmount, config.taxAndFees ?? [], context);
}

/** Look up a data dictionary. */
export async function lookupDictionary(name) {
  return getDictionary(await loadConfig(), name);
}
