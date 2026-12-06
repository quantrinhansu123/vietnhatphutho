import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { parsePercentInput } from '../../src/utils';
import { isCuonProduct, isTamProduct } from '../../src/features/_shared/orderHelpers';
import { truncateTo4Decimals } from '../../src/utils/weightTruncate';

const source = readFileSync('src/features/don-hang/index.tsx', 'utf8');
const ast = ts.createSourceFile('index.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const resolver = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'resolveOrderLineWeightPerProduct')!;
const context = vm.createContext({ parsePercentInput, isCuonProduct, isTamProduct, truncateTo4Decimals });
vm.runInContext(ts.transpileModule(resolver.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
const resolve = context.resolveOrderLineWeightPerProduct;

test('Tấm/Cuộn khớp Tổng KG hiện tại, bỏ TL/tấm cũ 1.6', () => {
  for (const unit of ['Tấm', 'Cuộn']) {
    assert.equal(resolve({ quantity: '1', tongKg: '163.4256', tlTam: '1.6', tlCuon: '163.4256' }, unit), 163.4256);
    assert.equal(resolve({ quantity: '2', tongKg: '326.8512', tlTam: '1.6' }, unit), 163.4256);
  }
});

test('KG nhập tay quyết định TL 1 SP, cắt đúng 4 số lẻ', () => {
  assert.equal(resolve({ quantity: '3', tongKg: '10', tlTam: '163.4256' }, 'Tấm'), 3.3333);
});

test('chưa nhập SL dùng đúng trọng lượng danh mục theo ĐVT', () => {
  const conversion = { trongLuongKgTam: 12.3456, trongLuongKgCuon: 163.4256 };
  assert.equal(resolve({ quantity: '0', tongKg: '' }, 'Tấm', conversion), 12.3456);
  assert.equal(resolve({ quantity: '', tongKg: '' }, 'Cuộn', conversion), 163.4256);
});

test('dòng lưu cũ chưa có Tổng KG giữ trọng lượng snapshot; thiếu hết thì để trống', () => {
  assert.equal(resolve({ quantity: '1', tongKg: '', tlTam: '8.1234' }, 'Tấm'), 8.1234);
  assert.equal(resolve({ quantity: '0', tongKg: '' }, 'Tấm'), null);
});
