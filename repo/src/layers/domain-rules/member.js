/**
 * Domain rules: Member entity and tier logic.
 * Pure functions — no I/O.
 */

export const TIERS = Object.freeze(['Standard', 'Plus', 'Premium']);
export const STATUSES = Object.freeze(['Active', 'Suspended', 'Expired']);
export const ID_TYPES = Object.freeze(['Driver License', 'Passport', 'State ID']);

export const TIER_RULES = Object.freeze({
  Standard: { minPoints: 0,    maxStoredValue: 100,  canUpgradeTo: ['Plus'] },
  Plus:     { minPoints: 500,  maxStoredValue: 500,  canUpgradeTo: ['Premium'] },
  Premium:  { minPoints: 2000, maxStoredValue: 5000, canUpgradeTo: [] },
});

export function createMember(raw) {
  return Object.freeze({
    id: raw.id,
    tenantId: raw.tenantId,
    locationId: raw.locationId,
    teamId: raw.teamId ?? null,
    firstName: raw.firstName,
    lastName: raw.lastName,
    dob: raw.dob,
    idType: raw.idType,
    idNumber: raw.idNumber ?? null,
    tier: raw.tier,
    status: raw.status,
    points: raw.points,
    storedValue: raw.storedValue,
    riskFlags: Object.freeze([...(raw.riskFlags || [])]),
    blacklisted: raw.blacklisted ?? false,
  });
}

export function memberFullName(m) {
  return `${m.firstName} ${m.lastName}`;
}

export function canChangeTier(currentTier, newTier, points) {
  if (currentTier === newTier) return { ok: false, error: 'Already on this tier' };
  const rules = TIER_RULES[currentTier];
  if (!rules) return { ok: false, error: 'Invalid current tier' };

  // Downgrades are always allowed
  const currentIdx = TIERS.indexOf(currentTier);
  const newIdx = TIERS.indexOf(newTier);
  if (newIdx < currentIdx) return { ok: true, error: null };

  // Upgrades must follow upgrade path and meet point minimums
  if (!rules.canUpgradeTo.includes(newTier)) {
    return { ok: false, error: `Cannot upgrade directly from ${currentTier} to ${newTier}` };
  }
  const targetRules = TIER_RULES[newTier];
  if (points < targetRules.minPoints) {
    return { ok: false, error: `Need ${targetRules.minPoints} points for ${newTier} (have ${points})` };
  }
  return { ok: true, error: null };
}

export function validateStoredValue(tier, currentValue, delta) {
  const max = TIER_RULES[tier]?.maxStoredValue ?? 0;
  const newValue = currentValue + delta;
  if (newValue < 0) return { ok: false, error: 'Stored value cannot go below zero' };
  if (newValue > max) return { ok: false, error: `${tier} tier max stored value is $${max}` };
  return { ok: true, error: null };
}

export function memberMatchesQuery(member, query) {
  const q = query.toLowerCase();
  const full = `${member.firstName} ${member.lastName}`.toLowerCase();
  return (
    full.includes(q) ||
    member.id.toLowerCase().includes(q) ||
    (member.dob && String(member.dob).includes(q)) ||
    member.idType.toLowerCase().includes(q) ||
    member.tier.toLowerCase().includes(q) ||
    member.status.toLowerCase().includes(q)
  );
}

export function hasRiskBlock(member) {
  return member.blacklisted || member.riskFlags.length > 0;
}
