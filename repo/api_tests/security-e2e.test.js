/**
 * End-to-end security integration tests.
 * Covers: login, scoped access, blocked action, admin override, secure sign-out.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut, getSession, getSigningKey } from '../src/layers/application-services/auth-service.js';
import { getMembers, getMemberById, updateMemberProfile, adjustStoredValue, checkMemberRisk } from '../src/layers/application-services/member-service.js';
import { issueCoupon, redeemCoupon } from '../src/layers/application-services/coupon-service.js';
import { performCheckIn, markMissed, approveStep, rejectStep, getCertifications, getCertById, getFieldTemplates } from '../src/layers/application-services/operations-service.js';
import { importBusinessConfig } from '../src/layers/application-services/business-config-service.js';
import { clearAllStorage, listStorageKeys } from '../src/layers/application-services/settings-service.js';
import { getAuditLog, getFullAuditLog } from '../src/layers/application-services/compliance-service.js';
import { uploadDocument, listDocuments, deleteDocument, downloadDocument, getUploadSessions } from '../src/layers/application-services/document-service.js';
import { setTenantActive } from '../src/layers/application-services/tenant-service.js';
import { clearAll, saveEntity } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

function makeFile(name, type, sizeBytes = 100) {
  const data = new Uint8Array(sizeBytes);
  return new File([data], name, { type });
}

describe('E2E: Login → Scoped Access → Blocked Action → Admin Override → Sign-out', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('full security lifecycle', async () => {
    // 1. Sign in as Coach — limited role
    await signIn('coach', 'coach123');
    expect(getSession()).toBeTruthy();
    expect(getSession().role).toBe('Coach');

    // 2. Coach can see scoped members
    const coachMembers = await getMembers();
    expect(coachMembers.length).toBeGreaterThan(0);
    expect(coachMembers.every((m) => m.tenantId === 'tenant-a')).toBe(true);

    // 3. Coach CANNOT write member profile
    const writeAttempt = await updateMemberProfile('mbr-001', { firstName: 'Hacked' });
    expect(writeAttempt.ok).toBe(false);

    // 4. Coach CANNOT issue coupons
    const couponAttempt = await issueCoupon('mbr-001', 10, '12/31/2026');
    expect(couponAttempt.ok).toBe(false);

    // 5. Coach CANNOT clear storage
    const clearAttempt = await clearAllStorage(true);
    expect(clearAttempt.ok).toBe(false);

    // 6. Coach CANNOT toggle tenant
    const tenantAttempt = await setTenantActive('tenant-a', false);
    expect(tenantAttempt.ok).toBe(false);

    // 7. Sign out — session cleared
    await signOut();
    expect(getSession()).toBeNull();
    expect(sessionStorage.length).toBe(0);

    // 8. Sign in as Admin — full access
    await signIn('admin', 'admin123');
    expect(getSession().role).toBe('Administrator');

    // 9. Admin can view all tenant-a members
    const adminMembers = await getMembers();
    expect(adminMembers.length).toBe(6);

    // 10. Admin can update member
    const updateResult = await updateMemberProfile('mbr-001', { firstName: 'Jonathan' });
    expect(updateResult.ok).toBe(true);

    // 11. Admin encounters risk block on stored value
    const riskCheck = await checkMemberRisk('mbr-002');
    expect(riskCheck.blocked).toBe(true);
    const blockedResult = await adjustStoredValue('mbr-002', -10);
    expect(blockedResult.ok).toBe(false);
    expect(blockedResult.error).toBe('RISK_BLOCK');

    // 12. Admin overrides risk block
    const overrideResult = await adjustStoredValue('mbr-002', -10, true);
    expect(overrideResult.ok).toBe(true);

    // 13. Admin can view audit log with sign-in/sign-out entries
    const auditLog = await getAuditLog();
    expect(auditLog.length).toBeGreaterThan(0);
    const actions = auditLog.map((e) => e.action);
    expect(actions).toContain('auth:sign-in');

    // 14. Admin sign-out clears everything
    await signOut();
    expect(getSession()).toBeNull();
    expect(sessionStorage.length).toBe(0);

    // 15. No residual data accessible without sign-in
    expect(await getMembers()).toEqual([]);
    expect(await listStorageKeys()).toEqual([]);
  });
});

describe('E2E: Cross-role document scope isolation', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('tenant-a docs not visible after switching to tenant-b user', async () => {
    // Upload as tenant-a admin
    await signIn('admin', 'admin123');
    await uploadDocument(makeFile('confidential.pdf', 'application/pdf'));
    const tenantADocs = await listDocuments();
    expect(tenantADocs.length).toBe(1);
    await signOut();

    // Switch to tenant-b admin — should see no tenant-a docs
    await signIn('admin_b', 'admin123');
    const tenantBDocs = await listDocuments();
    expect(tenantBDocs.length).toBe(0);

    // Cannot download tenant-a doc by ID
    const dl = await downloadDocument(tenantADocs[0].id);
    expect(dl.blob).toBeNull();
  });
});

describe('E2E: Auditor read-only enforcement', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('auditor cannot perform any mutation', async () => {
    await signIn('auditor', 'audit123');

    // Cannot write member
    expect((await updateMemberProfile('mbr-001', { firstName: 'X' })).ok).toBe(false);

    // Cannot issue coupon
    expect((await issueCoupon('mbr-001', 5, '12/31/2026')).ok).toBe(false);

    // Cannot check in
    expect((await performCheckIn('evt-001', 'mbr-001', '08:00')).ok).toBe(false);

    // Cannot mark missed
    expect((await markMissed('evt-001', 'mbr-001')).ok).toBe(false);

    // Cannot approve/reject cert
    expect((await approveStep('cert-001', 2, '')).ok).toBe(false);
    expect((await rejectStep('cert-001', 2, '')).ok).toBe(false);

    // Cannot upload doc
    expect((await uploadDocument(makeFile('x.txt', 'text/plain'))).ok).toBe(false);

    // Cannot clear storage
    expect((await clearAllStorage(true)).ok).toBe(false);

    // Cannot toggle tenant
    expect((await setTenantActive('tenant-a', false)).ok).toBe(false);
  });
});

describe('E2E: Front Desk scoped mutation constraints', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('Front Desk can write but not admin-only actions', async () => {
    await signIn('frontdesk', 'desk123');

    // Can update member profile
    expect((await updateMemberProfile('mbr-001', { firstName: 'Test' })).ok).toBe(true);

    // Cannot change tier (admin only)
    const { changeMemberTier } = await import('../src/layers/application-services/member-service.js');
    expect((await changeMemberTier('mbr-001', 'Standard')).ok).toBe(false);

    // Cannot manage settings
    expect((await clearAllStorage(true)).ok).toBe(false);
    expect(await listStorageKeys()).toEqual([]);
  });
});

describe('E2E: Privilege escalation — adminOverride bypass denied for non-admin', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('Front Desk cannot bypass risk block on adjustStoredValue via adminOverride', async () => {
    await signIn('frontdesk', 'desk123');
    // mbr-002 has risk flags — Front Desk gets RISK_BLOCK even with adminOverride=true
    const r = await adjustStoredValue('mbr-002', -10, true);
    expect(r.ok).toBe(false);
    expect(r.error).not.toBe('RISK_BLOCK');
  });

  it('Coach cannot bypass risk block on redeemCoupon via adminOverride', async () => {
    await signIn('coach', 'coach123');
    // cpn-002 belongs to mbr-002 who has risk flags — Coach has no coupon:redeem permission
    const r = await redeemCoupon('cpn-002', true);
    expect(r.ok).toBe(false);
  });

  it('Admin with risk:override can still use adminOverride on adjustStoredValue', async () => {
    await signIn('admin', 'admin123');
    const r = await adjustStoredValue('mbr-002', -10, true);
    expect(r.ok).toBe(true);
  });

  it('Admin with risk:override can still use adminOverride on redeemCoupon', async () => {
    await signIn('admin', 'admin123');
    const r = await redeemCoupon('cpn-002', true);
    expect(r.ok).toBe(true);
  });
});

describe('E2E: Cross-tenant signing key access denied', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('tenant-a admin cannot retrieve tenant-b signing key', async () => {
    await signIn('admin', 'admin123');
    const r = getSigningKey('tenant-b');
    expect(r.key).toBeNull();
    expect(r.error).toBeTruthy();
  });

  it('tenant-b admin cannot retrieve tenant-a signing key', async () => {
    await signIn('admin_b', 'admin123');
    const r = getSigningKey('tenant-a');
    expect(r.key).toBeNull();
    expect(r.error).toBeTruthy();
  });

  it('each admin can only retrieve their own tenant signing key', async () => {
    await signIn('admin', 'admin123');
    expect(getSigningKey('tenant-a').key).toBeTruthy();

    await signOut();
    await signIn('admin_b', 'admin123');
    expect(getSigningKey('tenant-b').key).toBeTruthy();
  });
});

describe('E2E: Cross-tenant audit log isolation', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('getFullAuditLog only returns entries for the session tenant', async () => {
    await signIn('admin', 'admin123');
    const log = await getFullAuditLog();
    log.forEach((e) => expect(e.tenantId).toBe('tenant-a'));
  });

  it('tenant-b admin cannot see tenant-a audit entries via getAuditLog', async () => {
    // Generate a tenant-a audit entry
    await signIn('admin', 'admin123');
    await signOut();

    // Sign in as tenant-b — their log should not contain tenant-a entries
    await signIn('admin_b', 'admin123');
    const log = await getAuditLog();
    const crossTenantEntries = log.filter((e) => e.tenantId === 'tenant-a');
    expect(crossTenantEntries.length).toBe(0);
  });
});

describe('E2E: getFieldTemplates requires authentication', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('returns empty object when not signed in', async () => {
    expect(await getFieldTemplates()).toEqual({});
  });

  it('returns templates when signed in with ops:read', async () => {
    await signIn('admin', 'admin123');
    const templates = await getFieldTemplates();
    expect(Object.keys(templates).length).toBeGreaterThan(0);
  });
});

describe('E2E: Cross-team certification scope isolation', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('coach (team-swim) cannot read a cert scoped to a different team', async () => {
    // Inject a cert with teamId='team-yoga' directly into the entity store
    await saveEntity('certifications', [
      {
        id: 'cert-cross',
        tenantId: 'tenant-a',
        locationId: 'loc-main',
        teamId: 'team-yoga',
        memberId: 'mbr-001',
        name: 'Yoga Cert',
        steps: [{ name: 'Step 1', status: 'pending', approvedBy: null, approvedAt: null, notes: null }],
        status: 'in-progress',
        createdAt: '01/01/2026',
        traceLog: [],
      },
    ]);

    await signIn('coach', 'coach123');
    // coach is on team-swim; cert-cross is team-yoga — getCertifications must return 0
    const certs = await getCertifications();
    expect(certs.every((c) => c.teamId !== 'team-yoga')).toBe(true);
    expect(certs.find((c) => c.id === 'cert-cross')).toBeUndefined();
  });

  it('coach (team-swim) cannot approve a step on a different-team cert', async () => {
    await saveEntity('certifications', [
      {
        id: 'cert-cross',
        tenantId: 'tenant-a',
        locationId: 'loc-main',
        teamId: 'team-yoga',
        memberId: 'mbr-001',
        name: 'Yoga Cert',
        steps: [{ name: 'Step 1', status: 'pending', approvedBy: null, approvedAt: null, notes: null }],
        status: 'in-progress',
        createdAt: '01/01/2026',
        traceLog: [],
      },
    ]);

    await signIn('coach', 'coach123');
    const r = await approveStep('cert-cross', 0, 'should fail');
    expect(r.ok).toBe(false);
  });

  it('coach (team-swim) cannot reject a step on a different-team cert', async () => {
    await saveEntity('certifications', [
      {
        id: 'cert-cross',
        tenantId: 'tenant-a',
        locationId: 'loc-main',
        teamId: 'team-yoga',
        memberId: 'mbr-001',
        name: 'Yoga Cert',
        steps: [{ name: 'Step 1', status: 'pending', approvedBy: null, approvedAt: null, notes: null }],
        status: 'in-progress',
        createdAt: '01/01/2026',
        traceLog: [],
      },
    ]);

    await signIn('coach', 'coach123');
    const r = await rejectStep('cert-cross', 0, 'should fail');
    expect(r.ok).toBe(false);
  });

  it('getCertById returns null for out-of-scope team cert', async () => {
    await saveEntity('certifications', [
      {
        id: 'cert-cross',
        tenantId: 'tenant-a',
        locationId: 'loc-main',
        teamId: 'team-yoga',
        memberId: 'mbr-001',
        name: 'Yoga Cert',
        steps: [],
        status: 'in-progress',
        createdAt: '01/01/2026',
        traceLog: [],
      },
    ]);

    await signIn('coach', 'coach123');
    expect(await getCertById('cert-cross')).toBeNull();
  });

  it('admin can see all certs regardless of teamId', async () => {
    await saveEntity('certifications', [
      {
        id: 'cert-yoga',
        tenantId: 'tenant-a',
        locationId: 'loc-main',
        teamId: 'team-yoga',
        memberId: 'mbr-001',
        name: 'Yoga Cert',
        steps: [],
        status: 'in-progress',
        createdAt: '01/01/2026',
        traceLog: [],
      },
      {
        id: 'cert-swim',
        tenantId: 'tenant-a',
        locationId: 'loc-main',
        teamId: 'team-swim',
        memberId: 'mbr-002',
        name: 'Swim Cert',
        steps: [],
        status: 'in-progress',
        createdAt: '01/01/2026',
        traceLog: [],
      },
    ]);

    await signIn('admin', 'admin123');
    const certs = await getCertifications();
    expect(certs.length).toBe(2);
  });

  it('front desk (no teamId) can see loc-main certs with any teamId', async () => {
    await saveEntity('certifications', [
      {
        id: 'cert-yoga',
        tenantId: 'tenant-a',
        locationId: 'loc-main',
        teamId: 'team-yoga',
        memberId: 'mbr-001',
        name: 'Yoga Cert',
        steps: [],
        status: 'in-progress',
        createdAt: '01/01/2026',
        traceLog: [],
      },
    ]);

    await signIn('frontdesk', 'desk123');
    const certs = await getCertifications();
    // Front Desk scoped to loc-main: can see certs with locationId=loc-main regardless of teamId
    expect(certs.find((c) => c.id === 'cert-yoga')).toBeTruthy();
  });
});

describe('E2E: Unauthorized business config import', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('Coach cannot import business config', async () => {
    await signIn('coach', 'coach123');
    const r = await importBusinessConfig(JSON.stringify({ version: 2 }));
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
  });

  it('Auditor cannot import business config', async () => {
    await signIn('auditor', 'audit123');
    const r = await importBusinessConfig(JSON.stringify({ version: 2 }));
    expect(r.ok).toBe(false);
  });

  it('Front Desk cannot import business config', async () => {
    await signIn('frontdesk', 'desk123');
    const r = await importBusinessConfig(JSON.stringify({ version: 2 }));
    expect(r.ok).toBe(false);
  });

  it('unauthenticated cannot import business config', async () => {
    const r = await importBusinessConfig(JSON.stringify({ version: 2 }));
    expect(r.ok).toBe(false);
    expect(r.error).toContain('signed in');
  });
});

describe('E2E: Upload session tenant isolation', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('tenant-a upload sessions are not visible to tenant-b user', async () => {
    // tenant-a admin starts and completes an upload — sessions cleaned up
    await signIn('admin', 'admin123');
    const data = new Uint8Array(100);
    await uploadDocument(new File([data], 'a.txt', { type: 'text/plain' }));
    // No in-progress sessions after completion
    expect(await getUploadSessions()).toEqual([]);
    await signOut();

    // tenant-b admin has no sessions visible from tenant-a's namespace
    await signIn('admin_b', 'admin123');
    expect(await getUploadSessions()).toEqual([]);
  });
});
