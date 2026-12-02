import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_ELEMENT_NOTES,
  ELEMENT_LABELS,
  banGiaoLenhSxPersistence
} from '../../src/features/ban-giao-lenh-sx/annotations';
import {
  TARGET_CODE_LOCATIONS,
  formatElementCopyText,
  formatRegionCopyText
} from '../../src/features/ban-giao-lenh-sx/codeLocations';
import { BAN_GIAO_LENH_SX_STEPS_BY_VIEW } from '../../src/features/ban-giao-lenh-sx/guide';
import {
  DEMO_ORDERS,
  DEMO_STATUSES,
  LENH_SX_GUIDE_VIEWS,
  applyDemoAutofillLines,
  computeDemoPrintRow,
  createEmptyDemoLine,
  formatDemoOrderProductsSummary,
  getEligibleDemoOrders,
  mergeDemoOrderNotes,
  scaleDemoEntryLineQty,
  type LenhSxGuideView
} from '../../src/features/ban-giao-lenh-sx/views';

test('all 6 views have complete guide steps matching ELEMENT_LABELS, defaults and codeLocations', () => {
  const validViewIds = new Set<LenhSxGuideView>(LENH_SX_GUIDE_VIEWS.map(v => v.id));
  assert.equal(LENH_SX_GUIDE_VIEWS.length, 6);

  const defaultTargets = new Set(DEFAULT_ELEMENT_NOTES.map(item => item.target));

  for (const viewMeta of LENH_SX_GUIDE_VIEWS) {
    const steps = BAN_GIAO_LENH_SX_STEPS_BY_VIEW[viewMeta.id];
    assert.ok(Array.isArray(steps) && steps.length > 0, `View ${viewMeta.id} must define steps`);
    for (const step of steps) {
      assert.equal(step.view, viewMeta.id);
      assert.ok(ELEMENT_LABELS[step.target], `Missing ELEMENT_LABELS entry for ${step.target}`);
      assert.ok(defaultTargets.has(step.target), `Missing DEFAULT_ELEMENT_NOTES entry for ${step.target}`);
      assert.ok(TARGET_CODE_LOCATIONS[step.target], `Missing TARGET_CODE_LOCATIONS entry for ${step.target}`);
      if (step.actionView) {
        assert.ok(validViewIds.has(step.actionView), `Invalid actionView ${step.actionView}`);
      }
    }
  }
});

test('getEligibleDemoOrders excludes retail cut orders', () => {
  const eligible = getEligibleDemoOrders(DEMO_ORDERS);
  assert.ok(eligible.length >= 3);
  assert.equal(
    eligible.some(order => /cắt lẻ|cat le/i.test(order.orderType)),
    false
  );
  assert.equal(
    DEMO_ORDERS.some(order => order.orderCode === 'DH-CL-09' && /cắt lẻ/i.test(order.orderType)),
    true
  );
});

test('scaleDemoEntryLineQty truncates scaled KG/M2/M dài to 3 decimals without rounding', () => {
  const baseLine = {
    ...createEmptyDemoLine('scale'),
    quantity: '1',
    rateKgPerUnit: 1.3339,
    rateM2PerUnit: 2.6669,
    rateMDaiPerUnit: 3.9999
  };
  const scaled = scaleDemoEntryLineQty(baseLine, '1');
  assert.equal(scaled.tongKg, '1.333');
  assert.equal(scaled.m2, '2.666');
  assert.equal(scaled.mDai, '3.999');

  const cleared = scaleDemoEntryLineQty(scaled, '0');
  assert.equal(cleared.tongKg, '');
});

test('mergeDemoOrderNotes merges unique lines without duplicating existing notes', () => {
  const merged = mergeDemoOrderNotes(
    'DH001 - Giao buổi sáng\nLưu ý kiểm tra mép cắt',
    'DH001 - Giao buổi sáng\nDH002 - Cán màng PE 2 mặt'
  );
  assert.equal(
    merged,
    'DH001 - Giao buổi sáng\nLưu ý kiểm tra mép cắt\nDH002 - Cán màng PE 2 mặt'
  );
});

test('applyDemoAutofillLines preserves duplicate product codes and respects appendMode', () => {
  const dh001Products = DEMO_ORDERS[0].products;
  assert.equal(dh001Products.length, 2);
  assert.equal(dh001Products[0].productCode, dh001Products[1].productCode);
  assert.notEqual(dh001Products[0].productId, dh001Products[1].productId);

  const replaced = applyDemoAutofillLines([createEmptyDemoLine('old')], dh001Products, false);
  assert.equal(replaced.length, 2);
  assert.equal(replaced[0].productId, dh001Products[0].productId);
  assert.equal(replaced[1].productId, dh001Products[1].productId);

  const appended = applyDemoAutofillLines(replaced, [DEMO_ORDERS[1].products[0]], true);
  assert.equal(appended.length, 3);
  assert.equal(appended[2].orderRef, 'DH002');
});

test('computeDemoPrintRow flags overLimit and truncates tongTl to 4 decimals', () => {
  const okRow = computeDemoPrintRow({
    key: 'r1',
    stt: 1,
    ma_don_hang: 'DH001',
    ma_sp: 'SP-PE-01',
    productionName: 'Tấm PE 2.5mm',
    ghi_chu: '',
    don_vi: 'Tấm',
    so_luong: 10,
    slsx_bac: '6',
    slsx_trung: '2',
    slsx_nam: '2',
    kg_cuon: null,
    tl_tam: 1.23456,
    thuc_te_sx: 0
  });
  assert.equal(okRow.overLimit, false);
  assert.equal(okRow.sumRegions, 10);
  // truncateTo4Decimals(1.23456) = 1.2345; 10 * 1.2345 = 12.345
  assert.equal(okRow.tongTl, 12.345);

  const invalidRow = computeDemoPrintRow({
    ...okRow,
    slsx_bac: '8',
    slsx_trung: '3',
    slsx_nam: '1'
  });
  assert.equal(invalidRow.overLimit, true);
  assert.equal(invalidRow.sumRegions, 12);
});

test('region view field round-trips through persistence and legacy regions still normalize cleanly', () => {
  const memory = new Map<string, string>();
  const original = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
      removeItem: (key: string) => {
        memory.delete(key);
      }
    }
  });

  try {
    const normalized = banGiaoLenhSxPersistence.normalizeStore({
      regions: [
        {
          id: 'rg-edit',
          kind: 'region',
          view: 'edit',
          x: 5,
          y: 10,
          w: 40,
          h: 20,
          title: 'Vùng sửa giờ',
          note: 'Kiểm tra ngày giờ KT'
        },
        {
          id: 'rg-legacy',
          kind: 'region',
          x: 1,
          y: 2,
          w: 10,
          h: 10,
          title: 'Vùng cũ',
          note: 'Không có view'
        }
      ],
      elements: []
    });

    assert.equal(normalized.regions[0].view, 'edit');
    assert.equal(normalized.regions[1].view, undefined);
    banGiaoLenhSxPersistence.saveAnnotations(normalized);
    const reloaded = banGiaoLenhSxPersistence.loadAnnotations();
    assert.equal(reloaded.regions[0].view, 'edit');
    assert.equal(reloaded.regions[0].notes[0].note, 'Kiểm tra ngày giờ KT');
    assert.equal(reloaded.regions[1].view, undefined);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: original
    });
  }
});

test('code copy helpers reference lenh_sx manifest and exact target source files', () => {
  const el = DEFAULT_ELEMENT_NOTES.find(item => item.target === 'autofill-orders')!;
  const elementCopy = formatElementCopyText({ ...el, note: 'Chặn đơn cắt lẻ' });
  assert.match(elementCopy, /docs\/ai-tables\/lenh_sx\.md/);
  assert.match(elementCopy, /src\/features\/ke-hoach-san-xuat\/index\.tsx/);

  const regionCopy = formatRegionCopyText(
    {
      id: 'rg-p',
      kind: 'region',
      view: 'print-preview',
      x: 10,
      y: 10,
      w: 50,
      h: 30,
      title: 'Bảng phân bổ in',
      note: 'Kiểm tra SLSX Bắc Trung Nam',
      notes: [{ id: 'n1', title: 'SLSX', note: 'Không vượt Tổng SX' }]
    },
    null
  );
  assert.match(regionCopy, /docs\/ai-tables\/lenh_sx\.md/);
  assert.match(regionCopy, /src\/features\/lenh-sx\/PrintPreviewModal\.tsx/);
});

test('DEMO_STATUSES, trang-thai targets and autofill product summary match live /lenh-san-xuat UI', () => {
  assert.deepEqual(DEMO_STATUSES, ['Chờ sx', 'Đang sx', 'Tạm dừng', 'Hoàn thành', 'Hủy']);
  assert.ok(ELEMENT_LABELS['create-trang-thai']);
  assert.ok(ELEMENT_LABELS['edit-trang-thai']);
  assert.ok(TARGET_CODE_LOCATIONS['create-trang-thai']);
  assert.ok(TARGET_CODE_LOCATIONS['edit-trang-thai']);
  assert.ok(BAN_GIAO_LENH_SX_STEPS_BY_VIEW.create.some(step => step.target === 'create-trang-thai'));
  assert.ok(BAN_GIAO_LENH_SX_STEPS_BY_VIEW.edit.some(step => step.target === 'edit-trang-thai'));

  const summary = formatDemoOrderProductsSummary(DEMO_ORDERS[0].products);
  assert.match(summary, /SP-PE-01 × 80 Tấm/);
  assert.match(summary, /SP-PE-01 × 40 Tấm/);
});
