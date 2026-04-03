/**
 * Domain validation rules — pure functions, no side effects.
 */

export function validateTenantId(id) {
  if (typeof id !== 'string' || id.length === 0) {
    return { valid: false, error: 'Tenant ID must be a non-empty string' };
  }
  if (!/^[a-z0-9-]+$/.test(id)) {
    return { valid: false, error: 'Tenant ID may only contain lowercase letters, digits, and hyphens' };
  }
  return { valid: true, error: null };
}

export function validateEmail(email) {
  if (typeof email !== 'string') {
    return { valid: false, error: 'Email must be a string' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Invalid email format' };
  }
  return { valid: true, error: null };
}

export function validatePlan(plan) {
  const allowed = ['starter', 'pro', 'enterprise'];
  if (!allowed.includes(plan)) {
    return { valid: false, error: `Plan must be one of: ${allowed.join(', ')}` };
  }
  return { valid: true, error: null };
}
