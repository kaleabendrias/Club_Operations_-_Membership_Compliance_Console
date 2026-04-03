/**
 * Domain rules: Authentication & Authorization.
 * Pure functions — no I/O, no framework imports.
 */

export const ROLES = Object.freeze({
  ADMINISTRATOR: 'Administrator',
  FRONT_DESK: 'Front Desk Staff',
  COACH: 'Coach',
  AUDITOR: 'Auditor',
});

/**
 * Permission matrix: which roles can perform which actions.
 * Each action maps to the set of roles allowed.
 */
const PERMISSIONS = Object.freeze({
  'member:read':          [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK, ROLES.COACH, ROLES.AUDITOR],
  'member:write':         [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK],
  'member:change-tier':   [ROLES.ADMINISTRATOR],
  'coupon:issue':         [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK],
  'coupon:redeem':        [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK],
  'balance:adjust':       [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK],
  'risk:override':        [ROLES.ADMINISTRATOR],
  'settings:manage':      [ROLES.ADMINISTRATOR],
  'audit:view':           [ROLES.ADMINISTRATOR, ROLES.AUDITOR],
  'document:read':        [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK, ROLES.COACH, ROLES.AUDITOR],
  'document:write':       [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK],
  'document:share':       [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK],
  'ops:read':             [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK, ROLES.COACH, ROLES.AUDITOR],
  'ops:checkin':          [ROLES.ADMINISTRATOR, ROLES.FRONT_DESK, ROLES.COACH],
  'ops:cert-approve':     [ROLES.ADMINISTRATOR, ROLES.COACH],
  'analytics:read':       [ROLES.ADMINISTRATOR, ROLES.AUDITOR],
  'analytics:export':     [ROLES.ADMINISTRATOR, ROLES.AUDITOR],
  'compliance:manage':    [ROLES.ADMINISTRATOR],
  'compliance:backup':    [ROLES.ADMINISTRATOR],
});

/**
 * Authenticate user against a pre-computed hash.
 * @param {object} user - user record (must have passwordHash and passwordSalt)
 * @param {string} computedHash - hex hash of (salt + password) computed by caller
 */
export function authenticateUser(user, computedHash) {
  if (!user) return { ok: false, error: 'User not found' };
  if (!user.passwordHash || !computedHash) return { ok: false, error: 'Invalid credentials' };
  // Constant-time-safe comparison to prevent timing side-channels
  if (user.passwordHash.length !== computedHash.length) return { ok: false, error: 'Invalid password' };
  let mismatch = 0;
  for (let i = 0; i < user.passwordHash.length; i++) {
    mismatch |= user.passwordHash.charCodeAt(i) ^ computedHash.charCodeAt(i);
  }
  if (mismatch !== 0) return { ok: false, error: 'Invalid password' };
  return { ok: true, error: null };
}

export function hasPermission(role, action) {
  const allowed = PERMISSIONS[action];
  if (!allowed) return false;
  return allowed.includes(role);
}

export function allPermissionsForRole(role) {
  const result = [];
  for (const [action, roles] of Object.entries(PERMISSIONS)) {
    if (roles.includes(role)) result.push(action);
  }
  return result;
}

/**
 * Scope enforcement: does the user's scope cover the target entity?
 * - Administrator: tenant-wide (all locations, all teams)
 * - Front Desk Staff: own location, all teams at that location
 * - Coach: own location + own team only
 * - Auditor: tenant-wide read-only (scope check passes, permission check limits writes)
 */
export function isInScope(user, entity) {
  if (!user || !entity) return false;
  if (user.tenantId !== entity.tenantId) return false;

  switch (user.role) {
    case ROLES.ADMINISTRATOR:
    case ROLES.AUDITOR:
      return true;
    case ROLES.FRONT_DESK:
      return !entity.locationId || user.locationId === entity.locationId;
    case ROLES.COACH:
      if (entity.locationId && user.locationId !== entity.locationId) return false;
      if (entity.teamId && user.teamId !== entity.teamId) return false;
      return true;
    default:
      return false;
  }
}

export function createSession(user) {
  return Object.freeze({
    userId: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    tenantId: user.tenantId,
    locationId: user.locationId,
    teamId: user.teamId,
  });
}
