/** Trả lại kho: phần tính thuần dùng cho server, không đụng database. */
import { fold, movementOf } from '../thong-ke-nvl/stockModel';
import { parseNvlPrice, slipHasPrice } from '../xuat-nhap-tong-hop/model';

type Row = Record<string, unknown>;

export const LOAI_NHAP_LAI = ['Nhập lại từ máy giữa đợt', 'Nhập lại từ máy cuối đợt'] as const;

export type TraKhoStatus = 'cho_xac_nhan' | 'da_xac_nhan' | 'tu_choi' | 'da_huy';

export type TraKhoLine = {
  ma_nvl: string;
  material_id: string;
  ten_nvl_sx: string;
  don_vi: string;
  /** SL sản xuất yêu cầu trả. */
  so_luong: number;
  /** SL kho thực nhận, ghi khi xác nhận; phiếu nhập và tồn tính theo số này. */
  so_luong_thuc?: number;
  kho: string;
  /** Giá của lần xuất gần nhất từ kho này cho máy; chỉ để tham khảo, không tự ghi vào phiếu nhập lại. */
  don_gia: number | null;
  phan_loai_nvl?: string;
};

export type TraKhoRequest = {
  id: string;
  so_tron_id: string;
  ngay: string;
  ca: string;
  ma_may: string;
  ten_may: string;
  loai_nhap: string;
  phan_xuong: string | null;
  chi_tiet: TraKhoLine[];
  ghi_chu: string | null;
  nguoi_yeu_cau: string;
  trang_thai: TraKhoStatus;
  nguoi_xu_ly: string | null;
  xu_ly_luc: string | null;
  ly_do_tu_choi: string | null;
  ma_phieu_nhap: string | null;
  created_at: string;
  /** Phiếu nhập sinh ra từ yêu cầu đã bị hủy / xóa sau đó. */
  phieu_da_bo?: boolean;
};

/** Một kho đã cấp NVL này cho máy; hàng chỉ được trả về một trong các kho này. */
export type TraKhoWarehouse = Omit<TraKhoLine, 'ma_nvl' | 'so_luong' | 'so_luong_thuc'> & { ngay_xuat: string };

export type TraKhoSourceLine = {
  ma_nvl: string;
  material_id: string;
  ten_nvl_sx: string;
  don_vi: string;
  /** Tồn cuối ca theo Sổ trộn. */
  ton_so_tron: number;
  da_tra: number;
  dang_cho: number;
  con_lai: number;
  kho: TraKhoWarehouse[];
};

const text = (value: unknown) => String(value ?? '').trim();
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const linesOf = (value: unknown) => (Array.isArray(value) ? value : []) as Row[];

/** Phiếu tổng hợp là phiếu nhập lại từ máy còn hiệu lực. */
export function isActiveReturnSlip(header: Row) {
  if (text(header.trang_thai) === 'huy') return false;
  return header.loai === 'nhap'
    ? (LOAI_NHAP_LAI as readonly string[]).includes(text(header.loai_nhap))
    : header.loai === 'xuat' && text(header.loai_xuat) === 'Nhập lại từ máy vào kho';
}

/** SL đã nhập lại kho theo từng Sổ trộn rồi theo mã NVL. */
export function returnedByReport(headers: Row[]) {
  const result = new Map<string, Map<string, number>>();
  for (const header of headers) {
    if (!isActiveReturnSlip(header)) continue;
    for (const line of linesOf(header.chi_tiet)) {
      const report = text(line.so_tron_id);
      const code = text(line.ma_hang);
      if (!report || !code) continue;
      const byCode = result.get(report) || new Map<string, number>();
      byCode.set(code, round3((byCode.get(code) || 0) + (Number(line.so_luong) || 0)));
      result.set(report, byCode);
    }
  }
  return result;
}

/** NVL còn tại máy theo Sổ trộn, kèm các kho đã xuất NVL đó cho máy (lần xuất mới nhất đứng đầu). */
export function buildReturnSource(input: {
  report: Row;
  /** Phiếu xuất, mới nhất trước. */
  exports: Row[];
  returned: Map<string, number>;
  pending: Array<Pick<TraKhoRequest, 'chi_tiet'>>;
  /** Dòng kho_nvl của các mã trong Sổ trộn, dùng khi không có phiếu xuất nào cho máy. */
  catalog: Row[];
  normalizeKho: (name: unknown) => string;
}): { lines: TraKhoSourceLine[]; phan_xuong: string } {
  const machineKeys = [input.report.ma_may, input.report.ten_may].map(fold).filter(Boolean);
  const warehouses = new Map<string, TraKhoWarehouse[]>();
  let phanXuong = '';
  for (const header of input.exports) {
    if (header.loai !== 'xuat' || text(header.trang_thai) === 'huy') continue;
    for (const line of linesOf(header.chi_tiet)) {
      const move = movementOf(header, line);
      if (fold(move.to.kind) !== 'may' || !machineKeys.includes(fold(move.to.id))) continue;
      const fromKind = move.from.kind || (text(line.dich_dong_loai) ? text(line.nguon_dong_loai) : '') || 'kho';
      const kho = text(line.src_ten) || move.from.id || text(line.nguon_dong_ten);
      if (!kho || !move.code || fold(fromKind) !== 'kho') continue;
      phanXuong ||= text(header.phan_xuong);
      const list = warehouses.get(move.code) || [];
      if (!list.some(item => input.normalizeKho(item.kho) === input.normalizeKho(kho))) {
        const price = Number(line.don_gia);
        list.push({
          kho,
          material_id: text(line.material_id),
          ten_nvl_sx: text(line.ten_nvl_sx),
          don_vi: text(line.don_vi),
          don_gia: Number.isFinite(price) && price > 0 ? price : null,
          ...(text(line.phan_loai_nvl) ? { phan_loai_nvl: text(line.phan_loai_nvl) } : {}),
          ngay_xuat: move.ngay
        });
      }
      warehouses.set(move.code, list);
    }
  }

  const pendingByCode = new Map<string, number>();
  for (const request of input.pending) {
    for (const line of request.chi_tiet || []) {
      pendingByCode.set(line.ma_nvl, (pendingByCode.get(line.ma_nvl) || 0) + (Number(line.so_luong) || 0));
    }
  }

  // Trùng mã trong Sổ trộn thì lấy dòng cuối, cùng cách với bước kiểm tra lúc ghi phiếu nhập.
  const reportLines = new Map<string, Row>();
  for (const line of linesOf(input.report.bang_ban_giao)) {
    const code = text(line.ma_nvl || line.ma_npl);
    if (code) reportLines.set(code, line);
  }
  const lines: TraKhoSourceLine[] = [];
  for (const [code, line] of reportLines) {
    const ton = Number(line.ton_cuoi_ca) || 0;
    if (ton <= 0) continue;
    const materialId = text(line.material_id);
    const unit = text(line.dvt || line.don_vi);
    const own = input.catalog.find(row => text(row.id) === materialId && text(row.ma_npl) === code);
    const kho = warehouses.get(code) || (own && text(own.ten_kho) ? [{
      kho: text(own.ten_kho),
      material_id: materialId,
      ten_nvl_sx: text(own.ten_nvl_sx),
      don_vi: text(own.don_vi),
      don_gia: null,
      ngay_xuat: ''
    }] : []);
    const daTra = input.returned.get(code) || 0;
    const dangCho = round3(pendingByCode.get(code) || 0);
    lines.push({
      ma_nvl: code,
      material_id: materialId,
      ten_nvl_sx: text(line.ten_nvl_sx || line.ten_nvl) || kho[0]?.ten_nvl_sx || '',
      don_vi: unit || kho[0]?.don_vi || 'kg',
      ton_so_tron: ton,
      da_tra: daTra,
      dang_cho: dangCho,
      con_lai: Math.max(0, round3(ton - daTra - dangCho)),
      // Sổ trộn ghi theo kg: kho xuất theo ĐVT khác (cuộn, cái) thì không quy đổi được.
      kho: kho.filter(item => fold(item.don_vi || 'kg') === fold(unit || 'kg'))
    });
  }
  return { lines, phan_xuong: phanXuong };
}

/** Kiểm tra dòng sản xuất gửi lên và chép tên, giá, ID từ nguồn; không tin số liệu phía màn hình. */
export function resolveRequestLines(
  source: TraKhoSourceLine[],
  raw: unknown,
  normalizeKho: (name: unknown) => string,
  labelOf: (line: { material_id: string; ma_nvl: string; ten_nvl_sx: string }) => string
): { error: string } | { lines: TraKhoLine[] } {
  const picked = linesOf(raw);
  if (!picked.length) return { error: 'Chọn ít nhất một NVL để trả lại kho.' };
  const lines: TraKhoLine[] = [];
  const requested = new Map<string, number>();
  for (const item of picked) {
    const line = source.find(row => row.ma_nvl === text(item.ma_nvl));
    if (!line) return { error: 'NVL đã chọn không còn tồn tại máy. Hãy tải lại.' };
    const label = labelOf(line);
    const qty = round3(Number(item.so_luong));
    if (!Number.isFinite(qty) || qty <= 0) return { error: `${label}: nhập số lượng trả lớn hơn 0.` };
    const kho = line.kho.find(row => normalizeKho(row.kho) === normalizeKho(item.kho));
    if (!kho) return { error: `${label}: chỉ được trả về kho đã xuất NVL này cho máy.` };
    const total = round3((requested.get(line.ma_nvl) || 0) + qty);
    if (total > line.con_lai + 1e-9) return { error: `${label}: tại máy chỉ còn ${line.con_lai} ${line.don_vi}, không trả được ${total}.` };
    requested.set(line.ma_nvl, total);
    const { ngay_xuat: _ngay, ...rest } = kho;
    lines.push({
      ...rest,
      ma_nvl: line.ma_nvl,
      material_id: rest.material_id || line.material_id,
      ten_nvl_sx: rest.ten_nvl_sx || line.ten_nvl_sx,
      don_vi: rest.don_vi || line.don_vi,
      so_luong: qty
    });
  }
  return { lines };
}

/** Giá kho gõ khi xác nhận, theo thứ tự dòng. Chỉ trả cuối đợt mới có giá; để trống là 0. */
export function resolveReturnPrices(request: TraKhoRequest, raw: unknown): { error: string } | { prices: number[] } {
  const typed = Array.isArray(raw) ? raw : [];
  const allowed = slipHasPrice('nhap', request.loai_nhap, 'may');
  const prices: number[] = [];
  for (const [index, line] of request.chi_tiet.entries()) {
    const value = allowed ? text(typed[index]) : '';
    const price = value ? parseNvlPrice(value) : 0;
    if (!Number.isFinite(price) || price < 0) return { error: `${line.ten_nvl_sx || line.ma_nvl}: giá phải lớn hơn hoặc bằng 0.` };
    prices.push(price);
  }
  return { prices };
}

/** Lý do ghi sẵn cho phiếu nhập lại; kho sửa được khi xác nhận. */
export const defaultReturnReason = (request: Pick<TraKhoRequest, 'ten_may' | 'ma_may'>) =>
  `Trả lại kho từ ${request.ten_may || request.ma_may}`;

/** SL kho thực nhận, theo thứ tự dòng. Bắt buộc điền từng dòng; 0 là không nhận được dòng đó. */
export function resolveActualQuantities(request: TraKhoRequest, raw: unknown): { error: string } | { quantities: number[] } {
  const typed = Array.isArray(raw) ? raw : [];
  const quantities: number[] = [];
  for (const [index, line] of request.chi_tiet.entries()) {
    const label = line.ten_nvl_sx || line.ma_nvl;
    if (!text(typed[index])) return { error: `${label}: nhập SL thực tế. Nếu không thấy ô này, hãy tải lại trang.` };
    const qty = round3(parseNvlPrice(typed[index]));
    if (!Number.isFinite(qty) || qty < 0) return { error: `${label}: SL thực tế không hợp lệ.` };
    quantities.push(qty);
  }
  if (!quantities.some(qty => qty > 0)) return { error: 'SL thực tế của mọi dòng đều bằng 0. Nếu không nhận hàng, hãy bấm Từ chối.' };
  return { quantities };
}

/** Phiếu nhập lại kho sinh từ yêu cầu; đi qua đúng đường ghi của phiếu tổng hợp. */
export function buildReturnSlipBody(request: TraKhoRequest, options: {
  ngay: string; nguoiXacNhan: string; quantities: number[]; prices?: number[]; lyDo?: string;
}) {
  return {
    loai: 'nhap',
    ngay: options.ngay,
    caList: request.ca ? [request.ca] : [],
    nguon_loai: 'may',
    nguon_id: request.ma_may,
    loai_nhap: request.loai_nhap,
    phan_xuong: request.phan_xuong || '',
    ly_do: options.lyDo || defaultReturnReason(request),
    ghi_chu: request.ghi_chu || '',
    nguoi_lap: options.nguoiXacNhan,
    nguoi_giao: request.nguoi_yeu_cau,
    lines: request.chi_tiet.flatMap((line, index) => {
      if (!(options.quantities[index] > 0)) return [];
      // 4 số lẻ để bộ đọc số không hiểu 120.125 thành 120125.
      const qty = options.quantities[index].toFixed(4);
      return [{
        ma_hang: line.ma_nvl,
        material_id: line.material_id,
        ten_nvl_sx: line.ten_nvl_sx,
        don_vi: line.don_vi,
        so_luong: qty,
        don_gia: options.prices?.[index] || 0,
        ...(fold(line.don_vi) === 'kg' ? { quy_doi_kg: qty } : {}),
        ...(line.phan_loai_nvl ? { phan_loai_nvl: line.phan_loai_nvl } : {}),
        kho_dong: line.kho,
        ton_may_nhom_kho: line.kho,
        so_tron_id: request.so_tron_id,
        ngay_dong: request.ngay,
        ca_dong: request.ca
      }];
    })
  };
}
