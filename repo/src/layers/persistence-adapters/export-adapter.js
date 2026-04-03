/**
 * Persistence adapter: Blob-based file export (CSV / Excel-compatible).
 * Uses Blob + URL.createObjectURL for in-browser download.
 */

/**
 * Trigger a browser download from a string.
 * @param {string} content - File content
 * @param {string} fileName - Download file name
 * @param {string} mimeType - MIME type
 */
export function downloadString(content, fileName, mimeType = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mimeType });
  downloadBlob(blob, fileName);
}

/**
 * Trigger a browser download from a Blob.
 */
export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Build an Excel-compatible XML Spreadsheet (.xls)
 * from rows + column definitions.
 * This creates a simple XML Spreadsheet 2003 format that
 * Excel and LibreOffice can open — no external library needed.
 */
export function buildExcelXml(rows, columns, sheetName = 'Report') {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<?mso-application progid="Excel.Sheet"?>\n';
  xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n';
  xml += ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n';
  xml += `<Worksheet ss:Name="${esc(sheetName)}">\n<Table>\n`;

  // Header row
  xml += '<Row>';
  for (const col of columns) {
    xml += `<Cell><Data ss:Type="String">${esc(col.label)}</Data></Cell>`;
  }
  xml += '</Row>\n';

  // Data rows
  for (const row of rows) {
    xml += '<Row>';
    for (const col of columns) {
      const val = row[col.key] ?? '';
      const type = typeof val === 'number' ? 'Number' : 'String';
      xml += `<Cell><Data ss:Type="${type}">${esc(val)}</Data></Cell>`;
    }
    xml += '</Row>\n';
  }

  xml += '</Table>\n</Worksheet>\n</Workbook>';
  return xml;
}
