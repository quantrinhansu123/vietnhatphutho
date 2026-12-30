import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildOrderCustomerIndex,
  customersForTpLine,
  enrichLenhSxCustomers,
  filterLenhSxForTpInbound,
  mergeProductsFromLenhSx,
  soTronLineProductionName,
  tpInboundMachineMatches
} from '../../src/features/phieu-xuat-nhap-kho/thanhPhamInbound';

describe('tp inbound lệnh SX', () => {
  const machines = [
    { code: 'M01', name: 'Máy 01' },
    { code: 'M02', name: 'Máy 02' }
  ];

  const orders = [
    {
      orderCode: 'LSX-1',
      machine: 'Máy 01',
      startDate: '2026-09-22',
      endDate: '2026-09-22',
      lines: [
        { code: 'SP1', name: 'Tam A', unit: 'Tấm', quantity: 10 },
        { code: 'SP2', name: 'Tam B', unit: 'Tấm', quantity: 5 }
      ]
    },
    {
      orderCode: 'LSX-2',
      machine: 'M02',
      startDate: '2026-09-20',
      endDate: '2026-09-25',
      lines: [{ code: 'SP3', name: 'Cuon C', unit: 'Cuộn', quantity: 2 }]
    },
    {
      orderCode: 'LSX-3',
      machine: 'Máy 01',
      startDate: '2026-09-21',
      endDate: '2026-09-21',
      lines: [{ code: 'SP9', name: 'Khac', unit: 'Tấm', quantity: 1 }]
    }
  ];

  it('matches machine by name or code', () => {
    assert.equal(tpInboundMachineMatches('Máy 01', 'M01 · Máy 01', machines), true);
    assert.equal(tpInboundMachineMatches('M02', 'Máy 02', machines), true);
    assert.equal(tpInboundMachineMatches('Máy 01', 'Máy 02', machines), false);
  });

  it('filters lệnh SX by date + machine', () => {
    const filtered = filterLenhSxForTpInbound(orders, '2026-09-22', ['Máy 01'], machines);
    assert.deepEqual(
      filtered.map(order => order.orderCode),
      ['LSX-1']
    );

    const byRange = filterLenhSxForTpInbound(orders, '2026-09-22', ['Máy 02'], machines);
    assert.deepEqual(
      byRange.map(order => order.orderCode),
      ['LSX-2']
    );

    const multi = filterLenhSxForTpInbound(orders, '2026-09-22', ['Máy 01', 'Máy 02'], machines);
    assert.deepEqual(
      multi.map(order => order.orderCode).sort(),
      ['LSX-1', 'LSX-2']
    );
  });

  it('merges products from selected lệnh SX', () => {
    const merged = mergeProductsFromLenhSx([
      {
        ...orders[0],
        lines: [
          {
            code: 'SP1',
            name: 'Tam A',
            productionName: 'Tam A 0.1×2m',
            unit: 'Tấm',
            quantity: 10,
            weightKg: 20,
            areaM2: 5,
            lengthM: 30,
            kgPerUnit: 2,
            m2PerUnit: 0.5,
            mDaiPerUnit: 3
          },
          {
            code: 'SP2',
            name: 'Tam B',
            productionName: 'Tam B ghép',
            unit: 'Tấm',
            quantity: 5,
            weightKg: 5,
            areaM2: 1,
            lengthM: 5,
            kgPerUnit: 1,
            m2PerUnit: 0.2,
            mDaiPerUnit: 1
          }
        ]
      },
      {
        ...orders[0],
        orderCode: 'LSX-1b',
        lines: [
          {
            code: 'SP1',
            name: 'Tam A',
            productionName: 'Tam A 0.1×2m',
            unit: 'Tấm',
            quantity: 3,
            weightKg: 6,
            areaM2: 1.5,
            lengthM: 9,
            kgPerUnit: 2,
            m2PerUnit: 0.5,
            mDaiPerUnit: 3
          }
        ]
      }
    ]);
    assert.equal(merged.length, 2);
    const sp1 = merged.find(row => row.code === 'SP1');
    assert.equal(sp1?.quantity, 13);
    assert.equal(sp1?.productionName, 'Tam A 0.1×2m');
    assert.equal(sp1?.weightKg, 26);
    assert.equal(sp1?.areaM2, 6.5);
    assert.equal(sp1?.lengthM, 39);
  });

  it('không gộp cùng mã khác tên ghép (2 variant mét cắt khác nhau)', () => {
    const merged = mergeProductsFromLenhSx([
      {
        orderCode: 'LSX-A',
        machine: 'Máy 01',
        startDate: '2026-09-22',
        endDate: '2026-09-22',
        lines: [
          {
            code: 'SP1',
            name: 'Tam A',
            productionName: 'Tam A - 6m',
            unit: 'Tấm',
            quantity: 100,
            weightKg: 500,
            kgPerUnit: 5
          }
        ]
      },
      {
        orderCode: 'LSX-B',
        machine: 'Máy 01',
        startDate: '2026-09-22',
        endDate: '2026-09-22',
        lines: [
          {
            code: 'SP1',
            name: 'Tam A',
            productionName: 'Tam A - 8m',
            unit: 'Tấm',
            quantity: 50,
            weightKg: 300,
            kgPerUnit: 6
          }
        ]
      }
    ]);
    assert.equal(merged.length, 2);
    const v6m = merged.find(row => row.productionName === 'Tam A - 6m');
    const v8m = merged.find(row => row.productionName === 'Tam A - 8m');
    assert.equal(v6m?.quantity, 100);
    assert.equal(v6m?.weightKg, 500);
    assert.equal(v6m?.kgPerUnit, 5);
    assert.equal(v8m?.quantity, 50);
    assert.equal(v8m?.weightKg, 300);
    assert.equal(v8m?.kgPerUnit, 6);
  });

  it('không gộp cùng mã + tên ghép nhưng khác hệ số 1 SP', () => {
    const merged = mergeProductsFromLenhSx([
      {
        orderCode: 'LSX-A',
        machine: 'Máy 01',
        startDate: '2026-09-22',
        endDate: '2026-09-22',
        lines: [
          { code: 'SP1', name: 'Tam A', productionName: 'Tam A', unit: 'Tấm', quantity: 10, weightKg: 50, kgPerUnit: 5 }
        ]
      },
      {
        orderCode: 'LSX-B',
        machine: 'Máy 01',
        startDate: '2026-09-22',
        endDate: '2026-09-22',
        lines: [
          { code: 'SP1', name: 'Tam A', productionName: 'Tam A', unit: 'Tấm', quantity: 10, weightKg: 60, kgPerUnit: 6 }
        ]
      }
    ]);
    assert.equal(merged.length, 2);
  });
});

it('khách hàng theo dòng lệnh SX: tra đơn hàng gốc, tách dòng cùng SP khác khách', () => {
  const index = buildOrderCustomerIndex([
    { ma_don_hang: 'DH070', khach_hang: 'CH Cường Loan', san_pham: [{ ma_sp: 'A1', san_pham_id: 'p1' }] },
    {
      ma_don_hang: 'DH071',
      khach_hang: 'Nhiều khách',
      san_pham: [
        { ma_sp: 'A1', san_pham_id: 'p2', khach_hang: 'Anh Hoàn' },
        { ma_sp: 'B1', san_pham_id: 'p3', khach_hang: 'Anh Nam' }
      ]
    }
  ]);
  const orders = enrichLenhSxCustomers(
    [
      {
        orderCode: 'LSX-DH070-DH071', machine: 'M1', startDate: '2026-12-04', orderRefs: ['DH070', 'DH071'],
        lines: [
          { code: 'A1', name: 'A1', unit: 'Tấm', quantity: 5, orderRef: 'DH070', productId: 'p1' },
          { code: 'A1', name: 'A1', unit: 'Tấm', quantity: 3, orderRef: 'DH071', productId: 'p2' },
          { code: 'B1', name: 'B1', unit: 'Tấm', quantity: 2, orderRef: 'DH071' }
        ]
      }
    ],
    index
  );
  assert.deepEqual(orders[0].lines.map(line => line.customer), ['CH Cường Loan', 'Anh Hoàn', 'Anh Nam']);
  const merged = mergeProductsFromLenhSx(orders);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged.map(row => row.customer).sort(), ['Anh Hoàn', 'Anh Nam', 'CH Cường Loan']);
  assert.deepEqual(customersForTpLine(orders, { code: 'A1' }).sort(), ['Anh Hoàn', 'CH Cường Loan']);
  assert.deepEqual(customersForTpLine(orders, { code: 'B1' }), ['Anh Nam']);
});

it('nạp từ sổ trộn giữ tên sản xuất của từng dòng, không lấy tên danh mục theo mã', () => {
  const ma_sp = 'STD05-TRÀ-5li*1.22m';
  const catalog = { name: 'Tấm nhựa đặc TRÀ-5li-1.22m', productionName: 'Tấm nhựa đặc TRÀ-5li (đm 4.7 li)-1.22m-30m-ECO' };
  const names = [
    'Tấm nhựa đặc TRÀ-5li (đm 4.7 li)-1.22m-30m-ECO',
    'Tấm nhựa đặc TRÀ-5li (đm 4.7 li)-1.22m-3.56m-ECO Màu Vàng MVKH',
    'Tấm nhựa đặc TRÀ-5li (đm 4.7 li)-1.22m-3.67m-ECO Màu Vàng MVKH'
  ];
  assert.deepEqual(names.map(ten_sp => soTronLineProductionName({ ma_sp, ten_sp }, undefined, catalog)), names);
  // Sổ trộn thiếu tên (hoặc chỉ có mã): lấy tên dòng lệnh SX, rồi mới tới danh mục.
  assert.equal(soTronLineProductionName({ ma_sp, ten_sp: '' }, { productionName: names[1] }, catalog), names[1]);
  assert.equal(soTronLineProductionName({ ma_sp, ten_sp: ma_sp }, undefined, catalog), catalog.productionName);
  assert.equal(soTronLineProductionName({ ma_sp, ten_sp: ma_sp }), ma_sp);
});
