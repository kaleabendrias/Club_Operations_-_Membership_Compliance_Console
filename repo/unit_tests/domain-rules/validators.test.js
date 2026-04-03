import { describe, it, expect } from 'vitest';
import { validateTenantId, validateEmail, validatePlan } from '../../src/layers/domain-rules/validators.js';

describe('validators', () => {
  describe('validateTenantId', () => {
    it('accepts valid ID', () => expect(validateTenantId('tenant-a').valid).toBe(true));
    it('accepts digits', () => expect(validateTenantId('t123').valid).toBe(true));
    it('rejects uppercase', () => expect(validateTenantId('Tenant').valid).toBe(false));
    it('rejects spaces', () => expect(validateTenantId('ten ant').valid).toBe(false));
    it('rejects empty', () => expect(validateTenantId('').valid).toBe(false));
    it('rejects non-string', () => expect(validateTenantId(123).valid).toBe(false));
  });

  describe('validateEmail', () => {
    it('accepts valid email', () => expect(validateEmail('a@b.c').valid).toBe(true));
    it('rejects no @', () => expect(validateEmail('abc').valid).toBe(false));
    it('rejects non-string', () => expect(validateEmail(null).valid).toBe(false));
  });

  describe('validatePlan', () => {
    it('accepts starter', () => expect(validatePlan('starter').valid).toBe(true));
    it('accepts pro', () => expect(validatePlan('pro').valid).toBe(true));
    it('accepts enterprise', () => expect(validatePlan('enterprise').valid).toBe(true));
    it('rejects invalid', () => expect(validatePlan('free').valid).toBe(false));
  });
});
