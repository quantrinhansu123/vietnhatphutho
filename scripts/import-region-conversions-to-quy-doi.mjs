import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import XLSX from 'xlsx';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

dotenv.config({ quiet: true });

const NORTH_FILE = 'C:/Users/Admin/Downloads/MASTER DATA - NHÀ MÁY PHÚ THỌ-v1.xlsx';
const SOUTH_FILE = 'C:/Users/Admin/Downloads/DATA_MASTER_SẢM_PHẨM_MIỀN_NAM_v1.xlsx';
const TABLE = 'san_pham_quy_doi';
const CONVERSION_FIELDS = {
  kho_tam_rong_m: ['Khổ tấm rộng (m rộng)'],
  kho_tam_dai_m: ['Khổ tấm dài (m dài / tấm)'],
  kho_cuon_rong_m: ['Khổ cuộn rộng (m rộng)'],
  kho_cuon_dai_m: ['Khổ cuộn dài (m dài)'],
  dien_tich_m2: ['Khổ diện tích mét vuông (m2)'],
  trong_luong_kg_m_dai: ['Trọng lượng (kg/1 m dài)'],
  trong_luong_kg_m2: ['Trọng lượng (kg/m2)'],
  trong_luong_kg_tam: ['Trọng lượng (kg/Tấm)'],
  trong_luong_kg_cuon: ['Trọng lượng (kg/Cuộn)']
};
const IDENTITY_FIELDS = ['id', 'ma_amis', 'ten_san_xuat'];
const VERIFY_FIELDS = ['san_pham_id', ...Object.keys(CONVERSION_FIELDS)];

function normalizeKey(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('vi')
    .replace(/[–—]/g, '-')
    .replace(/\s*[-]\s*/g, '-')
    .replace(/\s+/g, ' ');
}

function identityKey(row) {
  return `${normalizeKey(row.ma_amis)}\u001f${normalizeKey(row.ten_san_xuat)}`;
}

function headerKey(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');
}

function readWorkbook(filePath, sheetWanted, { hasSheetWidth }) {
  const workbook = XLSX.readFile(filePath, { cellFormula: true, cellNF: false, cellText: false, raw: true });
  const sheetName = workbook.SheetNames.find(name => name.trim() === sheetWanted);
  if (!sheetName) throw new Error(`Không thấy sheet "${sheetWanted}" trong ${filePath}`);
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true });
  const headerRowIndex = rows.findIndex(row => row.some(value => headerKey(value) === 'mã amis'));
  if (headerRowIndex < 0) throw new Error(`Không thấy dòng tiêu đề Mã AMIS trong sheet ${sheetName}`);
  const indexes = new Map(rows[headerRowIndex].map((value, index) => [headerKey(value), index]));
  const findColumn = (aliases, required = true) => {
    for (const alias of aliases) {
      const index = indexes.get(headerKey(alias));
      if (index !== undefined) return index;
    }
    if (required) throw new Error(`Thiếu cột ${aliases.join(' / ')} trong sheet ${sheetName}`);
    return -1;
  };

  const amisIndex = findColumn(['Mã AMIS', 'Mã amis']);
  const productionNameIndex = findColumn(['Tên sản xuất sửa đổi']);
  const conversionIndexes = Object.fromEntries(Object.entries(CONVERSION_FIELDS).map(([field, aliases]) => [
    field,
    findColumn(aliases, field !== 'kho_tam_rong_m' || hasSheetWidth)
  ]));
  const records = [];
  let formulaCellsWithCachedValues = 0;
  let zeroConversionCells = 0;

  for (let rowIndex = headerRowIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] || [];
    const maAmis = row[amisIndex];
    const tenSanXuat = row[productionNameIndex];
    if (!String(maAmis ?? '').trim() && !String(tenSanXuat ?? '').trim()) continue;
    if (!String(maAmis ?? '').trim() || !String(tenSanXuat ?? '').trim()) {
      throw new Error(`Thiếu Mã AMIS hoặc Tên sản xuất ở dòng Excel ${rowIndex + 1} (${sheetName})`);
    }

    const conversion = {};
    for (const [field, columnIndex] of Object.entries(conversionIndexes)) {
      if (columnIndex < 0) {
        conversion[field] = null;
        continue;
      }
      const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
      const cell = sheet[address];
      const rawValue = cell?.v ?? row[columnIndex] ?? null;
      if (cell?.f) {
        if (rawValue === null || rawValue === undefined || rawValue === '') {
          throw new Error(`Ô công thức ${address} không có kết quả số lưu sẵn; dừng để tránh ghi số thiếu.`);
        }
        formulaCellsWithCachedValues += 1;
      }
      if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') {
        conversion[field] = null;
        continue;
      }
      const numericValue = typeof rawValue === 'number'
        ? rawValue
        : Number(String(rawValue).trim().replace(',', '.'));
      if (!Number.isFinite(numericValue) || numericValue < 0) {
        throw new Error(`Giá trị quy đổi không hợp lệ ở ${sheetName}!${address}: ${rawValue}`);
      }
      if (numericValue === 0) {
        // san_pham_quy_doi intentionally rejects zero measurements; zero in
        // the workbook means no usable conversion for this field.
        conversion[field] = null;
        zeroConversionCells += 1;
        continue;
      }
      conversion[field] = numericValue;
    }
    records.push({ ma_amis: String(maAmis).trim(), ten_san_xuat: String(tenSanXuat).trim(), conversion, sourceRow: rowIndex + 1 });
  }
  return { sheetName, records, formulaCellsWithCachedValues, zeroConversionCells };
}

async function readTable(client, table, fields) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from(table).select(fields.join(',')).order('id').range(from, from + 999);
    if (error) throw new Error(`Đọc ${table} thất bại: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

function buildPlan(source, catalogRows, table) {
  const sourceByKey = new Map();
  for (const record of source.records) {
    const key = identityKey(record);
    const existing = sourceByKey.get(key);
    if (existing && JSON.stringify(existing.conversion) !== JSON.stringify(record.conversion)) {
      throw new Error(`${table}: dòng Excel ${existing.sourceRow} và ${record.sourceRow} trùng Mã AMIS + Tên sản xuất nhưng quy đổi khác nhau.`);
    }
    if (existing) existing.duplicateRows.push(record.sourceRow);
    else sourceByKey.set(key, { ...record, duplicateRows: [] });
  }

  const catalogByKey = new Map();
  for (const product of catalogRows) {
    const key = identityKey(product);
    const matches = catalogByKey.get(key) || [];
    matches.push(product);
    catalogByKey.set(key, matches);
  }

  const unmatchedSource = [];
  const rows = [];
  for (const [key, record] of sourceByKey) {
    const matches = catalogByKey.get(key) || [];
    if (!matches.length) {
      unmatchedSource.push({ ma_amis: record.ma_amis, ten_san_xuat: record.ten_san_xuat, sourceRow: record.sourceRow });
      continue;
    }
    for (const product of matches) rows.push({ san_pham_id: String(product.id), ...record.conversion });
  }
  const duplicateIds = new Set();
  const uniqueRows = [];
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.san_pham_id)) duplicateIds.add(row.san_pham_id);
    else {
      seen.add(row.san_pham_id);
      uniqueRows.push(row);
    }
  }
  if (duplicateIds.size) throw new Error(`${table}: có ${duplicateIds.size} ID catalog khớp nhiều dòng nhận diện trong file.`);
  return {
    rows: uniqueRows,
    unmatchedSource,
    summary: {
      table,
      sourceRows: source.records.length,
      sourceIdentityKeys: sourceByKey.size,
      duplicateSourceRows: source.records.length - sourceByKey.size,
      catalogRows: catalogRows.length,
      matchedProducts: uniqueRows.length,
      unmatchedSourceRows: unmatchedSource.length
    }
  };
}

async function readExistingConversions(client, ids) {
  const rows = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await client.from(TABLE).select('*').in('san_pham_id', ids.slice(offset, offset + 100));
    if (error) throw new Error(`Đọc quy đổi hiện có thất bại: ${error.message}`);
    rows.push(...(data || []));
  }
  return rows;
}

function valuesEqual(actual, expected) {
  if (expected === null || expected === undefined) return actual === null || actual === undefined;
  return Number.isFinite(Number(actual)) && Number(actual) === Number(expected);
}

async function verifyRows(client, rows) {
  const byId = new Map(rows.map(row => [String(row.san_pham_id), row]));
  const ids = [...byId.keys()];
  const readBack = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await client.from(TABLE).select(VERIFY_FIELDS.join(',')).in('san_pham_id', ids.slice(offset, offset + 100));
    if (error) throw new Error(`Đọc xác minh ${TABLE} thất bại: ${error.message}`);
    readBack.push(...(data || []));
  }
  const errors = [];
  for (const actual of readBack) {
    const expected = byId.get(String(actual.san_pham_id));
    for (const field of Object.keys(CONVERSION_FIELDS)) {
      if (!valuesEqual(actual[field], expected?.[field])) errors.push({ san_pham_id: actual.san_pham_id, field, expected: expected?.[field], actual: actual[field] });
    }
  }
  if (readBack.length !== rows.length || errors.length) {
    throw new Error(`Xác minh ${TABLE} không khớp: đã đọc ${readBack.length}/${rows.length}, sai ${errors.length}. Ví dụ: ${JSON.stringify(errors.slice(0, 3))}`);
  }
}

async function restoreBackup(client, targetIds, backupRows) {
  const backupIds = new Set(backupRows.map(row => String(row.san_pham_id)));
  for (let offset = 0; offset < backupRows.length; offset += 100) {
    const { error } = await client.from(TABLE).upsert(backupRows.slice(offset, offset + 100), { onConflict: 'san_pham_id' });
    if (error) throw new Error(`Khôi phục dòng quy đổi cũ thất bại: ${error.message}`);
  }
  const createdIds = targetIds.filter(id => !backupIds.has(id));
  for (let offset = 0; offset < createdIds.length; offset += 100) {
    const { error } = await client.from(TABLE).delete().in('san_pham_id', createdIds.slice(offset, offset + 100));
    if (error) throw new Error(`Xóa dòng mới khi hoàn tác thất bại: ${error.message}`);
  }
}

async function main() {
  const northFile = process.argv.includes('--north') ? process.argv[process.argv.indexOf('--north') + 1] : NORTH_FILE;
  const southFile = process.argv.includes('--south') ? process.argv[process.argv.indexOf('--south') + 1] : SOUTH_FILE;
  const apply = process.argv.includes('--apply');
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !serviceKey) throw new Error('Thiếu cấu hình Supabase URL/service key trong môi trường local.');

  const northSource = readWorkbook(northFile, 'V01_Thay_doi_DM_QUY_DOI_SP', { hasSheetWidth: true });
  const southSource = readWorkbook(southFile, 'V01_sản phẩm miền nam', { hasSheetWidth: false });
  const client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const [northCatalog, southCatalog] = await Promise.all([
    readTable(client, 'san_pham_mb', IDENTITY_FIELDS),
    readTable(client, 'san_pham_mn', IDENTITY_FIELDS)
  ]);
  const northPlan = buildPlan(northSource, northCatalog, 'san_pham_mb');
  const southPlan = buildPlan(southSource, southCatalog, 'san_pham_mn');
  const allRows = [...northPlan.rows, ...southPlan.rows];
  const allIds = allRows.map(row => row.san_pham_id);
  if (new Set(allIds).size !== allIds.length) throw new Error('ID sản phẩm bị trùng giữa san_pham_mb và san_pham_mn; dừng để tránh ghi nhầm quy đổi.');

  const currentRows = await readExistingConversions(client, allIds);
  const report = {
    mode: apply ? 'apply' : 'dry-run',
    targetTable: TABLE,
    sourceFiles: { north: northFile, south: southFile },
    formulaCellsWithCachedValues: { north: northSource.formulaCellsWithCachedValues, south: southSource.formulaCellsWithCachedValues },
    zeroConversionCellsMappedToNull: { north: northSource.zeroConversionCells, south: southSource.zeroConversionCells },
    existingConversionRowsForRegionalIds: currentRows.length,
    wouldCreate: allIds.length - currentRows.length,
    wouldUpdate: currentRows.length,
    tables: [northPlan.summary, southPlan.summary],
    unmatchedSourceRows: {
      san_pham_mb: northPlan.unmatchedSource,
      san_pham_mn: southPlan.unmatchedSource
    }
  };
  if (!apply) {
    console.log(JSON.stringify(report, null, 2));
    console.log('Dry-run only. Chạy migration supabase-san-pham-quy-doi-region-ids.sql rồi thêm --apply để ghi DB.');
    return;
  }

  const backupPath = path.join(os.tmpdir(), `region-conversions-quy-doi-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  await writeFile(backupPath, JSON.stringify({ createdAt: new Date().toISOString(), rows: currentRows }, null, 2), 'utf8');
  try {
    for (let offset = 0; offset < allRows.length; offset += 100) {
      const { error } = await client.from(TABLE).upsert(allRows.slice(offset, offset + 100), { onConflict: 'san_pham_id' });
      if (error) throw new Error(`Ghi ${TABLE} thất bại: ${error.message}`);
    }
    await verifyRows(client, allRows);
  } catch (error) {
    let rollbackNote = 'đã hoàn tác';
    try {
      await restoreBackup(client, allIds, currentRows);
    } catch (rollbackError) {
      rollbackNote = `lỗi hoàn tác: ${rollbackError.message}`;
    }
    throw new Error(`${error.message}; bản sao lưu: ${backupPath}; ${rollbackNote}`);
  }

  report.created = allIds.length - currentRows.length;
  report.updated = currentRows.length;
  report.rowsWritten = allRows.length;
  report.rowsVerified = allRows.length;
  report.backupPath = backupPath;
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => {
  console.error(error.message || error);
  process.exitCode = 1;
});
