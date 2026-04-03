/**
 * Domain entity: Tenant
 * Pure data transformations — no I/O, no framework imports.
 */

export function createTenant({ id, name, plan, active, users, settings }) {
  return Object.freeze({ id, name, plan, active, users: Object.freeze(users), settings: Object.freeze(settings) });
}

export function isTenantActive(tenant) {
  return tenant.active === true;
}

export function tenantUserCount(tenant) {
  return tenant.users.length;
}

export function tenantMatchesFilter(tenant, query) {
  const q = query.toLowerCase();
  return (
    tenant.name.toLowerCase().includes(q) ||
    tenant.id.toLowerCase().includes(q) ||
    tenant.plan.toLowerCase().includes(q)
  );
}
