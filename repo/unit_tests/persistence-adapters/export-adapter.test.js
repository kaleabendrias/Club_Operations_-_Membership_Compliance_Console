import { describe, it, expect, vi } from 'vitest';
import { buildExcelXml, downloadString, downloadBlob } from '../../src/layers/persistence-adapters/export-adapter.js';

// jsdom doesn't ship URL.createObjectURL/revokeObjectURL — polyfill for tests
if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:test';
if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};

describe('export-adapter', () => {
  describe('downloadString', () => {
    it('creates a download link and clicks it', () => {
      const clickSpy = vi.fn();
      vi.spyOn(document, 'createElement').mockReturnValue({
        set href(v) { this._href = v; },
        get href() { return this._href; },
        set download(v) { this._dl = v; },
        click: clickSpy,
      });
      vi.spyOn(document.body, 'appendChild').mockImplementation(() => {});
      vi.spyOn(document.body, 'removeChild').mockImplementation(() => {});

      downloadString('csv-content', 'report.csv');
      expect(clickSpy).toHaveBeenCalled();

      vi.restoreAllMocks();
    });
  });

  describe('downloadBlob', () => {
    it('creates a download link for blob', () => {
      const clickSpy = vi.fn();
      vi.spyOn(document, 'createElement').mockReturnValue({
        set href(v) { this._href = v; },
        get href() { return this._href; },
        set download(v) { this._dl = v; },
        click: clickSpy,
      });
      vi.spyOn(document.body, 'appendChild').mockImplementation(() => {});
      vi.spyOn(document.body, 'removeChild').mockImplementation(() => {});

      downloadBlob(new Blob(['data']), 'file.bin');
      expect(clickSpy).toHaveBeenCalled();

      vi.restoreAllMocks();
    });
  });

  describe('buildExcelXml', () => {
    const cols = [{ key: 'name', label: 'Name' }, { key: 'score', label: 'Score' }];
    const rows = [
      { name: 'Alice', score: 95 },
      { name: 'Bob', score: 82 },
    ];

    it('produces valid XML structure', () => {
      const xml = buildExcelXml(rows, cols, 'Test');
      expect(xml).toContain('<?xml version="1.0"');
      expect(xml).toContain('<Workbook');
      expect(xml).toContain('ss:Name="Test"');
    });

    it('includes header row', () => {
      const xml = buildExcelXml(rows, cols);
      expect(xml).toContain('Name');
      expect(xml).toContain('Score');
    });

    it('includes data rows', () => {
      const xml = buildExcelXml(rows, cols);
      expect(xml).toContain('Alice');
      expect(xml).toContain('95');
    });

    it('marks numbers as Number type', () => {
      const xml = buildExcelXml(rows, cols);
      expect(xml).toContain('ss:Type="Number"');
    });

    it('escapes HTML entities', () => {
      const xml = buildExcelXml([{ name: 'A&B<C>', score: 0 }], cols);
      expect(xml).toContain('A&amp;B&lt;C&gt;');
    });

    it('handles null values', () => {
      const xml = buildExcelXml([{ name: null, score: null }], cols);
      expect(xml).toContain('<Data');
    });
  });
});
