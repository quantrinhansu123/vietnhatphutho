import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as XLSX from 'xlsx';
import { calculateProductConversionFormulas } from '../../src/utils/productConversionCalculation';
import { northCutConversion } from '../../src/utils/northCutConversion';
import { parseProductConversionExcel } from '../../src/utils/productConversionExcel';
import { barWeightKg, convertProductQuantity, type ProductConversionFactors } from '../../src/utils/productUnitConversion';

const base: ProductConversionFactors = {
  sanPhamId: '1', khoTamRongM: null, khoTamDaiM: 6, khoCuonRongM: null, khoCuonDaiM: null, dienTichM2: null,
  trongLuongKgMDai: null, trongLuongKgM2: null, trongLuongKgTam: null, trongLuongKgCuon: null
};

// Chạy đúng hàm trong server.ts, không khởi động server.
const source = ts.createSourceFile('server.ts', fs.readFileSync(new URL('../../server.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const wanted = ['parsePositiveConversionNumber', 'parseProductConversionBody', 'productConversionFieldsFromRecord', 'DIRECT_PRODUCT_CONVERSION_COLUMNS'];
const code = source.statements.filter(node =>
  (ts.isFunctionDeclaration(node) && wanted.includes(node.name?.text || ''))
  || (ts.isVariableStatement(node) && wanted.includes(node.declarationList.declarations[0].name.getText(source)))
).map(node => node.getText(source)).join('\n');
const context = vm.createContext({ calculateProductConversionFormulas });
vm.runInContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText, context);
const save = (body: object, mode?: string) => {
  const parsed = (context as any).parseProductConversionBody({ productId: '1', ...body }, { mode });
  assert.equal(parsed.error, undefined);
  return (context as any).productConversionFieldsFromRecord(parsed.record, 'san_pham_mb');
};

test('ĐVT Cây lấy kg từ cột kg/Cây, số cũ ở kg/Tấm vẫn đọc được', () => {
  assert.equal(convertProductQuantity(10, 'Cây', 'kg', { ...base, trongLuongKgCay: 0.7 }), 7);
  assert.equal(barWeightKg({ trongLuongKgCay: null, trongLuongKgTam: 0.9 }), 0.9);
  assert.equal(convertProductQuantity(10, 'Cây', 'kg', base), null);
  assert.equal(convertProductQuantity(2, 'Tấm', 'kg', { ...base, trongLuongKgTam: 12.5, trongLuongKgCay: 1 }), 25);
  assert.equal(northCutConversion({ trong_luong_kg_cay: 0.7 }).trong_luong_kg_tam, 0.7);
});

test('API ghi kg/Cây vào cột riêng, không đẩy sang kg/Tấm', () => {
  const fields = save({ sheetLengthM: '6', kgPerSheet: '', kgPerBar: '0,7' });
  assert.equal(fields.trong_luong_kg_cay, '0.7');
  assert.equal(fields.trong_luong_kg_tam, null);
});

test('client không gửi kg/Cây thì không ghi đè số đã lưu', () => {
  assert.equal('trong_luong_kg_cay' in save({ kgPerSheet: '12' }), false);
  assert.equal('trong_luong_kg_cay' in save({ kgPerSheet: '12' }, 'import'), false);
  assert.equal(save({ kgPerBar: '' }).trong_luong_kg_cay, null);
});

test('Excel: đọc cột kg/Cây; file mẫu cũ không có cột thì bỏ qua', async () => {
  const read = (rows: unknown[][]) => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Bang quy doi');
    return parseProductConversionExcel(new File([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], 'a.xlsx'));
  };
  const [added] = await read([['Mã amis', 'Trọng lượng (kg/Tấm)', 'Trọng lượng (kg/Cây)'], ['NEP H1', '', 0.7]]);
  assert.equal(added.kgPerBar, '0.7');
  assert.equal(added.kgPerSheet, '');
  const [old] = await read([['Mã amis', 'Trọng lượng (kg/Tấm)'], ['STD06', 12.5]]);
  assert.equal(old.kgPerBar, undefined);
  assert.equal(old.kgPerSheet, '12.5');
});
