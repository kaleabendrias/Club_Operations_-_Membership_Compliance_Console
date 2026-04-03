/**
 * Domain rules: Coupon issuance, validation, redemption.
 * Pure functions — no I/O.
 */

export const COUPON_VALUES = Object.freeze([5, 10, 20]);

export function createCoupon(raw) {
  return Object.freeze({
    id: raw.id,
    tenantId: raw.tenantId,
    memberId: raw.memberId,
    value: raw.value,
    expiration: raw.expiration,
    redeemed: raw.redeemed ?? false,
    redeemedAt: raw.redeemedAt ?? null,
    redeemedBy: raw.redeemedBy ?? null,
    issuedBy: raw.issuedBy,
    issuedAt: raw.issuedAt,
  });
}

export function validateCouponValue(value) {
  if (!COUPON_VALUES.includes(value)) {
    return { ok: false, error: `Coupon value must be one of: $${COUPON_VALUES.join(', $')}` };
  }
  return { ok: true, error: null };
}

/**
 * Parse MM/DD/YYYY date string to Date.
 */
function parseDateMMDDYYYY(str) {
  const parts = str.split('/');
  if (parts.length !== 3) return null;
  const [mm, dd, yyyy] = parts.map(Number);
  if (!mm || !dd || !yyyy) return null;
  return new Date(yyyy, mm - 1, dd);
}

/**
 * Format Date to MM/DD/YYYY.
 */
export function formatDate(date) {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

export function validateExpiration(expirationStr) {
  if (!expirationStr || typeof expirationStr !== 'string') {
    return { ok: false, error: 'Expiration must be in MM/DD/YYYY format' };
  }
  // Strict format: exactly MM/DD/YYYY with two-digit month/day, four-digit year
  const match = expirationStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) {
    return { ok: false, error: 'Expiration must be in MM/DD/YYYY format' };
  }
  const mm = Number(match[1]);
  const dd = Number(match[2]);
  const yyyy = Number(match[3]);
  if (mm < 1 || mm > 12) {
    return { ok: false, error: `Invalid month: ${match[1]}. Must be 01-12` };
  }
  // Validate day against the specific month
  const daysInMonth = new Date(yyyy, mm, 0).getDate();
  if (dd < 1 || dd > daysInMonth) {
    return { ok: false, error: `Invalid day: ${match[2]} for month ${match[1]}. Max ${daysInMonth}` };
  }
  const date = new Date(yyyy, mm - 1, dd);
  if (isNaN(date.getTime())) {
    return { ok: false, error: 'Expiration must be in MM/DD/YYYY format' };
  }
  // Must be in the future (or today)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date < today) {
    return { ok: false, error: 'Expiration date must not be in the past' };
  }
  return { ok: true, error: null };
}

export function isCouponExpired(coupon, nowStr) {
  const exp = parseDateMMDDYYYY(coupon.expiration);
  const now = nowStr ? parseDateMMDDYYYY(nowStr) : new Date();
  if (!exp) return true;
  return now > exp;
}

export function canRedeemCoupon(coupon, nowStr) {
  if (coupon.redeemed) {
    return { ok: false, error: 'Coupon has already been redeemed (one-time use)' };
  }
  if (isCouponExpired(coupon, nowStr)) {
    return { ok: false, error: `Coupon expired on ${coupon.expiration}` };
  }
  return { ok: true, error: null };
}

export function generateCouponId() {
  const num = Math.floor(Math.random() * 900000) + 100000;
  return `cpn-${num}`;
}
