/**
 * Unit test helper chọn nhiều đơn cắt lẻ bằng checkbox trong Lệnh cắt lẻ:
 * npx tsx --test tests/unit/lenhCatLeOrderSelection.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearSelectedCutOrders,
  reconcileSelectedCutOrderIds,
  selectMultipleCutOrders,
  toggleSelectedCutOrder,
  type LineWithSourceOrder,
  type OrderWithLines
} from '../../src/features/lenh-cat-le/cutOrderSelection';

interface TestLine extends LineWithSourceOrder {
  key: string;
  orderCode: string;
  productCode: string;
  note?: string;
}

interface TestOrder extends OrderWithLines {
  orderCode: string;
  products: Array<{ code: string }>;
}

let seq = 0;
const createBlankLine = (): TestLine => ({
  key: `blank-${++seq}`,
  orderCode: '',
  productCode: ''
});

const isBlank = (line: TestLine): boolean => !line.orderCode && !line.productCode;

const buildLinesForOrder = (order: TestOrder): TestLine[] =>
  order.products.map((product, index) => ({
    key: `${order.id}-line-${index}`,
    sourceOrderId: order.id,
    orderCode: order.orderCode,
    productCode: product.code
  }));

const order1: TestOrder = {
  id: 'o1',
  orderCode: 'DH046',
  products: [{ code: 'SP-A' }, { code: 'SP-B' }]
};
const order2: TestOrder = {
  id: 'o2',
  orderCode: 'DH040',
  products: [{ code: 'SP-C' }]
};
const orderEmpty: TestOrder = {
  id: 'o3',
  orderCode: 'DH999',
  products: []
};

const ordersById = new Map<string, TestOrder>([
  [order1.id, order1],
  [order2.id, order2],
  [orderEmpty.id, orderEmpty]
]);

describe('lenh-cat-le — toggleSelectedCutOrder', () => {
  it('tick đơn đầu tiên thay thế dòng trống mặc định bằng toàn bộ SP của đơn', () => {
    const res = toggleSelectedCutOrder({
      currentIds: [],
      currentLines: [createBlankLine()],
      targetOrderId: 'o1',
      ordersById,
      isBlank,
      buildLinesForOrder,
      createBlankLine
    });

    assert.equal(res.error, '');
    assert.deepEqual(res.nextIds, ['o1']);
    assert.equal(res.nextLines.length, 2);
    assert.deepEqual(
      res.nextLines.map(line => [line.sourceOrderId, line.orderCode, line.productCode]),
      [
        ['o1', 'DH046', 'SP-A'],
        ['o1', 'DH046', 'SP-B']
      ]
    );
  });

  it('tick thêm đơn thứ hai giữ nguyên chỉnh sửa trên đơn thứ nhất và dòng nhập tay', () => {
    const manualLine: TestLine = { key: 'manual-1', orderCode: '', productCode: 'MANUAL-X' };
    const editedFirstLine: TestLine = {
      key: 'o1-line-0',
      sourceOrderId: 'o1',
      orderCode: 'DH046',
      productCode: 'SP-A',
      note: 'Đã chỉnh tay'
    };

    const res = toggleSelectedCutOrder({
      currentIds: ['o1'],
      currentLines: [manualLine, editedFirstLine],
      targetOrderId: 'o2',
      ordersById,
      isBlank,
      buildLinesForOrder,
      createBlankLine
    });

    assert.equal(res.error, '');
    assert.deepEqual(res.nextIds, ['o1', 'o2']);
    assert.equal(res.nextLines.length, 3);
    assert.equal(res.nextLines[0].productCode, 'MANUAL-X');
    assert.equal(res.nextLines[1].note, 'Đã chỉnh tay');
    assert.deepEqual([res.nextLines[2].sourceOrderId, res.nextLines[2].productCode], ['o2', 'SP-C']);
  });

  it('bỏ tick một đơn chỉ xóa dòng thuộc đơn đó, giữ lại đơn khác và dòng nhập tay', () => {
    const lines: TestLine[] = [
      { key: 'manual-1', orderCode: '', productCode: 'MANUAL-X' },
      { key: 'o1-0', sourceOrderId: 'o1', orderCode: 'DH046', productCode: 'SP-A' },
      { key: 'o1-1', sourceOrderId: 'o1', orderCode: 'DH046', productCode: 'SP-B' },
      { key: 'o2-0', sourceOrderId: 'o2', orderCode: 'DH040', productCode: 'SP-C' }
    ];

    const res = toggleSelectedCutOrder({
      currentIds: ['o1', 'o2'],
      currentLines: lines,
      targetOrderId: 'o1',
      ordersById,
      isBlank,
      buildLinesForOrder,
      createBlankLine
    });

    assert.equal(res.error, '');
    assert.deepEqual(res.nextIds, ['o2']);
    assert.deepEqual(
      res.nextLines.map(line => line.productCode),
      ['MANUAL-X', 'SP-C']
    );
  });

  it('bỏ tick đơn cuối cùng (không còn dòng nào) thì khôi phục 1 dòng trống', () => {
    const lines: TestLine[] = [
      { key: 'o1-0', sourceOrderId: 'o1', orderCode: 'DH046', productCode: 'SP-A' }
    ];

    const res = toggleSelectedCutOrder({
      currentIds: ['o1'],
      currentLines: lines,
      targetOrderId: 'o1',
      ordersById,
      isBlank,
      buildLinesForOrder,
      createBlankLine
    });

    assert.equal(res.error, '');
    assert.deepEqual(res.nextIds, []);
    assert.equal(res.nextLines.length, 1);
    assert.equal(isBlank(res.nextLines[0]), true);
  });

  it('tick đơn chưa có sản phẩm trả lỗi tiếng Việt và giữ nguyên danh sách hiện tại', () => {
    const blank = createBlankLine();
    const res = toggleSelectedCutOrder({
      currentIds: [],
      currentLines: [blank],
      targetOrderId: 'o3',
      ordersById,
      isBlank,
      buildLinesForOrder,
      createBlankLine
    });

    assert.equal(res.error, 'Đơn cắt lẻ này chưa có sản phẩm.');
    assert.deepEqual(res.nextIds, []);
    assert.equal(res.nextLines.length, 1);
    assert.equal(res.nextLines[0].key, blank.key);
  });
});

describe('lenh-cat-le — selectMultipleCutOrders / clear / reconcile', () => {
  it('selectMultipleCutOrders thêm nhiều đơn cùng lúc, bỏ qua đơn đã chọn hoặc rỗng', () => {
    const existingLine: TestLine = {
      key: 'o1-0',
      sourceOrderId: 'o1',
      orderCode: 'DH046',
      productCode: 'SP-A'
    };

    const res = selectMultipleCutOrders({
      currentIds: ['o1'],
      currentLines: [existingLine, createBlankLine()],
      targetOrderIds: ['o1', 'o2', 'o3'],
      ordersById,
      isBlank,
      buildLinesForOrder
    });

    assert.deepEqual(res.nextIds, ['o1', 'o2']);
    assert.deepEqual(
      res.nextLines.map(line => [line.sourceOrderId, line.productCode]),
      [
        ['o1', 'SP-A'],
        ['o2', 'SP-C']
      ]
    );
  });

  it('clearSelectedCutOrders gỡ các dòng của đơn đã chọn, giữ dòng nhập tay hoặc khôi phục dòng trống', () => {
    const manualLine: TestLine = { key: 'manual-1', orderCode: '', productCode: 'MANUAL-X' };
    const selectedLine: TestLine = {
      key: 'o1-0',
      sourceOrderId: 'o1',
      orderCode: 'DH046',
      productCode: 'SP-A'
    };

    const keptManual = clearSelectedCutOrders({
      currentIds: ['o1'],
      currentLines: [manualLine, selectedLine],
      createBlankLine
    });
    assert.deepEqual(keptManual.nextIds, []);
    assert.deepEqual(keptManual.nextLines.map(line => line.productCode), ['MANUAL-X']);

    const resetBlank = clearSelectedCutOrders({
      currentIds: ['o1'],
      currentLines: [selectedLine],
      createBlankLine
    });
    assert.deepEqual(resetBlank.nextIds, []);
    assert.equal(resetBlank.nextLines.length, 1);
    assert.equal(isBlank(resetBlank.nextLines[0]), true);
  });

  it('reconcileSelectedCutOrderIds bỏ tick đơn khi toàn bộ dòng của đơn đó bị xóa khỏi form', () => {
    const remaining: TestLine[] = [
      { key: 'o2-0', sourceOrderId: 'o2', orderCode: 'DH040', productCode: 'SP-C' }
    ];
    assert.deepEqual(reconcileSelectedCutOrderIds(['o1', 'o2'], remaining), ['o2']);
  });
});
