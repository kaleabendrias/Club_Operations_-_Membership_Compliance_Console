/**
 * End-to-end security integration tests.
 * Covers: login, scoped access, blocked action, admin override, secure sign-out.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut, getSession } from '../src/layers/application-services/auth-service.js';
import { getMembers, getMemberById, updateMemberProfile, adjustStoredValue, checkMemberRisk } from '../src/layers/application-services/member-service.js';
import { issueCoupon, redeemCoupon } from '../src/layers/application-services/coupon-service.js';
import { performCheckIn, markMissed, approveStep, rejectStep, getCertifications } from '../src/layers/application-services/operations-service.js';
import { clearAllStorage, listStorageKeys } from '../src/layers/application-services/settings-service.js';
import { getAuditLog } from '../src/layers/application-services/compliance-service.js';
import { uploadDocument, listDocuments, deleteDocument, downloadDocument, getUploadSessions } from '../src/layers/application-services/document-service.js';
import { setTenantActive } from '../src/layers/application-services/tenant-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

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
    signOut();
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
    const auditLog = getAuditLog();
    expect(auditLog.length).toBeGreaterThan(0);
    const actions = auditLog.map((e) => e.action);
    expect(actions).toContain('auth:sign-in');

    // 14. Admin sign-out clears everything
    signOut();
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
    signOut();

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
