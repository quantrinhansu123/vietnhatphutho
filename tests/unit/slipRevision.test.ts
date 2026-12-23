import assert from 'node:assert/strict';
import test from 'node:test';
import { registerXuatNhapTongHopRoutes } from '../../src/features/xuat-nhap-tong-hop/registerRoutes';
import { SlipConflictError } from '../../src/features/xuat-nhap-tong-hop/slipTransaction';
import { isMachineOnlySlipRow, matchInboundRows, slipLegCode, stockEffectsOf } from '../../src/features/xuat-nhap-tong-hop/slipRevision';

type Row = Record<string, any>;
const HEADER = 'phieu_nhap_xuat_tong_hop';
const KHO = 'Kho NVL chính';

/** Database giả trong bộ nhớ, có mô phỏng trigger trừ tồn lô. */
function makeApp() {
  const db: Record<string, Row[]> = {
    [HEADER]: [], nhap: [], xuat: [],
    kho: [{ ten_kho: KHO, ma_kho: 'K1' }, { ten_kho: 'Kho PC', ma_kho: 'K2' }],
    may: [{ ma_may: 'MAY01', ten_may: 'Máy 1' }, { ma_may: 'MAY02', ten_may: 'Máy 2' }],
    ncc: [{ id: 'n1', ma_nha_cung_cap: 'NCC1', ten_nha_cung_cap: 'NCC Một' }],
    nvl: ['A', 'B', 'C'].flatMap(code => [KHO].map(kho => ({
      id: `${code}-${kho}`, ma_npl: code, ten_npl: `Tên ${code}`, ten_nvl_sx: `SX ${code}`, ten_kho: kho, don_vi: 'kg', ton_dau_ky: 0
    })))
  };
  const fail = { insertXuat: false, updateHeader: false, deleteHeader: false };
  const history: Row[] = [];
  const committed = new Map<string, any>();
  let hook = () => {};
  let seq = 0;
  const bump = (row: Row, sign: number) => {
    if (row.loai_phieu !== 'xuat' || !row.id_dong_nhap_nguon) return;
    const lot = db.nhap.find(item => item.id === row.id_dong_nhap_nguon);
    if (!lot) return;
    const used = (lot.so_luong_da_xuat || 0) + sign * row.so_luong;
    if (sign > 0 && used > lot.so_luong + 1e-6) throw new Error('Xuat vuot ton lo');
    lot.so_luong_da_xuat = used;
    lot.so_luong_con = lot.so_luong - used;
  };
  const insert = (table: string, rows: Row[]) => {
    if (table === 'xuat' && fail.insertXuat) { fail.insertXuat = false; return { data: null, error: { message: 'mất kết nối' } }; }
    try {
      const saved = rows.map(row => {
        assert.ok(!('so_luong_con' in row), 'không được ghi cột tự tính');
        const full: Row = { id: `r${++seq}`, ...structuredClone(row) };
        if (table === 'nhap') { full.so_luong_da_xuat ??= 0; full.so_luong_con = full.so_luong - full.so_luong_da_xuat; }
        bump(full, 1);
        db[table].push(full);
        return full;
      });
      return { data: structuredClone(saved), error: null };
    } catch (error: any) { return { data: null, error: { message: error.message } }; }
  };
  const from = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let op = 'select'; let payload: any; let window: [number, number] | null = null;
    const run = () => {
      const hits = () => db[table].filter(row => filters.every(match => match(row)));
      if (op === 'insert') return insert(table, [payload].flat());
      if (op === 'update') {
        if (fail.updateHeader) return { data: null, error: { message: 'không ghi được header' } };
        const rows = hits(); rows.forEach(row => Object.assign(row, structuredClone(payload)));
        return { data: structuredClone(rows), error: null };
      }
      if (op === 'delete') {
        if (table === HEADER && fail.deleteHeader) return { data: null, error: { message: 'không xóa được header' } };
        const rows = hits(); db[table] = db[table].filter(row => !rows.includes(row));
        return { data: rows, error: null };
      }
      const rows = window ? hits().slice(window[0], window[1] + 1) : hits();
      return { data: structuredClone(rows), error: null };
    };
    const query: any = {
      select: () => query, order: () => query, limit: () => query,
      insert: (value: any) => { op = 'insert'; payload = value; return query; },
      update: (value: any) => { op = 'update'; payload = value; return query; },
      delete: () => { op = 'delete'; return query; },
      eq: (key: string, value: any) => { filters.push(row => row[key] === value); return query; },
      in: (key: string, values: any[]) => { filters.push(row => values.includes(row[key])); return query; },
      range: (a: number, b: number) => { window = [a, b]; return query; },
      then: (ok: any, no: any) => Promise.resolve().then(run).then(ok, no)
    };
    return query;
  };
  const normalizeKho = (name: unknown) => String(name ?? '').trim().toLowerCase();
  const routes: Record<string, any> = {};
  const app: any = Object.fromEntries(['get', 'post', 'put', 'delete'].map(verb => [verb, (path: string, handler: any) => { routes[`${verb} ${path}`] = handler; }]));
  registerXuatNhapTongHopRoutes(app, {
    supabase: { from } as any,
    tables: { header: HEADER, warehouses: 'kho', suppliers: 'ncc', machines: 'may', materials: 'nvl', nhapKho: 'nk', history: 'ls' },
    parseDate: (value: unknown) => String(value || '').slice(0, 10) || null,
    isVatTuKho: () => true,
    resolveMaKho: async () => 'K1',
    buildSlipRecords: (parsed: any, maPhieu: string) => parsed.items.map((item: any) => ({
      ma_phieu: maPhieu, loai_phieu: parsed.loaiPhieu, ngay_phieu: parsed.ngayPhieu, so_luong: item.quantity, don_gia: item.unitPrice,
      ten_kho: parsed.tenKho, may: item.machine || parsed.may || null, ma_npl: item.code, ten_npl: item.name, ma_sp: '', ten_nvl_sx: item.productionName || null,
      id_dong_nhap_nguon: parsed.loaiPhieu === 'xuat' ? item.sourceInboundLineId || null : null
    })),
    // Mô phỏng ghi_phieu_kho_transaction: lỗi ở thao tác nào cũng trả nguyên trạng.
    commitSlips: async (key: string, ops: any[]) => {
      hook();
      const before = structuredClone(db); const seqBefore = seq; const historyBefore = history.length;
      const codes: Row = {}; const results: any[] = [];
      let rest = structuredClone(ops);
      const check = (result: any) => { if (result.error) throw new Error(result.error.message); return result.data; };
      try {
        for (let index = 0; index < ops.length; index += 1) {
          const op = rest[index];
          if (op.op === 'code') {
            codes[op.token] = `${op.loai === 'nhap' ? 'N' : 'X'}${++seq}`;
            rest = JSON.parse(JSON.stringify(rest).split(op.token).join(codes[op.token]));
            results.push(codes[op.token]);
          } else if (op.op === 'history') {
            history.push({ ...op.row, moi: op.moi }); results.push([]);
          } else if (op.op === 'insert') {
            results.push(check(insert(op.table, op.rows)));
          } else {
            const where = { ...op.where, ...op.expect };
            const hits = db[op.table].filter(row => Object.entries(where).every(([k, v]) => row[k] === v));
            if (op.one && hits.length !== 1) throw new SlipConflictError('Phiếu vừa được người khác sửa');
            if (op.op === 'update') {
              if (op.table === HEADER && fail.updateHeader) throw new Error('không ghi được header');
              hits.forEach(row => Object.assign(row, op.set));
            } else {
              if (op.table === HEADER && fail.deleteHeader) throw new Error('không xóa được header');
              hits.forEach(row => bump(row, -1));
              db[op.table] = db[op.table].filter(row => !hits.includes(row));
            }
            results.push(structuredClone(hits));
          }
        }
      } catch (error) {
        Object.assign(db, before); seq = seqBefore; history.length = historyBefore;
        throw error;
      }
      const saved = { results, codes };
      committed.set(key, saved);
      return saved;
    },
    findCommitted: async (key: string) => committed.get(key) || null,
    slipTables: ['nhap', 'xuat'],
    optionalSlipColumns: [],
    optionalNhapKhoColumns: [],
    writeTable: async (loai: string) => loai,
    readTables: async (loai: string | null) => (loai ? [loai] : ['nhap', 'xuat']),
    insertNhapKho: async () => undefined,
    ensureKhoNvlCatalog: async () => ({ ensured: 0, skipped: 0 }),
    attachLiveKhoNvlIds: async (records: Row[]) => ({ records, ensured: 0, skipped: 0 }),
    liveKhoNvlIds: async () => new Map(),
    slipsHaveCatalogStamp: async () => false,
    isMissingTable: () => false,
    isMissingColumn: () => false,
    newProductSlipCode: () => `P${++seq}`,
    normalizeKho
  } as any);
  const call = async (verb: string, path: string, body: any = {}, id = '') => {
    let status = 200; let json: any;
    const res: any = { status: (value: number) => { status = value; return res; }, json: (value: any) => { json = value; return res; } };
    await routes[`${verb} /api/xuat-nhap-tong-hop${path}`]({ body, params: { id }, query: {} }, res);
    return { status, json };
  };
  const ton = (party: string, code: string) => ['nhap', 'xuat'].flatMap(table => db[table])
    .flatMap(row => stockEffectsOf(row, row.ma_npl))
    .filter(effect => effect.id === party && effect.code === code)
    .reduce((sum, effect) => sum + effect.delta, 0);
  const ledger = () => JSON.stringify([...db.nhap, ...db.xuat].sort((a, b) => a.id.localeCompare(b.id))
    .map(row => Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b)))));
  return { db, call, ton, ledger, history, fail, seq: () => seq, beforeCommit: (fn: () => void) => { hook = fn; } };
}

const nhapBody = (lines: Row[]) => ({
  loai: 'nhap', ngay: '2026-12-01', loai_nhap: 'Nhập kho từ Nhà cung cấp', nguon_loai: 'ncc', nguon_id: 'NCC1',
  lines: lines.map(line => ({ don_vi: 'kg', don_gia: 10, kho_dong: KHO, ten_nvl_sx: `SX ${line.ma_hang}`, ...line }))
});
const xuatBody = (lines: Row[], may = 'MAY01') => ({
  loai: 'xuat', ngay: '2026-12-02', loai_xuat: 'Xuất khác',
  lines: lines.map(line => ({ don_vi: 'kg', don_gia: 10, src_loai: 'kho', src_id: KHO, dich_dong_loai: 'may', dich_dong_id: may, ten_nvl_sx: `SX ${line.ma_hang}`, ...line }))
});

async function seeded() {
  const app = makeApp();
  const nhap = await app.call('post', '', nhapBody([{ ma_hang: 'A', so_luong: 100 }, { ma_hang: 'B', so_luong: 50 }, { ma_hang: 'C', so_luong: 20 }]));
  assert.equal(nhap.status, 201, JSON.stringify(nhap.json));
  const lot = (code: string) => app.db.nhap.find(row => row.ma_npl === code && row.ten_kho)!;
  const xuat = await app.call('post', '', xuatBody([
    { ma_hang: 'A', so_luong: 100, id_dong_nhap_nguon: lot('A').id }, { ma_hang: 'B', so_luong: 30, id_dong_nhap_nguon: lot('B').id }
  ]));
  assert.equal(xuat.status, 201, JSON.stringify(xuat.json));
  const [n, x] = app.db[HEADER];
  return { ...app, n, x, lot };
}

test('lưu lại phiếu xuất đã dùng hết tồn: không báo thiếu, tồn và số phiếu giữ nguyên', async () => {
  const s = await seeded();
  assert.equal(s.ton(KHO, 'A'), 0);
  const code = s.x.ma_phieu_xuat;
  const result = await s.call('put', '/:id', xuatBody(s.x.chi_tiet), s.x.id);
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('MAY01', 'A'), s.ton(KHO, 'B'), s.ton('MAY01', 'B')], [0, 100, 20, 30]);
  assert.equal(s.db[HEADER][1].ma_phieu_xuat, code);
  assert.equal(s.lot('A').so_luong_da_xuat, 100);
  assert.equal(s.db[HEADER][1].chi_tiet.length, 2);
});

test('sửa số lượng, đổi máy và bỏ dòng phiếu xuất: tồn kho, máy, lô theo số mới', async () => {
  const s = await seeded();
  const result = await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 40, dich_dong_id: 'MAY02' }], 'MAY02'), s.x.id);
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('MAY01', 'A'), s.ton('MAY02', 'A'), s.ton(KHO, 'B'), s.ton('MAY01', 'B')], [60, 0, 40, 50, 0]);
  assert.deepEqual([s.lot('A').so_luong_con, s.lot('B').so_luong_con], [60, 50]);
});

test('sửa phiếu xuất vượt tồn bị từ chối và không đổi gì', async () => {
  const s = await seeded();
  const before = s.ledger();
  const result = await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 101 }]), s.x.id);
  assert.equal(result.status, 400);
  assert.match(result.json.error, /chỉ còn 100/);
  assert.equal(s.ledger(), before);
});

test('xóa phiếu xuất: hàng về kho, máy và lô được trả lại', async () => {
  const s = await seeded();
  const result = await s.call('delete', '/:id', {}, s.x.id);
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('MAY01', 'A'), s.lot('A').so_luong_con], [100, 0, 100]);
  assert.equal(s.db[HEADER].length, 1);
  assert.ok(s.history.some(entry => entry.snapshot_cu.length === 2 && !entry.moi));
});

test('xóa phiếu nhập đã có hàng xuất đi bị từ chối; xóa phiếu xuất trước thì xóa được', async () => {
  const s = await seeded();
  const before = s.ledger();
  const refused = await s.call('delete', '/:id', {}, s.n.id);
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /đã được phiếu khác xuất/);
  assert.equal(s.ledger(), before);
  assert.equal((await s.call('delete', '/:id', {}, s.x.id)).status, 200);
  assert.equal((await s.call('delete', '/:id', {}, s.n.id)).status, 200);
  assert.deepEqual([s.db.nhap.length, s.db.xuat.length, s.db[HEADER].length], [0, 0, 0]);
});

test('hàng xuất không gắn lô vẫn chặn xóa / giảm phiếu nhập làm âm kho', async () => {
  const s = await seeded();
  s.db.xuat.forEach(row => { row.id_dong_nhap_nguon = null; });
  s.db.nhap.forEach(row => { row.so_luong_da_xuat = 0; });
  const refused = await s.call('delete', '/:id', {}, s.n.id);
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /sẽ bị âm 100/);
  const reduced = await s.call('put', '/:id', nhapBody([{ ...s.n.chi_tiet[0], so_luong: 90 }, s.n.chi_tiet[1], s.n.chi_tiet[2]]), s.n.id);
  assert.equal(reduced.status, 400);
  assert.match(reduced.json.error, /sẽ bị âm 10 /);
});

test('sửa phiếu nhập giữ id lô, phiếu xuất cũ vẫn trỏ đúng; không cho giảm dưới phần đã xuất', async () => {
  const s = await seeded();
  const id = s.lot('B').id;
  const [a, b, c] = s.n.chi_tiet;
  const ok = await s.call('put', '/:id', nhapBody([c, { ...b, so_luong: 35, don_gia: 12 }, a]), s.n.id);
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.deepEqual([s.lot('B').id, s.lot('B').so_luong_da_xuat, s.lot('B').so_luong_con, s.lot('B').don_gia], [id, 30, 5, 12]);
  assert.equal(s.ton(KHO, 'B'), 5);
  const before = s.ledger();
  const refused = await s.call('put', '/:id', nhapBody([a, { ...b, so_luong: 29 }, c]), s.n.id);
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /đã được phiếu khác xuất 30/);
  assert.equal(s.ledger(), before);
});

test('ghi lỗi giữa chừng: sổ được trả về đúng như trước', async () => {
  const s = await seeded();
  const before = s.ledger();
  s.fail.insertXuat = true;
  assert.equal((await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 40 }]), s.x.id)).status, 500);
  assert.equal(s.ledger(), before);
  s.fail.updateHeader = true;
  assert.equal((await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 40 }]), s.x.id)).status, 500);
  assert.equal(s.ledger(), before);
  s.fail.deleteHeader = true;
  assert.equal((await s.call('delete', '/:id', {}, s.x.id)).status, 500);
  assert.equal(s.ledger(), before);
});

test('ghép lô ưu tiên dòng đã xuất và đúng giá', () => {
  const line = { ma_hang: 'A', ten_kho: KHO, so_luong: 10 };
  const rows = [{ id: '1', ma_npl: 'A', ten_kho: KHO, so_luong: 10, don_gia: 5 }, { id: '2', ma_npl: 'A', ten_kho: KHO, so_luong: 10, don_gia: 7 }];
  const { kept, blocked } = matchInboundRows(rows, [{ ...line, don_gia: 7 }, { ...line, don_gia: 5 }], new Map([['2', 4]]), String);
  assert.deepEqual([kept.map(row => row?.id), blocked], [['2', '1'], null]);
});

test('một phiếu chỉ dùng một số: kho thứ hai và vế máy mang hậu tố', () => {
  assert.deepEqual([0, 1, 2].map(i => slipLegCode('NKVT-202612-016', true, i)), ['NKVT-202612-016', 'NKVT-202612-016-2', 'NKVT-202612-016-3']);
  assert.deepEqual([0, 1].map(i => slipLegCode('NKVT-202612-016', false, i)), ['NKVT-202612-016-DU', 'NKVT-202612-016-DU2']);
});

test('nhập nhiều kho: các vế chung một số phiếu; sửa lại vẫn giữ số', async () => {
  const s = makeApp();
  const body = nhapBody([{ ma_hang: 'A', so_luong: 5 }, { ma_hang: 'B', so_luong: 7, kho_dong: 'Kho PC' }]);
  const saved = await s.call('post', '', body);
  assert.equal(saved.status, 201, JSON.stringify(saved.json));
  const [main, second, ...rest] = s.db[HEADER][0].ma_phieu_nhap.split(',');
  assert.deepEqual([second, rest, s.db[HEADER][0].ma_phieu_chung], [`${main}-2`, [], main]);
  s.db[HEADER][0].ma_phieu_nhap = `${main},N999`;
  s.db.nhap.filter(row => row.ma_phieu === second).forEach(row => { row.ma_phieu = 'N999'; });
  const edited = await s.call('put', '/:id', body, s.db[HEADER][0].id);
  assert.equal(edited.status, 200, JSON.stringify(edited.json));
  assert.equal(s.db[HEADER][0].ma_phieu_nhap, `${main},N999`);
});

test('ghi phiếu mới thất bại: không còn dòng nào, số phiếu không bị mất', async () => {
  const s = await seeded();
  const before = s.ledger(); const seqBefore = s.seq(); const headers = s.db[HEADER].length;
  s.fail.insertXuat = true;
  const body = xuatBody([{ ma_hang: 'B', so_luong: 1, id_dong_nhap_nguon: s.lot('B').id }]);
  assert.equal((await s.call('post', '', body)).status, 500);
  assert.deepEqual([s.ledger(), s.seq(), s.db[HEADER].length], [before, seqBefore, headers]);
});

test('lưu lại cùng khóa sau khi mất phản hồi: trả phiếu đã ghi, không ghi trùng', async () => {
  const s = await seeded();
  const body = { ...xuatBody([{ ma_hang: 'B', so_luong: 20, id_dong_nhap_nguon: s.lot('B').id }]), request_key: '11111111-1111-4111-8111-111111111111' };
  const first = await s.call('post', '', body);
  assert.equal(first.status, 201, JSON.stringify(first.json));
  const before = s.ledger();
  const again = await s.call('post', '', body);
  assert.equal(again.status, 200, JSON.stringify(again.json));
  assert.equal(again.json.record.ma_phieu_chung, first.json.record.ma_phieu_chung);
  assert.equal(s.ledger(), before);
});

test('phiếu bị người khác sửa giữa chừng: từ chối, không đổi gì', async () => {
  const s = await seeded();
  s.db[HEADER][1].updated_at = 'cũ';
  const before = s.ledger();
  s.beforeCommit(() => { s.db[HEADER][1].updated_at = 'mới'; });
  const result = await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 40 }]), s.x.id);
  assert.equal(result.status, 409, JSON.stringify(result.json));
  assert.equal(s.ledger(), before);
});

test('hủy phiếu: phiếu đảo mang số của phiếu bị hủy', async () => {
  const s = await seeded();
  const result = await s.call('post', '/:id/huy', {}, s.x.id);
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.equal(s.db[HEADER][1].ma_phieu_xuat_huy, `${s.x.ma_phieu_chung}-HUY`);
});

test('chuyển hàng từ máy về kho: vế máy không gắn lô kho', async () => {
  const s = await seeded();
  const result = await s.call('post', '', xuatBody([{
    ma_hang: 'A', so_luong: 10, src_loai: 'may', src_id: 'MAY01', material_id: `A-${KHO}`, id_dong_nhap_nguon: s.lot('A').id,
    dich_dong_loai: 'kho', dich_dong_id: KHO, kho_dong: KHO
  }]));
  assert.equal(result.status, 201, JSON.stringify(result.json));
  const code = s.db[HEADER][2].ma_phieu_xuat;
  const leg = s.db.xuat.find(row => row.ma_phieu === code)!;
  assert.equal(isMachineOnlySlipRow(leg), true);
  assert.ok(!leg.id_dong_nhap_nguon);
  assert.equal(s.db[HEADER][2].ma_phieu_nhap, `${code}-DU`);
  assert.deepEqual([s.ton('MAY01', 'A'), s.ton(KHO, 'A')], [90, 10]);
});
