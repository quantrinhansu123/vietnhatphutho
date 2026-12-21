import * as XLSX from 'xlsx';

type ExcelCell = string | number | null;
export function downloadNvlExcel(filename: string, sheets: Array<{
  name: string;
  title: string;
  context: string;
  headers: string[];
  rows: ExcelCell[][];
}>) {
  const book = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([[sheet.title], [sheet.context], [], sheet.headers, ...sheet.rows]);
    ws['!merges'] = [0, 1].map(r => ({ s: { r, c: 0 }, e: { r, c: sheet.headers.length - 1 } }));
    ws['!cols'] = sheet.headers.map((header, column) => ({ wch: Math.min(48, Math.max(14, header.length + 2,
      ...sheet.rows.slice(0, 200).map(row => String(row[column] ?? '').length + 2))) }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ r: 3, c: 0 }, { r: 3 + sheet.rows.length, c: sheet.headers.length - 1 }) };
    for (let r = 4; r < sheet.rows.length + 4; r++) {
      for (let c = 0; c < sheet.headers.length; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        if (cell?.t === 'n') {
          const value = Number(cell.v);
          const rounded = Math.round(value * 1000) / 1000;
          const decimals = Number.isInteger(rounded) ? 0 : (rounded.toFixed(3).replace(/0+$/, '').split('.')[1]?.length || 0);
          // XLSX uses comma for grouping and dot for decimal places.
          // Avoid optional decimal placeholders, which can leave a trailing dot.
          cell.z = decimals ? `#,##0.${'0'.repeat(decimals)}` : '#,##0';
        }
      }
    }
    XLSX.utils.book_append_sheet(book, ws, sheet.name);
  }
  XLSX.writeFile(book, filename);
}
