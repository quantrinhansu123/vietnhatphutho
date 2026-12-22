import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import {
  MATERIAL_CATALOG_EXCEL_HEADERS,
  materialCatalogRowToPayload,
  parseMaterialCatalogExcel,
  normalizeMaterialImportNumber,
  type MaterialCatalogExcelRow
} from './materialCatalogExcel.ts';

test('import NVL dùng phẩy hàng nghìn, chấm thập phân và từ chối số sai locale', () => {
  assert.equal(normalizeMaterialImportNumber('1,850.50', 'Tồn đầu', 2), '1850.50');
  assert.equal(normalizeMaterialImportNumber('1,234', 'Tồn đầu', 2), '1234');
  assert.equal(normalizeMaterialImportNumber('1.234', 'Tổng kg', 2), '1.234');
  assert.equal(normalizeMaterialImportNumber(1850.5, 'Tồn đầu', 2), '1850.5');
  assert.throws(() => normalizeMaterialImportNumber('1.850,50', 'Tồn đầu', 2), /Dòng 2, cột Tồn đầu/);
  assert.throws(() => normalizeMaterialImportNumber('21,00', 'Tồn đầu', 3), /Dòng 3/);
});

test('mẫu Excel kho NVL có cột Nhóm vật tư phụ và không có cột Trọng lượng kg/1 sản phẩm', () => {
  assert.ok(MATERIAL_CATALOG_EXCEL_HEADERS.includes('Nhóm vật tư phụ'));
  assert.ok(!MATERIAL_CATALOG_EXCEL_HEADERS.includes('Trọng lượng kg/1 sản phẩm' as any));
});

test('payload import giữ nhóm vật tư phụ', () => {
  const row: MaterialCatalogExcelRow = {
    code: ' NPL-001 ',
    name: ' Băng dính ',
    productionName: '',
    warehouse: ' Kho NVL phụ ',
    unit: ' cuộn ',
    phanLoai: ' Nguyên vật liệu phụ ',
    auxiliaryMaterialGroup: ' Băng Dính ',
    totalWeight: '',
    plasticWeight: '',
    bagWeight: '',
    coreWeight: '',
    rollWidth: '',
    unitLength: '',
    openingStock: '',
    inbound: '',
    outbound: '',
    rowNumber: 2
  };

  const payload = materialCatalogRowToPayload(row);
  assert.equal(payload.auxiliaryMaterialGroup, 'Băng Dính');
  assert.equal((payload as Record<string, unknown>).warehouse, 'Kho NVL phụ');
});

test('ô Kho trống thì payload không chạm kho đã gán', () => {
  const row: MaterialCatalogExcelRow = {
    code: 'NPL-003',
    name: 'Mực in',
    productionName: '',
    warehouse: '  ',
    unit: 'kg',
    phanLoai: '',
    auxiliaryMaterialGroup: '',
    totalWeight: '',
    plasticWeight: '',
    bagWeight: '',
    coreWeight: '',
    rollWidth: '',
    unitLength: '',
    openingStock: '',
    inbound: '',
    outbound: '',
    rowNumber: 4
  };
  const payload = materialCatalogRowToPayload(row);
  assert.ok(!('warehouse' in payload));
});

test('đọc được cột Kho khi import Excel', async () => {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([
    ['Mã NPL', 'Tên nguyên vật liệu', 'Kho'],
    ['NPL-004', 'Màng PE', 'Kho PC']
  ]);
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Kho_NVL');
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const file = { arrayBuffer: async () => bytes } as File;

  const rows = await parseMaterialCatalogExcel(file);
  assert.equal(rows[0]?.warehouse, 'Kho PC');
  const payload = materialCatalogRowToPayload(rows[0]);
  assert.equal((payload as Record<string, unknown>).warehouse, 'Kho PC');
});

test('đọc được tiêu đề DB nhom_vat_tu_phu khi import', async () => {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([
    ['ma_npl', 'ten_npl', 'nhom_vat_tu_phu'],
    ['NPL-002', 'Tem nhãn', 'Tem']
  ]);
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Kho_NVL');
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const file = { arrayBuffer: async () => bytes } as File;

  const rows = await parseMaterialCatalogExcel(file);
  assert.equal(rows[0]?.auxiliaryMaterialGroup, 'Tem');
});

test('đọc được nhóm vật tư phụ Bạt Bọc khi import Excel', async () => {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([
    ['Mã NPL', 'Tên nguyên vật liệu', 'Nhóm vật tư phụ'],
    ['BATBOC', 'Bạt bọc hàng', 'Bạt Bọc']
  ]);
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Kho_NVL');
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const file = { arrayBuffer: async () => bytes } as File;

  const rows = await parseMaterialCatalogExcel(file);
  assert.equal(rows[0]?.code, 'BATBOC');
  assert.equal(rows[0]?.auxiliaryMaterialGroup, 'Bạt Bọc');
  const payload = materialCatalogRowToPayload(rows[0]);
  assert.equal(payload.auxiliaryMaterialGroup, 'Bạt Bọc');
});
