/**
 * Application service: Operations center — events, check-ins, certifications.
 * All mutations go through this service. Data stored in IndexedDB entity_store.
 */

import {
  computeCheckinStatus, canCheckIn, renderNotificationTemplate,
  NOTIFICATION_TEMPLATES, canApproveStep, isCertificationComplete,
  buildTraceEntry, CHECKIN_STATUS,
} from '../domain-rules/operations.js';
import { createAuditEntry } from '../domain-rules/compliance.js';
import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import {
  loadSeedEvents, loadSeedCheckins, loadSeedCertifications,
  loadSeedFieldTemplates, loadSeedConfig,
} from '../persistence-adapters/seed-loader.js';
import { authorize, getSession } from './auth-service.js';

const EVENTS_KEY = 'events';
const CHECKINS_KEY = 'checkins';
const CERTS_KEY = 'certifications';
const TEMPLATES_KEY = 'field_templates';
const CONFIG_KEY = 'app_config';

async function ensureSeeded(key, loader) {
  if ((await idb.loadEntity(key)) === null) {
    await idb.saveEntity(key, loader());
  }
}

async function loadEvents() {
  await ensureSeeded(EVENTS_KEY, loadSeedEvents);
  return (await idb.loadEntity(EVENTS_KEY)) ?? [];
}

async function loadCheckins() {
  await ensureSeeded(CHECKINS_KEY, loadSeedCheckins);
  return (await idb.loadEntity(CHECKINS_KEY)) ?? [];
}

async function loadCerts() {
  await ensureSeeded(CERTS_KEY, loadSeedCertifications);
  return (await idb.loadEntity(CERTS_KEY)) ?? [];
}

export async function loadConfig() {
  await ensureSeeded(CONFIG_KEY, loadSeedConfig);
  return (await idb.loadEntity(CONFIG_KEY));
}

// ── Events ──────────────────────────────────────────────

export async function getEvents() {
  const session = getSession();
  if (!session) return [];
  const events = await loadEvents();
  return events.filter((e) => {
    const auth = authorize('ops:read', e);
    return auth.allowed;
  });
}

export async function getEventById(id) {
  const session = getSession();
  if (!session) return null;
  const events = await loadEvents();
  const event = events.find((e) => e.id === id) ?? null;
  if (!event) return null;
  const auth = authorize('ops:read', event);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry('auth:denied', session.userId, session.tenantId, `Denied ops:read for event ${id}`));
    return null;
  }
  return event;
}

// ── Field Templates ─────────────────────────────────────

export async function getFieldTemplates() {
  const session = getSession();
  if (!session) return {};
  const auth = authorize('ops:read', { tenantId: session.tenantId });
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry('auth:denied', session.userId, session.tenantId, 'Denied ops:read (getFieldTemplates)'));
    return {};
  }
  await ensureSeeded(TEMPLATES_KEY, loadSeedFieldTemplates);
  return (await idb.loadEntity(TEMPLATES_KEY)) ?? {};
}

export async function getFieldTemplate(name) {
  const all = await getFieldTemplates();
  return all[name] ?? null;
}

// ── Check-ins ───────────────────────────────────────────

export async function getCheckins(eventId) {
  const session = getSession();
  if (!session) return [];
  const events = await loadEvents();
  const event = events.find((e) => e.id === eventId);
  if (!event) return [];
  const auth = authorize('ops:read', event);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry('auth:denied', session.userId, session.tenantId, `Denied ops:read (getCheckins) for event ${eventId}`));
    return [];
  }
  const checkins = await loadCheckins();
  return checkins.filter((c) => c.eventId === eventId);
}

export async function getAllCheckins() {
  const session = getSession();
  if (!session) return [];
  const checkins = await loadCheckins();
  return checkins.filter((c) => c.tenantId === session.tenantId);
}

export async function performCheckIn(eventId, memberId, checkInTime) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const events = await loadEvents();
  const event = events.find((e) => e.id === eventId);
  if (!event) return { ok: false, error: 'Event not found' };

  const auth = authorize('ops:checkin', event);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied ops:checkin for event ${eventId}`,
    ));
    return { ok: false, error: auth.reason };
  }

  // Object-level authorization: validate the target member's tenant and scope
  const allMembers = (await idb.loadEntity('members')) ?? [];
  const targetMember = allMembers.find((m) => m.id === memberId);
  if (!targetMember || targetMember.tenantId !== session.tenantId) {
    return { ok: false, error: 'Member not found' };
  }
  const memberScopeAuth = authorize('ops:read', targetMember);
  if (!memberScopeAuth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied ops:checkin: member ${memberId} outside scope`,
    ));
    return { ok: false, error: 'Member not found' };
  }

  const config = await loadConfig();
  const checkinCfg = config?.settings?.checkin ?? {};
  const all = await loadCheckins();

  const canDo = canCheckIn(
    all, memberId, eventId,
    checkinCfg.maxCheckInsPerClass ?? 1,
  );
  if (!canDo.ok) return { ok: false, error: canDo.error };

  const status = computeCheckinStatus(
    event.startTime, checkInTime,
    checkinCfg.lateThresholdMinutes ?? 10,
    checkinCfg.missedThresholdMinutes ?? 15,
  );

  const entry = {
    id: `chk-${Date.now().toString(36)}`,
    tenantId: event.tenantId,
    eventId,
    memberId,
    checkInTime,
    status,
  };

  all.push(entry);
  await idb.saveEntity(CHECKINS_KEY, all);

  await auditLog.appendEntry(createAuditEntry(
    'ops:checkin', session.userId, session.tenantId,
    `Check-in ${memberId} to ${event.name}: ${status}`,
  ));

  return { ok: true, checkin: entry, error: null };
}

export async function markMissed(eventId, memberId) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const events = await loadEvents();
  const event = events.find((e) => e.id === eventId);
  if (!event) return { ok: false, error: 'Event not found' };

  const auth = authorize('ops:checkin', event);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied ops:checkin (markMissed) for event ${eventId}`,
    ));
    return { ok: false, error: auth.reason };
  }

  // Object-level authorization: validate the target member's tenant and scope
  const allMembers = (await idb.loadEntity('members')) ?? [];
  const targetMember = allMembers.find((m) => m.id === memberId);
  if (!targetMember || targetMember.tenantId !== session.tenantId) {
    return { ok: false, error: 'Member not found' };
  }
  const memberScopeAuth = authorize('ops:read', targetMember);
  if (!memberScopeAuth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied ops:checkin (markMissed): member ${memberId} outside scope`,
    ));
    return { ok: false, error: 'Member not found' };
  }

  const all = await loadCheckins();
  const existing = all.find((c) => c.eventId === eventId && c.memberId === memberId);
  if (existing) return { ok: false, error: 'Check-in record already exists' };

  const entry = {
    id: `chk-${Date.now().toString(36)}`,
    tenantId: event.tenantId,
    eventId,
    memberId,
    checkInTime: null,
    status: CHECKIN_STATUS.MISSED,
  };

  all.push(entry);
  await idb.saveEntity(CHECKINS_KEY, all);

  await auditLog.appendEntry(createAuditEntry(
    'ops:mark-missed', session.userId, session.tenantId,
    `Marked ${memberId} missed for event ${event.name}`,
  ));

  return { ok: true, checkin: entry, error: null };
}

// ── Notification rendering ──────────────────────────────

export function renderNotification(templateKey, data) {
  const tmpl = NOTIFICATION_TEMPLATES[templateKey];
  if (!tmpl) return null;
  return renderNotificationTemplate(tmpl, data);
}

// ── Certifications ──────────────────────────────────────

export async function getCertifications(memberId) {
  const session = getSession();
  if (!session) return [];
  const certs = await loadCerts();
  return certs.filter((c) => {
    if (memberId && c.memberId !== memberId) return false;
    const auth = authorize('ops:read', c);
    return auth.allowed;
  });
}

export async function getCertById(certId) {
  const session = getSession();
  if (!session) return null;
  const certs = await loadCerts();
  const cert = certs.find((c) => c.id === certId) ?? null;
  if (!cert) return null;
  const auth = authorize('ops:read', cert);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry('auth:denied', session.userId, session.tenantId, `Denied ops:read for cert ${certId}`));
    return null;
  }
  return cert;
}

export async function approveStep(certId, stepIndex, notes) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const all = await loadCerts();
  const idx = all.findIndex((c) => c.id === certId);
  if (idx === -1) return { ok: false, error: 'Certification not found' };

  const cert = all[idx];
  const auth = authorize('ops:cert-approve', cert);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied ops:cert-approve for cert ${certId}`,
    ));
    return { ok: false, error: auth.reason };
  }

  if (cert.tenantId !== session.tenantId) return { ok: false, error: 'Certification not found' };

  const step = cert.steps[stepIndex];
  if (!step) return { ok: false, error: 'Step not found' };

  const check = canApproveStep(step);
  if (!check.ok) return { ok: false, error: check.error };

  step.status = 'approved';
  step.approvedBy = session.userId;
  step.approvedAt = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
  step.notes = notes || null;

  cert.traceLog.push(buildTraceEntry(
    'step-approved', session.userId, `${step.name} approved`,
  ));

  if (isCertificationComplete(cert.steps)) {
    cert.status = 'completed';
    cert.traceLog.push(buildTraceEntry(
      'completed', session.userId, 'All steps approved',
    ));
  }

  await idb.saveEntity(CERTS_KEY, all);

  await auditLog.appendEntry(createAuditEntry(
    'ops:cert-approve', session.userId, session.tenantId,
    `Approved step "${step.name}" for cert ${certId}`,
  ));

  return { ok: true, error: null };
}

export async function rejectStep(certId, stepIndex, notes) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const all = await loadCerts();
  const idx = all.findIndex((c) => c.id === certId);
  if (idx === -1) return { ok: false, error: 'Certification not found' };

  const cert = all[idx];
  const auth = authorize('ops:cert-approve', cert);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied ops:cert-approve (reject) for cert ${certId}`,
    ));
    return { ok: false, error: auth.reason };
  }

  if (cert.tenantId !== session.tenantId) return { ok: false, error: 'Certification not found' };

  const step = cert.steps[stepIndex];
  if (!step) return { ok: false, error: 'Step not found' };

  step.status = 'rejected';
  step.approvedBy = session.userId;
  step.approvedAt = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
  step.notes = notes || 'Rejected';

  cert.traceLog.push(buildTraceEntry(
    'step-rejected', session.userId, `${step.name} rejected: ${notes || ''}`,
  ));

  await idb.saveEntity(CERTS_KEY, all);

  await auditLog.appendEntry(createAuditEntry(
    'ops:cert-reject', session.userId, session.tenantId,
    `Rejected step "${step.name}" for cert ${certId}`,
  ));

  return { ok: true, error: null };
}

export async function resetOperationsData() {
  await idb.saveEntity(EVENTS_KEY, loadSeedEvents());
  await idb.saveEntity(CHECKINS_KEY, loadSeedCheckins());
  await idb.saveEntity(CERTS_KEY, loadSeedCertifications());
  await idb.saveEntity(TEMPLATES_KEY, loadSeedFieldTemplates());
}
