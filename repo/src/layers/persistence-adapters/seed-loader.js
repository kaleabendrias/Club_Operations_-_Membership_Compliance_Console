/**
 * Persistence adapter: loads seed data that was bundled at build time.
 * Vite's ?raw and JSON imports resolve at compile time — no network
 * requests to external services.
 */

import seedTenants from '../../../seed/tenants.json';
import seedUsers from '../../../seed/users.json';
import seedMembers from '../../../seed/members.json';
import seedCoupons from '../../../seed/coupons.json';
import seedEvents from '../../../seed/events.json';
import seedCheckins from '../../../seed/checkins.json';
import seedCertifications from '../../../seed/certifications.json';
import seedFieldTemplates from '../../../seed/field-templates.json';
import seedConfig from '../../../seed/config.json';
import seedBusinessConfig from '../../../seed/business-config.json';
import tenantAKey from '../../../seed/signing-keys/tenant-a.key?raw';
import tenantBKey from '../../../seed/signing-keys/tenant-b.key?raw';
import tenantCKey from '../../../seed/signing-keys/tenant-c.key?raw';
import configKey from '../../../seed/signing-keys/config.key?raw';
import bizConfigKey from '../../../seed/signing-keys/business-config.key?raw';

const signingKeys = {
  'tenant-a': tenantAKey,
  'tenant-b': tenantBKey,
  'tenant-c': tenantCKey,
};

const channelKeys = {
  'app-config': configKey,
  'business-config': bizConfigKey,
};

export function loadSeedTenants() {
  return structuredClone(seedTenants);
}

export function loadSeedUsers() {
  return structuredClone(seedUsers);
}

export function loadSeedMembers() {
  return structuredClone(seedMembers);
}

export function loadSeedCoupons() {
  return structuredClone(seedCoupons);
}

export function loadSeedEvents() {
  return structuredClone(seedEvents);
}

export function loadSeedCheckins() {
  return structuredClone(seedCheckins);
}

export function loadSeedCertifications() {
  return structuredClone(seedCertifications);
}

export function loadSeedFieldTemplates() {
  return structuredClone(seedFieldTemplates);
}

export function loadSeedConfig() {
  return structuredClone(seedConfig);
}

export function loadSeedBusinessConfig() {
  return structuredClone(seedBusinessConfig);
}

export function loadSigningKey(tenantId) {
  return signingKeys[tenantId] ?? null;
}

export function allSigningKeyIds() {
  return Object.keys(signingKeys);
}

export function loadChannelKey(channel) {
  return channelKeys[channel] ?? null;
}
