import { describe, it, expect } from 'vitest';
import {
  computeCheckinStatus, canCheckIn, renderNotificationTemplate,
  canApproveStep, isCertificationComplete, buildTraceEntry,
  CHECKIN_STATUS, NOTIFICATION_TEMPLATES, CERT_STEP_STATUSES,
} from '../../src/layers/domain-rules/operations.js';

describe('operations domain rules', () => {
  describe('computeCheckinStatus', () => {
    it('on-time when within threshold', () => {
      expect(computeCheckinStatus('08:00', '08:05')).toBe(CHECKIN_STATUS.ON_TIME);
    });
    it('on-time at exact start', () => {
      expect(computeCheckinStatus('08:00', '08:00')).toBe(CHECKIN_STATUS.ON_TIME);
    });
    it('on-time when early', () => {
      expect(computeCheckinStatus('08:00', '07:50')).toBe(CHECKIN_STATUS.ON_TIME);
    });
    it('late after 10 minutes', () => {
      expect(computeCheckinStatus('08:00', '08:11')).toBe(CHECKIN_STATUS.LATE);
    });
    it('missed after 15 minutes', () => {
      expect(computeCheckinStatus('08:00', '08:16')).toBe(CHECKIN_STATUS.MISSED);
    });
    it('missed when no checkInTime', () => {
      expect(computeCheckinStatus('08:00', null)).toBe(CHECKIN_STATUS.MISSED);
    });
    it('respects custom thresholds', () => {
      expect(computeCheckinStatus('08:00', '08:06', 5, 10)).toBe(CHECKIN_STATUS.LATE);
    });
  });

  describe('canCheckIn', () => {
    it('allows first check-in', () => {
      expect(canCheckIn([], 'm1', 'e1').ok).toBe(true);
    });
    it('rejects second check-in (max 1)', () => {
      const existing = [{ memberId: 'm1', eventId: 'e1' }];
      expect(canCheckIn(existing, 'm1', 'e1', 1).ok).toBe(false);
    });
    it('allows check-in for different event', () => {
      const existing = [{ memberId: 'm1', eventId: 'e1' }];
      expect(canCheckIn(existing, 'm1', 'e2', 1).ok).toBe(true);
    });
    it('allows check-in for different member', () => {
      const existing = [{ memberId: 'm1', eventId: 'e1' }];
      expect(canCheckIn(existing, 'm2', 'e1', 1).ok).toBe(true);
    });
  });

  describe('renderNotificationTemplate', () => {
    it('replaces all placeholders', () => {
      const result = renderNotificationTemplate(
        'Hello {{name}}, your status is {{status}}',
        { name: 'John', status: 'Active' }
      );
      expect(result).toBe('Hello John, your status is Active');
    });
    it('leaves unreferenced placeholders intact', () => {
      const result = renderNotificationTemplate('Hi {{name}}', {});
      expect(result).toBe('Hi {{name}}');
    });
  });

  describe('canApproveStep', () => {
    it('allows approving pending step', () => {
      expect(canApproveStep({ status: 'pending' }).ok).toBe(true);
    });
    it('rejects already approved', () => {
      expect(canApproveStep({ status: 'approved' }).ok).toBe(false);
    });
    it('rejects already rejected', () => {
      expect(canApproveStep({ status: 'rejected' }).ok).toBe(false);
    });
  });

  describe('isCertificationComplete', () => {
    it('true when all steps approved', () => {
      expect(isCertificationComplete([
        { status: 'approved' }, { status: 'approved' }
      ])).toBe(true);
    });
    it('false with any pending step', () => {
      expect(isCertificationComplete([
        { status: 'approved' }, { status: 'pending' }
      ])).toBe(false);
    });
  });

  describe('buildTraceEntry', () => {
    it('creates frozen entry', () => {
      const entry = buildTraceEntry('test-action', 'u1', 'some detail');
      expect(Object.isFrozen(entry)).toBe(true);
      expect(entry.action).toBe('test-action');
      expect(entry.by).toBe('u1');
      expect(entry.detail).toBe('some detail');
      expect(entry.at).toBeTruthy();
    });
  });

  describe('constants', () => {
    it('CHECKIN_STATUS is frozen', () => expect(Object.isFrozen(CHECKIN_STATUS)).toBe(true));
    it('NOTIFICATION_TEMPLATES has 4 templates', () => {
      expect(Object.keys(NOTIFICATION_TEMPLATES).length).toBe(4);
    });
    it('CERT_STEP_STATUSES is frozen', () => expect(Object.isFrozen(CERT_STEP_STATUSES)).toBe(true));
  });
});
