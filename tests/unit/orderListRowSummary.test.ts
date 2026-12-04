/**
 * Unit test helper tóm tắt 1 dòng bảng danh sách /don-hang:
 * npx tsx --test tests/unit/orderListRowSummary.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOrderRowCustomer,
  formatOrderRowProducts,
  formatOrderRowQuantity
} from '../../src/features/don-hang/orderListRowSummary';
import type { OrderProductLine } from '../../src/features/_shared/orderRecordHelpers';

function makeLine(partial: Partial<OrderProductLine> = {}): OrderProductLine {
  return {
    productCode: 'SP01',
    productName: 'Tấm Poly đặc',
    productionName: 'Tấm Poly đặc 2li',
    unit: 'Tấm',
    quantity: '5',
    note: '',
    ...partial
  };
}

describe('don-hang — formatOrderRowCustomer', () => {
  it('trả về khách hàng chung cho đơn thường', () => {
    const result = formatOrderRowCustomer(
      { orderType: 'Đơn bán', customer: 'Công ty An Phát' },
      [makeLine({ customer: 'Khách dòng 1' })]
    );
    assert.equal(result, 'Công ty An Phát');
  });

  it('gộp tên khách duy nhất theo từng dòng cho đơn cắt lẻ', () => {
    const result = formatOrderRowCustomer(
      { orderType: 'Đơn cắt lẻ miền Bắc', customer: 'Chung cũ' },
      [
        makeLine({ customer: 'Khách A' }),
        makeLine({ customer: 'Khách B' }),
        makeLine({ customer: 'Khách A' })
      ]
    );
    assert.equal(result, 'Khách A, Khách B');
  });

  it('fallback khách chung khi đơn cắt lẻ cũ chưa có khách theo dòng', () => {
    const result = formatOrderRowCustomer(
      { orderType: 'Đơn cắt lẻ', customer: 'Khách Cũ' },
      [makeLine({ customer: '' }), makeLine({ customer: '-' })]
    );
    assert.equal(result, 'Khách Cũ');
  });

  it('trả về "-" khi không có thông tin khách hàng', () => {
    assert.equal(formatOrderRowCustomer({ orderType: 'Đơn bán', customer: '-' }, []), '-');
  });
});

describe('don-hang — formatOrderRowProducts', () => {
  it('trả về count = 0 khi đơn không có dòng sản phẩm', () => {
    assert.deepEqual(formatOrderRowProducts([]), {
      count: 0,
      preview: '-',
      tooltip: ''
    });
  });

  it('hiển thị tóm tắt 1 dòng và tooltip đầy đủ nhiều dòng', () => {
    const result = formatOrderRowProducts([
      makeLine({ stt: 1, productCode: 'STD02', productionName: 'Đặc 2li 1.22m', quantity: '5', unit: 'Tấm' }),
      makeLine({ stt: 2, productCode: 'STS06', productionName: 'Sóng 6mm', quantity: '10', unit: 'Cuộn' })
    ]);
    assert.equal(result.count, 2);
    assert.equal(result.preview, 'Đặc 2li 1.22m');
    assert.equal(
      result.tooltip,
      '1. STD02 - Đặc 2li 1.22m (5 Tấm)\n2. STS06 - Sóng 6mm (10 Cuộn)'
    );
  });
});

describe('don-hang — formatOrderRowQuantity', () => {
  it('hiển thị tổng SL kèm đơn vị khi tất cả dòng dùng chung 1 ĐVT', () => {
    const result = formatOrderRowQuantity(
      { quantity: '15' },
      [makeLine({ quantity: '5', unit: 'Tấm' }), makeLine({ quantity: '10', unit: 'Tấm' })]
    );
    assert.equal(result, '15 Tấm');
  });

  it('chỉ hiển thị số lượng khi các dòng có nhiều ĐVT khác nhau', () => {
    const result = formatOrderRowQuantity(
      { quantity: '15' },
      [makeLine({ quantity: '5', unit: 'Tấm' }), makeLine({ quantity: '10', unit: 'Cuộn' })]
    );
    assert.equal(result, '15');
  });

  it('tự cộng dồn SL từng dòng khi order.quantity trống', () => {
    const result = formatOrderRowQuantity(
      { quantity: '-' },
      [makeLine({ quantity: '4.5', unit: 'Tấm' }), makeLine({ quantity: '5.5', unit: 'Tấm' })]
    );
    assert.equal(result, '10 Tấm');
  });

  it('trả về "-" khi tổng SL <= 0 hoặc không hợp lệ', () => {
    assert.equal(formatOrderRowQuantity({ quantity: '-' }, []), '-');
    assert.equal(formatOrderRowQuantity({ quantity: '0' }, [makeLine({ quantity: '0' })]), '-');
  });
});
