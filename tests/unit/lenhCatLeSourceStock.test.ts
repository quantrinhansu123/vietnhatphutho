import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchRegionalSourceStockPeriod,
  fetchSourceStockPeriod,
  filterSourceStockRows,
  normalizeSourceStockRows,
  summarizeSourceStock
} from '../../src/features/lenh-cat-le/sourceStock';

it('đọc cả hai miền và chỉ cộng phiếu khớp duy nhất theo kho', async () => {
  const north = { id: 'b', ma_sp: 'SP', ten_sp: 'Sóng', ten_san_xuat: 'Bắc', don_vi: 'Tấm', nhom_vthh: 'TP', kho_tam_dai: 2, kho_dien_tich: 2, trong_luong_kg_tam: 1 };
  const south = { ...north, id: 'n', ten_san_xuat: 'Nam' };
  const movements = [
    { id: 'p1', ma_sp: 'SP', ten_sp: 'Sóng', ten_san_xuat: 'Bắc', loai_phieu: 'nhap', ngay_phieu: '2026-01-02', ten_kho: 'Kho A', so_luong: 5 },
    { id: 'p2', ma_sp: 'SP', ten_sp: 'Sóng', ten_san_xuat: '', loai_phieu: 'nhap', ngay_phieu: '2026-01-02', ten_kho: 'Kho A', so_luong: 99 }
  ];
  const mock = (async (input: string | URL | Request) => {
    const url = String(input);
    const value = url.includes('phieu-san-pham') ? { movements } : url.includes(encodeURIComponent('Miền Bắc'))
      ? { sourceTables: ['san_pham_mb'], products: [north] }
      : { sourceTables: ['san_pham_mn'], products: [south] };
    return new Response(JSON.stringify(value), { status: 200 });
  }) as typeof fetch;
  const result = await fetchRegionalSourceStockPeriod({ from: '2026-01-01', to: '2026-01-31', tenKho: 'Kho A' }, mock);
  assert.equal(result.ambiguous, 1);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].region, 'Miền Bắc');
  assert.equal(result.rows[0].tonCuoiSl, 5);
});

it('cộng tồn đầu danh mục một lần vào dòng chưa gắn kho', async () => {
  const product = { id: 'b', ma_sp: 'SP', ten_sp: 'Sóng', ten_san_xuat: 'Bắc', don_vi: 'Tấm', ton_dau_ky: 50, kho_dien_tich: 2, kho_tam_dai: 2 };
  const movements = [{ id: 'p', id_danh_muc: 'b', loai_danh_muc: 'san_pham_mb', ma_sp: 'SP', ten_sp: 'Sóng', ten_san_xuat: 'Bắc', loai_phieu: 'nhap', ngay_phieu: '2026-01-02', ten_kho: 'Kho A', so_luong: 5, so_m2: 10 }];
  const mock = (async (input: string | URL | Request) => {
    const url = String(input);
    const data = url.includes('phieu-san-pham') ? { movements } : url.includes(encodeURIComponent('Miền Bắc'))
      ? { sourceTables: ['san_pham_mb'], products: [product] }
      : { sourceTables: ['san_pham_mn'], products: [] };
    return new Response(JSON.stringify(data), { status: 200 });
  }) as typeof fetch;
  const result = await fetchRegionalSourceStockPeriod({ from: '2026-01-01', to: '2026-01-31' }, mock);
  assert.equal(result.rows.find(row => !row.tenKho)?.tonCuoiM2, 100);
  assert.equal(result.rows.find(row => row.tenKho === 'Kho A')?.tonCuoiM2, 10);
  assert.equal(summarizeSourceStock(result.rows).totalM2, 110);
});

const sampleRawRows = [
  {
    id: 'row-1',
    ten_kho: 'Kho Đặc',
    loai_kho: 'kho_dac',
    nhom_vthh: 'TP; PX Đặc',
    ma_sp: 'STD08-TR-10m',
    ma_amis: 'STD08-TR-10m',
    ma_sp_cu: 'STD08-TR',
    ten_sp: 'Nhựa đặc trắng 8li - 1.56m - 10m',
    ten_goc: 'Nhựa đặc trắng',
    don_vi: 'Tấm',
    do_li: '8li',
    do_day_m: '1.56m',
    do_dai_m: '10m',
    trong_luong_kg_mot_sp: 15,
    so_m2_mot_sp: 15.6,
    so_m_dai_mot_sp: 10,
    ton_dau: { sl: 1, kg: 15, m_dai: 10, m2: 15.6 },
    nhap: { sl: 2, kg: 30, m_dai: 20, m2: 31.2 },
    xuat: { sl: 0, kg: 0, m_dai: 0, m2: 0 },
    ton_cuoi: { sl: 3, kg: 45, m_dai: 30, m2: 46.8 }
  },
  {
    id: 'row-2',
    ten_kho: 'Kho Sóng',
    loai_kho: 'kho_song',
    nhom_vthh: 'TP; PX Sóng',
    ma_sp: 'STD08-TR-10m',
    ma_amis: 'STD08-TR-10m',
    ten_sp: 'Nhựa đặc trắng 8li - 1.56m - 10m (lô khác hệ số)',
    don_vi: 'Tấm',
    do_dai_m: '12m',
    trong_luong_kg_mot_sp: 18,
    so_m2_mot_sp: 18.72,
    so_m_dai_mot_sp: 0,
    ton_cuoi: { sl: 2, kg: 36, m_dai: 0, m2: 37.44 }
  },
  {
    id: 'row-3',
    ten_kho: 'Kho Đặc',
    ma_sp: 'CU-KHONG-MET',
    ten_sp: 'Hàng cũ thiếu mét',
    don_vi: 'Tấm',
    trong_luong_kg_mot_sp: 5,
    so_m2_mot_sp: 0,
    so_m_dai_mot_sp: 0,
    ton_cuoi: { sl: 0, kg: 0, m_dai: 0, m2: 0 }
  },
  {
    id: 'row-4',
    ten_kho: 'Kho Đặc',
    ma_sp: 'CU-TON-KHONG-CO-MET',
    ten_sp: 'Hàng tồn nhưng thiếu hệ số mét',
    don_vi: 'Tấm',
    trong_luong_kg_mot_sp: 5,
    so_m2_mot_sp: 0,
    so_m_dai_mot_sp: 0,
    ton_cuoi: { sl: 4, kg: 20, m_dai: 0, m2: 0 }
  }
];

describe('sourceStock — tra cứu SP nguồn và tồn cuối', () => {
  it('giữ tách biệt các dòng trùng mã nhưng khác kho hoặc khác hệ số quy đổi', () => {
    const items = normalizeSourceStockRows(sampleRawRows);
    assert.equal(items.length, 4);
    assert.notEqual(items[0].key, items[1].key);
    assert.equal(items[0].isVariant, true);
    assert.equal(items[0].maSpCu, 'STD08-TR');
    assert.equal(items[0].mDaiPerUnit, 10);
    assert.equal(items[0].mDaiSource, 'coeff');
    assert.equal(items[0].tonCuoiMeters, 30);
    assert.equal(items[0].totalMetersSource, 'ledger');

    // Dòng 2: so_m_dai_mot_sp=0 nhưng có do_dai_m='12m' và ton_cuoi.m_dai=0 → SL * spec = 24m
    assert.equal(items[1].mDaiPerUnit, 12);
    assert.equal(items[1].mDaiSource, 'spec');
    assert.equal(items[1].tonCuoiMeters, 24);
    assert.equal(items[1].totalMetersSource, 'computed');

    // Dòng 4: tồn > 0 nhưng thiếu cả coeff và spec → không bịa 0m
    assert.equal(items[3].mDaiPerUnit, null);
    assert.equal(items[3].tonCuoiMeters, null);
    assert.equal(items[3].totalMetersSource, 'missing');
    assert.equal(items[3].missingConversion, true);
  });

  it('lọc theo từ khóa tiếng Việt có dấu / không dấu, mã gốc, kho và chỉ tồn > 0', () => {
    const items = normalizeSourceStockRows(sampleRawRows);
    assert.equal(filterSourceStockRows(items, { query: 'nhua dac trang', onlyPositive: true }).length, 2);
    assert.equal(filterSourceStockRows(items, { query: 'STD08-TR', warehouse: 'Kho Đặc', onlyPositive: true }).length, 1);
    assert.equal(filterSourceStockRows(items, { query: 'CU-KHONG-MET', onlyPositive: true }).length, 0);
    assert.equal(filterSourceStockRows(items, { query: 'CU-KHONG-MET', onlyPositive: false }).length, 1);

    const summary = summarizeSourceStock(filterSourceStockRows(items, { onlyPositive: true }));
    assert.equal(summary.rowCount, 3);
    assert.equal(summary.totalSl, 9);
    assert.equal(summary.totalMeters, 54);
    assert.equal(summary.rowsMissingMeters, 1);
    assert.equal(summary.totalKg, 101);
  });

  it('fetchSourceStockPeriod truyền strict_kho=1 khi lọc kho và báo lỗi rõ ràng khi API/JSON lỗi', async () => {
    let requestedUrl = '';
    const okRes = await fetchSourceStockPeriod(
      { from: '2026-11-01', to: '2026-11-30', tenKho: 'Kho Đặc' },
      (async (url: string) => {
        requestedUrl = url;
        return new Response(JSON.stringify({ rows: [sampleRawRows[0]] }), { status: 200 });
      }) as typeof fetch
    );
    assert.match(requestedUrl, /\/api\/nhap-kho\?/);
    assert.match(requestedUrl, /strict_kho=1/);
    assert.match(requestedUrl, /ten_kho=Kho/);
    assert.equal(okRes.rows.length, 1);

    await assert.rejects(
      () => fetchSourceStockPeriod({ from: '2026-12-01', to: '2026-11-01' }),
      /Từ ngày không được lớn hơn Đến ngày/
    );

    await assert.rejects(
      () =>
        fetchSourceStockPeriod(
          { from: '2026-11-01', to: '2026-11-30' },
          (async () => new Response('not json', { status: 200 })) as typeof fetch
        ),
      /JSON/
    );

    await assert.rejects(
      () =>
        fetchSourceStockPeriod(
          { from: '2026-11-01', to: '2026-11-30' },
          (async () => new Response(JSON.stringify({ error: 'Lỗi DB' }), { status: 500 })) as typeof fetch
        ),
      /Lỗi DB/
    );
  });
});
