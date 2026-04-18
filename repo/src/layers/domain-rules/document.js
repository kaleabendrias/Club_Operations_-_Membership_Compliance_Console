/**
 * Domain rules: Document / attachment management.
 * Pure functions — no I/O, no browser APIs.
 */

export const PREVIEWABLE_TYPES = Object.freeze(['application/pdf', 'image/png', 'image/jpeg', 'text/plain', 'text/csv']);
export const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024;   // 5 MB
export const MAX_FILE_SIZE = 500 * 1024 * 1024;       // 500 MB

export function isPreviewable(mimeType) {
  return PREVIEWABLE_TYPES.includes(mimeType);
}

export function validateFileSize(size, maxSize = MAX_FILE_SIZE) {
  if (size <= 0) return { ok: false, error: 'File is empty' };
  if (size > maxSize) return { ok: false, error: `File exceeds max size of ${Math.round(maxSize / 1024 / 1024)} MB` };
  return { ok: true, error: null };
}

export function computeChunks(fileSize, chunkSize = DEFAULT_CHUNK_SIZE) {
  const count = Math.ceil(fileSize / chunkSize);
  const chunks = [];
  for (let i = 0; i < count; i++) {
    const start = i * chunkSize;
    const end = Math.min(start + chunkSize, fileSize);
    chunks.push({ index: i, start, end, size: end - start });
  }
  return chunks;
}

export function nextVersion(currentVersion) {
  return currentVersion + 1;
}

export function createDocumentMeta(raw) {
  return Object.freeze({
    id: raw.id,
    tenantId: raw.tenantId,
    memberId: raw.memberId ?? null,
    locationId: raw.locationId ?? null,
    teamId: raw.teamId ?? null,
    fileName: raw.fileName,
    mimeType: raw.mimeType,
    size: raw.size,
    version: raw.version ?? 1,
    tags: Object.freeze([...(raw.tags || [])]),
    uploadedBy: raw.uploadedBy,
    uploadedAt: raw.uploadedAt,
    checksum: raw.checksum ?? null,
  });
}

export function buildWatermarkText(memberId, timestamp) {
  return `ID:${memberId} | ${timestamp}`;
}

export function createShareLink(docId, createdAt, expiryHours = 24, maxOpens = 10) {
  const token = `share-${docId}-${Date.now().toString(36)}`;
  const expiresAt = new Date(createdAt.getTime() + expiryHours * 60 * 60 * 1000);
  return Object.freeze({
    token,
    docId,
    expiresAt: expiresAt.toISOString(),
    maxOpens,
    openCount: 0,
    active: true,
  });
}

export function isShareLinkValid(link, now = new Date()) {
  if (!link.active) return { valid: false, reason: 'Link deactivated' };
  if (new Date(link.expiresAt) <= now) return { valid: false, reason: 'Link expired (24h)' };
  if (link.openCount >= link.maxOpens) return { valid: false, reason: `Max opens reached (${link.maxOpens})` };
  return { valid: true, reason: null };
}

export function docMatchesQuery(doc, query) {
  const q = query.toLowerCase();
  return (
    doc.fileName.toLowerCase().includes(q) ||
    doc.tags.some((t) => t.toLowerCase().includes(q)) ||
    doc.mimeType.toLowerCase().includes(q) ||
    (doc.memberId && doc.memberId.toLowerCase().includes(q)) ||
    (doc.uploadedBy && doc.uploadedBy.toLowerCase().includes(q)) ||
    (doc.uploadedAt && doc.uploadedAt.toLowerCase().includes(q))
  );
}
