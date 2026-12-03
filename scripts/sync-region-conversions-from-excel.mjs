import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import XLSX from 'xlsx';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

dotenv.config({ quiet: true });

const DEFAULT_NORTH_FILE = 'C:/Users/Admin/Downloads/MASTER DATA - NHÀ MÁY PHÚ THỌ-v1.xlsx';
const DEFAULT_SOUTH_FILE = 'C:/Users/Admin/Downloads/DATA_MASTER_SẢM_PHẨM_MIỀN_NAM_v1.xlsx';
const CONVERSION_FIELDS = {
  kho_tam_rong: ['Khổ tấm rộng (m rộng)'],
  kho_tam_dai: ['Khổ tấm dài (m dài / tấm)'],
  kho_cuon_rong: ['Khổ cuộn rộng (m rộng)'],
  kho_cuon_dai: ['Khổ cuộn dài (m dài)'],
  kho_dien_tich: ['Khổ diện tích mét vuông (m2)'],
  trong_luong_kg_1_m_dai: ['Trọng lượng (kg/1 m dài)'],
  trong_luong_kg_m2: ['Trọng lượng (kg/m2)'],
  trong_luong_kg_tam: ['Trọng lượng (kg/Tấm)'],
  trong_luong_kg_cuon: ['Trọng lượng (kg/Cuộn)']
};
const KEY_FIELDS = ['id', 'ma_amis', 'ten_san_xuat'];

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function normalizeKey(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('vi')
    .replace(/[–—]/g, '-')
    .replace(/\s*[-]\s*/g, '-')
    .replace(/\s+/g, ' ');
}

function productKey(product) {
  return `${normalizeKey(product.ma_amis)}\u001f${normalizeKey(product.ten_san_xuat)}`;
}

function headerKey(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');
}

function readWorkbookRows(filePath, wantedSheet, { north = false } = {}) {
  const workbook = XLSX.readFile(filePath, { cellFormula: true, cellNF: false, cellText: false, raw: true });
  const sheetName = workbook.SheetNames.find(name => name.trim() === wantedSheet);
  if (!sheetName) throw new Error(`Không thấy sheet "${wantedSheet}" trong ${filePath}`);
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true });
  const headerRowIndex = rows.findIndex(row => row.some(value => headerKey(value) === 'mã amis'));
  if (headerRowIndex < 0) throw new Error(`Không thấy dòng tiêu đề Mã AMIS trong sheet ${sheetName}`);
  const headers = rows[headerRowIndex];
  const indexes = new Map(headers.map((value, index) => [headerKey(value), index]));
  const findIndex = (aliases, required = true) => {
    for (const alias of aliases) {
      const index = indexes.get(headerKey(alias));
      if (index !== undefined) return index;
    }
    if (required) throw new Error(`Thiếu cột ${aliases.join(' / ')} trong sheet ${sheetName}`);
    return -1;
  };
  const amisIndex = findIndex(['Mã AMIS', 'Mã amis']);
  const productionNameIndex = findIndex(['Tên sản xuất sửa đổi']);
  const conversionIndexes = {};
  for (const [field, aliases] of Object.entries(CONVERSION_FIELDS)) {
    // File miền Nam không có cột quy đổi Khổ tấm rộng. Không lấy cột
    // "Khổ rộng (m)" ở phần thông số sản phẩm để tránh ghi nhầm sang quy đổi.
    conversionIndexes[field] = findIndex(aliases, !(field === 'kho_tam_rong' && !north));
  }

  const records = [];
  let formulaCellsWithCachedValues = 0;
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
      if (columnIndex < 0) continue;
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
      let numericValue;
      if (typeof rawValue === 'number') {
        numericValue = rawValue;
      } else {
        if (typeof rawValue !== 'string') {
          throw new Error(`Giá trị quy đổi không phải ô số ở ${sheetName}!${address}: ${rawValue}`);
        }
        const normalized = String(rawValue).trim().replace(',', '.');
        if (normalized.includes(',') || normalized === '') {
          throw new Error(`Giá trị không phải số ở ${sheetName}!${address}: ${rawValue}`);
        }
        numericValue = Number(normalized);
      }
      if (!Number.isFinite(numericValue) || numericValue < 0) {
        throw new Error(`Giá trị quy đổi không hợp lệ ở ${sheetName}!${address}: ${rawValue}`);
      }
      conversion[field] = numericValue;
    }
    records.push({ ma_amis: String(maAmis).trim(), ten_san_xuat: String(tenSanXuat).trim(), conversion, sourceRow: rowIndex + 1 });
  }
  return { sheetName, records, formulaCellsWithCachedValues };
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

function planUpdates(table, sourceRecords, databaseRows) {
  const sourceByKey = new Map();
  for (const record of sourceRecords) {
    const key = productKey(record);
    const existing = sourceByKey.get(key);
    if (existing && JSON.stringify(existing.conversion) !== JSON.stringify(record.conversion)) {
      throw new Error(`${table}: hai dòng Excel cùng Mã AMIS + Tên sản xuất nhưng quy đổi khác nhau (dòng ${existing.sourceRow} và ${record.sourceRow}).`);
    }
    if (existing) existing.duplicateRows.push(record.sourceRow);
    else sourceByKey.set(key, { ...record, duplicateRows: [] });
  }

  const databaseByKey = new Map();
  for (const row of databaseRows) {
    const key = productKey(row);
    const list = databaseByKey.get(key) || [];
    list.push(row);
    databaseByKey.set(key, list);
  }

  const updates = [];
  const unmatchedSource = [];
  for (const [key, record] of sourceByKey) {
    const matches = databaseByKey.get(key) || [];
    if (!matches.length) {
      unmatchedSource.push({ ma_amis: record.ma_amis, ten_san_xuat: record.ten_san_xuat, sourceRow: record.sourceRow });
      continue;
    }
    for (const product of matches) updates.push({ id: product.id, conversion: record.conversion });
  }

  const unmatchedDatabase = databaseRows.filter(row => !sourceByKey.has(productKey(row))).length;
  const payloadGroups = new Map();
  for (const update of updates) {
    const signature = JSON.stringify(update.conversion);
    const ids = payloadGroups.get(signature) || [];
    ids.push(update.id);
    payloadGroups.set(signature, ids);
  }
  return {
    updates,
    payloadGroups,
    unmatchedSource,
    summary: {
      table,
      sourceRows: sourceRecords.length,
      sourceIdentityKeys: sourceByKey.size,
      duplicateSourceRows: sourceRecords.length - sourceByKey.size,
      databaseRows: databaseRows.length,
      matchedDatabaseRows: updates.length,
      unmatchedSourceRows: unmatchedSource.length,
      unmatchedDatabaseRows: unmatchedDatabase,
      writeGroups: payloadGroups.size
    }
  };
}

async function applyGroups(client, table, groups, concurrency = 8) {
  const jobs = [];
  for (const [signature, ids] of groups) {
    const conversion = JSON.parse(signature);
    for (let offset = 0; offset < ids.length; offset += 100) {
      jobs.push({ conversion, ids: ids.slice(offset, offset + 100) });
    }
  }
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const { data, error } = await client.from(table).update(job.conversion).in('id', job.ids).select('id');
      if (error) throw new Error(`Ghi ${table} thất bại: ${error.message}`);
      if ((data || []).length !== job.ids.length) {
        throw new Error(`Ghi ${table}: yêu cầu ${job.ids.length} dòng nhưng DB xác nhận ${(data || []).length}.`);
      }
    }
  };
  const results = await Promise.allSettled(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  const failed = results.find(result => result.status === 'rejected');
  if (failed?.status === 'rejected') throw failed.reason;
  return jobs.reduce((sum, job) => sum + job.ids.length, 0);
}

function valuesEqual(actual, expected) {
  if (expected === null) return actual === null || actual === undefined;
  return Number.isFinite(Number(actual)) && Number(actual) === expected;
}

async function verifyUpdates(client, table, updates) {
  const byId = new Map(updates.map(item => [item.id, item.conversion]));
  const ids = [...byId.keys()];
  const conversionFields = Object.keys(updates[0]?.conversion || {});
  const readBack = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await client.from(table).select(['id', ...conversionFields].join(',')).in('id', ids.slice(offset, offset + 100));
    if (error) throw new Error(`Đọc xác minh ${table} thất bại: ${error.message}`);
    readBack.push(...(data || []));
  }
  const errors = [];
  for (const row of readBack) {
    const expected = byId.get(row.id);
    for (const [field, value] of Object.entries(expected || {})) {
      if (!valuesEqual(row[field], value)) errors.push({ id: row.id, field, expected: value, actual: row[field] });
    }
  }
  if (readBack.length !== updates.length || errors.length) {
    throw new Error(`Xác minh ${table} không khớp: đã đọc ${readBack.length}/${updates.length}, sai ${errors.length}. Ví dụ: ${JSON.stringify(errors.slice(0, 3))}`);
  }
  return readBack.length;
}

async function main() {
  const northFile = argValue('--north', DEFAULT_NORTH_FILE);
  const southFile = argValue('--south', DEFAULT_SOUTH_FILE);
  const apply = process.argv.includes('--apply');
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !serviceKey) throw new Error('Thiếu cấu hình Supabase URL/service key trong môi trường local.');

  const northSource = readWorkbookRows(northFile, 'V01_Thay_doi_DM_QUY_DOI_SP', { north: true });
  const southSource = readWorkbookRows(southFile, 'V01_sản phẩm miền nam');
  const client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const tableConfigs = [
    { table: 'san_pham_mb', source: northSource },
    { table: 'san_pham_mn', source: southSource }
  ];
  const plans = [];
  for (const config of tableConfigs) {
    const fields = [...new Set([...KEY_FIELDS, ...Object.keys(config.source.records[0]?.conversion || CONVERSION_FIELDS)])];
    const databaseRows = await readTable(client, config.table, fields);
    const plan = planUpdates(config.table, config.source.records, databaseRows);
    plans.push({ ...config, databaseRows, plan });
  }

  const report = {
    mode: apply ? 'apply' : 'dry-run',
    source: { north: northFile, south: southFile },
    formulaCellsWithCachedValues: {
      north: northSource.formulaCellsWithCachedValues,
      south: southSource.formulaCellsWithCachedValues
    },
    tables: plans.map(({ plan }) => plan.summary),
    unmatchedSourceRows: Object.fromEntries(plans.map(({ plan }) => [plan.summary.table, plan.unmatchedSource]))
  };

  if (!apply) {
    console.log(JSON.stringify(report, null, 2));
    console.log('Dry-run only. Thêm --apply để ghi DB.');
    return;
  }

  const backupPath = path.join(os.tmpdir(), `region-conversion-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  const backup = Object.fromEntries(plans.map(({ plan, databaseRows }) => {
    const targetIds = new Set(plan.updates.map(item => item.id));
    const rows = databaseRows.filter(row => targetIds.has(row.id));
    return [plan.summary.table, rows];
  }));
  await writeFile(backupPath, JSON.stringify({ createdAt: new Date().toISOString(), tables: backup }, null, 2), 'utf8');

  const completed = [];
  try {
    for (const { plan } of plans) {
      completed.push(plan.summary.table);
      const count = await applyGroups(client, plan.summary.table, plan.payloadGroups);
      await verifyUpdates(client, plan.summary.table, plan.updates);
      plan.summary.rowsWritten = count;
      plan.summary.rowsVerified = count;
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const { plan, databaseRows } of plans.filter(item => completed.includes(item.plan.summary.table))) {
      try {
        const oldGroups = new Map();
        const targetIds = new Set(plan.updates.map(item => item.id));
        const oldUpdates = [];
        for (const row of databaseRows) {
          if (!targetIds.has(row.id)) continue;
          const payload = Object.fromEntries(Object.keys(plan.updates[0]?.conversion || {}).map(field => [field, row[field] ?? null]));
          oldUpdates.push({ id: row.id, conversion: payload });
          const signature = JSON.stringify(payload);
          const ids = oldGroups.get(signature) || [];
          ids.push(row.id);
          oldGroups.set(signature, ids);
        }
        await applyGroups(client, plan.summary.table, oldGroups);
        await verifyUpdates(client, plan.summary.table, oldUpdates);
      } catch (rollbackError) {
        rollbackErrors.push(`${plan.summary.table}: ${rollbackError.message}`);
      }
    }
    throw new Error(`${error.message}; bản sao lưu: ${backupPath}${rollbackErrors.length ? `; lỗi hoàn tác: ${rollbackErrors.join(' | ')}` : '; đã hoàn tác các bảng đã cập nhật.'}`);
  }

  report.backupPath = backupPath;
  report.tables = plans.map(({ plan }) => plan.summary);
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => {
  console.error(error.message || error);
  process.exitCode = 1;
});
