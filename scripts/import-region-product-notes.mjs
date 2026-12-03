import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import XLSX from 'xlsx';

dotenv.config({ quiet: true });

const SOUTH_FILE = 'C:/Users/Admin/Downloads/DATA_MASTER_SẢM_PHẨM_MIỀN_NAM_v1.xlsx';

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('vi')
    .replace(/[–—]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ');
}

function key(row) {
  return `${normalize(row.ma_amis)}\u001f${normalize(row.ten_san_xuat)}`;
}

function headerKey(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');
}

function readSouthNotes(file) {
  const workbook = XLSX.readFile(file, { raw: true, cellFormula: true, cellText: false });
  const sheetName = workbook.SheetNames.find(name => name.trim() === 'V01_sản phẩm miền nam');
  if (!sheetName) throw new Error('Không thấy sheet V01_sản phẩm miền nam.');
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: true, defval: null });
  const headerIndex = rows.findIndex(row => row.some(value => headerKey(value) === 'mã amis'));
  if (headerIndex < 0) throw new Error('Không tìm thấy dòng tiêu đề Mã AMIS.');
  const headers = rows[headerIndex].map(headerKey);
  const column = alias => headers.indexOf(headerKey(alias));
  const amisCol = column('Mã AMIS');
  const nameCol = column('Tên sản xuất sửa đổi');
  const noteCol = column('Ghi chú sản phẩm');
  if ([amisCol, nameCol, noteCol].some(index => index < 0)) throw new Error('Thiếu cột Mã AMIS / Tên sản xuất sửa đổi / Ghi chú sản phẩm.');
  const records = [];
  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i] || [];
    const note = String(row[noteCol] ?? '').trim();
    if (!note) continue;
    if (!String(row[amisCol] ?? '').trim() || !String(row[nameCol] ?? '').trim()) {
      throw new Error(`Dòng Excel ${i + 1} có ghi chú nhưng thiếu Mã AMIS hoặc Tên sản xuất.`);
    }
    records.push({ ma_amis: String(row[amisCol]).trim(), ten_san_xuat: String(row[nameCol]).trim(), ghi_chu_san_pham: note, excel_row: i + 1 });
  }
  const duplicateKeys = new Map();
  const conflicts = [];
  for (const row of records) {
    const k = key(row);
    if (duplicateKeys.has(k) && duplicateKeys.get(k)?.ghi_chu_san_pham !== row.ghi_chu_san_pham) {
      conflicts.push({ ma_amis: row.ma_amis, ten_san_xuat: row.ten_san_xuat, excel_rows: [duplicateKeys.get(k)?.excel_row, row.excel_row] });
      duplicateKeys.set(k, null);
      continue;
    }
    if (!duplicateKeys.has(k)) duplicateKeys.set(k, row);
  }
  return { records: [...duplicateKeys.values()].filter(Boolean), conflicts };
}

async function readAll(client, table) {
  const result = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from(table).select('id,ma_amis,ten_san_xuat,ghi_chu_san_pham').range(from, from + 999);
    if (error) throw new Error(`Đọc ${table} thất bại: ${error.message}`);
    result.push(...(data || []));
    if (!data || data.length < 1000) return result;
  }
}

async function main() {
  const file = process.argv.includes('--south') ? process.argv[process.argv.indexOf('--south') + 1] : SOUTH_FILE;
  const apply = process.argv.includes('--apply');
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !serviceKey) throw new Error('Thiếu cấu hình Supabase URL/service key.');

  const { records: source, conflicts } = readSouthNotes(file);
  const client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const catalog = await readAll(client, 'san_pham_mn');
  const lookup = new Map();
  for (const product of catalog) {
    const k = key(product);
    if (!lookup.has(k)) lookup.set(k, []);
    lookup.get(k).push(product);
  }
  const updates = [];
  const unmatched = [];
  const ambiguous = [];
  for (const row of source) {
    const matches = lookup.get(key(row)) || [];
    if (matches.length === 0) unmatched.push({ excel_row: row.excel_row, ma_amis: row.ma_amis, ten_san_xuat: row.ten_san_xuat });
    else if (matches.length > 1) ambiguous.push({ excel_row: row.excel_row, ma_amis: row.ma_amis, count: matches.length });
    else updates.push({ id: matches[0].id, ghi_chu_san_pham: row.ghi_chu_san_pham, ma_amis: row.ma_amis, ten_san_xuat: row.ten_san_xuat });
  }
  if (ambiguous.length) throw new Error(`Có sản phẩm ghép không duy nhất: ${JSON.stringify(ambiguous)}`);
  const report = { mode: apply ? 'apply' : 'dry-run', sourceFile: file, sourceNotes: source.length, matched: updates.length, conflictingSourceRows: conflicts, unmatched, updates: updates.map(({ ma_amis, ten_san_xuat, ghi_chu_san_pham }) => ({ ma_amis, ten_san_xuat, ghi_chu_san_pham })) };
  if (!apply) {
    console.log(JSON.stringify(report, null, 2));
    console.log('Dry-run: chỉ ghi cột ghi_chu_san_pham trên san_pham_mn.');
    return;
  }
  if (unmatched.length) throw new Error(`Có ${unmatched.length} ghi chú chưa khớp; dừng ghi để kiểm tra nguồn.`);
  for (const row of updates) {
    const { error } = await client.from('san_pham_mn').update({ ghi_chu_san_pham: row.ghi_chu_san_pham }).eq('id', row.id);
    if (error) throw new Error(`Ghi ghi chú thất bại cho ${row.ma_amis}: ${error.message}`);
  }
  const verified = await readAll(client, 'san_pham_mn');
  const byId = new Map(verified.map(row => [String(row.id), row]));
  for (const row of updates) {
    if (String(byId.get(String(row.id))?.ghi_chu_san_pham ?? '').trim() !== row.ghi_chu_san_pham) {
      throw new Error(`Kiểm tra sau ghi thất bại cho ${row.ma_amis} / ${row.ten_san_xuat}.`);
    }
  }
  report.rowsVerified = updates.length;
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => {
  console.error(error.message || error);
  process.exitCode = 1;
});
