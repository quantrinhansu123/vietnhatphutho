import { formatPhuThoDateLower } from '../../components/cutOrderPrint';
import {
  catDisplayName,
  normalizeCatLeSanPhamList,
  parseMeterLabel,
  type CatLeSanPhamLine
} from './logic';
import {
  formatMeterNumber,
  summarizeCatLeLineMeters,
  type CatLeLineMeterSummary
} from './meterSummary';
import { catLeStockQty, type CatLeStockActions } from './stockActions';

export interface CatLeSlipPrintSourceInput {
  id?: string;
  ma_lenh?: string | null;
  ngay_cat?: string | null;
  trang_thai?: string | null;
  ghi_chu?: string | null;
  nguoi_thuc_hien?: string | null;
  nguoi_lap?: string | null;
  ma_phieu_xuat?: string | null;
  ma_phieu_nhap_tp?: string | null;
  ma_phieu_nhap_thua?: string | null;
  kho_actions?: CatLeStockActions | null;
  san_pham?: CatLeSanPhamLine[] | unknown[] | null;
}

export interface CatLeSlipPrintOrderRow {
  stt: number;
  tenHang: string;
  khachHang: string;
  maMoi: string;
  maGoc: string;
  dvt: string;
  doLi: string;
  kho: string;
  dai: string;
  soLuong: number;
  ghiChu: string;
}

export interface CatLeSlipPrintModel {
  maLenh: string;
  ngayCatIso: string;
  placeDateText: string;
  loaiDon: string;
  ghiChu: string;
  nguoiThucHien: string;
  nguoiLap: string;
  dataMode: 'planned' | 'partial_actual' | 'actual';
  dataModeLabel: string;
  ledgerSlipCodes: string[];
  orderRows: CatLeSlipPrintOrderRow[];
  sourceSummaries: CatLeLineMeterSummary[];
}

function splitSlipCodes(value: unknown): string[] {
  return String(value ?? '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
}

/**
 * Dựng dữ liệu cho mẫu phiếu cắt lẻ (theo Ảnh 1 ĐƠN ĐẶT CẮT LẺ + dòng tổng hợp Ảnh 2).
 * Phân biệt rõ bản dự kiến (nháp/chờ duyệt) và bản thực tế (đã ghi sổ kho), không tự ghi kho.
 */
export function buildCatLeSlipPrintModel(
  lenh: CatLeSlipPrintSourceInput,
  options?: { isDraft?: boolean; loaiDon?: string }
): CatLeSlipPrintModel {
  const isDraft = Boolean(options?.isDraft);
  const lines = normalizeCatLeSanPhamList(lenh.san_pham);
  const ngayCatIso = String(lenh.ngay_cat || '').slice(0, 10);
  const effectiveActions = isDraft ? undefined : lenh.kho_actions || undefined;
  const effectiveTrangThai = isDraft ? 'moi' : String(lenh.trang_thai || 'moi');

  const sourceSummaries = lines.map((line, index) =>
    summarizeCatLeLineMeters(line, {
      lineIndex: index,
      ngayCat: ngayCatIso,
      trangThai: effectiveTrangThai,
      khoActions: effectiveActions
    })
  );

  const actionValues = Object.values(effectiveActions || {});
  const ledgerCodesFromActions = Array.from(
    new Set(actionValues.map(action => String(action.ma_phieu || '').trim()).filter(Boolean))
  );
  const fallbackLedgerCodes = isDraft
    ? []
    : Array.from(
        new Set([
          ...splitSlipCodes(lenh.ma_phieu_xuat),
          ...splitSlipCodes(lenh.ma_phieu_nhap_tp),
          ...splitSlipCodes(lenh.ma_phieu_nhap_thua)
        ])
      );
  const ledgerSlipCodes =
    ledgerCodesFromActions.length > 0 ? ledgerCodesFromActions : fallbackLedgerCodes;

  const hasAnyActual =
    !isDraft &&
    (sourceSummaries.some(s => s.dataMode === 'actual' || s.dataMode === 'partial_actual') ||
      effectiveTrangThai === 'hoan_thanh' ||
      ledgerSlipCodes.length > 0);
  const allActual =
    !isDraft &&
    ((sourceSummaries.length > 0 && sourceSummaries.every(s => s.dataMode === 'actual')) ||
      effectiveTrangThai === 'hoan_thanh');

  const dataMode: CatLeSlipPrintModel['dataMode'] = allActual
    ? 'actual'
    : hasAnyActual
      ? 'partial_actual'
      : 'planned';

  const dataModeLabel =
    dataMode === 'actual'
      ? 'Thực tế · Đã ghi sổ kho'
      : dataMode === 'partial_actual'
        ? 'Thực tế một phần · Đang ghi sổ kho'
        : 'Dự kiến · Chưa ghi sổ kho';

  const orderRows: CatLeSlipPrintOrderRow[] = lines.map((line, index) => {
    const nguon = line.san_pham_nguon;
    const cat1 = line.san_pham_cat_1;
    const tenHang =
      catDisplayName(cat1.ten_sp, nguon.mo_ta_tem, nguon.ten_sp) ||
      String(nguon.ten_goc || nguon.ten_sp || '').trim();
    const maGoc = String(nguon.ma_amis || nguon.ma_sp || '').trim();
    const maMoi = String(cat1.ma_amis || '').trim() || maGoc;
    const dvt =
      String((cat1 as unknown as { don_vi?: string })?.don_vi || nguon.don_vi || 'Tấm').trim() ||
      'Tấm';
    const doLi = String(cat1.do_li || nguon.do_li || '').trim();
    const widthVal = parseMeterLabel(cat1.do_day_m) ?? parseMeterLabel(nguon.do_day_m);
    const lengthVal =
      (Number(cat1.m_dai) > 0 ? Number(cat1.m_dai) : null) ?? parseMeterLabel(cat1.do_dai_m);

    return {
      stt: index + 1,
      tenHang,
      khachHang: String(line.khach_hang || '').trim(),
      maMoi,
      maGoc,
      dvt,
      doLi,
      kho: widthVal ? formatMeterNumber(widthVal) : '',
      dai: lengthVal ? formatMeterNumber(lengthVal) : '',
      soLuong: catLeStockQty(line, 'cat_1'),
      ghiChu: String(line.ghi_chu || '').trim()
    };
  });

  const maLenh = String(lenh.ma_lenh || '').trim() || (isDraft ? 'Bản nháp (chưa lưu)' : '—');
  const placeDateText = ngayCatIso ? formatPhuThoDateLower(ngayCatIso) : 'Phú Thọ';
  const loaiDon =
    String(options?.loaiDon || '').trim() || 'Đơn đặt sản xuất theo quy cách của khách / Lệnh cắt lẻ';

  return {
    maLenh,
    ngayCatIso,
    placeDateText,
    loaiDon,
    ghiChu: String(lenh.ghi_chu || '').trim(),
    nguoiThucHien: String(lenh.nguoi_thuc_hien || '').trim(),
    nguoiLap: String(lenh.nguoi_lap || '').trim(),
    dataMode,
    dataModeLabel,
    ledgerSlipCodes,
    orderRows,
    sourceSummaries
  };
}
