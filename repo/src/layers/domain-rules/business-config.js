/**
 * Domain rules: Business configuration — rate plans, payment methods,
 * tax/service fee tables, and data dictionaries.
 * Pure functions — no I/O.
 */

/**
 * Validate a signed business config import.
 * Must have { version, signature, ratePlans, paymentMethods, taxAndFees, dictionaries }.
 */
export function validateBusinessConfigImport(imported, currentVersion) {
  if (!imported || typeof imported !== 'object') {
    return { ok: false, error: 'Invalid business config format' };
  }
  if (typeof imported.version !== 'number') {
    return { ok: false, error: 'Business config must include a numeric version' };
  }
  if (!imported.signature || typeof imported.signature !== 'string') {
    return { ok: false, error: 'Business config must include a signature string' };
  }
  if (imported.version < currentVersion) {
    return { ok: false, error: `Cannot downgrade business config from v${currentVersion} to v${imported.version}` };
  }
  if (!Array.isArray(imported.ratePlans)) {
    return { ok: false, error: 'Business config must include a ratePlans array' };
  }
  if (!Array.isArray(imported.paymentMethods)) {
    return { ok: false, error: 'Business config must include a paymentMethods array' };
  }
  if (!Array.isArray(imported.taxAndFees)) {
    return { ok: false, error: 'Business config must include a taxAndFees array' };
  }
  if (!imported.dictionaries || typeof imported.dictionaries !== 'object') {
    return { ok: false, error: 'Business config must include a dictionaries object' };
  }
  return { ok: true, error: null };
}

/**
 * Structural check that a business config object has a non-empty signature field.
 * Actual cryptographic verification (HMAC-SHA256) is performed by the
 * application service layer via the signature adapter.
 */
export function hasValidSignatureField(config) {
  return !!(config?.signature && typeof config.signature === 'string' && config.signature.length > 0);
}

/** Get active rate plans from config. */
export function getActiveRatePlans(config) {
  return (config?.ratePlans ?? []).filter((p) => p.active);
}

/** Get active payment methods from config. */
export function getActivePaymentMethods(config) {
  return (config?.paymentMethods ?? []).filter((m) => m.active);
}

/** Get active tax/fee entries from config. */
export function getActiveTaxAndFees(config) {
  return (config?.taxAndFees ?? []).filter((t) => t.active);
}

/** Look up a specific rate plan by ID. */
export function getRatePlanById(config, planId) {
  return (config?.ratePlans ?? []).find((p) => p.id === planId) ?? null;
}

/** Look up a dictionary by name. */
export function getDictionary(config, name) {
  return config?.dictionaries?.[name] ?? [];
}

/**
 * Compute total with applicable taxes and fees.
 * @param {number} baseAmount
 * @param {Array} taxAndFees - active tax/fee entries
 * @param {string} context - what the charge applies to (e.g., 'ratePlans', 'pm-card')
 * @returns {{ subtotal, taxes: Array<{name, amount}>, total }}
 */
export function computeTotalWithTaxes(baseAmount, taxAndFees, context) {
  const applicable = taxAndFees.filter(
    (t) => t.active && t.appliesTo.includes(context)
  );
  const taxes = applicable.map((t) => ({
    name: t.name,
    amount: t.type === 'percentage'
      ? Math.round(baseAmount * t.rate * 100) / 100
      : t.rate,
  }));
  const taxTotal = taxes.reduce((sum, t) => sum + t.amount, 0);
  return {
    subtotal: baseAmount,
    taxes,
    total: Math.round((baseAmount + taxTotal) * 100) / 100,
  };
}
