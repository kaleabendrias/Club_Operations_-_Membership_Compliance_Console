/**
 * Application service: Offline analytics, data quality, export.
 * Computes metrics locally — no external API calls.
 * Data loaded from IndexedDB entity_store.
 */

import {
  computeAttendanceMetrics, attendanceByClass, attendanceByMember,
  computeDataQuality, checkThresholdBreaches, shouldDegrade, buildCsvString,
} from '../domain-rules/analytics.js';
import { computeLeaderboard, DEFAULT_LEADERBOARD_RULES } from '../domain-rules/leaderboard.js';
import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as storage from '../persistence-adapters/local-storage-adapter.js';
import { downloadString } from '../persistence-adapters/export-adapter.js';
import { buildExcelXml } from '../persistence-adapters/export-adapter.js';
import { loadSeedMembers, loadSeedEvents, loadSeedCheckins, loadSeedConfig } from '../persistence-adapters/seed-loader.js';
import { createAuditEntry } from '../domain-rules/compliance.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import { authorize, getSession } from './auth-service.js';

function degradeAckKey(tenantId) { return `degrade_ack:${tenantId}`; }

async function loadMembers() {
  return (await idb.loadEntity('members')) ?? loadSeedMembers();
}

async function loadEvents() {
  return (await idb.loadEntity('events')) ?? loadSeedEvents();
}

async function loadCheckins() {
  return (await idb.loadEntity('checkins')) ?? loadSeedCheckins();
}

async function loadConfig() {
  return (await idb.loadEntity('app_config')) ?? loadSeedConfig();
}

// ── Attendance metrics ──────────────────────────────────

export async function getAttendanceMetrics(filters = {}) {
  const session = getSession();
  if (!session) return null;
  const auth = authorize('analytics:read', { tenantId: session.tenantId });
  if (!auth.allowed) return null;

  const checkins = (await loadCheckins()).filter((c) => c.tenantId === session.tenantId);
  const events = (await loadEvents()).filter((e) => e.tenantId === session.tenantId);

  return computeAttendanceMetrics(checkins, events, filters);
}

export async function getAttendanceByClass() {
  const session = getSession();
  if (!session) return [];
  const auth = authorize('analytics:read', { tenantId: session.tenantId });
  if (!auth.allowed) return [];
  const checkins = (await loadCheckins()).filter((c) => c.tenantId === session.tenantId);
  const events = (await loadEvents()).filter((e) => e.tenantId === session.tenantId);
  return attendanceByClass(checkins, events);
}

export async function getAttendanceByMember() {
  const session = getSession();
  if (!session) return [];
  const auth = authorize('analytics:read', { tenantId: session.tenantId });
  if (!auth.allowed) return [];
  const checkins = (await loadCheckins()).filter((c) => c.tenantId === session.tenantId);
  const events = (await loadEvents()).filter((e) => e.tenantId === session.tenantId);
  const members = (await loadMembers()).filter((m) => m.tenantId === session.tenantId);
  return attendanceByMember(checkins, events, members);
}

// ── Data quality ────────────────────────────────────────

export async function getDataQuality() {
  const session = getSession();
  if (!session) return null;
  const auth = authorize('analytics:read', { tenantId: session.tenantId });
  if (!auth.allowed) return null;

  const members = (await loadMembers()).filter((m) => m.tenantId === session.tenantId);
  const checkins = (await loadCheckins()).filter((c) => c.tenantId === session.tenantId);
  const config = await loadConfig();
  const qCfg = config?.settings?.quality ?? {};

  return computeDataQuality(members, checkins, qCfg);
}

export async function getAlerts() {
  const quality = await getDataQuality();
  if (!quality) return [];
  const config = await loadConfig();
  return checkThresholdBreaches(quality, config?.settings?.quality ?? {});
}

export async function isDegraded() {
  const session = getSession();
  const alerts = await getAlerts();
  const ack = session ? (storage.load(degradeAckKey(session.tenantId)) ?? false) : false;
  return shouldDegrade(alerts, ack);
}

export function acknowledgeDegradation() {
  const session = getSession();
  if (!session) return;
  storage.save(degradeAckKey(session.tenantId), true);
}

export async function getEffectiveRangeDays() {
  const session = getSession();
  if (!session) return 0;
  const auth = authorize('analytics:read', { tenantId: session.tenantId });
  if (!auth.allowed) return 0;
  const config = await loadConfig();
  const settings = config?.settings?.analytics ?? {};
  if (await isDegraded()) return settings.degradedRangeDays ?? 90;
  return settings.defaultRangeDays ?? 365;
}

// ── Leaderboard ─────────────────────────────────────────

function leaderboardKey(tenantId) { return `leaderboard_settings:${tenantId}`; }

export async function getLeaderboardSettings() {
  const session = getSession();
  if (!session) return { ...DEFAULT_LEADERBOARD_RULES };
  return (await idb.loadEntity(leaderboardKey(session.tenantId))) ?? { ...DEFAULT_LEADERBOARD_RULES };
}

export async function saveLeaderboardSettings(settings) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };
  const auth = authorize('analytics:read', { tenantId: session.tenantId });
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied analytics:read (saveLeaderboardSettings)`,
    ));
    return { ok: false, error: auth.reason };
  }
  await idb.saveEntity(leaderboardKey(session.tenantId), settings);
  return { ok: true, error: null };
}

export async function getLeaderboard() {
  const session = getSession();
  if (!session) return [];
  const auth = authorize('analytics:read', { tenantId: session.tenantId });
  if (!auth.allowed) return [];
  const members = (await loadMembers()).filter((m) => m.tenantId === session.tenantId);
  const checkins = (await loadCheckins()).filter((c) => c.tenantId === session.tenantId);
  const rules = await getLeaderboardSettings();
  return computeLeaderboard(members, checkins, rules);
}

// ── Export ───────────────────────────────────────────────

const ATTENDANCE_COLUMNS = [
  { key: 'memberName', label: 'Member' },
  { key: 'total', label: 'Total' },
  { key: 'onTime', label: 'On Time' },
  { key: 'late', label: 'Late' },
  { key: 'missed', label: 'Missed' },
  { key: 'onTimeRate', label: 'On Time %' },
  { key: 'lateRate', label: 'Late %' },
  { key: 'missedRate', label: 'Missed %' },
];

const CLASS_COLUMNS = [
  { key: 'className', label: 'Class' },
  { key: 'total', label: 'Total' },
  { key: 'onTime', label: 'On Time' },
  { key: 'late', label: 'Late' },
  { key: 'missed', label: 'Missed' },
  { key: 'onTimeRate', label: 'On Time %' },
];

export async function exportAttendanceCsv() {
  const auth = authorize('analytics:export', { tenantId: getSession()?.tenantId });
  if (!auth.allowed) return;
  const rows = await getAttendanceByMember();
  const csv = buildCsvString(rows, ATTENDANCE_COLUMNS);
  downloadString(csv, `attendance_by_member_${Date.now()}.csv`);
}

export async function exportAttendanceExcel() {
  const auth = authorize('analytics:export', { tenantId: getSession()?.tenantId });
  if (!auth.allowed) return;
  const rows = await getAttendanceByMember();
  const xml = buildExcelXml(rows, ATTENDANCE_COLUMNS, 'Attendance by Member');
  downloadString(xml, `attendance_by_member_${Date.now()}.xls`, 'application/vnd.ms-excel');
}

export async function exportClassCsv() {
  const auth = authorize('analytics:export', { tenantId: getSession()?.tenantId });
  if (!auth.allowed) return;
  const rows = await getAttendanceByClass();
  const csv = buildCsvString(rows, CLASS_COLUMNS);
  downloadString(csv, `attendance_by_class_${Date.now()}.csv`);
}

export async function exportClassExcel() {
  const auth = authorize('analytics:export', { tenantId: getSession()?.tenantId });
  if (!auth.allowed) return;
  const rows = await getAttendanceByClass();
  const xml = buildExcelXml(rows, CLASS_COLUMNS, 'Attendance by Class');
  downloadString(xml, `attendance_by_class_${Date.now()}.xls`, 'application/vnd.ms-excel');
}
