import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { updateMasterOrderProductionName, detectOrderLineWidthMismatch } from '../../src/utils/productProductionName';

// Exercise the payload's name resolver without loading the browser panel.
const source = readFileSync('src/features/don-hang/index.tsx', 'utf8');
const start = source.indexOf('const resolveProductionName =');
const end = source.indexOf('const withOrderTem =', start);
assert.ok(start > 0 && end > start);
const resolver = ts.transpileModule(source.slice(start, end), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 }
}).outputText;
const code = 'STD06-TRẮNG-2li*2.1m';
const name = 'Tấm nhựa đặc TRẮNG-2li (đm 1.9 li)-2.1m-30m-ECO';

function resolve(isCutLikeOrder: boolean, input = name) {
  const context = vm.createContext({
    updateMasterOrderProductionName, stripSouthTemSuffix: (value: string) => value,
    isCutLikeOrder, isDacLiField: false, dacDoLiFieldToken: '', doLiLine: '',
    catalogProductionName: name, productGroup: 'TP; PX Đặc',
    selectedProduct: { code }, productCode: code, productRegion: 'Miền Bắc',
    doLiDmValue: '', isSouthOrder: false, lineMang: undefined,
    isSongLine: false, enteredWidth: 1.82, widthDiffersForCode: true, input
  });
  return vm.runInContext(`${resolver}\nresolveProductionName(input)`, context) as string;
}

test('đơn thường giữ khổ 2.1m dù khổ ẩn còn 1.82m; lưu lại không đổi', () => {
  const result = resolve(false);
  assert.match(result, /2\.1m/);
  assert.doesNotMatch(result, /1\.82m/);
  assert.equal(detectOrderLineWidthMismatch(code, result), null);
  assert.equal(resolve(false, result), result);
});

test('đơn cắt vẫn được hạ khổ xuống 1.82m', () => {
  assert.match(resolve(true), /1\.82m/);
});

test('tên đã chọn sai thật vẫn bị kiểm tra khổ phát hiện', () => {
  assert.ok(detectOrderLineWidthMismatch(code, resolve(false, name.replace('2.1m', '1.82m'))));
});

test('thiếu tên không được fallback sang tên danh mục kể cả đơn cắt', () => {
  assert.equal(resolve(false, ''), '');
  assert.equal(resolve(true, ''), '');
});

test('đơn thường giữ nguyên tên hiển thị, không chuẩn hóa lại từ thông số ẩn', () => {
  const displayed = 'Tấm nhựa đặc TRẮNG - 2li (đm 1.9 li) - 2.1m - 30m - SUN PC - NP';
  assert.equal(resolve(false, displayed), displayed);
});

test('cả hai nhánh payload chỉ lấy tên từ dòng form', () => {
  const payload = source.slice(source.indexOf('export function orderProductLinesToPayload('), source.indexOf('function ', source.indexOf('export function orderProductLinesToPayload(') + 16));
  assert.equal((payload.match(/const rawTenSanXuat = line\.productionName\.trim\(\);/g) || []).length, 2);
  assert.doesNotMatch(payload, /productionIdName/);
});
