/**
 * Persistence adapter: IndexedDB for all structured business data.
 *
 * Stores:
 *  - entity_store   : generic key-value for business entities (members, coupons, etc.)
 *  - doc_meta       : document metadata (tenantId, memberId, fileName indexes)
 *  - doc_chunks     : chunked binary data ([docId, chunkIndex] key)
 *  - doc_shares     : share link records (token key)
 */

const DB_NAME = 'lspa_documents';
const DB_VERSION = 3; // bumped from 2 to add audit_log store
const META_STORE = 'doc_meta';
const CHUNK_STORE = 'doc_chunks';
const SHARE_STORE = 'doc_shares';
const ENTITY_STORE = 'entity_store';
const AUDIT_STORE = 'audit_log';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        const meta = db.createObjectStore(META_STORE, { keyPath: 'id' });
        meta.createIndex('tenantId', 'tenantId', { unique: false });
        meta.createIndex('memberId', 'memberId', { unique: false });
        meta.createIndex('fileName', 'fileName', { unique: false });
      }
      if (!db.objectStoreNames.contains(CHUNK_STORE)) {
        db.createObjectStore(CHUNK_STORE, { keyPath: ['docId', 'chunkIndex'] });
      }
      if (!db.objectStoreNames.contains(SHARE_STORE)) {
        db.createObjectStore(SHARE_STORE, { keyPath: 'token' });
      }
      if (!db.objectStoreNames.contains(ENTITY_STORE)) {
        db.createObjectStore(ENTITY_STORE);
      }
      if (!db.objectStoreNames.contains(AUDIT_STORE)) {
        const audit = db.createObjectStore(AUDIT_STORE, { keyPath: 'id' });
        audit.createIndex('tenantId', 'tenantId', { unique: false });
        audit.createIndex('userId', 'userId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, stores, mode = 'readonly') {
  return db.transaction(stores, mode);
}

// ── Entity store (generic key-value for business data) ──

/** Save a value under a key in the entity store. */
export async function saveEntity(key, value) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [ENTITY_STORE], 'readwrite');
    t.objectStore(ENTITY_STORE).put(value, key);
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

/** Load a value by key from the entity store. Returns null if not found. */
export async function loadEntity(key) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [ENTITY_STORE]);
    const req = t.objectStore(ENTITY_STORE).get(key);
    req.onsuccess = () => { db.close(); resolve(req.result ?? null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

/** Remove a key from the entity store. */
export async function removeEntity(key) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [ENTITY_STORE], 'readwrite');
    t.objectStore(ENTITY_STORE).delete(key);
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

/** List all keys in the entity store. */
export async function entityKeys() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [ENTITY_STORE]);
    const req = t.objectStore(ENTITY_STORE).getAllKeys();
    req.onsuccess = () => { db.close(); resolve(req.result); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

// ── Document metadata ───────────────────────────────────

/** Save document metadata. */
export async function saveDocMeta(meta) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [META_STORE], 'readwrite');
    t.objectStore(META_STORE).put(meta);
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

/** Get all document metadata for a tenant. */
export async function getDocMetaByTenant(tenantId) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [META_STORE]);
    const idx = t.objectStore(META_STORE).index('tenantId');
    const req = idx.getAll(tenantId);
    req.onsuccess = () => { db.close(); resolve(req.result); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

/** Get a single doc meta by ID. */
export async function getDocMeta(id) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [META_STORE]);
    const req = t.objectStore(META_STORE).get(id);
    req.onsuccess = () => { db.close(); resolve(req.result ?? null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

/** Delete a document and all its chunks. */
export async function deleteDoc(id) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [META_STORE, CHUNK_STORE], 'readwrite');
    t.objectStore(META_STORE).delete(id);
    const store = t.objectStore(CHUNK_STORE);
    const cur = store.openCursor();
    cur.onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor) return;
      if (cursor.value.docId === id) cursor.delete();
      cursor.continue();
    };
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

// ── Document chunks ─────────────────────────────────────

/** Save a single chunk of binary data. */
export async function saveChunk(docId, chunkIndex, data) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [CHUNK_STORE], 'readwrite');
    t.objectStore(CHUNK_STORE).put({ docId, chunkIndex, data });
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

/** Read all chunks for a document, ordered by index. Returns concatenated Blob. */
export async function readAllChunks(docId) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [CHUNK_STORE]);
    const store = t.objectStore(CHUNK_STORE);
    const parts = [];
    const cur = store.openCursor();
    cur.onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor) {
        db.close();
        parts.sort((a, b) => a.idx - b.idx);
        resolve(new Blob(parts.map((p) => p.data)));
        return;
      }
      if (cursor.value.docId === docId) {
        parts.push({ idx: cursor.value.chunkIndex, data: cursor.value.data });
      }
      cursor.continue();
    };
    cur.onerror = () => { db.close(); reject(cur.error); };
  });
}

// ── Share links ─────────────────────────────────────────

/** Save a share link record. */
export async function saveShareLink(link) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [SHARE_STORE], 'readwrite');
    t.objectStore(SHARE_STORE).put(link);
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

/** Get a share link by token. */
export async function getShareLink(token) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [SHARE_STORE]);
    const req = t.objectStore(SHARE_STORE).get(token);
    req.onsuccess = () => { db.close(); resolve(req.result ?? null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

// ── Audit log store ─────────────────────────────────────

function sortByTimestamp(entries, newestFirst) {
  const sorted = entries.slice().sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1));
  return newestFirst ? sorted.reverse() : sorted;
}

/** Append an audit log entry. */
export async function saveAuditEntry(entry) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [AUDIT_STORE], 'readwrite');
    t.objectStore(AUDIT_STORE).put(entry);
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

/** Get all audit entries sorted by timestamp (newest first by default). */
export async function getAuditEntries(newestFirst = true) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [AUDIT_STORE]);
    const req = t.objectStore(AUDIT_STORE).getAll();
    req.onsuccess = () => { db.close(); resolve(sortByTimestamp(req.result ?? [], newestFirst)); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

/** Get audit entries filtered by tenantId, newest first. */
export async function getAuditEntriesByTenant(tenantId) {
  const all = await getAuditEntries(false);
  return sortByTimestamp(all.filter((e) => e.tenantId === tenantId), true);
}

/** Get audit entries filtered by userId. */
export async function getAuditEntriesByUser(userId) {
  const all = await getAuditEntries(false);
  return all.filter((e) => e.userId === userId);
}

/** Count all audit entries. */
export async function countAuditEntries() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [AUDIT_STORE]);
    const req = t.objectStore(AUDIT_STORE).count();
    req.onsuccess = () => { db.close(); resolve(req.result); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

/** Count audit entries for a specific tenant. */
export async function countAuditEntriesByTenant(tenantId) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [AUDIT_STORE]);
    const req = t.objectStore(AUDIT_STORE).index('tenantId').count(tenantId);
    req.onsuccess = () => { db.close(); resolve(req.result); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

/** Clear only the audit log store. */
export async function clearAuditLog() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [AUDIT_STORE], 'readwrite');
    t.objectStore(AUDIT_STORE).clear();
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

// ── Utilities ───────────────────────────────────────────

/**
 * Clear entity and document stores (for testing/admin reset).
 * Intentionally excludes AUDIT_STORE — audit entries are append-only and
 * must survive all storage-wipe operations to preserve the immutable trail.
 */
export async function clearAll() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = tx(db, [META_STORE, CHUNK_STORE, SHARE_STORE, ENTITY_STORE], 'readwrite');
    t.objectStore(META_STORE).clear();
    t.objectStore(CHUNK_STORE).clear();
    t.objectStore(SHARE_STORE).clear();
    t.objectStore(ENTITY_STORE).clear();
    t.oncomplete = () => { db.close(); resolve(true); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}
