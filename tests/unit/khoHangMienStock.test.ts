/**
 * /kho-hang tạm thời 2 tab Miền Bắc / Miền Nam — chạy: npx tsx --test tests/unit/khoHangMienStock.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {
  KHO_HANG_MIEN_TABS,
  computeMienStock,
  matchMienMovement,
  buildMienCatalogIndex,
  type MienCatalogProduct,
  type MienMovement
} from '../../src/features/kho-hang/mienStock';
import { orderProductTablesForRegion } from '../../src/utils/orderScope';

const product = (id: string, ma: string, ten: string, sx: string): MienCatalogProduct => ({
  id, ma_sp: ma, ten_sp: ten, ten_san_xuat: sx, don_vi: 'Tấm'
});

const catalogs = {
  'Miền Bắc': [
    // Cùng mã `STS02`, 3 biến thể khác tên SX (mã không unique trong 1 miền).
    product('b1', 'STS02', 'Tấm sóng xanh', 'Sóng xanh 1li'),
    product('b2', 'STS02', 'Tấm sóng xanh', 'Sóng xanh 2li'),
    product('b3', 'ONLY-B', 'Chỉ Bắc', 'Chỉ Bắc SX')
  ],
  'Miền Nam': [
    // Trùng mã + tên với Bắc nhưng khác tên SX; id/định danh khác hẳn.
    product('n1', 'STS02', 'Tấm sóng xanh', 'Sóng xanh Nam'),
    product('n2', 'SAME', 'Trùng hoàn toàn', 'Trùng SX')
  ]
};

const slip = (over: Partial<MienMovement>): MienMovement => ({
  ma_sp: 'STS02', ten_sp: 'Tấm sóng xanh', ten_san_xuat: 'Sóng xanh 1li',
  loai_phieu: 'nhap', ngay_phieu: '2026-10-05', ten_kho: 'Kho Sóng', so_luong: 10, ...over
});

describe('nguồn danh mục hai miền', () => {
  it('hai tab ánh xạ đúng san_pham_mb / san_pham_mn và khớp API orderScope', () => {
    assert.deepEqual(KHO_HANG_MIEN_TABS.map(t => [t.region, t.table]), [['Miền Bắc', 'san_pham_mb'], ['Miền Nam', 'san_pham_mn']]);
    for (const tab of KHO_HANG_MIEN_TABS) {
      assert.deepEqual(orderProductTablesForRegion(tab.region), [tab.table]);
    }
  });
});

describe('ghép tồn theo định danh ổn định', () => {
  it('cùng mã khác tên SX không gộp chung; mỗi biến thể có tồn riêng', () => {
    const { rows } = computeMienStock(catalogs, [
      slip({ so_luong: 10 }),
      slip({ ten_san_xuat: 'Sóng xanh 2li', so_luong: 7 }),
      slip({ loai_phieu: 'xuat', so_luong: 4 })
    ], { from: '2026-10-01', to: '2026-10-31' });
    const byId = Object.fromEntries(rows['Miền Bắc'].map(r => [r.id, r]));
    assert.equal(byId.b1.nhap.sl, 10);
    assert.equal(byId.b1.xuat.sl, 4);
    assert.equal(byId.b1.ton_cuoi.sl, 6);
    assert.equal(byId.b2.nhap.sl, 7);
    assert.equal(byId.b2.ton_cuoi.sl, 7);
    assert.equal(byId.b3.ton_cuoi.sl, 0);
  });

  it('không gộp chéo miền dù trùng mã + tên', () => {
    const { rows } = computeMienStock(catalogs, [
      slip({ ten_san_xuat: 'Sóng xanh Nam', so_luong: 5 }),
      slip({ so_luong: 3 })
    ], { from: '2026-10-01', to: '2026-10-31' });
    assert.equal(rows['Miền Nam'].find(r => r.id === 'n1')!.ton_cuoi.sl, 5);
    assert.equal(rows['Miền Bắc'].find(r => r.id === 'b1')!.ton_cuoi.sl, 3);
    assert.equal(rows['Miền Bắc'].reduce((s, r) => s + r.ton_cuoi.sl, 0), 3);
  });

  it('chuẩn hóa hoa/thường + khoảng trắng nhưng vẫn là định danh đầy đủ', () => {
    const { rows } = computeMienStock(catalogs, [
      slip({ ma_sp: ' sts02 ', ten_sp: 'TẤM  SÓNG XANH', ten_san_xuat: 'sóng xanh 2LI', so_luong: 2 })
    ], {});
    assert.equal(rows['Miền Bắc'].find(r => r.id === 'b2')!.nhap.sl, 2);
  });

  it('phiếu chỉ có mã (tên rỗng) hoặc mã không unique thì KHÔNG ghép', () => {
    const result = computeMienStock(catalogs, [
      slip({ ten_sp: '', ten_san_xuat: '' }),
      // Phiếu cũ không có tên SX: mã + tên trùng 3 biến thể (2 Bắc + 1 Nam) → mơ hồ.
      slip({ ten_san_xuat: '' })
    ], {});
    assert.equal(result.ambiguous, 1);
    assert.equal(result.unmatched, 1);
    const all = [...result.rows['Miền Bắc'], ...result.rows['Miền Nam']];
    assert.equal(all.reduce((s, r) => s + r.nhap.sl, 0), 0);
  });

  it('phiếu không có tên SX vẫn ghép khi mã + tên chỉ ra đúng 1 sản phẩm', () => {
    const { rows } = computeMienStock(catalogs, [
      slip({ ma_sp: 'ONLY-B', ten_sp: 'Chỉ Bắc', ten_san_xuat: '', so_luong: 9 })
    ], {});
    assert.equal(rows['Miền Bắc'].find(r => r.id === 'b3')!.nhap.sl, 9);
  });

  it('định danh trùng giữa hai miền thì từ chối ghép (không tính vào miền nào)', () => {
    const dup = {
      'Miền Bắc': [...catalogs['Miền Bắc'], product('b9', 'SAME', 'Trùng hoàn toàn', 'Trùng SX')],
      'Miền Nam': catalogs['Miền Nam']
    };
    const result = computeMienStock(dup, [slip({ ma_sp: 'SAME', ten_sp: 'Trùng hoàn toàn', ten_san_xuat: 'Trùng SX' })], {});
    assert.equal(result.ambiguous, 1);
    assert.equal(result.rows['Miền Nam'].find(r => r.id === 'n2')!.nhap.sl, 0);
    assert.equal(result.rows['Miền Bắc'].find(r => r.id === 'b9')!.nhap.sl, 0);
  });

  it('id_danh_muc thành phẩm ghép thẳng theo id, giải quyết trường hợp định danh trùng', () => {
    const dup = {
      'Miền Bắc': [...catalogs['Miền Bắc'], product('b9', 'SAME', 'Trùng hoàn toàn', 'Trùng SX')],
      'Miền Nam': catalogs['Miền Nam']
    };
    const { rows } = computeMienStock(dup, [
      slip({ ma_sp: 'SAME', ten_sp: 'Trùng hoàn toàn', ten_san_xuat: 'Trùng SX', id_danh_muc: 'n2', loai_danh_muc: 'san_pham_mn', so_luong: 6 })
    ], {});
    assert.equal(rows['Miền Nam'].find(r => r.id === 'n2')!.nhap.sl, 6);
    assert.equal(rows['Miền Bắc'].find(r => r.id === 'b9')!.nhap.sl, 0);
  });

  it('id_danh_muc của NVL (kho_nvl) hoặc sai miền bị bỏ qua', () => {
    const index = buildMienCatalogIndex(catalogs);
    // loại NVL: không ghép theo id, và định danh không khớp → none.
    assert.equal(matchMienMovement(index, slip({ ma_sp: 'X', ten_sp: 'Y', ten_san_xuat: 'Z', id_danh_muc: 'b1', loai_danh_muc: 'kho_nvl' })).kind, 'none');
    // id thuộc Bắc nhưng phiếu khai báo san_pham_mn → không ghép theo id.
    assert.equal(matchMienMovement(index, slip({ ma_sp: 'X', ten_sp: 'Y', ten_san_xuat: 'Z', id_danh_muc: 'b1', loai_danh_muc: 'san_pham_mn' })).kind, 'none');
  });

  it('tồn đầu / nhập / xuất theo kỳ, bỏ phiếu sau Đến ngày', () => {
    const { rows } = computeMienStock(catalogs, [
      slip({ ngay_phieu: '2026-09-20', so_luong: 100, trong_luong_kg: 50, thanh_tien: 1000 }),
      slip({ ngay_phieu: '2026-09-25', loai_phieu: 'xuat', so_luong: 30, trong_luong_kg: 15, thanh_tien: 300 }),
      slip({ ngay_phieu: '2026-10-10', so_luong: 20 }),
      slip({ ngay_phieu: '2026-10-12', loai_phieu: 'xuat', so_luong: 5 }),
      slip({ ngay_phieu: '2026-11-02', so_luong: 999 })
    ], { from: '2026-10-01', to: '2026-10-31' });
    const row = rows['Miền Bắc'].find(r => r.id === 'b1')!;
    assert.equal(row.ton_dau.sl, 70);
    assert.equal(row.ton_dau.kg, 35);
    assert.equal(row.ton_dau.tien, 700);
    assert.equal(row.nhap.sl, 20);
    assert.equal(row.xuat.sl, 5);
    assert.equal(row.ton_cuoi.sl, 85);
    assert.deepEqual(row.kho, ['Kho Sóng']);
  });
});

describe('API phiếu kho thành phẩm /api/kho-hang/phieu-san-pham', () => {
  const source = readFileSync('server.ts', 'utf8');
  const start = source.indexOf("  app.get('/api/kho-hang/phieu-san-pham'");
  const end = source.indexOf("  app.get('/api/nhap-kho'", start);
  const compiled = ts.transpileModule(source.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

  async function call(query: Record<string, string>, tables: Record<string, any[]>, failFullColumns = false) {
    let handler: any;
    const reads: Array<{ table: string; cols: string }> = [];
    const context = vm.createContext({
      console,
      app: { get: (_p: string, fn: any) => { handler = fn; } },
      parseWarehouseSlipDate: (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null),
      loaiKhoLists: async () => ({ san_pham: ['kho_song'], nvl: ['kho_nvl'] }),
      resolveWarehouseReadTables: async () => Object.keys(tables),
      mergeWarehouseMovementRows: (...lists: any[][]) => {
        const seen = new Set<string>();
        return lists.flat().filter(r => (seen.has(r.id) ? false : (seen.add(r.id), true)));
      },
      isMissingTableError: () => false,
      isMissingColumnError: (e: any) => Boolean(e?.missingColumn),
      supabase: {
        from: (table: string) => {
          let cols = '';
          let to = '';
          let window: [number, number] = [0, 999];
          const q: any = {
            select: (c: string) => { cols = c; reads.push({ table, cols: c }); return q; },
            in: () => q, not: () => q, order: () => q,
            lte: (_c: string, v: string) => { to = v; return q; },
            // Giống PostgREST builder: range/lte có thể gọi theo thứ tự bất kỳ, thực thi khi await.
            range: (a: number, b: number) => { window = [a, b]; return q; },
            then: (resolve: (v: any) => void) => {
              if (failFullColumns && cols.includes('id_danh_muc')) return resolve({ data: null, error: { missingColumn: true, message: 'missing' } });
              const data = tables[table].filter(r => !to || r.ngay_phieu <= to).slice(window[0], window[1] + 1);
              return resolve({ data, error: null });
            }
          };
          return q;
        }
      }
    });
    vm.runInContext(compiled, context);
    const response = { code: 200, body: null as any, status(c: number) { this.code = c; return this; }, json(b: any) { this.body = b; return this; } };
    await handler({ query }, response);
    return { ...response, reads };
  }

  const row = (i: number, extra: Record<string, unknown> = {}) => ({
    id: `r${i}`, ma_sp: 'A', ten_sp: 'T', ten_san_xuat: 'S', loai_phieu: i % 2 ? 'xuat' : 'nhap',
    ngay_phieu: '2026-10-01', ten_kho: 'Kho Sóng', so_luong: 1, ...extra
  });

  it('phân trang hết dòng phiếu (>1000), chỉ đọc bảng phiếu, lọc theo Đến ngày', async () => {
    const many = Array.from({ length: 1500 }, (_, i) => row(i));
    const result = await call({ to: '2026-10-31' }, { phieu_nhap_kho: many, phieu_xuat_kho: [row(9000, { ngay_phieu: '2026-12-01' })] });
    assert.equal(result.code, 200);
    assert.equal(result.body.total, 1500);
    assert.deepEqual([...new Set(result.reads.map(r => r.table))], ['phieu_nhap_kho', 'phieu_xuat_kho']);
    assert.ok(result.reads.every(r => !['san_pham', 'nhap_kho'].includes(r.table)));
  });

  it('thiếu cột id_danh_muc/ten_san_xuat thì đọc lại cột tối thiểu thay vì lỗi', async () => {
    const result = await call({}, { phieu_nhap_kho: [row(1)] }, true);
    assert.equal(result.code, 200);
    assert.equal(result.body.total, 1);
    assert.equal(result.body.movements[0].id_danh_muc, null);
  });

  it('từ chối Đến ngày sai định dạng', async () => {
    const result = await call({ to: '31/10/2026' }, { phieu_nhap_kho: [] });
    assert.equal(result.code, 400);
  });
});
