import { describe, it, expect } from 'vitest';
import {
  createCoupon, validateCouponValue, formatDate, validateExpiration,
  isCouponExpired, canRedeemCoupon, generateCouponId, COUPON_VALUES,
} from '../../src/layers/domain-rules/coupon.js';

describe('coupon domain rules', () => {
  describe('validateCouponValue', () => {
    it('accepts $5', () => expect(validateCouponValue(5).ok).toBe(true));
    it('accepts $10', () => expect(validateCouponValue(10).ok).toBe(true));
    it('accepts $20', () => expect(validateCouponValue(20).ok).toBe(true));
    it('rejects $15', () => expect(validateCouponValue(15).ok).toBe(false));
    it('rejects $0', () => expect(validateCouponValue(0).ok).toBe(false));
  });

  describe('formatDate', () => {
    it('formats correctly', () => {
      expect(formatDate(new Date(2026, 0, 5))).toBe('01/05/2026');
    });
    it('pads single-digit months', () => {
      expect(formatDate(new Date(2026, 2, 15))).toBe('03/15/2026');
    });
  });

  describe('validateExpiration', () => {
    it('accepts valid future MM/DD/YYYY', () => {
      expect(validateExpiration('12/31/2026').ok).toBe(true);
    });
    it('rejects ISO format', () => {
      expect(validateExpiration('2026-12-31').ok).toBe(false);
    });
    it('rejects empty string', () => {
      expect(validateExpiration('').ok).toBe(false);
    });
    it('rejects garbage', () => {
      expect(validateExpiration('not-a-date').ok).toBe(false);
    });
    it('rejects null', () => {
      expect(validateExpiration(null).ok).toBe(false);
    });
    it('rejects non-string', () => {
      expect(validateExpiration(12312026).ok).toBe(false);
    });
    it('rejects invalid month 00', () => {
      const r = validateExpiration('00/15/2026');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('month');
    });
    it('rejects month 13', () => {
      const r = validateExpiration('13/01/2026');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('month');
    });
    it('rejects Feb 30', () => {
      const r = validateExpiration('02/30/2026');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('day');
    });
    it('rejects day 00', () => {
      const r = validateExpiration('01/00/2026');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('day');
    });
    it('rejects past date', () => {
      const r = validateExpiration('01/01/2020');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('past');
    });
    it('accepts Feb 28 non-leap-year', () => {
      expect(validateExpiration('02/28/2027').ok).toBe(true);
    });
    it('rejects single-digit month format', () => {
      expect(validateExpiration('1/15/2026').ok).toBe(false);
    });
  });

  describe('isCouponExpired', () => {
    it('returns false for future expiration', () => {
      expect(isCouponExpired({ expiration: '12/31/2099' }, '01/01/2026')).toBe(false);
    });
    it('returns true for past expiration', () => {
      expect(isCouponExpired({ expiration: '01/01/2020' }, '01/01/2026')).toBe(true);
    });
    it('returns true for invalid date', () => {
      expect(isCouponExpired({ expiration: 'bad' })).toBe(true);
    });
  });

  describe('canRedeemCoupon', () => {
    const activeCoupon = createCoupon({
      id: 'c1', tenantId: 't', memberId: 'm', value: 10,
      expiration: '12/31/2099', redeemed: false,
      issuedBy: 'u1', issuedAt: '01/01/2026',
    });
    it('allows redemption of valid coupon', () => {
      expect(canRedeemCoupon(activeCoupon, '01/01/2026').ok).toBe(true);
    });
    it('rejects already redeemed coupon (one-time lock)', () => {
      const redeemed = createCoupon({ ...activeCoupon, redeemed: true });
      const r = canRedeemCoupon(redeemed);
      expect(r.ok).toBe(false);
      expect(r.error).toContain('already been redeemed');
    });
    it('rejects expired coupon', () => {
      const expired = createCoupon({ ...activeCoupon, expiration: '01/01/2020' });
      expect(canRedeemCoupon(expired, '01/01/2026').ok).toBe(false);
    });
  });

  describe('createCoupon', () => {
    it('creates frozen coupon', () => {
      const c = createCoupon({
        id: 'c1', tenantId: 't', memberId: 'm', value: 5,
        expiration: '12/31/2026', issuedBy: 'u1', issuedAt: '01/01/2026',
      });
      expect(Object.isFrozen(c)).toBe(true);
      expect(c.redeemed).toBe(false);
      expect(c.redeemedAt).toBeNull();
    });
  });

  describe('generateCouponId', () => {
    it('starts with cpn-', () => {
      expect(generateCouponId()).toMatch(/^cpn-\d{6}$/);
    });
    it('generates unique IDs', () => {
      const ids = new Set(Array.from({ length: 50 }, generateCouponId));
      expect(ids.size).toBeGreaterThan(40);
    });
  });

  describe('COUPON_VALUES', () => {
    it('is frozen', () => expect(Object.isFrozen(COUPON_VALUES)).toBe(true));
    it('contains 5, 10, 20', () => expect([...COUPON_VALUES]).toEqual([5, 10, 20]));
  });
});
