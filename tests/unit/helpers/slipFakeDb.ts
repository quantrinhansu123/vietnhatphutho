/** Database giả trong bộ nhớ + route phiếu nhập xuất, dùng chung cho các bộ kiểm thử phiếu kho. */
import assert from 'node:assert/strict';
import { registerXuatNhapTongHopRoutes } from '../../../src/features/xuat-nhap-tong-hop/registerRoutes';
import { SlipConflictError } from '../../../src/features/xuat-nhap-tong-hop/slipTransaction';
import { stockEffectsOf } from '../../../src/features/xuat-nhap-tong-hop/slipRevision';

export type Row = Record<string, any>;
export const HEADER = 'phieu_nhap_xuat_tong_hop';
export const KHO = 'Kho NVL chính';

/** Database giả trong bộ nhớ, có mô phỏng trigger trừ tồn lô. */
export function makeApp(extra: Record<string, Row[]> = {}, stamped = false) {
  const db: Record<string, Row[]> = {
    [HEADER]: [], nhap: [], xuat: [],
    kho: [{ ten_kho: KHO, ma_kho: 'K1' }, { ten_kho: 'Kho PC', ma_kho: 'K2' }],
    may: [{ ma_may: 'MAY01', ten_may: 'Máy 1' }, { ma_may: 'MAY02', ten_may: 'Máy 2' }],
    ncc: [{ id: 'n1', ma_nha_cung_cap: 'NCC1', ten_nha_cung_cap: 'NCC Một' }],
    nvl: ['A', 'B', 'C'].flatMap(code => [KHO].map(kho => ({
      id: `${code}-${kho}`, ma_npl: code, ten_npl: `Tên ${code}`, ten_nvl_sx: `SX ${code}`, ten_kho: kho, don_vi: 'kg', ton_dau_ky: 0
    }))),
    ...structuredClone(extra)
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
    let op = 'select'; let payload: any; let window: [number, number] | null = null; let single = false; const sorts: Array<(a: Row, b: Row) => number> = [];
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
      const sorted = hits().sort((a, b) => sorts.reduce((result, by) => result || by(a, b), 0));
      const rows = window ? sorted.slice(window[0], window[1] + 1) : sorted;
      return { data: structuredClone(single ? rows[0] ?? null : rows), error: null };
    };
    const query: any = {
      select: () => query,
      order: (key: string, options: { ascending?: boolean } = {}) => {
        const sign = options.ascending === false ? -1 : 1;
        sorts.push((a, b) => sign * String(a[key] ?? '').localeCompare(String(b[key] ?? '')));
        return query;
      },
      limit: (count: number) => { window = [0, count - 1]; return query; },
      maybeSingle: () => { single = true; return query; },
      neq: (key: string, value: any) => { filters.push(row => row[key] !== value); return query; },
      // Chỉ hỗ trợ dạng `cột.eq."giá trị"` mà route đang dùng.
      or: (expression: string) => {
        const parts = [...expression.matchAll(/(\w+)\.eq\."([^"]*)"/g)];
        filters.push(row => parts.some(([, key, value]) => row[key] === value));
        return query;
      },
      contains: (key: string, value: string) => {
        // Cột jsonb: supabase-js đổi mảng JS thành `{[object Object]}`, database báo lỗi; phải truyền chuỗi JSON.
        if (typeof value !== 'string') throw new Error('invalid input syntax for type json');
        const wants = JSON.parse(value) as Row[];
        filters.push(row => wants.every(want => (row[key] || []).some((item: Row) => Object.entries(want).every(([k, v]) => item[k] === v))));
        return query;
      },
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
  const { createSlip } = registerXuatNhapTongHopRoutes(app, {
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
    liveKhoNvlIds: async (codes: string[]) => new Map(codes.map(code => [code, new Set(db.nvl.filter(row => row.ma_npl === code).map(row => row.id))])),
    slipsHaveCatalogStamp: async () => stamped,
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
  return { app, routes, supabase: { from } as any, createSlip, normalizeKho, db, call, ton, ledger, history, fail, seq: () => seq, beforeCommit: (fn: () => void) => { hook = fn; } };
}
