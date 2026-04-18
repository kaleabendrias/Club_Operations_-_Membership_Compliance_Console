import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import {
  getBusinessConfig, importBusinessConfig,
  getRatePlans, getRatePlan, getPaymentMethods,
  getTaxAndFees, computeTotal, lookupDictionary,
} from '../src/layers/application-services/business-config-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { signBusinessConfig } from '../test-helpers/sign-config.js';

describe('business-config-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('unauthorized access', () => {
    it('getBusinessConfig returns null when not signed in', async () => {
      expect(await getBusinessConfig()).toBeNull();
    });

    it('getRatePlans returns empty array when not signed in', async () => {
      expect(await getRatePlans()).toEqual([]);
    });

    it('getRatePlan returns null when not signed in', async () => {
      expect(await getRatePlan('plan-standard')).toBeNull();
    });

    it('getPaymentMethods returns empty array when not signed in', async () => {
      expect(await getPaymentMethods()).toEqual([]);
    });

    it('getTaxAndFees returns empty array when not signed in', async () => {
      expect(await getTaxAndFees()).toEqual([]);
    });

    it('computeTotal returns null when not signed in', async () => {
      expect(await computeTotal(100, 'ratePlans')).toBeNull();
    });

    it('lookupDictionary returns empty array when not signed in', async () => {
      expect(await lookupDictionary('membershipStatuses')).toEqual([]);
    });

    it('Coach cannot read business config', async () => {
      await signIn('coach', 'coach123');
      expect(await getBusinessConfig()).toBeNull();
      expect(await getRatePlans()).toEqual([]);
      expect(await getPaymentMethods()).toEqual([]);
      expect(await getTaxAndFees()).toEqual([]);
    });

    it('Auditor cannot read business config', async () => {
      await signIn('auditor', 'audit123');
      expect(await getBusinessConfig()).toBeNull();
      expect(await getRatePlans()).toEqual([]);
    });

    it('Front Desk cannot read business config', async () => {
      await signIn('frontdesk', 'desk123');
      expect(await getBusinessConfig()).toBeNull();
      expect(await getRatePlans()).toEqual([]);
    });
  });

  describe('seed data', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('loads seed business config', async () => {
      const cfg = await getBusinessConfig();
      expect(cfg.version).toBe(1);
      expect(cfg.ratePlans.length).toBeGreaterThan(0);
      expect(cfg.paymentMethods.length).toBeGreaterThan(0);
      expect(cfg.taxAndFees.length).toBeGreaterThan(0);
      expect(cfg.dictionaries).toBeTruthy();
    });
  });

  describe('rate plans', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('returns active rate plans', async () => {
      const plans = await getRatePlans();
      expect(plans.length).toBe(5);
      expect(plans.every((p) => p.active)).toBe(true);
    });

    it('looks up plan by ID', async () => {
      const plan = await getRatePlan('plan-standard');
      expect(plan.name).toBe('Standard Monthly');
      expect(plan.amount).toBe(49.99);
    });

    it('returns null for missing plan', async () => {
      expect(await getRatePlan('nope')).toBeNull();
    });
  });

  describe('payment methods', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('returns active payment methods', async () => {
      const methods = await getPaymentMethods();
      expect(methods.length).toBe(5);
      expect(methods.some((m) => m.name === 'Cash')).toBe(true);
    });
  });

  describe('tax and fees', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('returns active tax/fee entries', async () => {
      const entries = await getTaxAndFees();
      expect(entries.length).toBe(4);
    });

    it('computes total with taxes for ratePlans context', async () => {
      const result = await computeTotal(100, 'ratePlans');
      expect(result.subtotal).toBe(100);
      expect(result.taxes.length).toBeGreaterThan(0);
      expect(result.total).toBeGreaterThan(100);
    });

    it('computes total with card processing fee', async () => {
      const result = await computeTotal(100, 'pm-card');
      expect(result.taxes.some((t) => t.name === 'Card Processing Fee')).toBe(true);
    });
  });

  describe('dictionaries', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('looks up membershipStatuses', async () => {
      const statuses = await lookupDictionary('membershipStatuses');
      expect(statuses).toContain('Active');
      expect(statuses).toContain('Suspended');
    });

    it('looks up certificationTypes', async () => {
      const types = await lookupDictionary('certificationTypes');
      expect(types).toContain('Lifeguard');
    });

    it('returns empty for unknown dictionary', async () => {
      expect(await lookupDictionary('nonexistent')).toEqual([]);
    });
  });

  describe('hot-update import', () => {
    it('admin can import signed business config', async () => {
      await signIn('admin', 'admin123');
      const newConfig = await signBusinessConfig({
        version: 2,
        ratePlans: [{ id: 'p1', name: 'New', interval: 'monthly', amount: 99, currency: 'USD', active: true }],
        paymentMethods: [{ id: 'pm-1', name: 'New PM', type: 'card', active: true }],
        taxAndFees: [],
        dictionaries: { test: ['a'] },
      });
      const r = await importBusinessConfig(JSON.stringify(newConfig));
      expect(r.ok).toBe(true);
      expect((await getBusinessConfig()).version).toBe(2);
      expect((await getRatePlans()).length).toBe(1);
    });

    it('rejects bad signature', async () => {
      await signIn('admin', 'admin123');
      const r = await importBusinessConfig(JSON.stringify({
        version: 2, signature: 'wrong',
        ratePlans: [], paymentMethods: [], taxAndFees: [], dictionaries: {},
      }));
      expect(r.ok).toBe(false);
    });

    it('rejects downgrade', async () => {
      await signIn('admin', 'admin123');
      const cfg = await signBusinessConfig({
        version: 0,
        ratePlans: [], paymentMethods: [], taxAndFees: [], dictionaries: {},
      });
      const r = await importBusinessConfig(JSON.stringify(cfg));
      expect(r.ok).toBe(false);
    });

    it('requires admin role', async () => {
      await signIn('frontdesk', 'desk123');
      const r = await importBusinessConfig('{}');
      expect(r.ok).toBe(false);
    });

    it('requires sign-in', async () => {
      const r = await importBusinessConfig('{}');
      expect(r.ok).toBe(false);
    });
  });
});
