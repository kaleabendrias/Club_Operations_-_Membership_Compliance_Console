/**
 * Application service: Document / attachment management.
 * Orchestrates IndexedDB persistence, domain rules, and auth.
 * All operations enforce tenant + role + scope checks.
 */

import {
  validateFileSize, computeChunks, nextVersion, createDocumentMeta,
  isPreviewable, buildWatermarkText, createShareLink, isShareLinkValid,
  docMatchesQuery, DEFAULT_CHUNK_SIZE, MAX_FILE_SIZE,
} from '../domain-rules/document.js';
import { createAuditEntry } from '../domain-rules/compliance.js';
import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import { authorize, getSession } from './auth-service.js';

function generateDocId() {
  return `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Verify session + permission + scope for a document metadata record. */
function authorizeDoc(action, meta) {
  return authorize(action, {
    tenantId: meta.tenantId,
    locationId: meta.locationId ?? undefined,
    teamId: meta.teamId ?? undefined,
  });
}

// ── Upload session persistence (resumable uploads) ──────
// Keyed per-tenant so tenants cannot observe each other's in-progress uploads.

function uploadSessionsKey(tenantId) {
  return `upload_sessions:${tenantId}`;
}

async function loadUploadSessions(tenantId) {
  return (await idb.loadEntity(uploadSessionsKey(tenantId))) ?? {};
}

async function saveUploadSessions(tenantId, sessions) {
  await idb.saveEntity(uploadSessionsKey(tenantId), sessions);
}

/**
 * Upload a file with chunked storage. Automatically versions on re-upload.
 * Supports resumable uploads — if a previous upload for the same file was
 * interrupted, it resumes from the last confirmed chunk.
 *
 * @param {File} file - browser File object
 * @param {object} opts - { memberId?, tags?, locationId?, teamId? }
 * @param {function} onProgress - (percent) callback
 * @returns {{ ok, doc, resumed, error }}
 */
export async function uploadDocument(file, opts = {}, onProgress = null) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const auth = authorize('document:write', { tenantId: session.tenantId, locationId: session.locationId });
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied document:write (upload)`,
    ));
    return { ok: false, error: auth.reason };
  }

  const sizeCheck = validateFileSize(file.size);
  if (!sizeCheck.ok) return { ok: false, error: sizeCheck.error };

  // Check for existing doc with same name for same tenant+member → auto-version
  const existing = await idb.getDocMetaByTenant(session.tenantId);
  const prev = existing.find(
    (d) => d.fileName === file.name && d.memberId === (opts.memberId ?? null)
  );
  const version = prev ? nextVersion(prev.version) : 1;
  const docId = prev ? prev.id : generateDocId();

  // Check for interrupted upload session
  const sessions = await loadUploadSessions(session.tenantId);
  const sessionKey = `${docId}:${file.name}:${file.size}`;
  const existingSession = sessions[sessionKey];
  const completedChunks = new Set(existingSession?.completedChunks ?? []);
  const resumed = completedChunks.size > 0;

  // Chunked upload
  const chunks = computeChunks(file.size, DEFAULT_CHUNK_SIZE);
  const totalChunks = chunks.length;

  // Persist upload session
  sessions[sessionKey] = {
    docId,
    fileName: file.name,
    fileSize: file.size,
    totalChunks,
    completedChunks: [...completedChunks],
    status: 'in-progress',
    startedAt: existingSession?.startedAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await saveUploadSessions(session.tenantId, sessions);

  for (const chunk of chunks) {
    if (completedChunks.has(chunk.index)) {
      // Already uploaded in a previous attempt — skip
      if (onProgress) onProgress(Math.round(((chunk.index + 1) / totalChunks) * 100));
      continue;
    }

    const slice = file.slice(chunk.start, chunk.end);
    const buf = await slice.arrayBuffer();
    await idb.saveChunk(docId, chunk.index, buf);

    completedChunks.add(chunk.index);
    sessions[sessionKey].completedChunks = [...completedChunks];
    sessions[sessionKey].updatedAt = new Date().toISOString();
    await saveUploadSessions(session.tenantId, sessions);

    if (onProgress) onProgress(Math.round(((chunk.index + 1) / totalChunks) * 100));
  }

  const meta = {
    id: docId,
    tenantId: session.tenantId,
    memberId: opts.memberId ?? null,
    locationId: opts.locationId ?? session.locationId ?? null,
    teamId: opts.teamId ?? session.teamId ?? null,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    version,
    tags: opts.tags ?? [],
    uploadedBy: session.userId,
    uploadedAt: new Date().toISOString(),
    checksum: null,
  };

  await idb.saveDocMeta(meta);

  // Mark upload session complete and clean up
  sessions[sessionKey].status = 'completed';
  sessions[sessionKey].updatedAt = new Date().toISOString();
  await saveUploadSessions(session.tenantId, sessions);
  delete sessions[sessionKey];
  await saveUploadSessions(session.tenantId, sessions);

  await auditLog.appendEntry(createAuditEntry(
    'document:upload', session.userId, session.tenantId,
    `Uploaded ${file.name} v${version} (${file.size} bytes)${resumed ? ' [resumed]' : ''}`,
  ));

  return { ok: true, doc: createDocumentMeta(meta), resumed, error: null };
}

/**
 * Get pending/interrupted upload sessions for the current user.
 */
export async function getUploadSessions() {
  const session = getSession();
  if (!session) return [];
  const all = await loadUploadSessions(session.tenantId);
  return Object.values(all).filter((s) => s.status === 'in-progress');
}

/** List documents for the current tenant (scope-filtered). */
export async function listDocuments(query = '') {
  const session = getSession();
  if (!session) return [];
  const auth = authorize('document:read', { tenantId: session.tenantId, locationId: session.locationId });
  if (!auth.allowed) return [];

  const all = await idb.getDocMetaByTenant(session.tenantId);
  // Apply scope filtering — each doc has locationId/teamId
  const scoped = all.filter((d) => {
    const docAuth = authorizeDoc('document:read', d);
    return docAuth.allowed;
  });
  const docs = scoped.map(createDocumentMeta);
  if (!query) return docs;
  return docs.filter((d) => docMatchesQuery(d, query));
}

/** Get document metadata by ID (with auth + scope check). */
export async function getDocument(docId) {
  const session = getSession();
  if (!session) return null;
  const meta = await idb.getDocMeta(docId);
  if (!meta) return null;
  const auth = authorizeDoc('document:read', meta);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied document:read (getDocument) for ${docId}`,
    ));
    return null;
  }
  return createDocumentMeta(meta);
}

/** Download document as Blob, with watermark text in metadata. */
export async function downloadDocument(docId) {
  const session = getSession();
  if (!session) return { blob: null, error: 'Not signed in' };

  const meta = await idb.getDocMeta(docId);
  if (!meta) return { blob: null, error: 'Document not found' };

  const auth = authorizeDoc('document:read', meta);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied document:read (download) for ${docId}`,
    ));
    return { blob: null, error: auth.reason };
  }

  const blob = await idb.readAllChunks(docId);
  const watermark = buildWatermarkText(
    meta.memberId ?? session.userId,
    new Date().toISOString(),
  );

  await auditLog.appendEntry(createAuditEntry(
    'document:download', session.userId, session.tenantId,
    `Downloaded ${meta.fileName} v${meta.version} | Watermark: ${watermark}`,
  ));

  return { blob, meta: createDocumentMeta(meta), watermark, error: null };
}

/** Get a Blob URL for in-app preview. Only previewable types. Auth + scope checked. */
export async function previewDocument(docId) {
  const session = getSession();
  if (!session) return { url: null, error: 'Not signed in' };

  const meta = await idb.getDocMeta(docId);
  if (!meta) return { url: null, error: 'Document not found' };

  const auth = authorizeDoc('document:read', meta);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied document:read (preview) for ${docId}`,
    ));
    return { url: null, error: auth.reason };
  }

  if (!isPreviewable(meta.mimeType)) return { url: null, error: 'Preview not supported for this file type. Use download instead.' };

  const blob = await idb.readAllChunks(docId);
  const url = URL.createObjectURL(blob);
  return { url, mimeType: meta.mimeType, fileName: meta.fileName, error: null };
}

/** Create an expiring share link (24h / 10 opens). */
export async function createDocShareLink(docId) {
  const session = getSession();
  if (!session) return { link: null, error: 'Not signed in' };

  const meta = await idb.getDocMeta(docId);
  if (!meta) return { link: null, error: 'Document not found' };

  const auth = authorizeDoc('document:share', meta);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied document:share for ${docId}`,
    ));
    return { link: null, error: auth.reason };
  }

  const link = createShareLink(docId, new Date());
  await idb.saveShareLink({ ...link });

  await auditLog.appendEntry(createAuditEntry(
    'document:share', session.userId, session.tenantId,
    `Created share link for ${meta.fileName} (expires ${link.expiresAt})`,
  ));

  return { link, error: null };
}

/** Open a share link — validates expiry/open count. */
export async function openShareLink(token) {
  const link = await idb.getShareLink(token);
  if (!link) return { docId: null, error: 'Share link not found' };

  const check = isShareLinkValid(link);
  if (!check.valid) return { docId: null, error: check.reason };

  link.openCount++;
  await idb.saveShareLink(link);
  return { docId: link.docId, error: null };
}

/**
 * Resolve a share link without requiring an authenticated session.
 * The share token itself is the authorization — no role check performed.
 * Returns doc metadata and a preview URL (if previewable), or an error.
 *
 * @param {string} token - share link token from the URL
 * @returns {{ docMeta, previewUrl, previewMime, error }}
 */
export async function resolveShareLink(token) {
  if (!token) return { docMeta: null, previewUrl: null, previewMime: '', error: 'Invalid share link — no token found.' };

  const link = await idb.getShareLink(token);
  if (!link) return { docMeta: null, previewUrl: null, previewMime: '', error: 'Share link not found' };

  const check = isShareLinkValid(link);
  if (!check.valid) return { docMeta: null, previewUrl: null, previewMime: '', error: check.reason };

  link.openCount++;
  await idb.saveShareLink(link);

  const meta = await idb.getDocMeta(link.docId);
  if (!meta) return { docMeta: null, previewUrl: null, previewMime: '', error: 'Document not accessible.' };

  let previewUrl = null;
  let previewMime = '';
  if (isPreviewable(meta.mimeType)) {
    const blob = await idb.readAllChunks(link.docId);
    previewUrl = URL.createObjectURL(blob);
    previewMime = meta.mimeType;
  }

  return { docMeta: createDocumentMeta(meta), previewUrl, previewMime, error: null };
}

/** Update tags on a document (requires document:write + scope). */
export async function updateDocTags(docId, tags) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const meta = await idb.getDocMeta(docId);
  if (!meta) return { ok: false, error: 'Document not found' };

  const auth = authorizeDoc('document:write', meta);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied document:write (updateTags) for ${docId}`,
    ));
    return { ok: false, error: auth.reason };
  }

  meta.tags = [...tags];
  await idb.saveDocMeta(meta);
  return { ok: true, error: null };
}

/** Delete a document and all its chunks. */
export async function deleteDocument(docId) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const meta = await idb.getDocMeta(docId);
  if (!meta) return { ok: false, error: 'Document not found' };

  const auth = authorizeDoc('document:write', meta);
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied document:write (delete) for ${docId}`,
    ));
    return { ok: false, error: auth.reason };
  }

  await idb.deleteDoc(docId);

  await auditLog.appendEntry(createAuditEntry(
    'document:delete', session.userId, session.tenantId,
    `Deleted ${meta.fileName} v${meta.version}`,
  ));

  return { ok: true, error: null };
}

export { DEFAULT_CHUNK_SIZE, MAX_FILE_SIZE };
