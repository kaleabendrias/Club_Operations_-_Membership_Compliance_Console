import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import {
  getAttendanceMetrics, getAttendanceByClass, getAttendanceByMember,
  getDataQuality, getAlerts, isDegraded, acknowledgeDegradation,
  getEffectiveRangeDays, getLeaderboard, getLeaderboardSettings, saveLeaderboardSettings,
  exportAttendanceCsv, exportAttendanceExcel, exportClassCsv, exportClassExcel,
} from '../src/layers/application-services/analytics-service.js';
import { clearAll, saveEntity } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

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

    it('getEffectiveRangeDays returns degraded range when degraded', async () => {
      // Force threshold breach by setting duplicationThresholdPercent to -1
      const forcedConfig = {
        version: 1,
        settings: {
          checkin: { lateThresholdMinutes: 10, missedThresholdMinutes: 15, maxCheckInsPerClass: 1 },
          documents: { chunkSizeBytes: 5242880, maxFileSizeBytes: 524288000, shareLinkExpiryHours: 24, shareLinkMaxOpens: 10 },
          analytics: { defaultRangeDays: 365, degradedRangeDays: 90 },
          quality: { duplicationThresholdPercent: -1, scoringWindowDays: 30, completenessWeight: 0.3, consistencyWeight: 0.3, duplicationWeight: 0.2, timelinessWeight: 0.2 },
        },
      };
      await saveEntity('app_config', forcedConfig);
      // Ensure degradation is not acknowledged for this tenant (adapter uses lspa_ prefix)
      localStorage.removeItem('lspa_degrade_ack:tenant-a');
      const days = await getEffectiveRangeDays();
      expect(days).toBe(90);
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

  describe('getEffectiveRangeDays not signed in', () => {
    it('returns 0', async () => {
      expect(await getEffectiveRangeDays()).toBe(0);
    });
  });

  describe('acknowledgeDegradation not signed in', () => {
    it('is a no-op and does not throw', () => {
      acknowledgeDegradation();
    });
  });

  describe('as Coach (no analytics:read) — branch coverage', () => {
    beforeEach(async () => { await signIn('coach', 'coach123'); });

    it('getDataQuality returns null', async () => {
      expect(await getDataQuality()).toBeNull();
    });

    it('getEffectiveRangeDays returns 0', async () => {
      expect(await getEffectiveRangeDays()).toBe(0);
    });
  });

  describe('leaderboard', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('getLeaderboard returns ranked array', async () => {
      const lb = await getLeaderboard();
      expect(Array.isArray(lb)).toBe(true);
    });

    it('getLeaderboardSettings returns defaults when nothing saved', async () => {
      const s = await getLeaderboardSettings();
      expect(s).toBeTruthy();
      expect(typeof s.metric).toBe('string');
      expect(typeof s.limit).toBe('number');
    });

    it('saveLeaderboardSettings persists settings', async () => {
      const r = await saveLeaderboardSettings({ metric: 'attendance', limit: 5, minAttendance: 2 });
      expect(r.ok).toBe(true);
      const s = await getLeaderboardSettings();
      expect(s.metric).toBe('attendance');
      expect(s.limit).toBe(5);
    });

    it('saveLeaderboardSettings denied for Coach', async () => {
      await signOut();
      await signIn('coach', 'coach123');
      const r = await saveLeaderboardSettings({ metric: 'points', limit: 10 });
      expect(r.ok).toBe(false);
    });

    it('getLeaderboard returns empty for Coach (no analytics:read)', async () => {
      await signOut();
      await signIn('coach', 'coach123');
      expect(await getLeaderboard()).toEqual([]);
    });

    it('getLeaderboardSettings returns defaults when not signed in', async () => {
      await signOut();
      const s = await getLeaderboardSettings();
      expect(s).toBeTruthy();
      expect(typeof s.metric).toBe('string');
    });
  });

  describe('degrade_ack tenant isolation', () => {
    it('acknowledgeDegradation from tenant-a does not bleed into tenant-b namespace', async () => {
      await signIn('admin', 'admin123');
      acknowledgeDegradation();
      // adapter prefixes keys with 'lspa_'
      expect(localStorage.getItem('lspa_degrade_ack:tenant-a')).not.toBeNull();
      expect(localStorage.getItem('lspa_degrade_ack:tenant-b')).toBeNull();
      await signOut();

      await signIn('admin_b', 'admin123');
      const degraded = await isDegraded();
      expect(typeof degraded).toBe('boolean');
      acknowledgeDegradation();
      expect(localStorage.getItem('lspa_degrade_ack:tenant-b')).not.toBeNull();
      // tenant-a key must be unaffected by tenant-b acknowledgement
      expect(localStorage.getItem('lspa_degrade_ack:tenant-a')).not.toBeNull();
    });
  });

  describe('leaderboard_settings tenant isolation', () => {
    it('tenant-a settings are not visible to tenant-b', async () => {
      await signIn('admin', 'admin123');
      await saveLeaderboardSettings({ metric: 'attendance', limit: 3, minAttendance: 0 });
      await signOut();

      await signIn('admin_b', 'admin123');
      // tenant-b should get defaults, not tenant-a's settings
      const s = await getLeaderboardSettings();
      expect(s.limit).not.toBe(3);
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
