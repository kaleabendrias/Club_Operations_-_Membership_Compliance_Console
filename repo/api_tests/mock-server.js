/**
 * Mock backend server — real Node.js HTTP server wrapping application services.
 *
 * Starts on a random available port so multiple test workers never conflict.
 * Because this module is imported inside the vitest process it shares the same
 * globalThis (including jsdom localStorage and fake-indexeddb) as the test
 * suite, giving deterministic state without a separate database process.
 *
 * Can also be launched standalone for manual exploration:
 *   node --experimental-vm-modules api_tests/mock-server.js
 */

import { createServer } from 'node:http';

import { signIn, signOut, getSession, checkPermission } from '../src/layers/application-services/auth-service.js';
import {
  getMembers, getMemberById, updateMemberProfile, adjustPoints, adjustStoredValue,
} from '../src/layers/application-services/member-service.js';
import {
  getCouponsForMember, issueCoupon, redeemCoupon,
} from '../src/layers/application-services/coupon-service.js';
import {
  listDocuments, getDocument, deleteDocument,
} from '../src/layers/application-services/document-service.js';
import {
  getEvents, getCheckins, getCertifications, performCheckIn,
} from '../src/layers/application-services/operations-service.js';
import {
  getAttendanceMetrics, getLeaderboard,
} from '../src/layers/application-services/analytics-service.js';
import {
  getAuditLog, createBackup, restoreBackup,
} from '../src/layers/application-services/compliance-service.js';

// ── Transport helpers (extracted to mock-server-helpers.js for unit testing) ──
import { readBody, send, match } from './mock-server-helpers.js';

// ── Auth guards ───────────────────────────────────────────────────────────────

function g401(res) { send(res, 401); return true; }
function g403(res) { send(res, 403); return true; }

function needsAuth(res) {
  if (!getSession()) { g401(res); return true; }
  return false;
}

function needsPerm(res, perm) {
  if (!checkPermission(perm)) { g403(res); return true; }
  return false;
}

// ── Request handler ───────────────────────────────────────────────────────────

async function handler(req, res) {
  const method = req.method;
  const path = req.url.split('?')[0];
  let p;

  // POST /api/auth/signin
  if ((p = match(method, path, 'POST', '/api/auth/signin'))) {
    const body = await readBody(req);
    const { session, error } = await signIn(body.username, body.password);
    return error || !session ? send(res, 401) : send(res, 200, session);
  }

  // DELETE /api/auth/session
  if ((p = match(method, path, 'DELETE', '/api/auth/session'))) {
    signOut();
    return send(res, 204);
  }

  // GET /api/members
  if ((p = match(method, path, 'GET', '/api/members'))) {
    if (needsAuth(res)) return;
    return send(res, 200, await getMembers());
  }

  // GET /api/members/:id
  if ((p = match(method, path, 'GET', '/api/members/:id'))) {
    if (needsAuth(res)) return;
    const { member, error } = await getMemberById(p.id);
    return (error || !member) ? send(res, 404) : send(res, 200, member);
  }

  // PATCH /api/members/:id
  if ((p = match(method, path, 'PATCH', '/api/members/:id'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'member:write')) return;
    const updates = await readBody(req);
    const result = await updateMemberProfile(p.id, updates);
    return result.ok ? send(res, 200, result) : send(res, 422, { error: result.error });
  }

  // POST /api/members/:id/points
  if ((p = match(method, path, 'POST', '/api/members/:id/points'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'balance:adjust')) return;
    const { delta } = await readBody(req);
    const result = await adjustPoints(p.id, delta);
    return result.ok ? send(res, 200, result) : send(res, 422, { error: result.error });
  }

  // POST /api/members/:id/stored-value
  if ((p = match(method, path, 'POST', '/api/members/:id/stored-value'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'balance:adjust')) return;
    const { delta, adminOverride } = await readBody(req);
    const result = await adjustStoredValue(p.id, delta, adminOverride ?? false);
    return result.ok ? send(res, 200, result) : send(res, 422, { error: result.error });
  }

  // GET /api/members/:id/coupons
  if ((p = match(method, path, 'GET', '/api/members/:id/coupons'))) {
    if (needsAuth(res)) return;
    return send(res, 200, await getCouponsForMember(p.id));
  }

  // POST /api/members/:id/coupons
  if ((p = match(method, path, 'POST', '/api/members/:id/coupons'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'coupon:issue')) return;
    const { value, expiration } = await readBody(req);
    const result = await issueCoupon(p.id, value, expiration);
    return result.ok ? send(res, 201, result) : send(res, 422, { error: result.error });
  }

  // POST /api/coupons/:id/redeem
  if ((p = match(method, path, 'POST', '/api/coupons/:id/redeem'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'coupon:redeem')) return;
    const body = await readBody(req);
    const result = await redeemCoupon(p.id, body.adminOverride ?? false);
    return result.ok ? send(res, 200, result) : send(res, 422, { error: result.error });
  }

  // GET /api/documents
  if ((p = match(method, path, 'GET', '/api/documents'))) {
    if (needsAuth(res)) return;
    return send(res, 200, await listDocuments());
  }

  // GET /api/documents/:id
  if ((p = match(method, path, 'GET', '/api/documents/:id'))) {
    if (needsAuth(res)) return;
    const doc = await getDocument(p.id);
    return doc ? send(res, 200, doc) : send(res, 404);
  }

  // DELETE /api/documents/:id
  if ((p = match(method, path, 'DELETE', '/api/documents/:id'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'document:write')) return;
    const result = await deleteDocument(p.id);
    return result.ok ? send(res, 204) : send(res, 404);
  }

  // GET /api/events
  if ((p = match(method, path, 'GET', '/api/events'))) {
    if (needsAuth(res)) return;
    return send(res, 200, await getEvents());
  }

  // GET /api/events/:id/checkins
  if ((p = match(method, path, 'GET', '/api/events/:id/checkins'))) {
    if (needsAuth(res)) return;
    return send(res, 200, await getCheckins(p.id));
  }

  // POST /api/events/:id/checkins
  if ((p = match(method, path, 'POST', '/api/events/:id/checkins'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'ops:checkin')) return;
    const { memberId, time } = await readBody(req);
    const result = await performCheckIn(p.id, memberId, time);
    return result.ok ? send(res, 201, result) : send(res, 422, { error: result.error });
  }

  // GET /api/certifications
  if ((p = match(method, path, 'GET', '/api/certifications'))) {
    if (needsAuth(res)) return;
    return send(res, 200, await getCertifications());
  }

  // GET /api/analytics/attendance
  if ((p = match(method, path, 'GET', '/api/analytics/attendance'))) {
    if (needsAuth(res)) return;
    const metrics = await getAttendanceMetrics();
    return metrics ? send(res, 200, metrics) : send(res, 403);
  }

  // GET /api/analytics/leaderboard
  if ((p = match(method, path, 'GET', '/api/analytics/leaderboard'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'analytics:read')) return;
    return send(res, 200, await getLeaderboard());
  }

  // GET /api/compliance/audit-log
  if ((p = match(method, path, 'GET', '/api/compliance/audit-log'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'audit:view')) return;
    return send(res, 200, await getAuditLog());
  }

  // POST /api/compliance/backup
  if ((p = match(method, path, 'POST', '/api/compliance/backup'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'compliance:backup')) return;
    const result = await createBackup();
    return result.error ? send(res, 500) : send(res, 200, { ok: true, backup: result.backup });
  }

  // POST /api/compliance/restore
  if ((p = match(method, path, 'POST', '/api/compliance/restore'))) {
    if (needsAuth(res)) return;
    if (needsPerm(res, 'compliance:backup')) return;
    const { backupJson } = await readBody(req);
    const result = await restoreBackup(backupJson);
    return result.ok ? send(res, 200, { ok: true }) : send(res, 422, { error: result.error });
  }

  send(res, 404);
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────

/** Start the mock server on a random port. Returns { server, url, port }. */
export function startMockServer() {
  return new Promise((resolve, reject) => {
    const server = createServer(handler);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port, url: `http://127.0.0.1:${port}` });
    });
  });
}

/** Stop a running server. */
export function stopMockServer(server) {
  return new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
}
