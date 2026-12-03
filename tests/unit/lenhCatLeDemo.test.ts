import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatLeDemoArgsFromSavedLine,
  buildCatLeDemoModel,
  type CatLeDemoLineInput,
  type CatLeDemoPreviewInput
} from '../../src/features/lenh-cat-le/demoModel';
import {
  buildCatLeSanPhamLine,
  computeCatLe,
  normalizeCatLeSanPhamList,
  suggestCatLePlan,
  type CatLeMother
} from '../../src/features/lenh-cat-le/logic';

const dh043Mother: CatLeMother = {
  maSp: 'STS02-XANH-1.2Li-NP',
  tenSp: 'NHỰA SÓNG XDT - 11 SÓNG - 1.2li - (đm 9.5 kg/6m) - 4m - NP',
  donVi: 'Tấm',
  kg1: 6.3332,
  a1: 4.32, // 1.08 × 4
  l1: 4,
  tenGoc: 'NHỰA SÓNG',
  doLi: '1.2li',
  doLiDm: '',
  doDayM: '1.08',
  doDaiM: '4',
  mang: '',
  hangPhe: 'hàng-NP',
  maAmis: 'STS02-XANH-1.2li-NP',
  moTaTem: ''
};

function makeLine(overrides: Partial<CatLeDemoLineInput> = {}): CatLeDemoLineInput {
  return {
    amisCode: 'STS02-XANH-1.2li-NP',
    productionName: 'NHỰA SÓNG XDT - 11 SÓNG - 1.2li - (đm 9.5 kg/6m) - 1m - NP',
    productName: 'Tấm nhựa sóng Standart màu xanh da trời 1.2li-NP',
    unit: 'Tấm',
    mDaiText: '1',
    khoRongText: '',
    doLiDmText: '',
    conCanText: '1',
    orderCode: 'DH043',
    ...overrides
  };
}

function buildReadyArgs(args: {
  mother: CatLeMother;
  nhomVthh?: string;
  w2: number;
  l2: number;
  desiredConQty: number;
  doLiMoi?: string | null;
  allowIdentical?: boolean;
  lineOverrides?: Partial<CatLeDemoLineInput>;
}) {
  const { mother, w2, l2, desiredConQty, doLiMoi = null, allowIdentical = false } = args;
  const nhomVthh = args.nhomVthh || 'TP; PX Sóng';
  const plan = suggestCatLePlan(mother, { w2, l2, desiredConQty, doLiMoi, allowIdentical });
  const result = computeCatLe(
    mother,
    { w2, l2, qty: plan.mothers, pieces: plan.pieces, doLiMoi },
    { nhomVthh, allowIdentical }
  );
  const built = buildCatLeSanPhamLine({
    mother,
    nhomVthh,
    qty: plan.mothers,
    w2,
    l2,
    doLiMoi,
    pieces: plan.pieces,
    allowIdentical
  });
  const line = makeLine({
    amisCode: mother.maAmis || mother.maSp,
    productionName: built.san_pham_cat_1.ten_sp,
    productName: mother.tenGoc,
    unit: mother.donVi,
    mDaiText: String(l2),
    khoRongText: Math.abs(w2 - mother.a1 / mother.l1) > 1e-6 ? String(w2) : '',
    conCanText: String(desiredConQty),
    ...args.lineOverrides
  });
  const preview: CatLeDemoPreviewInput = {
    mother,
    nhomVthh,
    w2,
    l2,
    qty: plan.mothers,
    pieces: plan.pieces,
    result,
    error: ''
  };
  return { line, preview, built };
}

describe('lenh-cat-le demoModel — hướng dẫn khi thiếu hoặc lỗi đầu vào', () => {
  it('dòng trống trả ready=false với sourcePreview=null và checklist theo form Miền / Số lượng *', () => {
    const model = buildCatLeDemoModel({
      line: makeLine({
        amisCode: '',
        productionName: '',
        productName: '',
        mDaiText: '',
        conCanText: '',
        orderCode: '',
        region: 'slBac'
      }),
      preview: {
        mother: null,
        nhomVthh: '',
        w2: null,
        l2: null,
        qty: 0,
        pieces: 1,
        result: null,
        error: ''
      },
      built: null
    });

    assert.equal(model.ready, false);
    if (!model.ready) {
      assert.equal(model.sourcePreview, null);
      assert.equal(model.checklist.find(c => c.key === 'source')?.status, 'missing');
      assert.equal(model.checklist.find(c => c.key === 'length')?.status, 'missing');
      assert.equal(model.checklist.find(c => c.key === 'width')?.status, 'ok');
      assert.equal(model.checklist.find(c => c.key === 'qty')?.status, 'missing');
      assert.match(model.summaryMessage, /thiếu/i);
      const joined = [...model.checklist.map(c => `${c.label} ${c.detail}`), ...model.tips].join(' ');
      assert.doesNotMatch(joined, /Bắc \/ Trung \/ Nam/);
      assert.match(joined, /Mã AMIS nguồn \*/);
      assert.match(joined, /Dài cắt \(m\) \*/);
      assert.match(joined, /Số lượng \*/);
    }
  });

  it('đã có tấm nguồn nhưng thiếu Số lượng * hoặc chưa chọn Miền vẫn giữ sourcePreview để vẽ Trước cắt', () => {
    const missingQty = buildCatLeDemoModel({
      line: makeLine({ mDaiText: '1', conCanText: '', region: '' }),
      preview: {
        mother: dh043Mother,
        nhomVthh: 'TP; PX Sóng',
        w2: 1.08,
        l2: 1,
        qty: 0,
        pieces: 1,
        result: null,
        error: 'Chọn Miền và nhập Số lượng.'
      },
      built: null
    });

    assert.equal(missingQty.ready, false);
    if (!missingQty.ready) {
      assert.ok(missingQty.sourcePreview);
      assert.equal(missingQty.sourcePreview.widthM, 1.08);
      assert.equal(missingQty.sourcePreview.lengthM, 4);
      assert.equal(missingQty.checklist.find(c => c.key === 'source')?.status, 'ok');
      const qtyItem = missingQty.checklist.find(c => c.key === 'qty');
      assert.equal(qtyItem?.status, 'missing');
      assert.match(qtyItem?.detail || '', /Miền/);
      assert.match(qtyItem?.detail || '', /Số lượng \*/);
    }
  });

  it('đã có tấm nguồn nhưng thiếu kg chuẩn (kg1=0) bổ sung checklist Tổng KG (nhập)', () => {
    const noKgMother: CatLeMother = { ...dh043Mother, kg1: 0 };
    const noKg = buildCatLeDemoModel({
      line: makeLine({ mDaiText: '1', conCanText: '2', region: 'slBac', tongKgText: '' }),
      preview: {
        mother: noKgMother,
        nhomVthh: 'TP; PX Sóng',
        w2: 1.08,
        l2: 1,
        qty: 1,
        pieces: 4,
        result: null,
        error: 'Dòng nguồn thiếu kg 1 SP — nhập kg cân thực tế của SP cắt.'
      },
      built: null
    });

    assert.equal(noKg.ready, false);
    if (!noKg.ready) {
      assert.ok(noKg.sourcePreview);
      assert.equal(noKg.sourcePreview.kgPerUnit, 0);
      const weightItem = noKg.checklist.find(c => c.key === 'weight');
      assert.ok(weightItem);
      assert.equal(weightItem.status, 'missing');
      assert.match(weightItem.label, /Tổng KG \(nhập\)/);
    }
  });

  it('thiếu Dài (m) hoặc SL (tổng) hoặc kích thước vượt nguồn báo lỗi cụ thể', () => {
    const overLen = buildCatLeDemoModel({
      line: makeLine({ mDaiText: '6', khoRongText: '2.5', conCanText: '' }),
      preview: {
        mother: dh043Mother,
        nhomVthh: 'TP; PX Sóng',
        w2: 2.5,
        l2: 6,
        qty: 0,
        pieces: 1,
        result: null,
        error: 'Khổ mới lớn hơn khổ nguồn — không cắt được.'
      },
      built: null
    });

    assert.equal(overLen.ready, false);
    if (!overLen.ready) {
      assert.equal(overLen.checklist.find(c => c.key === 'source')?.status, 'ok');
      assert.equal(overLen.checklist.find(c => c.key === 'length')?.status, 'error');
      assert.equal(overLen.checklist.find(c => c.key === 'width')?.status, 'error');
      assert.equal(overLen.checklist.find(c => c.key === 'qty')?.status, 'missing');
      assert.match(overLen.summaryMessage, /Khổ mới lớn hơn khổ nguồn/);
    }
  });
});

describe('lenh-cat-le demoModel — các phương án cắt', () => {
  it('DH043 (san_pham_mb 1.08×4m, cắt 1m, SL=1): 1 finished + 3 surplus_cut, 3 đường cắt dọc, bảo toàn m² & kg', () => {
    const args = buildReadyArgs({
      mother: dh043Mother,
      w2: 1.08,
      l2: 1,
      desiredConQty: 1,
      allowIdentical: true
    });
    const model = buildCatLeDemoModel(args);

    assert.equal(model.ready, true);
    if (model.ready) {
      assert.equal(model.kieuCat, 'cat_tam');
      assert.equal(model.source.widthM, 1.08);
      assert.equal(model.source.lengthM, 4);
      assert.equal(model.source.qty, 1);
      assert.equal(model.target.piecesPerSheet, 4);
      assert.equal(model.target.slCat, 1);
      assert.equal(model.target.slDu, 3);
      assert.equal(model.pieces.length, 4);
      assert.equal(model.pieces.filter(p => p.kind === 'finished').length, 1);
      assert.equal(model.pieces.filter(p => p.kind === 'surplus_cut').length, 3);
      assert.equal(model.cuts.length, 3);
      assert.deepEqual(
        model.cuts.map(c => [c.axis, c.x1]),
        [
          ['vertical', 1],
          ['vertical', 2],
          ['vertical', 3]
        ]
      );
      assert.equal(model.conservation.totalInM2, 4.32);
      assert.equal(model.conservation.totalOutM2, 4.32);
      assert.equal(model.conservation.totalInKg, 6.333);
      assert.equal(model.conservation.totalOutKg, 6.332);
    }
  });

  it('cat_tam có đuôi thừa: 4m cắt 1.5m (SL=1) → 2 miếng 1.5m + 1 remnant_1 1m, 2 đường cắt', () => {
    const args = buildReadyArgs({
      mother: dh043Mother,
      w2: 1.08,
      l2: 1.5,
      desiredConQty: 1
    });
    const model = buildCatLeDemoModel(args);

    assert.equal(model.ready, true);
    if (model.ready) {
      assert.equal(model.kieuCat, 'cat_tam');
      assert.equal(model.pieces.length, 3);
      assert.deepEqual(
        model.pieces.map(p => [p.kind, p.lengthM]),
        [
          ['finished', 1.5],
          ['surplus_cut', 1.5],
          ['remnant_1', 1]
        ]
      );
      assert.equal(model.cuts.length, 2);
      assert.deepEqual(
        model.cuts.map(c => c.x1),
        [1.5, 3]
      );
      assert.equal(model.conservation.totalInM2, 4.32);
      assert.equal(model.conservation.totalOutM2, 4.32);
    }
  });

  it('xe_kho: 2.1×6m xẻ 1m (SL=1) → 2 dải 1×6m + 1 remnant_1 0.1×6m, 2 đường cắt ngang', () => {
    const mother21x6: CatLeMother = {
      maSp: 'ECR02-XANH-10li-6m',
      tenSp: 'Tấm nhựa rỗng màu XDT - 10li - 2.1m - 6m - ECO',
      donVi: 'Tấm',
      kg1: 18.5,
      a1: 12.6,
      l1: 6,
      tenGoc: 'Tấm nhựa rỗng màu XDT',
      doLi: '10li',
      doLiDm: '',
      doDayM: '2.1m',
      doDaiM: '6m',
      mang: 'ECO',
      hangPhe: '',
      maAmis: 'ECR02-XANH-10li-6m'
    };
    const args = buildReadyArgs({
      mother: mother21x6,
      nhomVthh: 'TP; PX Rỗng',
      w2: 1,
      l2: 6,
      desiredConQty: 1
    });
    const model = buildCatLeDemoModel(args);

    assert.equal(model.ready, true);
    if (model.ready) {
      assert.equal(model.kieuCat, 'xe_kho');
      assert.equal(model.pieces.length, 3);
      assert.deepEqual(
        model.pieces.map(p => [p.kind, Math.round(p.widthM * 1000) / 1000]),
        [
          ['finished', 1],
          ['surplus_cut', 1],
          ['remnant_1', 0.1]
        ]
      );
      assert.equal(model.cuts.length, 2);
      assert.deepEqual(
        model.cuts.map(c => [c.axis, c.y1]),
        [
          ['horizontal', 1],
          ['horizontal', 2]
        ]
      );
      assert.equal(model.conservation.totalInM2, 12.6);
      assert.equal(model.conservation.totalOutM2, 12.6);
    }
  });

  it('ca_hai: 1.08×4m cắt 0.8×1.5m → 2 đường cắt + 3 miếng (finished, remnant_1, remnant_2) khớp m²', () => {
    const args = buildReadyArgs({
      mother: dh043Mother,
      w2: 0.8,
      l2: 1.5,
      desiredConQty: 1
    });
    const model = buildCatLeDemoModel(args);

    assert.equal(model.ready, true);
    if (model.ready) {
      assert.equal(model.kieuCat, 'ca_hai');
      assert.equal(model.cuts.length, 2);
      assert.deepEqual(
        model.cuts.map(c => [c.axis, c.x1, c.y1, c.x2, c.y2]),
        [
          ['horizontal', 0, 0.8, 4, 0.8],
          ['vertical', 1.5, 0, 1.5, 0.8]
        ]
      );
      assert.equal(model.pieces.length, 3);
      const finished = model.pieces.find(p => p.kind === 'finished');
      const r1 = model.pieces.find(p => p.kind === 'remnant_1');
      const r2 = model.pieces.find(p => p.kind === 'remnant_2');
      assert.ok(finished && r1 && r2);
      assert.equal(finished.widthM, 0.8);
      assert.equal(finished.lengthM, 1.5);
      assert.equal(Math.round(r1.widthM * 1000) / 1000, 0.28);
      assert.equal(r1.lengthM, 4);
      assert.equal(r2.widthM, 0.8);
      assert.equal(r2.lengthM, 2.5);
      assert.equal(model.conservation.totalInM2, 4.32);
      assert.equal(model.conservation.totalOutM2, 4.32);
    }
  });

  it('keptIdentical và doi_li không có đường cắt, chỉ có 1 miếng', () => {
    const identical = buildCatLeDemoModel(
      buildReadyArgs({
        mother: dh043Mother,
        w2: 1.08,
        l2: 4,
        desiredConQty: 1,
        allowIdentical: true
      })
    );
    assert.equal(identical.ready, true);
    if (identical.ready) {
      assert.equal(identical.keptIdentical, true);
      assert.equal(identical.cuts.length, 0);
      assert.equal(identical.pieces.length, 1);
      assert.equal(identical.pieces[0].kind, 'finished');
    }

    const doiLi = buildCatLeDemoModel(
      buildReadyArgs({
        mother: dh043Mother,
        w2: 1.08,
        l2: 4,
        desiredConQty: 1,
        doLiMoi: '1.0'
      })
    );
    assert.equal(doiLi.ready, true);
    if (doiLi.ready) {
      assert.equal(doiLi.kieuCat, 'doi_li');
      assert.equal(doiLi.cuts.length, 0);
      assert.equal(doiLi.pieces.length, 1);
      assert.equal(doiLi.pieces[0].doLi, '1li');
      assert.equal(doiLi.conservation.thicknessChanged, true);
    }
  });

  it('nhiều tấm nguồn có cắt dư (xuất 2 tấm, 4 TP/tấm, cần 5 TP): chuyển standard vs last', () => {
    const readyArgs = buildReadyArgs({
      mother: dh043Mother,
      w2: 1.08,
      l2: 1,
      desiredConQty: 5,
      allowIdentical: true
    });

    const lastModel = buildCatLeDemoModel({ ...readyArgs, sheetMode: 'last' });
    assert.equal(lastModel.ready, true);
    if (lastModel.ready) {
      assert.equal(lastModel.source.qty, 2);
      assert.equal(lastModel.target.slRa, 8);
      assert.equal(lastModel.target.slCat, 5);
      assert.equal(lastModel.target.slDu, 3);
      assert.equal(lastModel.hasDistinctLastSheet, true);
      assert.equal(lastModel.activeSheetMode, 'last');
      assert.equal(lastModel.pieces.filter(p => p.kind === 'finished').length, 1);
      assert.equal(lastModel.pieces.filter(p => p.kind === 'surplus_cut').length, 3);
    }

    const stdModel = buildCatLeDemoModel({ ...readyArgs, sheetMode: 'standard' });
    assert.equal(stdModel.ready, true);
    if (stdModel.ready) {
      assert.equal(stdModel.activeSheetMode, 'standard');
      assert.equal(stdModel.pieces.filter(p => p.kind === 'finished').length, 4);
      assert.equal(stdModel.pieces.filter(p => p.kind === 'surplus_cut').length, 0);
    }
  });
});

describe('lenh-cat-le demoModel — xem demo từ phiếu đã lưu (buildCatLeDemoArgsFromSavedLine)', () => {
  it('dựng lại đúng demo cat_tam, xe_kho, ca_hai và phân biệt Dự kiến vs Thực tế', () => {
    const catTamLine = buildCatLeSanPhamLine({
      mother: dh043Mother,
      nhomVthh: 'TP; PX Sóng',
      qty: 1,
      w2: 1.08,
      l2: 1.5,
      pieces: 2,
      allowIdentical: true
    });
    const plannedArgs = buildCatLeDemoArgsFromSavedLine(catTamLine, {
      lineIndex: 0,
      ngayCat: '2026-11-28',
      trangThai: 'moi'
    });
    assert.equal(plannedArgs.ledger.dataMode, 'planned');
    const plannedModel = buildCatLeDemoModel(plannedArgs);
    assert.equal(plannedModel.ready, true);
    if (plannedModel.ready) {
      assert.equal(plannedModel.kieuCat, 'cat_tam');
      assert.equal(plannedModel.cuts.length, 2);
      assert.equal(plannedModel.conservation.totalInM2, 4.32);
    }

    const mother21x6: CatLeMother = {
      maSp: 'ECR02-XANH-10li-6m',
      tenSp: 'Tấm nhựa rỗng màu XDT - 10li - 2.1m - 6m - ECO',
      donVi: 'Tấm',
      kg1: 18.5,
      a1: 12.6,
      l1: 6,
      tenGoc: 'Tấm nhựa rỗng màu XDT',
      doLi: '10li',
      doLiDm: '',
      doDayM: '2.1m',
      doDaiM: '6m',
      mang: 'ECO',
      hangPhe: '',
      maAmis: 'ECR02-XANH-10li-6m'
    };
    const caHaiLine = buildCatLeSanPhamLine({
      mother: mother21x6,
      nhomVthh: 'TP; PX Rỗng',
      qty: 1,
      w2: 1,
      l2: 4.5
    });
    const partialArgs = buildCatLeDemoArgsFromSavedLine(caHaiLine, {
      lineIndex: 0,
      ngayCat: '2026-11-28',
      trangThai: 'moi',
      khoActions: { '0:nguon': { ma_phieu: 'PX-1', kho: 'Kho Rỗng' } }
    });
    assert.equal(partialArgs.ledger.dataMode, 'partial_actual');
    const caHaiModel = buildCatLeDemoModel(partialArgs);
    assert.equal(caHaiModel.ready, true);
    if (caHaiModel.ready) {
      assert.equal(caHaiModel.kieuCat, 'ca_hai');
      assert.equal(caHaiModel.pieces.length, 3);
    }

    const xeKhoLine = buildCatLeSanPhamLine({
      mother: mother21x6,
      nhomVthh: 'TP; PX Rỗng',
      qty: 1,
      w2: 1,
      l2: 6,
      pieces: 2
    });
    const actualArgs = buildCatLeDemoArgsFromSavedLine(xeKhoLine, {
      lineIndex: 0,
      ngayCat: '2026-11-28',
      trangThai: 'hoan_thanh',
      khoActions: {
        '0:nguon': { ma_phieu: 'PX-9', kho: 'Kho Rỗng' },
        '0:cat_1': { ma_phieu: 'PN-9', kho: 'Kho Rỗng' },
        '0:cat_2': { ma_phieu: 'PN-10', kho: 'Kho Rỗng' }
      }
    });
    assert.equal(actualArgs.ledger.dataMode, 'actual');
    const xeKhoModel = buildCatLeDemoModel(actualArgs);
    assert.equal(xeKhoModel.ready, true);
    if (xeKhoModel.ready) {
      assert.equal(xeKhoModel.kieuCat, 'xe_kho');
      assert.equal(xeKhoModel.cuts.length, 2);
    }
  });

  it('bản ghi cũ thiếu kích thước trả ready=false rõ ràng, không bịa kích thước', () => {
    const legacyLine = normalizeCatLeSanPhamList([
      {
        san_pham_nguon: { ma_sp: 'OLD-1', ten_sp: 'Hàng cũ thiếu quy cách', so_luong: 1 },
        san_pham_cat_1: { ten_sp: 'Cắt cũ' }
      }
    ])[0];
    const args = buildCatLeDemoArgsFromSavedLine(legacyLine, { lineIndex: 0 });
    const model = buildCatLeDemoModel(args);
    assert.equal(model.ready, false);
    if (!model.ready) {
      assert.match(model.summaryMessage, /thiếu kích thước/i);
    }
  });
});
