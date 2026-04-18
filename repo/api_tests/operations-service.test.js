import { describe, it, expect, beforeEach } from 'vitest';
import { signIn } from '../src/layers/application-services/auth-service.js';
import {
  getEvents, getEventById, getFieldTemplates, getFieldTemplate,
  getCheckins, getAllCheckins, performCheckIn, markMissed,
  renderNotification, getCertifications, getCertById,
  approveStep, rejectStep, loadConfig, resetOperationsData,
} from '../src/layers/application-services/operations-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { readAll as readAuditLog } from '../src/layers/persistence-adapters/audit-log-adapter.js';

describe('operations-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('events', () => {
    it('returns empty when not signed in', async () => {
      expect(await getEvents()).toEqual([]);
    });

    it('returns scoped events for admin', async () => {
      await signIn('admin', 'admin123');
      const events = await getEvents();
      expect(events.length).toBe(3);
    });

    it('getEventById returns event for signed-in user', async () => {
      await signIn('admin', 'admin123');
      expect((await getEventById('evt-001')).name).toBe('Morning Swim');
    });

    it('getEventById returns null for missing', async () => {
      await signIn('admin', 'admin123');
      expect(await getEventById('nonexistent')).toBeNull();
    });

    it('getEventById returns null when not signed in', async () => {
      expect(await getEventById('evt-001')).toBeNull();
    });
  });

  describe('field templates', () => {
    it('loads templates', async () => {
      await signIn('admin', 'admin123');
      const templates = await getFieldTemplates();
      expect(templates['swim-standard']).toBeTruthy();
      expect(templates['general']).toBeTruthy();
    });

    it('gets specific template', async () => {
      await signIn('admin', 'admin123');
      const t = await getFieldTemplate('swim-standard');
      expect(t.fields.length).toBeGreaterThan(0);
    });

    it('returns null for missing template', async () => {
      await signIn('admin', 'admin123');
      expect(await getFieldTemplate('nonexistent')).toBeNull();
    });
  });

  describe('check-ins', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('gets seed checkins for event', async () => {
      const checkins = await getCheckins('evt-001');
      expect(checkins.length).toBeGreaterThan(0);
    });

    it('getCheckins returns empty when not signed in', async () => {
      localStorage.clear(); sessionStorage.clear();
      expect(await getCheckins('evt-001')).toEqual([]);
    });

    it('getAllCheckins filters by tenant', async () => {
      const all = await getAllCheckins();
      expect(all.every((c) => c.tenantId === 'tenant-a')).toBe(true);
    });

    it('performCheckIn succeeds', async () => {
      const r = await performCheckIn('evt-003', 'mbr-001', '10:05');
      expect(r.ok).toBe(true);
      expect(r.checkin.status).toBe('on-time');
    });

    it('performCheckIn late', async () => {
      const r = await performCheckIn('evt-003', 'mbr-002', '10:12');
      expect(r.ok).toBe(true);
      expect(r.checkin.status).toBe('late');
    });

    it('performCheckIn rejects duplicate (max 1 per class)', async () => {
      await performCheckIn('evt-003', 'mbr-001', '10:00');
      const r = await performCheckIn('evt-003', 'mbr-001', '10:01');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('Max');
    });

    it('performCheckIn rejects nonexistent event', async () => {
      const r = await performCheckIn('nonexistent', 'mbr-001', '10:00');
      expect(r.ok).toBe(false);
    });

    it('markMissed records missed status', async () => {
      const r = await markMissed('evt-003', 'mbr-004');
      expect(r.ok).toBe(true);
      expect(r.checkin.status).toBe('missed');
    });

    it('markMissed rejects if already has record', async () => {
      await markMissed('evt-003', 'mbr-004');
      const r = await markMissed('evt-003', 'mbr-004');
      expect(r.ok).toBe(false);
    });

    it('markMissed rejects nonexistent event', async () => {
      expect((await markMissed('bad', 'mbr-001')).ok).toBe(false);
    });
  });

  describe('notifications', () => {
    it('renders checkinConfirm template', () => {
      const msg = renderNotification('checkinConfirm', {
        memberName: 'John', eventName: 'Swim', time: '08:00', status: 'on-time'
      });
      expect(msg).toContain('John');
      expect(msg).toContain('on-time');
    });

    it('returns null for unknown template', () => {
      expect(renderNotification('nonexistent', {})).toBeNull();
    });
  });

  describe('certifications', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('gets certifications', async () => {
      const certs = await getCertifications();
      expect(certs.length).toBe(2);
    });

    it('filters by member', async () => {
      const certs = await getCertifications('mbr-001');
      expect(certs.length).toBe(1);
    });

    it('approveStep advances step with notes', async () => {
      const r = await approveStep('cert-001', 2, 'Looks good');
      expect(r.ok).toBe(true);
      const cert = await getCertById('cert-001');
      expect(cert.steps[2].status).toBe('approved');
      expect(cert.steps[2].notes).toBe('Looks good');
      expect(cert.status).toBe('completed');
    });

    it('approveStep with empty notes sets null', async () => {
      await resetOperationsData();
      const r = await approveStep('cert-001', 2, '');
      expect(r.ok).toBe(true);
      expect((await getCertById('cert-001')).steps[2].notes).toBeNull();
    });

    it('approveStep rejects already approved', async () => {
      const r = await approveStep('cert-001', 0, '');
      expect(r.ok).toBe(false);
    });

    it('rejectStep marks step rejected with notes', async () => {
      const r = await rejectStep('cert-001', 2, 'Not ready');
      expect(r.ok).toBe(true);
      expect((await getCertById('cert-001')).steps[2].status).toBe('rejected');
    });

    it('rejectStep with empty notes uses default', async () => {
      await resetOperationsData();
      const r = await rejectStep('cert-001', 2, '');
      expect(r.ok).toBe(true);
      expect((await getCertById('cert-001')).steps[2].notes).toBe('Rejected');
    });

    it('rejectStep handles nonexistent cert', async () => {
      expect((await rejectStep('bad', 0, '')).ok).toBe(false);
    });

    it('rejectStep handles bad step index', async () => {
      expect((await rejectStep('cert-001', 99, '')).ok).toBe(false);
    });

    it('approveStep handles nonexistent cert', async () => {
      expect((await approveStep('bad', 0, '')).ok).toBe(false);
    });

    it('approveStep handles bad step index', async () => {
      expect((await approveStep('cert-001', 99, '')).ok).toBe(false);
    });
  });

  describe('check-in authorization edge cases', () => {
    it('Coach cannot perform check-in (review-only role)', async () => {
      await signIn('coach', 'coach123');
      const r = await performCheckIn('evt-002', 'mbr-005', '17:55');
      expect(r.ok).toBe(false);
    });

    it('Front Desk can check in', async () => {
      await signIn('frontdesk', 'desk123');
      const r = await performCheckIn('evt-003', 'mbr-001', '10:02');
      expect(r.ok).toBe(true);
    });

    it('getCertById returns null for missing', async () => {
      await signIn('admin', 'admin123');
      expect(await getCertById('nonexistent')).toBeNull();
    });

    it('getCertById returns null when not signed in', async () => {
      expect(await getCertById('cert-001')).toBeNull();
    });

    it('getCertifications with memberId filter', async () => {
      await signIn('admin', 'admin123');
      const c = await getCertifications('mbr-004');
      expect(c.length).toBe(1);
      expect(c[0].name).toBe('CPR/First Aid');
    });

    it('getCertifications without memberId returns all', async () => {
      await signIn('admin', 'admin123');
      const c = await getCertifications();
      expect(c.length).toBe(2);
    });
  });

  describe('scope edge cases', () => {
    it('Coach cannot approve cert step (review-only role)', async () => {
      await signIn('coach', 'coach123');
      const r = await approveStep('cert-001', 2, 'OK');
      expect(r.ok).toBe(false);
    });

    it('tenant-b admin sees only tenant-b events', async () => {
      await signIn('admin_b', 'admin123');
      const events = await getEvents();
      expect(events.every((e) => e.tenantId === 'tenant-b')).toBe(true);
    });

    it('tenant-b admin sees only tenant-b checkins', async () => {
      await signIn('admin_b', 'admin123');
      const all = await getAllCheckins();
      expect(all.every((c) => c.tenantId === 'tenant-b')).toBe(true);
    });

    it('tenant-b admin sees only tenant-b certifications', async () => {
      await signIn('admin_b', 'admin123');
      expect((await getCertifications()).length).toBe(0);
    });
  });

  describe('cross-tenant cert isolation', () => {
    it('getCertById returns null for cross-tenant cert', async () => {
      await signIn('admin_b', 'admin123');
      // cert-001 is in tenant-a; admin_b is in tenant-b
      expect(await getCertById('cert-001')).toBeNull();
    });

    it('approveStep rejects cross-tenant cert', async () => {
      await signIn('admin_b', 'admin123');
      const r = await approveStep('cert-001', 2, 'cross-tenant');
      expect(r.ok).toBe(false);
    });

    it('rejectStep rejects cross-tenant cert', async () => {
      await signIn('admin_b', 'admin123');
      const r = await rejectStep('cert-001', 2, 'cross-tenant');
      expect(r.ok).toBe(false);
    });

    it('getEventById returns null for cross-tenant event', async () => {
      await signIn('admin_b', 'admin123');
      // evt-001 is in tenant-a
      expect(await getEventById('evt-001')).toBeNull();
    });

    it('getCheckins returns empty for cross-tenant event', async () => {
      await signIn('admin_b', 'admin123');
      expect(await getCheckins('evt-001')).toEqual([]);
    });
  });

  describe('config', () => {
    it('loads config with defaults', async () => {
      await signIn('admin', 'admin123');
      const cfg = await loadConfig();
      expect(cfg.version).toBe(1);
      expect(cfg.settings.checkin.lateThresholdMinutes).toBe(10);
    });
  });

  describe('reset', () => {
    it('restores seed data', async () => {
      await signIn('admin', 'admin123');
      await performCheckIn('evt-003', 'mbr-001', '10:00');
      await resetOperationsData();
      expect((await getCheckins('evt-003')).length).toBe(0);
    });
  });

  describe('not signed in', () => {
    it('getAllCheckins returns empty', async () => {
      expect(await getAllCheckins()).toEqual([]);
    });

    it('getCertifications returns empty', async () => {
      expect(await getCertifications()).toEqual([]);
    });

    it('performCheckIn fails', async () => {
      expect((await performCheckIn('evt-001', 'mbr-001', '08:00')).ok).toBe(false);
    });

    it('markMissed fails', async () => {
      expect((await markMissed('evt-001', 'mbr-001')).ok).toBe(false);
    });

    it('approveStep fails', async () => {
      expect((await approveStep('cert-001', 0, '')).ok).toBe(false);
    });

    it('rejectStep fails', async () => {
      expect((await rejectStep('cert-001', 0, '')).ok).toBe(false);
    });
  });

  describe('OLA gap: member scope enforcement on check-in', () => {
    it('cannot check in a member from a different tenant', async () => {
      await signIn('admin', 'admin123');
      // mbr-007 belongs to tenant-b; admin is tenant-a
      const r = await performCheckIn('evt-003', 'mbr-007', '10:00');
      expect(r.ok).toBe(false);
    });

    it('cannot markMissed for a member from a different tenant', async () => {
      await signIn('admin', 'admin123');
      const r = await markMissed('evt-003', 'mbr-007');
      expect(r.ok).toBe(false);
    });

    it('cannot check in nonexistent member', async () => {
      await signIn('admin', 'admin123');
      const r = await performCheckIn('evt-003', 'mbr-nonexistent', '10:00');
      expect(r.ok).toBe(false);
    });

    it('Coach cannot markMissed (review-only role)', async () => {
      await signIn('coach', 'coach123');
      const r = await markMissed('evt-002', 'mbr-001');
      expect(r.ok).toBe(false);
    });

    it('Coach cannot reject cert step (review-only role)', async () => {
      await signIn('coach', 'coach123');
      const r = await rejectStep('cert-001', 2, 'should fail');
      expect(r.ok).toBe(false);
    });
  });

  describe('as Auditor (read-only ops)', () => {
    beforeEach(async () => { await signIn('auditor', 'audit123'); });

    it('can read events', async () => {
      expect((await getEvents()).length).toBeGreaterThan(0);
    });

    it('cannot perform check-in', async () => {
      const r = await performCheckIn('evt-001', 'mbr-001', '08:00');
      expect(r.ok).toBe(false);
    });

    it('cannot mark missed', async () => {
      const r = await markMissed('evt-001', 'mbr-001');
      expect(r.ok).toBe(false);
    });

    it('cannot approve cert step', async () => {
      const r = await approveStep('cert-001', 2, '');
      expect(r.ok).toBe(false);
    });

    it('cannot reject cert step', async () => {
      const r = await rejectStep('cert-001', 2, '');
      expect(r.ok).toBe(false);
    });
  });

  describe('authorization denial audit logging', () => {
    it('logs denial when Auditor tries to check in', async () => {
      await signIn('auditor', 'audit123');
      await performCheckIn('evt-001', 'mbr-001', '08:00');
      const entries = await readAuditLog();
      const denial = entries.find((e) => e.action === 'auth:denied');
      expect(denial).toBeTruthy();
      expect(denial.detail).toContain('ops:checkin');
    });
  });
});
