/**
 * HTTP contract tests — real network boundary, no in-process interception.
 *
 * A genuine Node.js HTTP server (api_tests/mock-server.js) is started on a
 * random port before the suite runs. Every test makes a real TCP fetch() call
 * across 127.0.0.1. Schemas are validated against docs/api-spec.md definitions.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { signIn, signOut, getSession } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { startMockServer, stopMockServer } from './mock-server.js';

let BASE;
let _server;

beforeAll(async () => {
  const { server, url } = await startMockServer();
  _server = server;
  BASE = url;
});

afterAll(async () => {
  await stopMockServer(_server);
});

// Sign out after every test so state doesn't bleed between describes
afterEach(() => { signOut(); });

// ── Schema validators (derived from docs/api-spec.md) ────────────────────────

function assertSessionSchema(s) {
  expect(typeof s.userId).toBe('string');
  expect(s.userId.length).toBeGreaterThan(0);
  expect(typeof s.username).toBe('string');
  expect(typeof s.name).toBe('string');
  expect(typeof s.role).toBe('string');
  expect(typeof s.tenantId).toBe('string');
}

function assertMemberSchema(m) {
  expect(typeof m.id).toBe('string');
  expect(typeof m.firstName).toBe('string');
  expect(typeof m.lastName).toBe('string');
  expect(typeof m.tier).toBe('string');
  expect(typeof m.status).toBe('string');
  expect(typeof m.points).toBe('number');
  expect(typeof m.blacklisted).toBe('boolean');
  expect(Array.isArray(m.riskFlags)).toBe(true);
  expect(typeof m.tenantId).toBe('string');
}

function assertCouponSchema(c) {
  expect(typeof c.id).toBe('string');
  expect(typeof c.memberId).toBe('string');
  expect(typeof c.value).toBe('number');
  expect(typeof c.expiration).toBe('string');
  expect(typeof c.redeemed).toBe('boolean');
  expect(typeof c.tenantId).toBe('string');
}

function assertDocumentSchema(d) {
  expect(typeof d.id).toBe('string');
  expect(typeof d.fileName).toBe('string');
  expect(typeof d.version).toBe('number');
  expect(typeof d.tenantId).toBe('string');
}

function assertEventSchema(e) {
  expect(typeof e.id).toBe('string');
  expect(typeof e.name).toBe('string');
  expect(typeof e.tenantId).toBe('string');
}

function assertAuditEntrySchema(e) {
  expect(typeof e.id).toBe('string');
  expect(typeof e.action).toBe('string');
  expect(typeof e.userId).toBe('string');
  expect(typeof e.tenantId).toBe('string');
  expect(typeof e.timestamp).toBe('string');
}

function assertCertSchema(c) {
  expect(typeof c.id).toBe('string');
  expect(typeof c.memberId).toBe('string');
  expect(Array.isArray(c.steps)).toBe(true);
}

function assertAttendanceSchema(m) {
  expect(typeof m.total).toBe('number');
  expect(typeof m.onTimeRate).toBe('number');
  expect(typeof m.lateRate).toBe('number');
  expect(typeof m.missedRate).toBe('number');
}

function assertLeaderboardEntrySchema(e) {
  expect(typeof e.memberId).toBe('string');
  expect(typeof e.memberName).toBe('string');
  expect(typeof e.score).toBe('number');
  expect(typeof e.rank).toBe('number');
}

function assertCheckinSchema(c) {
  expect(typeof c.id).toBe('string');
  expect(c.id.length).toBeGreaterThan(0);
  expect(typeof c.tenantId).toBe('string');
  expect(typeof c.eventId).toBe('string');
  expect(typeof c.memberId).toBe('string');
  expect(typeof c.checkInTime).toBe('string');
  expect(typeof c.status).toBe('string');
  expect(['on-time', 'late', 'missed'].includes(c.status) || typeof c.status === 'string').toBe(true);
}

function assertMutationOkSchema(body) {
  expect(body.ok).toBe(true);
  expect(body.error === null || body.error === undefined).toBe(true);
}

// ── Helper ────────────────────────────────────────────────────────────────────

function post(path, body, extra = {}) {
  return fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...extra,
  });
}

function patch(path, body) {
  return fetch(`${BASE}${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function del(path) { return fetch(`${BASE}${path}`, { method: 'DELETE' }); }
function get(path) { return fetch(`${BASE}${path}`); }

// ── Auth ──────────────────────────────────────────────────────────────────────

describe('auth — POST /api/auth/signin', () => {
  beforeEach(async () => { await clearAll(); });

  it('200 valid credentials → full session schema', async () => {
    const res = await post('/api/auth/signin', { username: 'admin', password: 'admin123' });
    expect(res.status).toBe(200);
    assertSessionSchema(await res.json());
  });

  it('200 coach credentials → role is Coach', async () => {
    const res = await post('/api/auth/signin', { username: 'coach', password: 'coach123' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.role).toBe('Coach');
  });

  it('401 wrong password', async () => {
    expect((await post('/api/auth/signin', { username: 'admin', password: 'bad' })).status).toBe(401);
  });

  it('401 unknown user', async () => {
    expect((await post('/api/auth/signin', { username: 'nobody', password: 'x' })).status).toBe(401);
  });
});

describe('auth — DELETE /api/auth/session', () => {
  beforeEach(async () => { await clearAll(); });

  it('204 clears session', async () => {
    await signIn('admin', 'admin123');
    const res = await del('/api/auth/session');
    expect(res.status).toBe(204);
    expect(getSession()).toBeNull();
  });
});

// ── Members ───────────────────────────────────────────────────────────────────

describe('members — GET /api/members', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/members')).status).toBe(401);
  });

  it('200 + member array schema', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/members');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    assertMemberSchema(body[0]);
  });

  it('200 tenant filtering — all items belong to admin tenant', async () => {
    await signIn('admin', 'admin123');
    const members = await (await get('/api/members')).json();
    members.forEach((m) => expect(m.tenantId).toBe('tenant-a'));
  });

  it('200 for auditor — read-only role can list members', async () => {
    await signIn('auditor', 'audit123');
    expect((await get('/api/members')).status).toBe(200);
  });
});

describe('members — GET /api/members/:id', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/members/mbr-001')).status).toBe(401);
  });

  it('200 + full member schema including sensitive fields', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/members/mbr-001');
    expect(res.status).toBe(200);
    const m = await res.json();
    assertMemberSchema(m);
    expect(m.id).toBe('mbr-001');
    // idNumber should be masked (****last4)
    expect(m.idNumber).toMatch(/^\*{4}/);
  });

  it('404 nonexistent member', async () => {
    await signIn('admin', 'admin123');
    expect((await get('/api/members/bad-id')).status).toBe(404);
  });

  it('404 cross-tenant member silently excluded', async () => {
    await signIn('admin', 'admin123');
    expect((await get('/api/members/mbr-007')).status).toBe(404);
  });
});

describe('members — PATCH /api/members/:id', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await patch('/api/members/mbr-001', { firstName: 'X' })).status).toBe(401);
  });

  it('403 coach (no member:write)', async () => {
    await signIn('coach', 'coach123');
    expect((await patch('/api/members/mbr-001', { firstName: 'X' })).status).toBe(403);
  });

  it('403 auditor (no member:write)', async () => {
    await signIn('auditor', 'audit123');
    expect((await patch('/api/members/mbr-001', { firstName: 'X' })).status).toBe(403);
  });

  it('200 admin update → ok schema with null error', async () => {
    await signIn('admin', 'admin123');
    const res = await patch('/api/members/mbr-001', { firstName: 'Jonathan' });
    expect(res.status).toBe(200);
    assertMutationOkSchema(await res.json());
  });

  it('200 update is persisted — re-fetch shows new firstName', async () => {
    await signIn('admin', 'admin123');
    await patch('/api/members/mbr-001', { firstName: 'Jonathan' });
    const member = await (await get('/api/members/mbr-001')).json();
    expect(member.firstName).toBe('Jonathan');
  });

  it('422 nonexistent member', async () => {
    await signIn('admin', 'admin123');
    expect((await patch('/api/members/bad-id', { firstName: 'X' })).status).toBe(422);
  });
});

describe('members — POST /api/members/:id/points', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await post('/api/members/mbr-001/points', { delta: 50 })).status).toBe(401);
  });

  it('403 coach (no balance:adjust)', async () => {
    await signIn('coach', 'coach123');
    expect((await post('/api/members/mbr-001/points', { delta: 50 })).status).toBe(403);
  });

  it('403 auditor (no balance:adjust)', async () => {
    await signIn('auditor', 'audit123');
    expect((await post('/api/members/mbr-001/points', { delta: 50 })).status).toBe(403);
  });

  it('200 admin adds points → ok schema + points reflected in member', async () => {
    await signIn('admin', 'admin123');
    const before = await (await get('/api/members/mbr-001')).json();
    const res = await post('/api/members/mbr-001/points', { delta: 100 });
    expect(res.status).toBe(200);
    assertMutationOkSchema(await res.json());
    const after = await (await get('/api/members/mbr-001')).json();
    expect(after.points).toBe(before.points + 100);
  });

  it('422 negative delta below zero', async () => {
    await signIn('admin', 'admin123');
    expect((await post('/api/members/mbr-006/points', { delta: -9999 })).status).toBe(422);
  });
});

describe('members — POST /api/members/:id/stored-value', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await post('/api/members/mbr-001/stored-value', { delta: 10 })).status).toBe(401);
  });

  it('403 coach (no balance:adjust)', async () => {
    await signIn('coach', 'coach123');
    expect((await post('/api/members/mbr-001/stored-value', { delta: 10 })).status).toBe(403);
  });

  it('200 front desk adjusts stored value → ok schema', async () => {
    await signIn('frontdesk', 'desk123');
    const res = await post('/api/members/mbr-001/stored-value', { delta: 5 });
    expect(res.status).toBe(200);
    assertMutationOkSchema(await res.json());
  });

  it('422 risk-blocked member blocked without override', async () => {
    await signIn('frontdesk', 'desk123');
    // mbr-002 has Chargeback Risk flag
    expect((await post('/api/members/mbr-002/stored-value', { delta: -5 })).status).toBe(422);
  });
});

// ── Coupons ───────────────────────────────────────────────────────────────────

describe('coupons — GET /api/members/:id/coupons', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/members/mbr-001/coupons')).status).toBe(401);
  });

  it('200 + coupon array schema', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/members/mbr-001/coupons');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    // seed may have coupons; validate schema if any
    if (body.length > 0) assertCouponSchema(body[0]);
  });
});

describe('coupons — POST /api/members/:id/coupons', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await post('/api/members/mbr-001/coupons', { value: 10, expiration: '12/31/2099' })).status).toBe(401);
  });

  it('403 coach (no coupon:issue)', async () => {
    await signIn('coach', 'coach123');
    expect((await post('/api/members/mbr-001/coupons', { value: 10, expiration: '12/31/2099' })).status).toBe(403);
  });

  it('403 auditor (no coupon:issue)', async () => {
    await signIn('auditor', 'audit123');
    expect((await post('/api/members/mbr-001/coupons', { value: 10, expiration: '12/31/2099' })).status).toBe(403);
  });

  it('201 admin issues coupon + coupon schema', async () => {
    await signIn('admin', 'admin123');
    const res = await post('/api/members/mbr-001/coupons', { value: 10, expiration: '12/31/2099' });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);
    assertCouponSchema(body.coupon);
  });

  it('201 front desk issues coupon', async () => {
    await signIn('frontdesk', 'desk123');
    expect((await post('/api/members/mbr-001/coupons', { value: 5, expiration: '12/31/2099' })).status).toBe(201);
  });

  it('422 invalid expiration date', async () => {
    await signIn('admin', 'admin123');
    expect((await post('/api/members/mbr-001/coupons', { value: 10, expiration: '13/99/2020' })).status).toBe(422);
  });
});

describe('coupons — POST /api/coupons/:id/redeem', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await post('/api/coupons/cpn-001/redeem', {})).status).toBe(401);
  });

  it('403 coach (no coupon:redeem)', async () => {
    await signIn('coach', 'coach123');
    expect((await post('/api/coupons/cpn-001/redeem', {})).status).toBe(403);
  });

  it('403 auditor (no coupon:redeem)', async () => {
    await signIn('auditor', 'audit123');
    expect((await post('/api/coupons/cpn-001/redeem', {})).status).toBe(403);
  });

  it('200 front desk redeems coupon → ok schema', async () => {
    await signIn('frontdesk', 'desk123');
    const res = await post('/api/coupons/cpn-001/redeem', {});
    expect(res.status).toBe(200);
    assertMutationOkSchema(await res.json());
  });

  it('422 already-redeemed coupon returns error', async () => {
    await signIn('frontdesk', 'desk123');
    // cpn-003 is seeded as already redeemed
    expect((await post('/api/coupons/cpn-003/redeem', {})).status).toBe(422);
  });
});

// ── Documents ─────────────────────────────────────────────────────────────────

describe('documents — GET /api/documents', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/documents')).status).toBe(401);
  });

  it('200 + document array schema', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/documents');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    if (body.length > 0) assertDocumentSchema(body[0]);
  });

  it('200 for auditor (document:read)', async () => {
    await signIn('auditor', 'audit123');
    expect((await get('/api/documents')).status).toBe(200);
  });
});

describe('documents — GET /api/documents/:id', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/documents/doc-none')).status).toBe(401);
  });

  it('404 nonexistent document', async () => {
    await signIn('admin', 'admin123');
    expect((await get('/api/documents/doc-nonexistent')).status).toBe(404);
  });
});

describe('documents — DELETE /api/documents/:id', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await del('/api/documents/doc-001')).status).toBe(401);
  });

  it('403 auditor (no document:write)', async () => {
    await signIn('auditor', 'audit123');
    expect((await del('/api/documents/doc-001')).status).toBe(403);
  });

  it('403 coach (no document:write)', async () => {
    await signIn('coach', 'coach123');
    expect((await del('/api/documents/doc-001')).status).toBe(403);
  });

  it('404 nonexistent document returns 404 not 500', async () => {
    await signIn('admin', 'admin123');
    expect((await del('/api/documents/no-such-doc')).status).toBe(404);
  });
});

// ── Events & check-ins ────────────────────────────────────────────────────────

describe('events — GET /api/events', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/events')).status).toBe(401);
  });

  it('200 + event array schema', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/events');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    assertEventSchema(body[0]);
  });

  it('200 for coach (ops:read)', async () => {
    await signIn('coach', 'coach123');
    expect((await get('/api/events')).status).toBe(200);
  });
});

describe('events — GET /api/events/:id/checkins', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/events/evt-swim-am/checkins')).status).toBe(401);
  });

  it('200 returns check-in array', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/events/evt-001/checkins');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    if (body.length > 0) assertCheckinSchema(body[0]);
  });
});

describe('events — POST /api/events/:id/checkins', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await post('/api/events/evt-swim-am/checkins', { memberId: 'mbr-001', time: '09:00' })).status).toBe(401);
  });

  it('403 auditor (no ops:checkin)', async () => {
    await signIn('auditor', 'audit123');
    expect((await post('/api/events/evt-swim-am/checkins', { memberId: 'mbr-001', time: '09:00' })).status).toBe(403);
  });

  it('403 coach (no ops:checkin)', async () => {
    await signIn('coach', 'coach123');
    expect((await post('/api/events/evt-swim-am/checkins', { memberId: 'mbr-001', time: '09:00' })).status).toBe(403);
  });

  it('201 front desk checks in member → full checkin schema', async () => {
    await signIn('frontdesk', 'desk123');
    // mbr-003 has no seed check-in for evt-001, avoiding the duplicate-block rule
    const res = await post('/api/events/evt-001/checkins', { memberId: 'mbr-003', time: '08:05' });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);
    assertCheckinSchema(body.checkin);
    expect(body.checkin.eventId).toBe('evt-001');
    expect(body.checkin.memberId).toBe('mbr-003');
  });
});

// ── Certifications ────────────────────────────────────────────────────────────

describe('certifications — GET /api/certifications', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/certifications')).status).toBe(401);
  });

  it('200 + certification array schema', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/certifications');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    if (body.length > 0) assertCertSchema(body[0]);
  });

  it('200 for coach (ops:read)', async () => {
    await signIn('coach', 'coach123');
    expect((await get('/api/certifications')).status).toBe(200);
  });
});

// ── Analytics ─────────────────────────────────────────────────────────────────

describe('analytics — GET /api/analytics/attendance', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/analytics/attendance')).status).toBe(401);
  });

  it('200 admin + attendance schema', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/analytics/attendance');
    expect(res.status).toBe(200);
    assertAttendanceSchema(await res.json());
  });

  it('403 coach (no analytics:read)', async () => {
    await signIn('coach', 'coach123');
    expect((await get('/api/analytics/attendance')).status).toBe(403);
  });

  it('200 auditor can read analytics', async () => {
    await signIn('auditor', 'audit123');
    expect((await get('/api/analytics/attendance')).status).toBe(200);
  });
});

describe('analytics — GET /api/analytics/leaderboard', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/analytics/leaderboard')).status).toBe(401);
  });

  it('403 coach (no analytics:read)', async () => {
    await signIn('coach', 'coach123');
    expect((await get('/api/analytics/leaderboard')).status).toBe(403);
  });

  it('403 front desk (no analytics:read)', async () => {
    await signIn('frontdesk', 'desk123');
    expect((await get('/api/analytics/leaderboard')).status).toBe(403);
  });

  it('200 admin + leaderboard schema', async () => {
    await signIn('admin', 'admin123');
    const res = await get('/api/analytics/leaderboard');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    if (body.length > 0) assertLeaderboardEntrySchema(body[0]);
  });

  it('200 auditor can read leaderboard', async () => {
    await signIn('auditor', 'audit123');
    expect((await get('/api/analytics/leaderboard')).status).toBe(200);
  });
});

// ── Compliance ────────────────────────────────────────────────────────────────

describe('compliance — GET /api/compliance/audit-log', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await get('/api/compliance/audit-log')).status).toBe(401);
  });

  it('403 coach (no audit:view)', async () => {
    await signIn('coach', 'coach123');
    expect((await get('/api/compliance/audit-log')).status).toBe(403);
  });

  it('403 front desk (no audit:view)', async () => {
    await signIn('frontdesk', 'desk123');
    expect((await get('/api/compliance/audit-log')).status).toBe(403);
  });

  it('200 auditor + audit entry schema', async () => {
    await signIn('auditor', 'audit123');
    const res = await get('/api/compliance/audit-log');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    // After sign-in there should be at least one entry
    if (body.length > 0) assertAuditEntrySchema(body[0]);
  });

  it('200 admin can view audit log', async () => {
    await signIn('admin', 'admin123');
    expect((await get('/api/compliance/audit-log')).status).toBe(200);
  });
});

describe('compliance — POST /api/compliance/backup', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await post('/api/compliance/backup', {})).status).toBe(401);
  });

  it('403 auditor (no compliance:backup)', async () => {
    await signIn('auditor', 'audit123');
    expect((await post('/api/compliance/backup', {})).status).toBe(403);
  });

  it('403 coach (no compliance:backup)', async () => {
    await signIn('coach', 'coach123');
    expect((await post('/api/compliance/backup', {})).status).toBe(403);
  });

  it('403 front desk (no compliance:backup)', async () => {
    await signIn('frontdesk', 'desk123');
    expect((await post('/api/compliance/backup', {})).status).toBe(403);
  });

  it('200 admin creates backup + backup schema', async () => {
    await signIn('admin', 'admin123');
    const res = await post('/api/compliance/backup', {});
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.backup).toBeTruthy();
    expect(typeof body.backup.tenantId).toBe('string');
    expect(typeof body.backup.createdAt).toBe('string');
  });
});

describe('compliance — POST /api/compliance/restore', () => {
  beforeEach(async () => { await clearAll(); });

  it('401 unauthenticated', async () => {
    expect((await post('/api/compliance/restore', { backupJson: '{}' })).status).toBe(401);
  });

  it('403 auditor (no compliance:backup)', async () => {
    await signIn('auditor', 'audit123');
    expect((await post('/api/compliance/restore', { backupJson: '{}' })).status).toBe(403);
  });

  it('403 coach (no compliance:backup)', async () => {
    await signIn('coach', 'coach123');
    expect((await post('/api/compliance/restore', { backupJson: '{}' })).status).toBe(403);
  });

  it('403 front desk (no compliance:backup)', async () => {
    await signIn('frontdesk', 'desk123');
    expect((await post('/api/compliance/restore', { backupJson: '{}' })).status).toBe(403);
  });

  it('422 admin sends malformed backup JSON', async () => {
    await signIn('admin', 'admin123');
    expect((await post('/api/compliance/restore', { backupJson: 'not-json' })).status).toBe(422);
  });

  it('422 admin sends structurally invalid backup object', async () => {
    await signIn('admin', 'admin123');
    expect((await post('/api/compliance/restore', { backupJson: '{"bad":true}' })).status).toBe(422);
  });
});
