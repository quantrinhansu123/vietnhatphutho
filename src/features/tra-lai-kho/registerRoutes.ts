/**
 * Yêu cầu trả lại kho: sản xuất gửi → kho xác nhận → sinh phiếu nhập lại từ máy.
 * Phiếu nhập và trạng thái yêu cầu được ghi trong cùng một transaction.
 */
import type { Express } from 'express';
import { nvlLabel } from '../../utils/nvlServerLabel';
import type { CreateSlip } from '../xuat-nhap-tong-hop/registerRoutes';
import {
  LOAI_NHAP_LAI, buildReturnSlipBody, buildReturnSource, resolveRequestLines, returnedByReport,
  type ReturnLotChoice, type TraKhoRequest, type TraKhoSourceLine
} from './logic';

type Row = Record<string, unknown>;

export type TraLaiKhoDeps = {
  supabase: { from: (table: string) => any } | null;
  tables: { request: string; header: string; soTron: string; materials: string };
  createSlip: CreateSlip;
  isMissingTable: (error: { message?: string; code?: string } | null) => boolean;
  normalizeKho: (name: unknown) => string;
  today: () => string;
};

const text = (value: unknown) => String(value ?? '').trim();
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PHAN_XUONG = ['Đặc', 'Sóng', 'Rỗng', 'Nẹp'];
const PAGE = 1000;

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

/** SL đã nhập lại kho của các Sổ trộn (id → mã NVL → SL), đọc từ phiếu tổng hợp còn hiệu lực. */
export async function loadReturnedByReport(
  supabase: { from: (table: string) => any },
  headerTable: string,
  isMissingTable: TraLaiKhoDeps['isMissingTable']
) {
  const headers: Row[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase.from(headerTable)
      .select('id, loai, loai_nhap, loai_xuat, trang_thai, chi_tiet')
      .in('loai_nhap', [...LOAI_NHAP_LAI])
      .order('id')
      .range(offset, offset + PAGE - 1);
    if (error) {
      if (isMissingTable(error)) return returnedByReport([]);
      throw new Error(error.message || 'Không đọc được phiếu nhập lại kho.');
    }
    headers.push(...(data || []));
    if ((data || []).length < PAGE) break;
  }
  // Luồng cũ: nhập lại từ máy ghi bằng phiếu xuất.
  const legacy = await supabase.from(headerTable)
    .select('id, loai, loai_nhap, loai_xuat, trang_thai, chi_tiet')
    .in('loai_xuat', ['Nhập lại từ máy vào kho'])
    .order('id')
    .range(0, PAGE - 1);
  if (legacy.error) throw new Error(legacy.error.message || 'Không đọc được phiếu nhập lại kho.');
  return returnedByReport([...headers, ...(legacy.data || [])]);
}

export function registerTraLaiKhoRoutes(app: Express, deps: TraLaiKhoDeps) {
  const db = () => {
    if (!deps.supabase) throw new HttpError(503, 'Supabase chưa được cấu hình.');
    return deps.supabase;
  };
  const check = <T,>(result: { data: T; error: { message?: string; code?: string } | null }, fallback: string): T => {
    if (result.error) {
      if (deps.isMissingTable(result.error)) {
        throw new HttpError(503, 'Chưa có bảng yêu cầu trả kho. Hãy chạy supabase-yeu-cau-tra-kho.sql.');
      }
      throw new Error(result.error.message || fallback);
    }
    return result.data;
  };
  const route = (handler: (req: any, res: any) => Promise<unknown>) => async (req: any, res: any) => {
    try {
      return await handler(req, res);
    } catch (error: any) {
      return res.status(error instanceof HttpError ? error.status : 500).json({ error: error?.message || 'Lỗi xử lý yêu cầu trả kho.' });
    }
  };

  async function loadRequest(id: string): Promise<TraKhoRequest> {
    if (!UUID.test(id)) throw new HttpError(400, 'Mã yêu cầu không hợp lệ.');
    const rows = check<Row[]>(await db().from(deps.tables.request).select('*').eq('id', id).limit(1), 'Không đọc được yêu cầu.');
    if (!rows?.[0]) throw new HttpError(404, 'Không tìm thấy yêu cầu trả kho.');
    return rows[0] as unknown as TraKhoRequest;
  }

  /** Sổ trộn mới nhất có bảng bàn giao của máy: tồn máy hiện tại nằm ở phiếu này. */
  async function loadSource(maMay: string): Promise<{ report: Row | null; lines: TraKhoSourceLine[]; phan_xuong: string }> {
    const key = maMay.replace(/["'\\]/g, '');
    const reports = check<Row[]>(await db().from(deps.tables.soTron)
      .select('id, ngay, ca, ma_may, ten_may, bang_ban_giao, created_at')
      .or(`ma_may.eq."${key}",ten_may.eq."${key}"`)
      .order('ngay', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(20), 'Không tải được Sổ trộn.');
    const report = (reports || []).find(row => Array.isArray(row.bang_ban_giao) && row.bang_ban_giao.length);
    if (!report) return { report: null, lines: [], phan_xuong: '' };
    const codes = [...new Set((report.bang_ban_giao as Row[]).map(line => text(line.ma_nvl || line.ma_npl)).filter(Boolean))];
    const [exports, returned, pending, catalog] = await Promise.all([
      db().from(deps.tables.header)
        .select('id, loai, ngay, trang_thai, nguon_loai, nguon_id, dich_loai, dich_id, loai_xuat, phan_xuong, chi_tiet')
        .eq('loai', 'xuat').order('ngay', { ascending: false }).order('created_at', { ascending: false }).limit(PAGE),
      loadReturnedByReport(db(), deps.tables.header, deps.isMissingTable),
      db().from(deps.tables.request).select('chi_tiet').eq('so_tron_id', report.id).eq('trang_thai', 'cho_xac_nhan'),
      db().from(deps.tables.materials).select('id, ma_npl, ten_nvl_sx, ten_kho, don_vi').in('ma_npl', codes)
    ]);
    return {
      report,
      ...buildReturnSource({
        report,
        exports: check<Row[]>(exports, 'Không tải được phiếu xuất cho máy.') || [],
        returned: returned.get(text(report.id)) || new Map(),
        pending: check<TraKhoRequest[]>(pending, 'Không tải được yêu cầu đang chờ.') || [],
        catalog: check<Row[]>(catalog, 'Không tải được danh mục NVL.') || [],
        normalizeKho: deps.normalizeKho
      })
    };
  }

  app.get('/api/yeu-cau-tra-kho', route(async (req, res) => {
    const status = text(req.query.trang_thai);
    const machine = text(req.query.ma_may);
    let query = db().from(deps.tables.request).select('*').order('created_at', { ascending: false }).limit(200);
    if (status) query = query.eq('trang_thai', status);
    if (machine) query = query.eq('ma_may', machine);
    const records = (check<Row[]>(await query, 'Không tải được yêu cầu trả kho.') || []) as unknown as TraKhoRequest[];
    const codes = records.map(row => text(row.ma_phieu_nhap)).filter(Boolean);
    if (codes.length) {
      const slips = check<Row[]>(await db().from(deps.tables.header).select('ma_phieu_chung, trang_thai').in('ma_phieu_chung', codes),
        'Không đọc được phiếu nhập lại kho.') || [];
      const live = new Set(slips.filter(row => text(row.trang_thai) !== 'huy').map(row => text(row.ma_phieu_chung)));
      for (const row of records) if (text(row.ma_phieu_nhap)) row.phieu_da_bo = !live.has(text(row.ma_phieu_nhap));
    }
    return res.json({ records });
  }));

  app.get('/api/yeu-cau-tra-kho/nguon', route(async (req, res) => {
    const maMay = text(req.query.ma_may);
    if (!maMay) throw new HttpError(400, 'Chọn máy cần trả NVL.');
    const { report, lines, phan_xuong } = await loadSource(maMay);
    return res.json({
      so_tron: report ? { id: report.id, ngay: text(report.ngay).slice(0, 10), ca: text(report.ca) } : null,
      lines,
      phan_xuong
    });
  }));

  app.post('/api/yeu-cau-tra-kho', route(async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Row;
    const maMay = text(body.ma_may);
    const loaiNhap = text(body.loai_nhap);
    const nguoi = text(body.nguoi_yeu_cau).slice(0, 120);
    const phanXuong = text(body.phan_xuong);
    if (!maMay) throw new HttpError(400, 'Chọn máy cần trả NVL.');
    if (!nguoi) throw new HttpError(400, 'Thiếu người yêu cầu.');
    if (!(LOAI_NHAP_LAI as readonly string[]).includes(loaiNhap)) throw new HttpError(400, 'Chọn trả lại giữa đợt hoặc cuối đợt.');
    if (!PHAN_XUONG.includes(phanXuong)) throw new HttpError(400, 'Chọn loại sản xuất.');
    const { report, lines: source } = await loadSource(maMay);
    if (!report) throw new HttpError(400, 'Máy này chưa có Sổ trộn nên chưa xác định được tồn tại máy.');
    if (text(report.id) !== text(body.so_tron_id)) {
      throw new HttpError(409, 'Máy vừa có Sổ trộn mới hơn. Hãy tải lại tồn tại máy rồi gửi lại.');
    }
    const resolved = resolveRequestLines(source, body.lines, deps.normalizeKho,
      line => nvlLabel(line.material_id, line.ma_nvl, line.ten_nvl_sx));
    if ('error' in resolved) throw new HttpError(400, resolved.error);
    const rows = check<Row[]>(await db().from(deps.tables.request).insert({
      so_tron_id: report.id,
      ngay: text(report.ngay).slice(0, 10),
      ca: text(report.ca),
      ma_may: text(report.ma_may) || maMay,
      ten_may: text(report.ten_may),
      loai_nhap: loaiNhap,
      phan_xuong: phanXuong,
      chi_tiet: resolved.lines,
      ghi_chu: text(body.ghi_chu).slice(0, 1000) || null,
      nguoi_yeu_cau: nguoi
    }).select('*'), 'Không lưu được yêu cầu trả kho.');
    return res.status(201).json({ success: true, record: rows?.[0] || null });
  }));

  /** Đổi trạng thái không ghi phiếu; chỉ yêu cầu còn chờ mới đổi được. */
  async function closeRequest(id: string, set: Row) {
    await loadRequest(id);
    const rows = check<Row[]>(await db().from(deps.tables.request)
      .update({ ...set, xu_ly_luc: new Date().toISOString() })
      .eq('id', id).eq('trang_thai', 'cho_xac_nhan').select('*'), 'Không cập nhật được yêu cầu.');
    if (!rows?.length) throw new HttpError(409, 'Yêu cầu này đã được xử lý. Hãy tải lại.');
    return rows[0];
  }

  app.post('/api/yeu-cau-tra-kho/:id/huy', route(async (req, res) =>
    res.json({ success: true, record: await closeRequest(text(req.params.id), {
      trang_thai: 'da_huy', nguoi_xu_ly: text(req.body?.nguoi) || null
    }) })));

  app.post('/api/yeu-cau-tra-kho/:id/tu-choi', route(async (req, res) => {
    const reason = text(req.body?.ly_do).slice(0, 500);
    if (!reason) throw new HttpError(400, 'Nhập lý do từ chối.');
    return res.json({ success: true, record: await closeRequest(text(req.params.id), {
      trang_thai: 'tu_choi', nguoi_xu_ly: text(req.body?.nguoi) || null, ly_do_tu_choi: reason
    }) });
  }));

  app.post('/api/yeu-cau-tra-kho/:id/xac-nhan', route(async (req, res) => {
    const nguoi = text(req.body?.nguoi).slice(0, 120);
    if (!nguoi) throw new HttpError(400, 'Thiếu người xác nhận.');
    const request = await loadRequest(text(req.params.id));
    if (request.trang_thai !== 'cho_xac_nhan') throw new HttpError(409, 'Yêu cầu này đã được xử lý. Hãy tải lại.');
    // Mỗi dòng: lô kho đã chọn, hoặc bỏ trống để tự cộng trả vào lô đã xuất. Giá lấy theo lô.
    const raw = Array.isArray(req.body?.lo) ? req.body.lo as unknown[] : [];
    const lots: ReturnLotChoice[] = request.chi_tiet.map((_line, index) => {
      const item = (raw[index] && typeof raw[index] === 'object' ? raw[index] : {}) as Row;
      return { id: text(item.id), lo_moi: item.lo_moi === true, don_gia: item.don_gia as number };
    });
    const missing = lots.findIndex(lot => lot.lo_moi && (typeof lot.don_gia !== 'number' || !Number.isFinite(lot.don_gia) || lot.don_gia < 0));
    if (missing >= 0) {
      const line = request.chi_tiet[missing];
      throw new HttpError(400, `${nvlLabel(line.material_id, line.ma_nvl, line.ten_nvl_sx)}: nhập đơn giá cho lô mới trước khi xác nhận.`);
    }
    const result = await deps.createSlip(
      buildReturnSlipBody(request, lots, { ngay: deps.today(), nguoiXacNhan: nguoi }),
      {
        also: (tx, maPhieu) => tx.add({
          op: 'update',
          table: deps.tables.request,
          where: { id: request.id },
          expect: { trang_thai: 'cho_xac_nhan' },
          set: { trang_thai: 'da_xac_nhan', nguoi_xu_ly: nguoi, xu_ly_luc: new Date().toISOString(), ma_phieu_nhap: maPhieu },
          one: true
        })
      }
    );
    return res.status(result.status).json(result.body);
  }));
}
