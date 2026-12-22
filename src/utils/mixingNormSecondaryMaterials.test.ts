import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeNhomVatTuPhuKey,
  resolveWorkshopType,
  workshopPxShortLabel,
  collectWorkshopPxLabels,
  calcAuxiliaryWeight,
  getAllowedSecondaryGroups,
  formatMixingNormSlipName,
  buildMixingNormRevisionName,
  getMixingNormRevisionNumber,
  hasMixingNormMaterialWeightChanges,
  stripMixingNormRevisionSuffix,
  pickPreferredMainMaterials,
  pickPreferredSecondaryMaterials
} from './mixingNormAuxiliary.ts';

test('normalizeNhomVatTuPhuKey chuan hoa dung cac nhom vat tu phu', () => {
  assert.equal(normalizeNhomVatTuPhuKey('Băng Dính'), 'Băng Dính');
  assert.equal(normalizeNhomVatTuPhuKey('bang keo'), 'Băng Dính');
  assert.equal(normalizeNhomVatTuPhuKey('Bạt Dọc'), 'Bạt Dọc');
  assert.equal(normalizeNhomVatTuPhuKey('Bạt Bọc'), 'Bạt Dọc');
  assert.equal(normalizeNhomVatTuPhuKey('bat boc'), 'Bạt Dọc');
  assert.equal(normalizeNhomVatTuPhuKey('Màng'), 'Màng');
  assert.equal(normalizeNhomVatTuPhuKey('Tem'), 'Tem');
  assert.equal(normalizeNhomVatTuPhuKey('Mực In'), 'Mực In');
  assert.equal(normalizeNhomVatTuPhuKey('Kẹp Sắt'), 'Kẹp Sắt');
  assert.equal(normalizeNhomVatTuPhuKey('Dây Đai'), 'Dây Đai');
  assert.equal(normalizeNhomVatTuPhuKey('Dung Môi'), 'Dung Môi');
});

test('workshopPxShortLabel hien Thi Dac Rong Song', () => {
  assert.equal(workshopPxShortLabel('TP; PX Đặc'), 'Đặc');
  assert.equal(workshopPxShortLabel('TP; PX Rỗng'), 'Rỗng');
  assert.equal(workshopPxShortLabel('TP; PX Sóng'), 'Sóng');
  assert.equal(workshopPxShortLabel('Tấm nhựa đặc màu trắng'), 'Đặc');
  assert.equal(workshopPxShortLabel('Tấm nhựa rỗng màu trắng'), 'Rỗng');
  assert.equal(workshopPxShortLabel('NHỰA SÓNG'), 'Sóng');
  assert.equal(workshopPxShortLabel(''), '');
  assert.deepEqual(
    collectWorkshopPxLabels(['TP; PX Rỗng', 'TP; PX Đặc', 'TP; PX Sóng', 'TP; PX Đặc']),
    ['Sóng', 'Đặc', 'Rỗng']
  );
});

test('resolveWorkshopType nhan dien dung phan xuong', () => {
  assert.equal(resolveWorkshopType('TP; PX Rộng'), 'rong');
  assert.equal(resolveWorkshopType('TP; PX Đặc'), 'dac');
  assert.equal(resolveWorkshopType('TP; PX Sóng'), 'song');
  assert.equal(resolveWorkshopType('Khac'), 'unknown');
});

test('allowed groups den tu Bat Doc', () => {
  assert.deepEqual(getAllowedSecondaryGroups('rong'), ['Băng Dính', 'Màng', 'Tem']);
  assert.deepEqual(getAllowedSecondaryGroups('dac'), ['Tem', 'Băng Dính', 'Bạt Dọc', 'Màng', 'Kẹp Sắt', 'Dây Đai']);
  assert.deepEqual(getAllowedSecondaryGroups('song'), ['Tem', 'Băng Dính', 'Bạt Dọc', 'Mực In', 'Dung Môi']);
});

test('calcAuxiliaryWeight tinh dung cho TP; PX Rong', () => {
  assert.equal(calcAuxiliaryWeight('rong', 'Băng Dính', 'Cuộn', 10), 5);
  assert.equal(calcAuxiliaryWeight('rong', 'Tem', 'Cái', 100), 0.23);
  assert.equal(calcAuxiliaryWeight('rong', 'Màng', 'kg', 50), 50);
});

test('calcAuxiliaryWeight tinh dung cho TP; PX Dac', () => {
  assert.equal(calcAuxiliaryWeight('dac', 'Băng Dính', 'Cuộn', 10), 4);
  assert.equal(calcAuxiliaryWeight('dac', 'Tem', 'Cái', 100), 0.13);
  assert.equal(calcAuxiliaryWeight('dac', 'Bạt Dọc', 'kg', 12.5), 12.5);
  assert.equal(calcAuxiliaryWeight('dac', 'Dây Đai', 'kg', 3), 3);
});

test('calcAuxiliaryWeight tinh dung cho TP; PX Song', () => {
  assert.equal(calcAuxiliaryWeight('song', 'Băng Dính', 'Cuộn', 10), 4);
  assert.equal(calcAuxiliaryWeight('song', 'Tem', 'Cái', 100), 0.13);
  assert.equal(calcAuxiliaryWeight('song', 'Mực In', 'kg', 5), 5);
});

test('formatMixingNormSlipName ghep ten phieu ban dau', () => {
  assert.equal(
    formatMixingNormSlipName('Máy Đặc 1', 'LSX-001'),
    'PTĐM - Máy Đặc 1 - LSX-001'
  );
  assert.equal(
    formatMixingNormSlipName('Máy 2', 'LSX-002'),
    'PTĐM - Máy 2 - LSX-002'
  );
  assert.equal(
    formatMixingNormSlipName('', 'LSX-002'),
    'PTĐM - LSX-002'
  );
  assert.equal(
    formatMixingNormSlipName('Máy 2', 'LSX-001, LSX-002'),
    'PTĐM - Máy 2 - LSX-001 - LSX-002'
  );
  assert.equal(formatMixingNormSlipName('', ''), 'PTĐM');
});

test('ten lich su dinh muc luon dung ten goc va so lan thay doi', () => {
  const baseName = 'PTĐM - Máy 2 - LSX-002';
  assert.equal(buildMixingNormRevisionName(baseName, 1), `${baseName} - tỷ lệ 1`);
  assert.equal(buildMixingNormRevisionName(`${baseName} - tỷ lệ 1`, 2), `${baseName} - tỷ lệ 2`);
  assert.equal(stripMixingNormRevisionSuffix(`${baseName} - tỷ lệ 12`), baseName);
  assert.equal(getMixingNormRevisionNumber(`${baseName} - tỷ lệ 12`), 12);
});

test('chi thay doi trong luong NVL moi bat co tao lich su', () => {
  const before = [{
    san_pham_id: 'sp-1',
    ma_sp: 'SP01',
    chi_tiet: [{ material_id: 'nvl-1', ma_nvl: 'NVL01', gia_tri: 10, don_vi: 'kg', khoi_luong: 10, tong_khoi_luong: 100 }]
  }];
  const metadataOnly = [{
    ...before[0],
    ten_sp: 'Tên mới'
  }];
  const changedWeight = [{
    ...before[0],
    nvl: [{ material_id: 'nvl-1', ma_nvl: 'NVL01', gia_tri: 11, don_vi: 'kg', khoi_luong: 11, tong_khoi_luong: 110 }],
    chi_tiet: undefined
  }];
  assert.equal(hasMixingNormMaterialWeightChanges(before, metadataOnly), false);
  assert.equal(hasMixingNormMaterialWeightChanges(before, changedWeight), true);
});

test('thay doi trong luong NVL phu bat co tao lich su', () => {
  const before = [{
    loai: 'nvl_phu',
    san_pham_id: 'sp-1',
    nvl_phu: [{ material_id: 'nvl-phu-1', gia_tri: 10, don_vi: 'Cuộn', khoi_luong: 5, tong_khoi_luong: 5 }]
  }];
  const after = [{
    ...before[0],
    nvl_phu: [{ material_id: 'nvl-phu-1', gia_tri: 12, don_vi: 'Cuộn', khoi_luong: 6, tong_khoi_luong: 6 }]
  }];
  assert.equal(hasMixingNormMaterialWeightChanges(before, after), true);
});

test('doi SP, hao hut, so luong, ghi chu thi giu nguyen ty le; doi NVL moi tao ty le moi', () => {
  const nvl = [
    { material_id: 'a', ma_nvl: 'A', ten_nvl_san_xuat: 'Hạt A', gia_tri: 75, don_vi: 'kg', khoi_luong: 75, tong_khoi_luong: 750 },
    { material_id: 'b', ma_nvl: 'B', ten_nvl_san_xuat: 'Hạt B', gia_tri: 25, don_vi: 'kg', khoi_luong: 25, tong_khoi_luong: 250 }
  ];
  const phu = [{ material_id: 'p', ma_nvl: 'BDT', gia_tri: 10, don_vi: 'Cuộn', nhom_vthh: 'TP; PX Đặc', khoi_luong: 4, tong_khoi_luong: 4 }];
  const before = [
    { ma_sp: 'SP1', san_pham_id: 'std', dinh_luong_coi: 100, chi_tiet: nvl },
    { loai: 'nvl_phu', ma_sp: 'SP1', san_pham_id: 'std', nvl_phu: phu }
  ];
  const changed = (main: object[], secondary: object[] = phu) => hasMixingNormMaterialWeightChanges(before, [
    { ma_sp: 'SP1, SP2', san_pham_ids: ['eco', 'x'], dinh_luong_coi: 100, nvl: main },
    { loai: 'nvl_phu', ma_sp: 'SP1, SP2', san_pham_ids: ['eco', 'x'], nvl_phu: secondary }
  ] as never);
  // Tổng KG và KL tính lại, đổi thứ tự dòng, tên NVL trong danh mục đổi: vẫn cùng tỷ lệ.
  assert.equal(changed([...nvl].reverse().map(line => ({ ...line, tong_khoi_luong: line.tong_khoi_luong * 1.13 }))), false);
  assert.equal(changed(nvl.map(line => ({ ...line, ten_nvl_san_xuat: `${line.ten_nvl_san_xuat} mới` }))), false);
  assert.equal(changed(nvl, [{ ...phu[0], khoi_luong: 5, tong_khoi_luong: 5 }]), false);
  // Sửa giá trị, thay NVL, thêm / bớt NVL chính hoặc phụ.
  assert.equal(changed([{ ...nvl[0], gia_tri: 74 }, nvl[1]]), true);
  assert.equal(changed([{ ...nvl[0], material_id: 'c', ma_nvl: 'C', ten_nvl_san_xuat: 'Hạt C' }, nvl[1]]), true);
  assert.equal(changed([nvl[0]]), true);
  assert.equal(changed(nvl, [{ ...phu[0], gia_tri: 12 }]), true);
  assert.equal(changed(nvl, [...phu, { material_id: 'q', ma_nvl: 'TEM', gia_tri: 1 }]), true);
  assert.equal(changed(nvl, []), true);
});

test('phieu cu nhap NVL theo % mo ra doi sang kg thi khong tao ty le moi', () => {
  const before = [{ ma_sp: 'SP1', dinh_luong_coi: 110.125, chi_tiet: [{ material_id: 'a', gia_tri: 59.02, don_vi: '%' }] }];
  const after = [{ ma_sp: 'SP1', dinh_luong_coi: 110.125, nvl: [{ material_id: 'a', gia_tri: 64.9957, don_vi: 'kg' }] }];
  assert.equal(hasMixingNormMaterialWeightChanges(before, after), false);
});

test('mergeNormMaterialLines: Bang Dinh va Tem cung VTHH thi gop, khac VTHH thi tach rieng; NVL phu khac luon gop', async () => {
  const { mergeNormMaterialLines } = await import('./warehouseNormMerge.ts');
  const catalog = [
    { code: 'BD5', name: 'Băng dính 5cm', unit: 'Cuộn', nhomVatTuPhu: 'Băng Dính', phanLoai: 'Nguyên vật liệu phụ' },
    { code: 'TEM01', name: 'Tem nhãn', unit: 'Cái', nhomVatTuPhu: 'Tem', phanLoai: 'Nguyên vật liệu phụ' },
    { code: 'MQ01', name: 'Màng quấn PE', unit: 'Cuộn', nhomVatTuPhu: 'Màng', phanLoai: 'Nguyên vật liệu phụ' }
  ];

  const source = {
    machine: 'Máy Nẹp 1',
    record: {
      chi_tiet: [
        {
          loai: 'nvl_phu',
          nvl_phu: [
            // SP 1: Băng dính TP; PX Rỗng (10 cuộn, 5kg)
            { ma_nvl: 'BD5', ten_nvl: 'Băng dính 5cm', gia_tri: 10, tong_khoi_luong: 5, nhom_vthh: 'TP; PX Rỗng' },
            // SP 1: Tem TP; PX Rỗng (100 cái, 0.23kg)
            { ma_nvl: 'TEM01', ten_nvl: 'Tem nhãn', gia_tri: 100, tong_khoi_luong: 0.23, nhom_vthh: 'TP; PX Rỗng' },
            // SP 1: Màng quấn (2 cuộn, 10kg)
            { ma_nvl: 'MQ01', ten_nvl: 'Màng quấn PE', gia_tri: 2, tong_khoi_luong: 10 }
          ]
        },
        {
          loai: 'nvl_phu',
          nvl_phu: [
            // SP 2: Băng dính CÙNG VTHH TP; PX Rỗng (15 cuộn, 7.5kg) -> PHẢI GỘP VỚI SP 1
            { ma_nvl: 'BD5', ten_nvl: 'Băng dính 5cm', gia_tri: 15, tong_khoi_luong: 7.5, nhom_vthh: 'TP; PX Rỗng' },
            // SP 2: Màng quấn (3 cuộn, 15kg) -> PHẢI GỘP VỚI SP 1
            { ma_nvl: 'MQ01', ten_nvl: 'Màng quấn PE', gia_tri: 3, tong_khoi_luong: 15 }
          ]
        },
        {
          loai: 'nvl_phu',
          nvl_phu: [
            // SP 3: Băng dính KHÁC VTHH (TP; PX Đặc) (8 cuộn, 3.2kg) -> KHÔNG ĐƯỢC GỘP VỚI RỖNG, PHẢI THÀNH DÒNG RIÊNG
            { ma_nvl: 'BD5', ten_nvl: 'Băng dính 5cm', gia_tri: 8, tong_khoi_luong: 3.2, nhom_vthh: 'TP; PX Đặc' },
            // SP 3: Tem CÙNG VTHH TP; PX Rỗng (50 cái, 0.115kg) -> PHẢI GỘP VỚI SP 1
            { ma_nvl: 'TEM01', ten_nvl: 'Tem nhãn', gia_tri: 50, tong_khoi_luong: 0.115, nhom_vthh: 'TP; PX Rỗng' }
          ]
        }
      ]
    }
  };

  const lines = mergeNormMaterialLines([source as any], catalog as any);

  // Mong muốn:
  // 1. Dòng BD5 (TP; PX Rỗng): gộp SP 1 (10) + SP 2 (15) = 25 cuộn, 12.5kg, normWeightPerUnitKg = 0.5
  // 2. Dòng BD5 (TP; PX Đặc): riêng SP 3 = 8 cuộn, 3.2kg, normWeightPerUnitKg = 0.4
  // 3. Dòng TEM01 (TP; PX Rỗng): gộp SP 1 (100) + SP 3 (50) = 150 cái, normWeightPerUnitKg = 0.0023
  // 4. Dòng MQ01: gộp SP 1 (2) + SP 2 (3) = 5 cuộn, 25kg, nhomVthh = ''

  assert.equal(lines.length, 4, `Phải có đúng 4 dòng, nhưng có ${lines.length}`);

  const bdRong = lines.find(l => l.code === 'BD5' && l.nhomVthh === 'TP; PX Rỗng');
  assert.ok(bdRong, 'Phải có dòng Băng dính TP; PX Rỗng');
  assert.equal(bdRong.documentQuantity, 25);
  assert.equal(bdRong.normWeightKg, 12.5);
  assert.equal(bdRong.normWeightPerUnitKg, 0.5);

  const bdDac = lines.find(l => l.code === 'BD5' && l.nhomVthh === 'TP; PX Đặc');
  assert.ok(bdDac, 'Phải có dòng Băng dính TP; PX Đặc tách riêng');
  assert.equal(bdDac.documentQuantity, 8);
  assert.equal(bdDac.normWeightKg, 3.2);
  assert.equal(bdDac.normWeightPerUnitKg, 0.4);

  const temRong = lines.find(l => l.code === 'TEM01' && l.nhomVthh === 'TP; PX Rỗng');
  assert.ok(temRong, 'Phải có dòng Tem TP; PX Rỗng');
  assert.equal(temRong.documentQuantity, 150);
  assert.equal(temRong.normWeightPerUnitKg, 0.0023);

  const mangQuan = lines.find(l => l.code === 'MQ01');
  assert.ok(mangQuan, 'Phải có dòng Màng quấn gộp');
  assert.equal(mangQuan.documentQuantity, 5);
  assert.equal(mangQuan.normWeightKg, 25);
  assert.equal(mangQuan.nhomVthh, '', 'NVL phụ khác không mang nhomVthh');
});

test('mergeNormMaterialLines gop theo ma va ten san xuat, khong theo material_id hay ten NVL', async () => {
  const { mergeNormMaterialLines } = await import('./warehouseNormMerge.ts');
  const catalog = [
    { id: 'material-a', code: 'BD02', name: 'Bang dinh A', productionName: 'Bang dinh SX A', unit: 'Cuon', nhomVatTuPhu: 'Bang Dinh' },
    { id: 'material-b', code: 'BD02', name: 'Bang dinh B', productionName: 'Bang dinh SX B', unit: 'Cuon', nhomVatTuPhu: 'Bang Dinh' },
    { id: 'material-c', code: 'BD02', name: 'Ten khac', productionName: 'Bang dinh SX A', unit: 'Cuon', nhomVatTuPhu: 'Bang Dinh' }
  ];
  const source = {
    machine: 'May 1',
    record: {
      chi_tiet: [{
        loai: 'nvl_phu',
        nvl_phu: [
          { material_id: 'material-a', ma_nvl: 'BD02', gia_tri: 1, tong_khoi_luong: 0.5, nhom_vthh: 'TP; PX Rong' },
          { material_id: 'material-a', ma_nvl: 'BD02', gia_tri: 2, tong_khoi_luong: 1, nhom_vthh: 'TP; PX Rong' },
          { material_id: 'material-b', ma_nvl: 'BD02', gia_tri: 4, tong_khoi_luong: 2, nhom_vthh: 'TP; PX Rong' },
          { material_id: 'material-c', ma_nvl: 'BD02', gia_tri: 5, tong_khoi_luong: 2.5, nhom_vthh: 'TP; PX Rong' }
        ]
      }]
    }
  };

  const lines = mergeNormMaterialLines([source as any], catalog as any);
  assert.equal(lines.length, 2);
  assert.equal(lines.find(line => line.productionName === 'Bang dinh SX A')?.documentQuantity, 8);
  assert.equal(lines.find(line => line.productionName === 'Bang dinh SX A')?.normWeightKg, 4);
  assert.equal(lines.find(line => line.productionName === 'Bang dinh SX B')?.documentQuantity, 4);
});

test('mergeAuxiliaryWarehouseLines cong SL, trong luong va chi tach Bang Dinh/Tem theo VTHH', async () => {
  const { mergeAuxiliaryWarehouseLines } = await import('./warehouseNormMerge.ts');
  const base = {
    code: 'BD02',
    name: 'Bang dinh VN xanh',
    unit: 'Cuon',
    unitPrice: 10,
    materialClass: 'nvl_phu' as const,
    machine: 'May 1',
    auxiliaryGroup: 'Bang Dinh'
  };
  const lines = mergeAuxiliaryWarehouseLines([
    { ...base, materialId: 'material-a', quantity: 1, documentQuantity: 1, weightKg: 0.5, lineAmount: 10, nhomVthh: 'TP; PX Rong' },
    { ...base, materialId: 'material-a', quantity: 2, documentQuantity: 2, weightKg: 1, lineAmount: 20, nhomVthh: 'TP; PX Rỗng' },
    { ...base, materialId: 'material-a', quantity: 4, documentQuantity: 4, weightKg: 1.6, lineAmount: 40, nhomVthh: 'TP; PX Dac' },
    // Cùng tên + cùng giá + cùng VTHH nhưng khác materialId -> VẪN GỘP (quy tắc tên+giá)
    { ...base, materialId: 'material-b', quantity: 8, documentQuantity: 8, weightKg: 4, lineAmount: 80, nhomVthh: 'TP; PX Rong' }
  ]);

  assert.equal(lines.length, 2);
  const mergedRong = lines.find(line => line.nhomVthh === 'TP; PX Rỗng');
  assert.equal(mergedRong?.quantity, 11);
  assert.equal(mergedRong?.documentQuantity, 11);
  assert.equal(mergedRong?.weightKg, 5.5);
  assert.equal(mergedRong?.lineAmount, 110);
  assert.equal(mergedRong?.unitPrice, 10);
});

test('mergeAuxiliaryWarehouseLines tach khi khac gia hoac khac DVT', async () => {
  const { mergeAuxiliaryWarehouseLines } = await import('./warehouseNormMerge.ts');
  const base = {
    code: 'M01',
    name: 'Mang PE',
    unit: 'Cuon',
    materialClass: 'nvl_phu' as const,
    machine: 'May 1',
    auxiliaryGroup: 'Mang'
  };
  const lines = mergeAuxiliaryWarehouseLines([
    { ...base, quantity: 2, documentQuantity: 2, unitPrice: 5, lineAmount: 10, weightKg: 2 },
    // Cùng tên nhưng khác giá -> TÁCH
    { ...base, quantity: 3, documentQuantity: 3, unitPrice: 6, lineAmount: 18, weightKg: 3 },
    // Cùng tên + cùng giá nhưng khác ĐVT -> TÁCH
    { ...base, unit: 'kg', quantity: 1, documentQuantity: 1, unitPrice: 5, lineAmount: 5, weightKg: 1 }
  ]);

  assert.equal(lines.length, 3);
});

test('mergeAuxiliaryWarehouseLines bo qua VTHH voi NVL phu khac', async () => {
  const { mergeAuxiliaryWarehouseLines } = await import('./warehouseNormMerge.ts');
  const lines = mergeAuxiliaryWarehouseLines([
    { materialId: 'film-a', code: 'M01', name: 'Mang', unit: 'kg', quantity: 2, documentQuantity: 2, unitPrice: 5, lineAmount: 10, materialClass: 'nvl_phu' as const, machine: 'May 1', auxiliaryGroup: 'Mang', nhomVthh: 'TP; PX Rong', weightKg: 2 },
    { materialId: 'film-a', code: 'M01', name: 'Mang', unit: 'kg', quantity: 3, documentQuantity: 3, unitPrice: 5, lineAmount: 15, materialClass: 'nvl_phu' as const, machine: 'May 1', auxiliaryGroup: 'Mang', nhomVthh: 'TP; PX Dac', weightKg: 3 }
  ]);

  assert.equal(lines.length, 1);
  assert.equal(lines[0]?.quantity, 5);
  assert.equal(lines[0]?.weightKg, 5);
  assert.equal(lines[0]?.nhomVthh, undefined);
});

test('pickPreferredMainMaterials lay moi kho, trung thi uu tien chinh > phu > pc', () => {
  const row = (
    id: string,
    warehouse: string,
    phanLoai = 'Nguyên vật liệu chính',
    productionName = 'Hat SX'
  ) => ({
    id,
    code: 'NVL-01',
    name: 'Hạt nhựa',
    productionName,
    warehouse,
    phanLoai
  });

  const picked = pickPreferredMainMaterials([
    row('pc', 'Kho PC'),
    row('phu', 'Kho NVL Phụ'),
    row('chinh', 'Kho NVL Chính'),
    row('other', 'Kho NVL'),
    row('aux', 'Kho NVL Phụ', 'Nguyên vật liệu phụ'),
    row('only-pc', 'Kho PC', 'Nguyên vật liệu chính', 'Loai khac'),
    row('only-other', 'Kho thành phẩm', 'Nguyên vật liệu chính', 'Chi co kho khac')
  ]);

  const byProduction = new Map(picked.map(item => [item.productionName, item.id]));
  assert.equal(byProduction.get('Hat SX'), 'chinh');
  assert.equal(byProduction.get('Loai khac'), 'only-pc');
  assert.equal(byProduction.get('Chi co kho khac'), 'only-other');
  assert.equal(picked.some(item => item.phanLoai !== 'Nguyên vật liệu chính'), false);

  const withoutChinh = pickPreferredMainMaterials([
    row('pc', 'kho pc'),
    row('phu', 'kho nvl phu')
  ]);
  assert.equal(withoutChinh[0]?.id, 'phu');
});

test('pickPreferredSecondaryMaterials lay moi kho, trung thi uu tien phu > chinh > pc', () => {
  const row = (
    id: string,
    warehouse: string,
    phanLoai = 'Nguyên vật liệu phụ',
    productionName = 'Mang SX'
  ) => ({
    id,
    code: 'NVL-02',
    name: 'Màng PE',
    productionName,
    warehouse,
    phanLoai
  });

  const picked = pickPreferredSecondaryMaterials([
    row('pc', 'Kho PC'),
    row('chinh', 'Kho NVL Chính'),
    row('phu', 'Kho NVL Phụ'),
    row('other', 'Kho NVL'),
    row('main', 'Kho NVL Chính', 'Nguyên vật liệu chính'),
    row('only-chinh', 'Kho NVL Chính', 'Nguyên vật liệu phụ', 'Loai khac')
  ]);

  const byProduction = new Map(picked.map(item => [item.productionName, item.id]));
  assert.equal(byProduction.get('Mang SX'), 'phu');
  assert.equal(byProduction.get('Loai khac'), 'only-chinh');
  assert.equal(picked.some(item => item.phanLoai !== 'Nguyên vật liệu phụ'), false);

  const withoutPhu = pickPreferredSecondaryMaterials([
    row('pc', 'Kho PC'),
    row('chinh', 'Kho NVL Chính')
  ]);
  assert.equal(withoutPhu[0]?.id, 'chinh');
});

