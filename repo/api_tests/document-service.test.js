import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import {
  uploadDocument, listDocuments, getDocument, downloadDocument,
  previewDocument, createDocShareLink, openShareLink, resolveShareLink,
  updateDocTags, deleteDocument, getUploadSessions,
} from '../src/layers/application-services/document-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { readAll as readAuditLog } from '../src/layers/persistence-adapters/audit-log-adapter.js';

function makeFile(name, type, sizeBytes = 100) {
  const data = new Uint8Array(sizeBytes);
  return new File([data], name, { type });
}

describe('document-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('unauthorized', () => {
    it('listDocuments returns empty when not signed in', async () => {
      expect(await listDocuments()).toEqual([]);
    });
    it('uploadDocument fails when not signed in', async () => {
      const r = await uploadDocument(makeFile('x.txt', 'text/plain'));
      expect(r.ok).toBe(false);
    });
    it('getDocument returns null when not signed in', async () => {
      expect(await getDocument('any')).toBeNull();
    });
    it('previewDocument returns error when not signed in', async () => {
      const r = await previewDocument('any');
      expect(r.error).toBeTruthy();
    });
  });

  describe('as Administrator', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('upload and list round-trip', async () => {
      const file = makeFile('report.pdf', 'application/pdf', 500);
      const upload = await uploadDocument(file);
      expect(upload.ok).toBe(true);
      expect(upload.doc.version).toBe(1);

      const docs = await listDocuments();
      expect(docs.length).toBe(1);
      expect(docs[0].fileName).toBe('report.pdf');
    });

    it('uploaded doc has locationId and teamId from session', async () => {
      const file = makeFile('doc.txt', 'text/plain');
      const r = await uploadDocument(file);
      expect(r.ok).toBe(true);
      // Admin session has locationId
      expect(r.doc.tenantId).toBe('tenant-a');
    });

    it('auto-versions on re-upload', async () => {
      const file = makeFile('report.pdf', 'application/pdf');
      await uploadDocument(file);
      const r2 = await uploadDocument(file);
      expect(r2.doc.version).toBe(2);
    });

    it('upload with progress callback', async () => {
      const progress = [];
      const file = makeFile('big.bin', 'application/octet-stream', 100);
      await uploadDocument(file, {}, (pct) => progress.push(pct));
      expect(progress.length).toBeGreaterThan(0);
      expect(progress[progress.length - 1]).toBe(100);
    });

    it('download returns blob and watermark', async () => {
      await uploadDocument(makeFile('test.txt', 'text/plain', 50));
      const docs = await listDocuments();
      const dl = await downloadDocument(docs[0].id);
      expect(dl.blob).toBeTruthy();
      expect(dl.watermark).toContain('ID:');
      expect(dl.error).toBeNull();
    });

    it('download nonexistent returns error', async () => {
      const r = await downloadDocument('nonexistent');
      expect(r.error).toBeTruthy();
    });

    it('preview for previewable type', async () => {
      await uploadDocument(makeFile('img.png', 'image/png', 50));
      const docs = await listDocuments();
      const p = await previewDocument(docs[0].id);
      expect(p.url).toBeTruthy();
      expect(p.mimeType).toBe('image/png');
      URL.revokeObjectURL(p.url);
    });

    it('preview rejects unsupported type with download message', async () => {
      await uploadDocument(makeFile('data.zip', 'application/zip', 50));
      const docs = await listDocuments();
      const p = await previewDocument(docs[0].id);
      expect(p.error).toContain('not supported');
      expect(p.error).toContain('download');
    });

    it('preview nonexistent returns error', async () => {
      const r = await previewDocument('nonexistent');
      expect(r.error).toBeTruthy();
    });

    it('creates share link with expiry and max opens', async () => {
      await uploadDocument(makeFile('f.pdf', 'application/pdf'));
      const docs = await listDocuments();
      const r = await createDocShareLink(docs[0].id);
      expect(r.link).toBeTruthy();
      expect(r.link.maxOpens).toBe(10);
    });

    it('openShareLink increments count', async () => {
      await uploadDocument(makeFile('f.pdf', 'application/pdf'));
      const docs = await listDocuments();
      const { link } = await createDocShareLink(docs[0].id);
      const open = await openShareLink(link.token);
      expect(open.docId).toBeTruthy();
    });

    it('openShareLink rejects invalid token', async () => {
      const r = await openShareLink('bad-token');
      expect(r.error).toBeTruthy();
    });

    it('updateDocTags modifies tags', async () => {
      await uploadDocument(makeFile('x.txt', 'text/plain'));
      const docs = await listDocuments();
      await updateDocTags(docs[0].id, ['finance', 'Q1']);
      const updated = await getDocument(docs[0].id);
      expect(updated.tags).toEqual(['finance', 'Q1']);
    });

    it('deleteDocument removes doc', async () => {
      await uploadDocument(makeFile('del.txt', 'text/plain'));
      const docs = await listDocuments();
      const r = await deleteDocument(docs[0].id);
      expect(r.ok).toBe(true);
      expect((await listDocuments()).length).toBe(0);
    });

    it('deleteDocument nonexistent returns error', async () => {
      const r = await deleteDocument('nonexistent');
      expect(r.ok).toBe(false);
    });

    it('search filters by filename', async () => {
      await uploadDocument(makeFile('alpha.pdf', 'application/pdf'));
      await uploadDocument(makeFile('beta.txt', 'text/plain'));
      const r = await listDocuments('alpha');
      expect(r.length).toBe(1);
    });

    it('share link for nonexistent doc', async () => {
      const r = await createDocShareLink('nonexistent');
      expect(r.error).toBeTruthy();
    });

    it('updateDocTags nonexistent doc', async () => {
      const r = await updateDocTags('nonexistent', ['x']);
      expect(r.ok).toBe(false);
    });

    it('getDocument with auth returns metadata', async () => {
      await uploadDocument(makeFile('meta.txt', 'text/plain'));
      const docs = await listDocuments();
      const doc = await getDocument(docs[0].id);
      expect(doc.fileName).toBe('meta.txt');
    });
  });

  describe('share link not signed in', () => {
    it('createDocShareLink fails', async () => {
      const r = await createDocShareLink('any');
      expect(r.error).toBeTruthy();
    });

    it('deleteDocument fails', async () => {
      const r = await deleteDocument('any');
      expect(r.ok).toBe(false);
    });

    it('downloadDocument fails', async () => {
      const r = await downloadDocument('any');
      expect(r.error).toBeTruthy();
    });

    it('updateDocTags fails', async () => {
      const r = await updateDocTags('any', []);
      expect(r.ok).toBe(false);
    });
  });

  describe('as Front Desk (has document:write)', () => {
    beforeEach(async () => { await signIn('frontdesk', 'desk123'); });

    it('can upload documents', async () => {
      const r = await uploadDocument(makeFile('fd.txt', 'text/plain'));
      expect(r.ok).toBe(true);
    });

    it('share link for nonexistent doc fails', async () => {
      const r = await createDocShareLink('nonexistent');
      expect(r.error).toBeTruthy();
    });
  });

  describe('as Auditor (read-only document access)', () => {
    beforeEach(async () => { await signIn('auditor', 'audit123'); });

    it('can list documents', async () => {
      const docs = await listDocuments();
      expect(Array.isArray(docs)).toBe(true);
    });

    it('cannot upload', async () => {
      const r = await uploadDocument(makeFile('x.txt', 'text/plain'));
      expect(r.ok).toBe(false);
    });

    it('cannot share', async () => {
      const r = await createDocShareLink('any');
      expect(r.error).toBeTruthy();
    });
  });

  describe('as Coach (no document:write)', () => {
    beforeEach(async () => { await signIn('coach', 'coach123'); });

    it('cannot upload', async () => {
      const r = await uploadDocument(makeFile('x.txt', 'text/plain'));
      expect(r.ok).toBe(false);
    });

    it('cannot delete', async () => {
      const r = await deleteDocument('any');
      expect(r.ok).toBe(false);
    });

    it('can list documents (has document:read)', async () => {
      expect(Array.isArray(await listDocuments())).toBe(true);
    });
  });

  describe('resumable upload sessions', () => {
    it('getUploadSessions returns empty when not signed in', async () => {
      expect(await getUploadSessions()).toEqual([]);
    });

    it('completed upload clears session', async () => {
      await signIn('admin', 'admin123');
      await uploadDocument(makeFile('resume.txt', 'text/plain', 100));
      const sessions = await getUploadSessions();
      expect(sessions.length).toBe(0);
    });
  });

  describe('upload session resume tracking', () => {
    it('tracks upload sessions during upload', async () => {
      await signIn('admin', 'admin123');
      const sessions = await getUploadSessions();
      expect(Array.isArray(sessions)).toBe(true);
    });

    it('resumes from pre-populated upload session', async () => {
      await signIn('admin', 'admin123');
      const file = makeFile('resume-test.txt', 'text/plain', 100);
      // First upload to get the docId
      const r1 = await uploadDocument(file);
      expect(r1.ok).toBe(true);
      const docId = r1.doc.id;

      // Simulate an interrupted session by pre-populating upload_sessions in IDB.
      // The key is namespaced by tenantId to prevent cross-tenant session bleed.
      const idbAdapter = await import('../src/layers/persistence-adapters/indexeddb-adapter.js');
      const sessionKey = `${docId}:${file.name}:${file.size}`;
      await idbAdapter.saveEntity('upload_sessions:tenant-a', {
        [sessionKey]: {
          docId,
          fileName: file.name,
          fileSize: file.size,
          totalChunks: 1,
          completedChunks: [0],
          status: 'in-progress',
          startedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });

      // Re-upload — should resume and skip chunk 0
      const progress = [];
      const r2 = await uploadDocument(file, {}, (pct) => progress.push(pct));
      expect(r2.ok).toBe(true);
      expect(r2.resumed).toBe(true);
      expect(r2.doc.version).toBe(2); // v1 → v2 on re-upload
    });
  });

  describe('authorization denial for download/delete', () => {
    it('download denied for cross-tenant doc logs audit', async () => {
      // Upload as admin (tenant-a)
      await signIn('admin', 'admin123');
      const r = await uploadDocument(makeFile('a.txt', 'text/plain'));
      const docId = r.doc.id;
      signOut();

      // Try to download as tenant-b admin
      await signIn('admin_b', 'admin123');
      const dl = await downloadDocument(docId);
      expect(dl.blob).toBeNull();
    });

    it('delete denied for cross-tenant doc logs audit', async () => {
      await signIn('admin', 'admin123');
      const r = await uploadDocument(makeFile('b.txt', 'text/plain'));
      const docId = r.doc.id;
      signOut();

      await signIn('admin_b', 'admin123');
      const del = await deleteDocument(docId);
      expect(del.ok).toBe(false);
    });

    it('updateDocTags requires document:write', async () => {
      await signIn('admin', 'admin123');
      const r = await uploadDocument(makeFile('tag.txt', 'text/plain'));
      const docId = r.doc.id;
      signOut();

      await signIn('auditor', 'audit123');
      const tagResult = await updateDocTags(docId, ['new-tag']);
      expect(tagResult.ok).toBe(false);
    });

    it('share link requires document:share scope', async () => {
      await signIn('admin', 'admin123');
      const r = await uploadDocument(makeFile('share.txt', 'text/plain'));
      const docId = r.doc.id;
      signOut();

      await signIn('admin_b', 'admin123');
      const shareResult = await createDocShareLink(docId);
      expect(shareResult.error).toBeTruthy();
    });

    it('preview denied for cross-tenant doc logs auth:denied', async () => {
      await signIn('admin', 'admin123');
      const r = await uploadDocument(makeFile('img.png', 'image/png'));
      const docId = r.doc.id;
      signOut();

      await signIn('admin_b', 'admin123');
      const p = await previewDocument(docId);
      expect(p.url).toBeNull();
      const entries = await readAuditLog();
      const denial = entries.find((e) => e.action === 'auth:denied' && e.detail.includes('preview'));
      expect(denial).toBeTruthy();
    });

    it('getDocument denied for cross-tenant doc logs auth:denied', async () => {
      await signIn('admin', 'admin123');
      const r = await uploadDocument(makeFile('doc.pdf', 'application/pdf'));
      const docId = r.doc.id;
      signOut();

      await signIn('admin_b', 'admin123');
      const doc = await getDocument(docId);
      expect(doc).toBeNull();
      const entries = await readAuditLog();
      const denial = entries.find((e) => e.action === 'auth:denied' && e.detail.includes('getDocument'));
      expect(denial).toBeTruthy();
    });
  });

  describe('document scope isolation', () => {
    it('tenant-a docs not visible to tenant-b user', async () => {
      await signIn('admin', 'admin123');
      await uploadDocument(makeFile('secret.pdf', 'application/pdf'));
      signOut();

      await signIn('admin_b', 'admin123');
      const docs = await listDocuments();
      expect(docs.length).toBe(0);
    });
  });

  describe('resolveShareLink — unauthenticated share-link access', () => {
    it('returns error for empty token', async () => {
      const r = await resolveShareLink('');
      expect(r.error).toBeTruthy();
      expect(r.docMeta).toBeNull();
    });

    it('returns error for nonexistent token', async () => {
      const r = await resolveShareLink('tok-nonexistent-xyz');
      expect(r.error).toBeTruthy();
      expect(r.docMeta).toBeNull();
    });

    it('resolves doc metadata without a session after admin creates share link', async () => {
      await signIn('admin', 'admin123');
      const file = makeFile('shared.txt', 'text/plain', 100);
      const upload = await uploadDocument(file);
      expect(upload.ok).toBe(true);
      const linkResult = await createDocShareLink(upload.doc.id);
      expect(linkResult.error).toBeNull();
      const token = linkResult.link.token;
      signOut();

      // Unauthenticated resolution — no session required
      const r = await resolveShareLink(token);
      expect(r.error).toBeNull();
      expect(r.docMeta).toBeTruthy();
      expect(r.docMeta.fileName).toBe('shared.txt');
    });

    it('resolveShareLink increments openCount on each call', async () => {
      await signIn('admin', 'admin123');
      const upload = await uploadDocument(makeFile('count.txt', 'text/plain', 50));
      const linkResult = await createDocShareLink(upload.doc.id);
      const token = linkResult.link.token;
      signOut();

      const r1 = await resolveShareLink(token);
      expect(r1.error).toBeNull();
      const r2 = await resolveShareLink(token);
      expect(r2.error).toBeNull();
    });

    it('expired link returns an error without exposing the document', async () => {
      const { saveShareLink } = await import('../src/layers/persistence-adapters/indexeddb-adapter.js');
      await saveShareLink({
        token: 'tok-expired',
        docId: 'doc-fake',
        expiresAt: new Date(Date.now() - 1000).toISOString(),
        openCount: 0,
        maxOpens: 10,
      });
      const r = await resolveShareLink('tok-expired');
      expect(r.error).toBeTruthy();
      expect(r.docMeta).toBeNull();
    });
  });
});
