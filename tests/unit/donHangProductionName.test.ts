import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  listProductionNamesByCode,
  matchOrderProductByCodeAndProductionName,
  type OrderProductOption
} from '../../src/features/_shared/orderHelpers';
import {
  appendSouthTemToProductionName,
  buildSouthTemSuffix
} from '../../src/features/_shared/orderHelpers';
import {
  buildOrderProductionName,
  replaceDoLiDmInProductionName,
  replaceDoLiTokenInProductionName
} from '../../src/utils/productProductionName';

function option(partial: Partial<OrderProductOption> & { id: string }): OrderProductOption {
  return {
    code: '',
    name: '',
    productionName: '',
    group: '',
    unit: 'Tấm',
    newCode: '',
    tenGhep: '',
    doDaiM: '',
    doDayM: '',
    doLiDm: '',
    ...partial
  };
}

const catalog: OrderProductOption[] = [
  option({ id: 'p1', code: 'STS06-5.0kg-NP', name: 'Tấm nhựa sóng Standar', productionName: 'NHỰA SÓNG TRẮNG - NP' }),
  option({ id: 'p2', code: 'STS06-5.0kg-NP', name: 'Tấm nhựa sóng Khác', productionName: 'NHỰA SÓNG TRẮNG - KHÁC' }),
  option({ id: 'p3', code: 'OTHER-01', name: 'Tấm khác', productionName: 'TÊN SX KHÁC' }),
  option({ id: 'np1', code: 'STD06-0.8li*1.22m-NP', name: 'Tấm nhựa đặc Standard phế', productionName: 'TRẮNG 8ZEM - 30m - STD' }),
  option({ id: 'np2', code: 'STD06-0.8li*1.22m-NP', name: 'Tấm nhựa đặc Standard phế', productionName: 'TRẮNG 8ZEM - 30m - SUN PC' }),
  option({ id: 'np3', code: 'STD06-0.8li*1.22m-NP', name: 'Tấm nhựa đặc Standard phế', productionName: 'TRẮNG 8ZEM - 30m - ECO' })
];

describe('don-hang — tên sản xuất theo mã AMIS', () => {
  it('hiện mọi tên SX của mã, không lọc theo Tên SP', () => {
    assert.deepEqual(listProductionNamesByCode(catalog, 'STS06-5.0kg-NP'), [
      'NHỰA SÓNG TRẮNG - KHÁC',
      'NHỰA SÓNG TRẮNG - NP'
    ]);
  });

  it('mã trống trả rỗng', () => {
    assert.deepEqual(listProductionNamesByCode(catalog, '  '), []);
  });

  it('chọn tên SX thuộc variant khác vẫn lưu đúng dòng danh mục', () => {
    const match = matchOrderProductByCodeAndProductionName(
      catalog,
      'STS06-5.0kg-NP',
      'NHỰA SÓNG TRẮNG - KHÁC',
      'p1',
      'Tấm nhựa sóng Standar'
    );
    assert.equal(match?.id, 'p2');
    assert.equal(match?.name, 'Tấm nhựa sóng Khác');
  });

  it('chọn lại đúng tên cũ giữ nguyên dòng đang chọn', () => {
    const dup: OrderProductOption[] = [
      ...catalog,
      option({ id: 'p4', code: 'STS06-5.0kg-NP', name: 'Tấm nhựa sóng Khác', productionName: 'NHỰA SÓNG TRẮNG - KHÁC' })
    ];
    const match = matchOrderProductByCodeAndProductionName(
      dup,
      'STS06-5.0kg-NP',
      'NHỰA SÓNG TRẮNG - KHÁC',
      'p4',
      'Tấm nhựa sóng Khác'
    );
    assert.equal(match?.id, 'p4');
  });

  it('tên SX không thuộc mã trả null để form không gán nhầm', () => {
    assert.equal(
      matchOrderProductByCodeAndProductionName(catalog, 'STS06-5.0kg-NP', 'TÊN KHÔNG TỒN TẠI', 'p1'),
      null
    );
    assert.equal(matchOrderProductByCodeAndProductionName(catalog, 'STS06-5.0kg-NP', '  '), null);
  });

  it('mã cũ đã đổi (không khớp danh mục): suy mã qua tên SX đang lưu, hiện đủ variant cùng mã', () => {
    assert.deepEqual(
      listProductionNamesByCode(catalog, 'STD06-0.8li*1.22r', 'TRẮNG 8ZEM - 30m - SUN PC'),
      ['TRẮNG 8ZEM - 30m - ECO', 'TRẮNG 8ZEM - 30m - STD', 'TRẮNG 8ZEM - 30m - SUN PC']
    );
  });

  it('mã cũ đã đổi: chọn variant suy ra đúng id dòng danh mục mới', () => {
    const match = matchOrderProductByCodeAndProductionName(
      catalog,
      'STD06-0.8li*1.22r',
      'TRẮNG 8ZEM - 30m - ECO',
      '',
      ''
    );
    assert.equal(match?.id, 'np3');
    assert.equal(match?.code, 'STD06-0.8li*1.22m-NP');
  });
});

describe('ô Độ li ĐM thay segment (đm n li), giữ độ li chính', () => {
  it('đặc: 1.2li - (đm 1.1 li) đổi ô thành 0.9 → (đm 0.9 li), 1.2li giữ nguyên', () => {
    const ten =
      'Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.2li - (đm 1.1 li) - 1.22m - 30m';
    const tenGhep = buildOrderProductionName(ten, {
      nhomVthh: 'TP; PX Đặc',
      doLiDm: '0.9',
      cutLengthM: 30
    });
    assert.match(tenGhep, /1\.2li/);
    assert.match(tenGhep, /\(đm 0\.9 li\)/);
    assert.doesNotMatch(tenGhep, /\(đm 1\.1 li\)/);
  });

  it('Ô Độ li ĐM (Đặc) đổi độ li chính, giữ (đm 1.1 li)', () => {
    assert.equal(
      replaceDoLiTokenInProductionName(
        'Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.2li - (đm 1.1 li) - 1.22m - 30m',
        '1.5li'
      ),
      'Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.5li - (đm 1.1 li) - 1.22m - 30m'
    );
  });

  it('Sóng định mức kg không ghi (Dán Tem) vào tên, chỉ giữ màu và 2 Đầu', () => {
    assert.equal(
      appendSouthTemToProductionName(
        'NHỰA SÓNG TRẮNG - 9 SÓNG - 1.5LI - (đm 12 kg/6m) - 2m - NP (Dán Tem 2li) Màu Hồng MVCC Dán Tem 2 Đầu',
        '2li',
        'Hồng',
        true,
        { omitTemLabel: true }
      ),
      'NHỰA SÓNG TRẮNG - 9 SÓNG - 1.5LI - (đm 12 kg/6m) - 2m - NP Màu Hồng MVCC Dán Tem 2 Đầu'
    );
    assert.equal(
      appendSouthTemToProductionName(
        'NHỰA SÓNG TRẮNG - 11 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 6m - NP (Dán Tem 1.5li) Màu Trắng MVPY',
        '1.5li',
        'Trắng',
        false,
        { omitTemLabel: true }
      ),
      'NHỰA SÓNG TRẮNG - 11 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 6m - NP Màu Trắng MVPY'
    );
  });

  it('Đã đổi (đm n li) theo tem thì tên chỉ giữ màu và 2 Đầu', () => {
    assert.equal(
      buildSouthTemSuffix('1.5li', 'Hồng', true, { omitTemLabel: true }),
      ' Màu Hồng MVCC Dán Tem 2 Đầu'
    );
    assert.equal(
      appendSouthTemToProductionName(
        'Tấm nhựa đặc màu TRẮNG - 2.2li - (đm 1.5 li) - 1.56m - 30m - ECO - OFF (Dán Tem 1.5li) Màu Hồng MVCC Dán Tem 2 Đầu',
        '1.5li',
        'Hồng',
        true,
        { omitTemLabel: true }
      ),
      'Tấm nhựa đặc màu TRẮNG - 2.2li - (đm 1.5 li) - 1.56m - 30m - ECO - OFF Màu Hồng MVCC Dán Tem 2 Đầu'
    );
  });

  it('Dán tem 1.5li đổi (đm …) thành (đm 1.5 li), giữ độ li chính 2.2li', () => {
    const tenTem = replaceDoLiDmInProductionName(
      'Tấm nhựa đặc màu TRẮNG - 2.2li - (đm 1.8 li) - 1.56m - 30m - ECO - OFF',
      '1.5 li'
    );
    assert.equal(
      tenTem,
      'Tấm nhựa đặc màu TRẮNG - 2.2li - (đm 1.5 li) - 1.56m - 30m - ECO - OFF'
    );
  });

  it('Lưu lại tên đã dán tem sai (li chính 1.5li) vẫn khôi phục li chính 2.2li từ cột độ li', () => {
    const repaired = buildOrderProductionName(
      'Tấm nhựa đặc màu TRẮNG - 1.5li - (đm 1.8 li) - 1.56m - 30m - ECO - OFF',
      { nhomVthh: 'TP; PX Đặc', mien: 'Miền Nam', doLi: '2.2li' }
    );
    assert.match(repaired, /-\s*2\.2li\s*-/);
    assert.doesNotMatch(repaired, /-\s*1\.5li\s*-/);
  });

  it('replaceDoLiDmInProductionName không đụng token độ li chính', () => {
    assert.equal(
      replaceDoLiDmInProductionName(
        'Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.2li - (đm 1.1 li) - 1.22m - 30m',
        '1.2',
        'li'
      ),
      'Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.2li - (đm 1.2 li) - 1.22m - 30m'
    );
  });
});
