import { describe, expect, it } from 'vitest';
import {
  buildProductDetailLedgerRows,
  normalizeSlipDate,
  type LedgerMovement
} from '../../src/features/san-pham/ProductDetailLedger';

function movement(partial: Partial<LedgerMovement> & Pick<LedgerMovement, 'id' | 'loai' | 'ngay_phieu' | 'so_luong'>): LedgerMovement {
  return {
    ma_phieu: partial.ma_phieu || partial.id,
    don_vi: 'kg',
    so_m_dai: null,
    so_m2: null,
    trong_luong_kg: null,
    don_gia: null,
    thanh_tien: null,
    ten_kho: 'Kho thành phẩm',
    ly_do: '',
    ghi_chu: '',
    may: '',
    ca: '',
    khach_hang: '',
    ...partial
  };
}

describe('productDetailLedger', () => {
  it('normalizeSlipDate accepts ISO and VN formats', () => {
    expect(normalizeSlipDate('2026-12-03')).toBe('2026-12-03');
    expect(normalizeSlipDate('3/12/2026')).toBe('2026-12-03');
    expect(normalizeSlipDate('03/12/2026')).toBe('2026-12-03');
  });

  it('builds opening, movement and total rows with running balance', () => {
    const rows = buildProductDetailLedgerRows({
      movements: [
        movement({
          id: '1',
          loai: 'xuat',
          ngay_phieu: '2026-12-01',
          ma_phieu: 'XK1',
          so_luong: 100,
          ly_do: 'Xuất bán',
          thanh_tien: 1000
        }),
        movement({
          id: '2',
          loai: 'nhap',
          ngay_phieu: '2026-12-02',
          ma_phieu: 'NK1',
          so_luong: 50,
          ly_do: 'Nhập SX',
          thanh_tien: 500
        }),
        movement({
          id: '0',
          loai: 'nhap',
          ngay_phieu: '2026-11-20',
          ma_phieu: 'NK0',
          so_luong: 200,
          thanh_tien: 2000
        })
      ],
      monthStr: '2026-12',
      openingQty: 1000,
      openingQtyDvc: null,
      openingValue: null,
      unit: 'kg',
      mainUnit: 'm',
      conversion: null
    });

    expect(rows[0]).toMatchObject({
      kind: 'opening',
      dienGiai: 'Số dư đầu kỳ',
      ton: { qty: 1200 }
    });
    expect(rows[1]).toMatchObject({
      kind: 'movement',
      soChungTu: 'XK1',
      dienGiai: 'Xuất bán',
      xuat: { qty: 100 },
      ton: { qty: 1100 }
    });
    expect(rows[2]).toMatchObject({
      kind: 'movement',
      soChungTu: 'NK1',
      nhap: { qty: 50 },
      ton: { qty: 1150 }
    });
    expect(rows[rows.length - 1]).toMatchObject({
      kind: 'total',
      nhap: { qty: 50 },
      xuat: { qty: 100 },
      ton: { qty: 1150 }
    });
  });
});
