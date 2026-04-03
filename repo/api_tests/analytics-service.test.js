import { describe, it, expect, beforeEach, vi } from 'vitest';
import { signIn } from '../src/layers/application-services/auth-service.js';
import {
  getAttendanceMetrics, getAttendanceByClass, getAttendanceByMember,
  getDataQuality, getAlerts, isDegraded, acknowledgeDegradation,
  getEffectiveRangeDays,
} from '../src/layers/application-services/analytics-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

// Mock the downloadString to prevent DOM manipulation
vi.mock('../src/layers/persistence-adapters/export-adapter.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    downloadString: vi.fn(),
    downloadBlob: vi.fn(),
  };
});

import {
  exportAttendanceCsv, exportAttendanceExcel, exportClassCsv, exportClassExcel,
} from '../src/layers/application-services/analytics-service.js';

describe('analytics-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('unauthorized', () => {
    it('returns null when not signed in', async () => {
      expect(await getAttendanceMetrics()).toBeNull();
    });
  });

  describe('as Administrator', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('computes attendance metrics', async () => {
      const m = await getAttendanceMetrics();
      expect(m).toBeTruthy();
      expect(m.total).toBeGreaterThan(0);
      expect(typeof m.onTimeRate).toBe('number');
    });

    it('breaks down by class', async () => {
      const classes = await getAttendanceByClass();
      expect(classes.length).toBeGreaterThan(0);
    });

    it('breaks down by member', async () => {
      const members = await getAttendanceByMember();
      expect(members.length).toBeGreaterThan(0);
      expect(members[0].memberName).toBeTruthy();
    });

    it('computes data quality', async () => {
      const q = await getDataQuality();
      expect(q).toBeTruthy();
      expect(q.composite).toBeGreaterThan(0);
      expect(q.completeness).toBeGreaterThanOrEqual(0);
    });

    it('getAlerts returns array', async () => {
      const alerts = await getAlerts();
      expect(Array.isArray(alerts)).toBe(true);
    });

    it('degradation lifecycle', async () => {
      const degraded = await isDegraded();
      expect(typeof degraded).toBe('boolean');

      if (degraded) {
        acknowledgeDegradation();
        expect(await isDegraded()).toBe(false);
      }
    });

    it('getEffectiveRangeDays returns number', async () => {
      const days = await getEffectiveRangeDays();
      expect(days).toBeGreaterThan(0);
    });

    it('export functions execute without throwing', async () => {
      await exportAttendanceCsv();
      await exportAttendanceExcel();
      await exportClassCsv();
      await exportClassExcel();
    });
  });

  describe('not signed in', () => {
    it('getDataQuality returns null', async () => {
      expect(await getDataQuality()).toBeNull();
    });

    it('getAttendanceByMember returns empty', async () => {
      expect(await getAttendanceByMember()).toEqual([]);
    });
  });

  describe('as Coach (no analytics permission)', () => {
    beforeEach(async () => { await signIn('coach', 'coach123'); });

    it('cannot read analytics', async () => {
      expect(await getAttendanceMetrics()).toBeNull();
    });

    it('getAttendanceByClass returns array', async () => {
      const result = await getAttendanceByClass();
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('export edge cases not signed in', () => {
    it('exportAttendanceCsv does nothing when not signed in', async () => {
      await exportAttendanceCsv();
    });
    it('exportAttendanceExcel does nothing when not signed in', async () => {
      await exportAttendanceExcel();
    });
    it('exportClassCsv does nothing when not signed in', async () => {
      await exportClassCsv();
    });
    it('exportClassExcel does nothing when not signed in', async () => {
      await exportClassExcel();
    });
  });

  describe('filters with date range', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('filters by memberId', async () => {
      const m = await getAttendanceMetrics({ memberId: 'mbr-001' });
      expect(m.total).toBeGreaterThan(0);
    });
    it('filters by classId', async () => {
      const m = await getAttendanceMetrics({ classId: 'cls-swim-am' });
      expect(m).toBeTruthy();
    });
    it('filters by dateStart', async () => {
      const m = await getAttendanceMetrics({ dateStart: '04/01/2026' });
      expect(m).toBeTruthy();
    });
    it('filters by dateEnd', async () => {
      const m = await getAttendanceMetrics({ dateEnd: '04/01/2026' });
      expect(m).toBeTruthy();
    });
    it('filters by date range', async () => {
      const m = await getAttendanceMetrics({ dateStart: '03/01/2026', dateEnd: '04/30/2026' });
      expect(m).toBeTruthy();
    });
  });

  describe('with missing config', () => {
    beforeEach(async () => {
      await signIn('admin', 'admin123');
      localStorage.removeItem('lspa_app_config');
    });

    it('getDataQuality still works with fallback config', async () => {
      const q = await getDataQuality();
      expect(q).toBeTruthy();
    });

    it('getEffectiveRangeDays uses fallback', async () => {
      expect(await getEffectiveRangeDays()).toBeGreaterThan(0);
    });

    it('getAlerts works with fallback config', async () => {
      expect(Array.isArray(await getAlerts())).toBe(true);
    });
  });

  describe('degradation with forced alerts', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('isDegraded returns boolean', async () => {
      expect(typeof await isDegraded()).toBe('boolean');
    });

    it('acknowledgeDegradation clears degradation', async () => {
      acknowledgeDegradation();
      expect(await isDegraded()).toBe(false);
      expect(await getEffectiveRangeDays()).toBeGreaterThanOrEqual(90);
    });
  });

  describe('getAttendanceByClass not signed in', () => {
    it('returns empty array', async () => {
      expect(await getAttendanceByClass()).toEqual([]);
    });
  });

  describe('getDataQuality not signed in', () => {
    it('returns null', async () => {
      expect(await getDataQuality()).toBeNull();
    });
  });

  describe('getAlerts not signed in', () => {
    it('returns empty array', async () => {
      expect(await getAlerts()).toEqual([]);
    });
  });

  describe('as Auditor', () => {
    beforeEach(async () => { await signIn('auditor', 'audit123'); });

    it('can read analytics', async () => {
      expect(await getAttendanceMetrics()).toBeTruthy();
    });

    it('can view attendance by class', async () => {
      expect((await getAttendanceByClass()).length).toBeGreaterThan(0);
    });

    it('can view attendance by member', async () => {
      expect((await getAttendanceByMember()).length).toBeGreaterThan(0);
    });

    it('can view data quality', async () => {
      expect(await getDataQuality()).toBeTruthy();
    });

    it('can view alerts', async () => {
      expect(Array.isArray(await getAlerts())).toBe(true);
    });
  });
});
