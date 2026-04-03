import { describe, it, expect } from 'vitest';
import {
  computeAttendanceMetrics, attendanceByClass, attendanceByMember,
  computeDataQuality, checkThresholdBreaches, shouldDegrade, buildCsvString,
} from '../../src/layers/domain-rules/analytics.js';

const events = [
  { id: 'e1', classId: 'swim', name: 'Swim', date: '04/01/2026' },
  { id: 'e2', classId: 'yoga', name: 'Yoga', date: '04/02/2026' },
];
const checkins = [
  { eventId: 'e1', memberId: 'm1', status: 'on-time' },
  { eventId: 'e1', memberId: 'm2', status: 'late' },
  { eventId: 'e1', memberId: 'm3', status: 'missed' },
  { eventId: 'e2', memberId: 'm1', status: 'on-time' },
];
const members = [
  { id: 'm1', firstName: 'Alice', lastName: 'A', tier: 'Standard', status: 'Active', dob: '01/01/90', idType: 'Passport' },
  { id: 'm2', firstName: 'Bob', lastName: 'B', tier: 'Plus', status: 'Active', dob: '02/02/90', idType: 'Passport' },
  { id: 'm3', firstName: 'Carol', lastName: 'C', tier: 'Premium', status: 'Suspended', dob: '03/03/90', idType: 'State ID' },
];

describe('analytics domain rules', () => {
  describe('computeAttendanceMetrics', () => {
    it('computes totals correctly', () => {
      const m = computeAttendanceMetrics(checkins, events);
      expect(m.total).toBe(4);
      expect(m.onTime).toBe(2);
      expect(m.late).toBe(1);
      expect(m.missed).toBe(1);
    });
    it('computes rates', () => {
      const m = computeAttendanceMetrics(checkins, events);
      expect(m.onTimeRate).toBe(50);
      expect(m.lateRate).toBe(25);
      expect(m.missedRate).toBe(25);
    });
    it('filters by memberId', () => {
      const m = computeAttendanceMetrics(checkins, events, { memberId: 'm1' });
      expect(m.total).toBe(2);
      expect(m.onTime).toBe(2);
    });
    it('filters by classId', () => {
      const m = computeAttendanceMetrics(checkins, events, { classId: 'swim' });
      expect(m.total).toBe(3);
    });
    it('filters by date range', () => {
      const m = computeAttendanceMetrics(checkins, events, { dateStart: '04/02/2026' });
      expect(m.total).toBe(1);
    });
    it('handles empty checkins', () => {
      const m = computeAttendanceMetrics([], events);
      expect(m.total).toBe(0);
      expect(m.onTimeRate).toBe(0);
    });
  });

  describe('attendanceByClass', () => {
    it('breaks down by class', () => {
      const result = attendanceByClass(checkins, events);
      expect(result.length).toBe(2);
      const swim = result.find((r) => r.classId === 'swim');
      expect(swim.total).toBe(3);
    });
  });

  describe('attendanceByMember', () => {
    it('breaks down by member', () => {
      const result = attendanceByMember(checkins, events, members);
      expect(result.length).toBe(3);
      const alice = result.find((r) => r.memberId === 'm1');
      expect(alice.memberName).toBe('Alice A');
    });
  });

  describe('computeDataQuality', () => {
    it('returns quality scores', () => {
      const q = computeDataQuality(members, checkins, {});
      expect(q.completeness).toBe(100);
      expect(q.consistency).toBe(100);
      expect(q.composite).toBeGreaterThan(0);
    });
    it('penalizes incomplete data', () => {
      const incomplete = [{ id: 'm1', firstName: '', lastName: '', tier: '', status: '', dob: '', idType: '' }];
      const q = computeDataQuality(incomplete, [], {});
      expect(q.completeness).toBe(0);
    });
    it('detects duplicates', () => {
      const dupes = [...members, { ...members[0] }];
      const q = computeDataQuality(dupes, checkins, {});
      expect(q.duplicationRate).toBeGreaterThan(0);
    });
    it('handles empty inputs', () => {
      const q = computeDataQuality([], [], {});
      expect(q.completeness).toBe(100);
      expect(q.composite).toBe(100);
    });
  });

  describe('checkThresholdBreaches', () => {
    it('alerts on high duplication', () => {
      const quality = { duplicationRate: 5, completeness: 90, composite: 70 };
      const alerts = checkThresholdBreaches(quality, { duplicationThresholdPercent: 2 });
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0].metric).toBe('duplicationRate');
    });
    it('alerts on low completeness', () => {
      const quality = { duplicationRate: 0, completeness: 70, composite: 70 };
      const alerts = checkThresholdBreaches(quality, {});
      expect(alerts.some((a) => a.metric === 'completeness')).toBe(true);
    });
    it('alerts on critically low composite', () => {
      const quality = { duplicationRate: 0, completeness: 90, composite: 50 };
      const alerts = checkThresholdBreaches(quality, {});
      expect(alerts.some((a) => a.severity === 'critical')).toBe(true);
    });
    it('no alerts when healthy', () => {
      const quality = { duplicationRate: 0, completeness: 100, composite: 95 };
      expect(checkThresholdBreaches(quality, {}).length).toBe(0);
    });
  });

  describe('shouldDegrade', () => {
    it('degrades with unacknowledged alerts', () => {
      expect(shouldDegrade([{ severity: 'warning' }], false)).toBe(true);
    });
    it('does not degrade when acknowledged', () => {
      expect(shouldDegrade([{ severity: 'warning' }], true)).toBe(false);
    });
    it('does not degrade with no alerts', () => {
      expect(shouldDegrade([], false)).toBe(false);
    });
  });

  describe('buildCsvString', () => {
    it('builds CSV with headers and rows', () => {
      const cols = [{ key: 'name', label: 'Name' }, { key: 'val', label: 'Value' }];
      const rows = [{ name: 'A', val: 1 }, { name: 'B', val: 2 }];
      const csv = buildCsvString(rows, cols);
      expect(csv).toContain('Name,Value');
      expect(csv).toContain('A,1');
    });
    it('escapes commas in values', () => {
      const cols = [{ key: 'x', label: 'X' }];
      const csv = buildCsvString([{ x: 'a,b' }], cols);
      expect(csv).toContain('"a,b"');
    });
    it('escapes quotes', () => {
      const cols = [{ key: 'x', label: 'X' }];
      const csv = buildCsvString([{ x: 'say "hi"' }], cols);
      expect(csv).toContain('"say ""hi"""');
    });
    it('handles null values', () => {
      const cols = [{ key: 'x', label: 'X' }];
      const csv = buildCsvString([{ x: null }], cols);
      expect(csv).toContain('\n');
    });
  });
});
