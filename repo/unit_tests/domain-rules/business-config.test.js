import { describe, it, expect } from 'vitest';
import {
  validateBusinessConfigImport, hasValidSignatureField,
  getActiveRatePlans, getActivePaymentMethods, getActiveTaxAndFees,
  getRatePlanById, getDictionary, computeTotalWithTaxes,
} from '../../src/layers/domain-rules/business-config.js';

const sampleConfig = {
  version: 1,
  signature: 'valid-sig-placeholder',
  ratePlans: [
    { id: 'plan-a', name: 'Plan A', interval: 'monthly', amount: 50, currency: 'USD', active: true },
    { id: 'plan-b', name: 'Plan B', interval: 'annual', amount: 500, currency: 'USD', active: false },
  ],
  paymentMethods: [
    { id: 'pm-cash', name: 'Cash', type: 'offline', active: true },
    { id: 'pm-card', name: 'Card', type: 'card', active: false },
  ],
  taxAndFees: [
    { id: 'tax-sales', name: 'Sales Tax', rate: 0.08, type: 'percentage', appliesTo: ['ratePlans'], active: true },
    { id: 'fee-fixed', name: 'Facility Fee', rate: 5, type: 'fixed', appliesTo: ['ratePlans'], active: true },
    { id: 'fee-inactive', name: 'Old Fee', rate: 10, type: 'fixed', appliesTo: ['ratePlans'], active: false },
  ],
  dictionaries: {
    colors: ['red', 'blue', 'green'],
    sizes: ['S', 'M', 'L'],
  },
};

describe('business-config domain rules', () => {
  describe('validateBusinessConfigImport', () => {
    it('accepts valid config', () => {
      expect(validateBusinessConfigImport(sampleConfig, 1).ok).toBe(true);
    });
    it('rejects null', () => {
      expect(validateBusinessConfigImport(null, 1).ok).toBe(false);
    });
    it('rejects missing version', () => {
      expect(validateBusinessConfigImport({ signature: 's', ratePlans: [], paymentMethods: [], taxAndFees: [], dictionaries: {} }, 1).ok).toBe(false);
    });
    it('rejects downgrade', () => {
      expect(validateBusinessConfigImport({ ...sampleConfig, version: 0 }, 1).ok).toBe(false);
    });
    it('rejects missing signature', () => {
      expect(validateBusinessConfigImport({ version: 1, ratePlans: [], paymentMethods: [], taxAndFees: [], dictionaries: {} }, 1).ok).toBe(false);
    });
    it('rejects missing ratePlans', () => {
      expect(validateBusinessConfigImport({ version: 1, signature: 's', paymentMethods: [], taxAndFees: [], dictionaries: {} }, 1).ok).toBe(false);
    });
    it('rejects missing paymentMethods', () => {
      expect(validateBusinessConfigImport({ version: 1, signature: 's', ratePlans: [], taxAndFees: [], dictionaries: {} }, 1).ok).toBe(false);
    });
    it('rejects missing taxAndFees', () => {
      expect(validateBusinessConfigImport({ version: 1, signature: 's', ratePlans: [], paymentMethods: [], dictionaries: {} }, 1).ok).toBe(false);
    });
    it('rejects missing dictionaries', () => {
      expect(validateBusinessConfigImport({ version: 1, signature: 's', ratePlans: [], paymentMethods: [], taxAndFees: [] }, 1).ok).toBe(false);
    });
  });

  describe('hasValidSignatureField', () => {
    it('accepts non-empty signature string', () => {
      expect(hasValidSignatureField(sampleConfig)).toBe(true);
    });
    it('rejects empty signature', () => {
      expect(hasValidSignatureField({ signature: '' })).toBe(false);
    });
    it('rejects null config', () => {
      expect(hasValidSignatureField(null)).toBe(false);
    });
  });

  describe('getActiveRatePlans', () => {
    it('returns only active plans', () => {
      const plans = getActiveRatePlans(sampleConfig);
      expect(plans.length).toBe(1);
      expect(plans[0].id).toBe('plan-a');
    });
    it('handles null config', () => {
      expect(getActiveRatePlans(null)).toEqual([]);
    });
  });

  describe('getActivePaymentMethods', () => {
    it('returns only active methods', () => {
      expect(getActivePaymentMethods(sampleConfig).length).toBe(1);
    });
  });

  describe('getActiveTaxAndFees', () => {
    it('returns only active entries', () => {
      expect(getActiveTaxAndFees(sampleConfig).length).toBe(2);
    });
  });

  describe('getRatePlanById', () => {
    it('finds plan by id', () => {
      expect(getRatePlanById(sampleConfig, 'plan-a').name).toBe('Plan A');
    });
    it('returns null for missing', () => {
      expect(getRatePlanById(sampleConfig, 'nope')).toBeNull();
    });
  });

  describe('getDictionary', () => {
    it('returns dictionary by name', () => {
      expect(getDictionary(sampleConfig, 'colors')).toEqual(['red', 'blue', 'green']);
    });
    it('returns empty for missing', () => {
      expect(getDictionary(sampleConfig, 'nope')).toEqual([]);
    });
  });

  describe('computeTotalWithTaxes', () => {
    it('computes subtotal, taxes, and total', () => {
      const result = computeTotalWithTaxes(100, sampleConfig.taxAndFees, 'ratePlans');
      expect(result.subtotal).toBe(100);
      expect(result.taxes.length).toBe(2);
      expect(result.taxes[0].name).toBe('Sales Tax');
      expect(result.taxes[0].amount).toBe(8); // 100 * 0.08
      expect(result.taxes[1].amount).toBe(5); // fixed fee
      expect(result.total).toBe(113); // 100 + 8 + 5
    });
    it('returns zero taxes for non-matching context', () => {
      const result = computeTotalWithTaxes(50, sampleConfig.taxAndFees, 'something-else');
      expect(result.taxes).toEqual([]);
      expect(result.total).toBe(50);
    });
  });
});
