import { describe, it, expect } from 'vitest';
import {
  isPreviewable, validateFileSize, computeChunks, nextVersion,
  createDocumentMeta, buildWatermarkText, createShareLink,
  isShareLinkValid, docMatchesQuery, DEFAULT_CHUNK_SIZE, MAX_FILE_SIZE,
  PREVIEWABLE_TYPES,
} from '../../src/layers/domain-rules/document.js';

describe('document domain rules', () => {
  describe('isPreviewable', () => {
    it('accepts PDF', () => expect(isPreviewable('application/pdf')).toBe(true));
    it('accepts PNG', () => expect(isPreviewable('image/png')).toBe(true));
    it('accepts JPEG', () => expect(isPreviewable('image/jpeg')).toBe(true));
    it('accepts text/plain', () => expect(isPreviewable('text/plain')).toBe(true));
    it('accepts text/csv', () => expect(isPreviewable('text/csv')).toBe(true));
    it('rejects application/zip', () => expect(isPreviewable('application/zip')).toBe(false));
    it('rejects video/mp4', () => expect(isPreviewable('video/mp4')).toBe(false));
  });

  describe('validateFileSize', () => {
    it('accepts valid file', () => expect(validateFileSize(1024).ok).toBe(true));
    it('rejects empty file', () => expect(validateFileSize(0).ok).toBe(false));
    it('rejects negative', () => expect(validateFileSize(-1).ok).toBe(false));
    it('rejects over max', () => expect(validateFileSize(MAX_FILE_SIZE + 1).ok).toBe(false));
    it('accepts exactly at max', () => expect(validateFileSize(MAX_FILE_SIZE).ok).toBe(true));
    it('respects custom max', () => {
      expect(validateFileSize(200, 100).ok).toBe(false);
      expect(validateFileSize(50, 100).ok).toBe(true);
    });
  });

  describe('computeChunks', () => {
    it('single chunk for small file', () => {
      const chunks = computeChunks(1000, 5000);
      expect(chunks.length).toBe(1);
      expect(chunks[0]).toEqual({ index: 0, start: 0, end: 1000, size: 1000 });
    });
    it('multiple chunks for large file', () => {
      const chunks = computeChunks(12000, 5000);
      expect(chunks.length).toBe(3);
      expect(chunks[2].end).toBe(12000);
    });
    it('uses default chunk size', () => {
      const chunks = computeChunks(DEFAULT_CHUNK_SIZE * 3);
      expect(chunks.length).toBe(3);
    });
  });

  describe('nextVersion', () => {
    it('increments by 1', () => expect(nextVersion(1)).toBe(2));
    it('increments from 0', () => expect(nextVersion(0)).toBe(1));
  });

  describe('createDocumentMeta', () => {
    it('creates frozen object with scope fields', () => {
      const meta = createDocumentMeta({
        id: 'd1', tenantId: 't', fileName: 'test.pdf',
        mimeType: 'application/pdf', size: 1000, uploadedBy: 'u1',
        uploadedAt: '2026-01-01', tags: ['important'],
        locationId: 'loc-1', teamId: 'team-a',
      });
      expect(Object.isFrozen(meta)).toBe(true);
      expect(meta.version).toBe(1);
      expect(meta.tags).toEqual(['important']);
      expect(Object.isFrozen(meta.tags)).toBe(true);
      expect(meta.locationId).toBe('loc-1');
      expect(meta.teamId).toBe('team-a');
    });
    it('defaults locationId and teamId to null', () => {
      const meta = createDocumentMeta({
        id: 'd1', tenantId: 't', fileName: 'test.pdf',
        mimeType: 'application/pdf', size: 1000, uploadedBy: 'u1',
        uploadedAt: '2026-01-01', tags: [],
      });
      expect(meta.locationId).toBeNull();
      expect(meta.teamId).toBeNull();
    });
  });

  describe('buildWatermarkText', () => {
    it('includes member ID and timestamp', () => {
      const wm = buildWatermarkText('m1', '2026-01-01T00:00:00Z');
      expect(wm).toContain('m1');
      expect(wm).toContain('2026');
    });
  });

  describe('createShareLink', () => {
    it('creates a share link with defaults', () => {
      const link = createShareLink('d1', new Date('2026-01-01'));
      expect(link.docId).toBe('d1');
      expect(link.maxOpens).toBe(10);
      expect(link.openCount).toBe(0);
      expect(link.active).toBe(true);
      expect(Object.isFrozen(link)).toBe(true);
    });
    it('expires 24h after creation', () => {
      const created = new Date('2026-01-01T12:00:00Z');
      const link = createShareLink('d1', created, 24);
      const expires = new Date(link.expiresAt);
      expect(expires.getTime() - created.getTime()).toBe(24 * 60 * 60 * 1000);
    });
  });

  describe('isShareLinkValid', () => {
    const baseLink = { active: true, expiresAt: '2099-01-01T00:00:00Z', maxOpens: 10, openCount: 0 };

    it('valid link returns valid', () => {
      expect(isShareLinkValid(baseLink).valid).toBe(true);
    });
    it('deactivated link is invalid', () => {
      expect(isShareLinkValid({ ...baseLink, active: false }).valid).toBe(false);
    });
    it('expired link is invalid', () => {
      expect(isShareLinkValid({ ...baseLink, expiresAt: '2020-01-01T00:00:00Z' }).valid).toBe(false);
    });
    it('maxed opens link is invalid', () => {
      expect(isShareLinkValid({ ...baseLink, openCount: 10 }).valid).toBe(false);
    });
  });

  describe('docMatchesQuery', () => {
    const doc = createDocumentMeta({
      id: 'd1', tenantId: 't', memberId: 'mbr-001', fileName: 'report.pdf',
      mimeType: 'application/pdf', size: 100, uploadedBy: 'u1',
      uploadedAt: '2026-01-01', tags: ['finance', 'Q1'],
    });
    it('matches by filename', () => expect(docMatchesQuery(doc, 'report')).toBe(true));
    it('matches by tag', () => expect(docMatchesQuery(doc, 'finance')).toBe(true));
    it('matches by memberId', () => expect(docMatchesQuery(doc, 'mbr-001')).toBe(true));
    it('matches by mime subtype', () => expect(docMatchesQuery(doc, 'pdf')).toBe(true));
    it('matches by uploadedBy', () => expect(docMatchesQuery(doc, 'u1')).toBe(true));
    it('matches by uploadedAt', () => expect(docMatchesQuery(doc, '2026-01-01')).toBe(true));
    it('no match', () => expect(docMatchesQuery(doc, 'zzzzz')).toBe(false));
  });

  describe('constants', () => {
    it('PREVIEWABLE_TYPES is frozen', () => expect(Object.isFrozen(PREVIEWABLE_TYPES)).toBe(true));
    it('DEFAULT_CHUNK_SIZE is 5MB', () => expect(DEFAULT_CHUNK_SIZE).toBe(5 * 1024 * 1024));
    it('MAX_FILE_SIZE is 500MB', () => expect(MAX_FILE_SIZE).toBe(500 * 1024 * 1024));
  });
});
