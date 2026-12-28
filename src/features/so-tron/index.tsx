import { OTichTraKho, TraKhoSoTron } from '../tra-lai-kho/TraKhoSoTron';
import { useNvlGroupCodeOf } from '../../components/NvlGroupCode';
import { serializeNvlDocument } from '../../utils/nvlDocument';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronDown, ClipboardList, ExternalLink, Loader2, Lock, Minus, Plus, Printer, RefreshCw, Save, Trash2, Unlock, X } from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';
import { useTabAccess } from '../../app/useTabAccess';
import { GuideButton } from '../huong-dan-man-hinh';
import { pathFromTab } from '../../routes';
import SearchableMultiSelect from '../../components/SearchableMultiSelect';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import {
  findMachineByRef,
  machineSelectValue,
  normalizeMachines,
  type MachineRow
} from '../danh-sach-may';
import { buildScopeKeys, filterMachinesByScope, matchesScopeKeys, useMyMachineScope } from '../_shared/machineScope';
import { normalizeMaterialsInventory, type MaterialRow } from '../kho-nvl';
import { normalizeWarehouseName } from '../kho-hang';
import { normalizeProducts } from '../san-pham';
import { parseProductionNameParts } from '../../utils/productProductionName';
import { isExternalStaffCode, resolveScheduleStaffName } from '../../utils/externalStaff';
import { computeSoTronSummary, normalizeMang, SO_TRON_CHI_TIEU_MAU } from './summary';
import { weightWithoutMembrane } from './membraneWeight';
import { formatGiaoCaKg, tongGiaoCaKg } from './giaoCa';
import { PhieuGiaoCaModal } from './PhieuGiaoCaModal';
import { assertSoTron, canDeleteSoTron, canSeeSoTronThanhPham, type SoTronSlipGate } from './soTronPhanQuyen';
import type { AuthUser } from '../../app/authUser';
import { actorForSoTron, soTronAuthHeaders, soTronScopesFor } from './soTronSession';
import { SoTronDatePicker, formatNgayVN } from './SoTronDatePicker';
import { doiKhoangNgay, khoangMacDinh, type KhoangNgay } from './khoangNgay';
import { SoTronReauthDialog } from './SoTronReauthDialog';
import { SuCoTimeInput } from './SuCoTimeInput';
import { printPhieuGiaoCaSlip } from './printPhieuGiaoCa';
import { dienLayKho, vatTuCuaDongXuat } from './layKho';
import { laMaHat } from './maHat';
import { soBanGiao, type SoGoTay } from './banGiaoTay';
import { docTonPheu, luuTonPheu, TON_PHEU_TRONG, type TonPheu } from './lanTayLong';
import { danhSachPhieu, ganPhieuChoLenh, khoaPhieu, khoaTyLe, khoiTheoPhieu, nhanTyLe, type PhieuOption } from './tyLeTron';
import { tonCuoiSauTra, tonSauTraKho, traKhoTheoDong, type SoTronTraKho } from '../../utils/soTronTraKho';
import type { TraKhoRequest } from '../tra-lai-kho/logic';
import { dongBoTon, type TonCaTruoc } from './dongBoTon';
import { RowActionsMenu } from '../../components/shared/table/RowActionsMenu';
import { boKhoiKhoi, congLan, datTongTay, docTongTay, tongSuDungDong, tongTayHieuLuc, type TongTay } from './tongSuDung';
import { normalizeProductionOrders, type ProductionOrderRow } from '../ke-hoach-san-xuat';
import type { OrderProductLine } from '../_shared/productionProductHelpers';
import { findShiftChainMeta, getProductionShiftOptions, normalizeShiftSettings, resolveLogicalNextShiftSlot, resolveLogicalPreviousShiftSlot, resolveShiftName, type ShiftSetting } from '../../utils/shiftSettings';
import { STANDARD_SHIFTS } from '../../types';
import { normalizeWarehouseMovements } from '../phieu-xuat-nhap-kho';
import { mainLineTotalWeightKg } from './dinhMucVatTu';
import {
  SU_CO_MAU,
  type SuCoRow,
  gioSuCoRow,
  kgSuCoRow,
  tongSuCo,
  formatTongSuCo,
  suCoOptionLabel,
  composeSuCo,
  parseSuCo,
  tinhTongGioTuKhoang
} from './suCoGiaoCa';
import { lenhDaSanXuatDu, tinhSanXuatConLai } from './sanXuatConLai';


const CHI_NHANH_MAC_DINH = 'Phú Thọ';
const TAB_SO_TRON = [
  { key: 'ty-le', label: 'Tỷ lệ trộn' },
  { key: 'san-pham', label: 'Sản phẩm' },
  { key: 'hang-loi', label: 'Hàng lỗi hỏng' },
  { key: 'su-co', label: 'Sự cố sản xuất' },
  { key: 'ban-giao', label: 'Nhựa bàn giao ca sau' }
] as const;
type TabSoTron = (typeof TAB_SO_TRON)[number]['key'];
const SO_LAN_TRON_MAC_DINH = 5;
const SO_LAN_TRON_TOI_DA = 20;
/** Số lần trộn = làm tròn lên (tổng trọng lượng sản phẩm / (cối mẫu × hệ số này)). */
const HE_SO_LAN_TRON = 5;
/** Ngừng gõ cối thực tế chừng này thì tự điền NVL. */
const CHO_DIEN_NVL_MS = 1000;

type CoiMauNvl = {
  material_id: string;
  ma_nvl: string;
  ten_nvl: string;
  ten_nvl_sx: string;
  dvt: string;
  gia_tri: string;
  /** Tổng trọng lượng kg trên phiếu trộn định mức — hiện ở cột Định mức vật tư. */
  tong_khoi_luong: string;
};
type CoiMauItem = {
  ma_lenh_sx: string;
  ten_phieu: string;
  /** Id phiếu định mức (bang_tron_vat_tu_dinh_muc.id) — dùng để lưu phieu_tron_thuc_te. */
  dinh_muc_id?: string;
  ma_sp: string;
  ten_sp: string;
  dinh_luong_coi: string;
  tong_trong_luong: string;
  ghi_chu: string;
  nvl: CoiMauNvl[];
};

/** Tách chuỗi mã lệnh (nhiều lệnh ngăn nhau bằng , ; | /) thành từng mã. */
function splitLenhCodes(value: string) {
  return str(value)
    .split(/[,;|/]+/)
    .map(part => part.trim())
    .filter(Boolean);
}

type NvlRow = {
  key: string;
  /** Id NVL trong kho (gộp theo id, fallback mã) */
  material_id: string;
  ma_nvl: string;
  ten_nvl: string;
  ten_nvl_sx: string;
  dvt: string;
  /** Định mức vật tư (nhập trên phiếu giao ca; sổ trộn giữ nguyên khi lưu) */
  dinh_muc: string;
  lan: string[];
  /** Các lệnh SX mà NVL này thuộc về (gộp khi trùng mã giữa nhiều lệnh) */
  nguon: string[];
  /** Các khối tỷ lệ mà NVL được thêm tay vào (cộng thêm vào khối vốn có NVL này). */
  gan_sp?: string[];
  /** Tổng sử dụng sửa tay theo từng khối sản phẩm. */
  tong_tay?: TongTay;
};
type SanPhamRow = {
  key: string;
  ma_lenh_sx: string;
  /** Id danh mục SP (từ lệnh SX) — dùng để tra cứu, không hiển thị */
  san_pham_id: string;
  ma_sp: string;
  ten_sp: string;
  /** Màng SP (ECO/STD/...) — tự tra theo mã SP từ danh mục; không cho chọn/sửa tay */
  mang: string;
  so_luong: string;
  dinh_muc: string;
  trong_luong: string;
  /** Snapshot quy đổi 1 SP: tự fill từ lệnh SX khi chọn gợi ý, cho phép sửa tay */
  kg_1_sp: string;
  m2_1_sp: string;
  m_dai_1_sp: string;
  /** Nguồn quy đổi: 'lenh-sx' (tự fill) | 'tay' (người dùng sửa tay) */
  nguon_quy_doi: string;
  ghi_chu: string;
};
type HangLoiRow = { key: string; ten_loi: string; so_luong: string };
type BanGiaoRow = {
  key: string;
  material_id: string;
  ma_nvl: string;
  ten_nvl: string;
  ten_nvl_sx: string;
  lay_trong_kho: string;
  ton_dau_ca: string;
  /** true = cho phép effect xuất kho ghi đè Nhập Trong Ngày; false = giữ giá trị đã lưu/sửa tay */
  lay_kho_tu_dong: boolean;
  ton_dau_tu_dong: boolean;
  /** Tồn đầu ca do nút Đồng bộ ghi (xem dongBoTon.ts). */
  dong_bo?: 'dien' | 'them';
  /** Thêm bằng nút Thêm NVL ở bảng bàn giao: giữ dòng kể cả khi là NVL phụ. */
  them_tay?: boolean;
} & SoGoTay;
type NhapTrongNgayNvl = {
  material_id: string;
  ma_nvl: string;
  ten_nvl: string;
  ten_nvl_sx: string;
  dvt: string;
  la_nvl_phu: boolean;
};
type PhanCongItem = { ma_nhan_su: string; ten: string; vai_tro: string };

export type SoTronSavedReport = {
  id: string;
  chi_nhanh: string;
  ngay: string;
  ma_may: string;
  ten_may: string;
  ca: string;
  nhan_su: string;
  nhan_su_chi_tiet: unknown[];
  lenh_sx: { id: string; ma_lenh: string }[];
  coi_tron_mau: CoiMauItem[];
  bang_nvl: {
    material_id: string;
    ma_nvl: string;
    ten_nvl: string;
    ten_nvl_sx: string;
    dvt: string;
    lan: number[];
    tong: number;
    gan_sp?: string[];
    lenh_sx: string[];
    /** Định mức vật tư trên phiếu giao ca: tổng trọng lượng NVL phụ theo phiếu trộn định mức */
    dinh_muc?: string;
  }[];
  bang_san_pham: {
    ma_lenh_sx: string;
    san_pham_id?: string;
    ma_sp: string;
    ten_sp: string;
    mang: string;
    so_luong: string;
    dinh_muc: string;
    trong_luong: string;
    /** Snapshot quy đổi 1 SP (kg/m2/m dài) — tự fill từ lệnh SX, cho sửa tay */
    kg_1_sp?: number;
    m2_1_sp?: number;
    m_dai_1_sp?: number;
    /** Trọng lượng nhựa chưa tính màng, tự lưu ngầm khi ghi sổ. */
    trong_luong_khong_mang?: number;
    nguon_quy_doi?: string;
    ghi_chu: string;
  }[];
  bang_hang_loi: { ten_loi: string; so_luong: string }[];
  bang_ban_giao: {
    material_id: string;
    ma_nvl: string;
    ten_nvl: string;
    ten_nvl_sx: string;
    lay_trong_kho: number;
    ton_dau_ca: number;
    tong_su_dung: number;
    ton_cuoi_ca: number;
    them_tay?: boolean;
    /** Tổng SD / Tồn cuối là số gõ tay (chỉ ở dòng thêm tay). */
    sd_tay?: boolean;
    cuoi_tay?: boolean;
  }[];
  /** Mã NVL → SL của ca này đã nhập lại kho (server tính, không lưu). */
  tra_kho?: SoTronTraKho;
  ghi_chu: string;
  /** Giao ca = tổng tồn cuối (Tồn đầu + Lấy kho − Tổng SD − Trả lại kho). */
  giao_ca_note?: string;
  /** 5 số tổng hợp lưu cùng phiếu (tự tính khi lưu, xem summary.ts) */
  tong_nvl: number;
  /** Tổng Nhập Trong Ngày = Σ lay_trong_kho (Nhập Trong Ngày) trong bảng bàn giao */
  tong_nhap_nvl: number;
  tong_sp_co_mang: number;
  tong_sp_khong_mang: number;
  tong_loi_hong: number;
  chi_tieu_phan_tram: number;
  created_at?: string;
  updated_at?: string;
  created_by_id?: string;
  vat_tu_owner_id?: string;
  khoa_ca?: boolean;
};

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function todayLocal() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function str(value: unknown) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function parseNum(value: unknown) {
  let text = str(value).replace(/\s/g, '');
  if (!text) return 0;
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastDot > lastComma) text = text.replace(/,/g, '');
    else text = text.replace(/\./g, '').replace(',', '.');
  } else if (lastComma >= 0) {
    text = /^-?\d{1,3}(,\d{3})+$/.test(text) ? text.replace(/,/g, '') : text.replace(/,/g, '.');
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : 0;
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round3(value: number) {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function round1(value: number) {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/** Phần nghìn `,`, thập phân `.`, tối đa 3 chữ số (vd 1,234.125). */
function formatSoTronSo(value: number): string {
  if (!Number.isFinite(value)) return '';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3
  }).format(round3(value));
}

/** Tồn cuối ca: phần nghìn `,`, thập phân `.`. */
function formatTonCuoi(value: number) {
  return formatSoTronSo(value);
}

/** Định lượng cối mẫu của một sản phẩm: lấy số đầu tiên có trên phiếu. */
function coiMauCuaNhom(blocks?: CoiMauItem[]): number {
  return (blocks || []).map(block => parseNum(block.dinh_luong_coi)).find(value => value > 0) || 0;
}

/** Số lần trộn = làm tròn lên (tổng trọng lượng sản phẩm / (cối mẫu × 5)). */
function soLanTronTuCacCoi(blocks: { tong_trong_luong?: string; dinh_luong_coi?: string }[]) {
  const total = blocks.reduce((sum, block) => sum + parseNum(block.tong_trong_luong), 0);
  const coiMau = blocks.map(block => parseNum(block.dinh_luong_coi)).find(value => value > 0) || 0;
  if (!(total > 0) || !(coiMau > 0)) return 0;
  return Math.ceil(total / (coiMau * HE_SO_LAN_TRON) - 1e-9);
}

/** Phần nghìn `,`, thập phân `.`, tối đa 3 chữ số (vd 1,234.125). */
function formatKg3(value: number) {
  return formatSoTronSo(value);
}

/** Giữ nguyên khi đang gõ `12`, `12.` hoặc `12.125`. Số cũ dạng `178,4` đổi sang `178.4` (không làm tròn khi gõ). */
function formatSoTronInput(value: string): string {
  const text = str(value);
  if (!text || text.endsWith('.') || text.endsWith(',')) return text;
  if (/^-?\d{1,3}(,\d{3})*$/.test(text)) return text;
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  const commaIsDecimal = lastComma >= 0 && (lastDot < 0 || lastComma > lastDot);
  if (commaIsDecimal) {
    // Đổi phẩy thập phân VN → chấm, giữ nguyên số chữ số đang gõ.
    return text.replace(/\./g, '').replace(',', '.');
  }
  return text;
}

/** Tổng trọng lượng SP: phần nghìn `,`, thập phân `.`, luôn 2 chữ số (vd 1,234.50). */
function formatTongTrongLuongSp(value: string) {
  const raw = value.trim();
  if (!raw) return '';
  const text = raw.replace(/\s/g, '');
  if (!/^-?[\d.,]+$/.test(text)) return raw;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(round2(parseNum(text)));
}

function formatQty(value: number) {
  const rounded = round2(value);
  const digits = Number.isInteger(rounded) ? 0 : 1;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(rounded);
}

/** Lần trộn đã chọn sản phẩm + kg cối thực tế. `lan` lưu 1-based khi ghi jsonb. */
type LanCoiItem = {
  ma_sp: string;
  ten_sp: string;
  /** `tỷ lệ 4` khi lệnh có nhiều phiếu trộn định mức. */
  ty_le: string;
  trong_luong_coi: string;
  so_lan_tron: string;
  /** Bội số: Cối thực tế = Bội số × Trọng lượng cối trộn mẫu. */
  boi_so: string;
  /** Xả cối (kg): lúc bấm Xác nhận xả sẽ tự trừ vào Cối thực tế lần đó rồi xóa về trống. */
  xa_coi: string;
  /** Lần tẩy lồng (ô tick): giữ sản phẩm đã chọn, không bội số / cối, kg NVL nhập tay trong bảng. */
  tay_long?: boolean;
  /** Nội dung lần này trước khi tick tẩy lồng, để bỏ tick thì trả lại. Chỉ giữ trên màn hình, không lưu. */
  truoc_tay_long?: LanCoiItem;
};

function emptyLanCoi(): LanCoiItem {
  return { ma_sp: '', ten_sp: '', ty_le: '', trong_luong_coi: '', so_lan_tron: '', boi_so: '', xa_coi: '' };
}

function nvlIdentity(materialId: string, ma: string) {
  return (materialId || ma).trim().toLowerCase();
}

function isLanCoiMarker(item: unknown): item is { loai: string; items?: unknown } {
  return Boolean(item) && typeof item === 'object' && str((item as { loai?: unknown }).loai) === 'lan_coi';
}

function parseLanCoiItems(raw: unknown): LanCoiItem[] {
  const list = Array.isArray(raw) ? raw : [];
  const slots: LanCoiItem[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const lan = Math.trunc(Number(rec.lan));
    if (!Number.isFinite(lan) || lan < 1 || lan > SO_LAN_TRON_TOI_DA) continue;
    while (slots.length < lan) slots.push(emptyLanCoi());
    slots[lan - 1] = {
      ma_sp: str(rec.ma_sp),
      ten_sp: str(rec.ten_sp),
      ty_le: str(rec.ty_le),
      trong_luong_coi: str(rec.trong_luong_coi),
      so_lan_tron: str(rec.so_lan_tron),
      boi_so: str((rec as Record<string, unknown>).boi_so),
      xa_coi: str((rec as Record<string, unknown>).xa_coi),
      ...(rec.tay_long === true ? { tay_long: true } : {})
    };
  }
  return slots;
}

function splitSavedCoiMau(raw: unknown[]): { blocks: CoiMauItem[]; lanCoi: LanCoiItem[] } {
  const blocks: CoiMauItem[] = [];
  let lanCoi: LanCoiItem[] = [];
  for (const item of raw) {
    if (isLanCoiMarker(item)) {
      lanCoi = parseLanCoiItems(item.items);
      continue;
    }
    if (item && typeof item === 'object') blocks.push(item as CoiMauItem);
  }
  return { blocks, lanCoi };
}

function withLanCoi(blocks: CoiMauItem[], entries: LanCoiItem[], tonPheu: TonPheu | null): CoiMauItem[] {
  const clean = blocks.filter(item => !isLanCoiMarker(item));
  const items = entries
    .map((item, i) => ({
      lan: i + 1,
      ma_sp: item.ma_sp.trim(),
      ten_sp: item.ten_sp.trim(),
      ty_le: str(item.ty_le).trim(),
      trong_luong_coi: item.trong_luong_coi.trim(),
      so_lan_tron: item.so_lan_tron.trim(),
      boi_so: str(item.boi_so).trim(),
      xa_coi: str(item.xa_coi).trim(),
      ...(item.tay_long ? { tay_long: true } : {})
    }))
    .filter(item => item.tay_long || item.ma_sp || item.ten_sp || item.trong_luong_coi || item.so_lan_tron || item.boi_so || item.xa_coi);
  const pheu = luuTonPheu(tonPheu);
  if (items.length === 0 && Object.keys(pheu).length === 0) return clean;
  return [...clean, { loai: 'lan_coi', items, ...pheu } as unknown as CoiMauItem];
}

/** Kg thực tế một lần = kg cối mẫu × (cối thực tế / định lượng cối). Chỉ NVL của sản phẩm đã chọn. */
function applyLanCoiWeights(
  rows: NvlRow[],
  blocks: CoiMauItem[],
  lanIdx: number,
  actualPot: number
): { rows: NvlRow[]; warning: string } {
  const weights = new Map<string, number>();
  const seen = new Set<string>();
  let missingDose = false;
  for (const block of blocks) {
    const dinh = parseNum(block.dinh_luong_coi);
    for (const line of block.nvl || []) {
      const key = nvlIdentity(line.material_id, line.ma_nvl);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (dinh <= 0) {
        missingDose = true;
        continue;
      }
      const gia = parseNum(line.gia_tri);
      const sample = line.dvt === '%' ? (dinh * gia) / 100 : gia;
      weights.set(key, round3((sample * actualPot) / dinh));
    }
  }
  if (seen.size === 0) {
    return { rows, warning: 'Sản phẩm chưa có NVL cối mẫu — không tính trọng lượng.' };
  }
  if (weights.size === 0) {
    return { rows, warning: 'Thiếu định lượng cối mẫu — không tính trọng lượng NVL.' };
  }
  let matched = 0;
  const next = rows.map(row => {
    const key = nvlIdentity(row.material_id, row.ma_nvl);
    if (!weights.has(key)) return row;
    matched += 1;
    const lan = [...row.lan];
    while (lan.length <= lanIdx) lan.push('');
    lan[lanIdx] = formatKg3(weights.get(key) || 0);
    return { ...row, lan };
  });
  if (matched === 0) {
    return { rows, warning: 'Không thấy NVL của sản phẩm này trên bảng — không ghi đè.' };
  }
  return {
    rows: next,
    warning: missingDose ? 'Một số NVL thiếu định lượng cối — giữ nguyên số đã nhập.' : ''
  };
}

/** Xóa kg một lần của các NVL thuộc phiếu trộn đã cho; NVL nhập thêm ngoài phiếu giữ nguyên. */
function xoaKgLanCuaPhieu(rows: NvlRow[], blocks: CoiMauItem[], lanIdx: number): NvlRow[] {
  const keys = new Set(blocks.flatMap(block => (block.nvl || []).map(line => nvlIdentity(line.material_id, line.ma_nvl))));
  keys.delete('');
  return rows.map(row =>
    str(row.lan[lanIdx]) !== '' && keys.has(nvlIdentity(row.material_id, row.ma_nvl))
      ? { ...row, lan: row.lan.map((cell, i) => (i === lanIdx ? '' : cell)) }
      : row
  );
}

/** Tính số thập phân bằng số nguyên để không làm tròn hoặc sinh đuôi sai số float. */
function productDecimal(values: string[], multiply = false): string {
  const parts = values.map(value => {
    const text = String(parseNum(value));
    const [mantissa, exponent = '0'] = text.toLowerCase().split('e');
    const decimals = (mantissa.split('.')[1] || '').length;
    let scale = decimals - Number(exponent);
    let units = BigInt(mantissa.replace('.', ''));
    if (scale < 0) { units *= 10n ** BigInt(-scale); scale = 0; }
    return { units, scale };
  });
  const scale = multiply ? parts.reduce((sum, part) => sum + part.scale, 0) : Math.max(0, ...parts.map(part => part.scale));
  const units = multiply
    ? parts.reduce((total, part) => total * part.units, 1n)
    : parts.reduce((total, part) => total + part.units * 10n ** BigInt(scale - part.scale), 0n);
  const digits = (units < 0n ? -units : units).toString().padStart(scale + 1, '0');
  const result = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, '') : digits;
  return `${units < 0n ? '-' : ''}${result}`;
}

function formatProductDecimal(value: string): string {
  const [whole, fraction] = value.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction ? `.${fraction}` : '');
}

/** Giữ nguyên số dương của snapshot quy đổi (undefined nếu trống/không hợp lệ). */
function parsePositiveOrUndefined(value: unknown): number | undefined {
  const text = str(value).replace(',', '.');
  if (!text) return undefined;
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * Quy đổi 1 SP = tổng cả dòng trong lệnh / số lượng đặt của dòng đó.
 * (Trong `lenh_sx.san_pham[]`, `m2`/`m_dai` là TỔNG cả dòng — xem đơn hàng
 * `convertProductQuantity(qty, ...)`; chỉ `kg_1_sp` mới là đơn vị 1 SP.)
 */
function perUnitFromOrderTotal(total: unknown, quantity: unknown): string {
  const totalNum = Number(str(total).replace(',', '.'));
  const qtyNum = Number(str(quantity).replace(',', '.'));
  if (!Number.isFinite(totalNum) || totalNum <= 0 || !Number.isFinite(qtyNum) || qtyNum <= 0) return '';
  return String(totalNum / qtyNum);
}

/** Tự tính Trọng lượng = Số lượng × KG/1 SP mỗi lần đổi số lượng (kể cả khi ô đã có số). */
function withAutoTrongLuong(row: SanPhamRow, soLuong: string): SanPhamRow {
  const next: SanPhamRow = { ...row, so_luong: soLuong };
  const kgNum = Number(str(row.kg_1_sp).replace(',', '.'));
  if (!Number.isFinite(kgNum) || kgNum <= 0) return next;
  const qtyNum = Number(str(soLuong).replace(',', '.'));
  if (Number.isFinite(qtyNum) && qtyNum > 0) {
    next.trong_luong = productDecimal([String(qtyNum), String(kgNum)], true);
  } else if (!str(soLuong)) {
    next.trong_luong = '';
  }
  return next;
}

type SpMetricKey = 'kg_1_sp' | 'm2_1_sp' | 'm_dai_1_sp';

/** Sửa tay 1 chỉ số quy đổi → đánh dấu nguồn 'tay'; đổi KG/1 SP thì tính lại Trọng lượng theo số lượng hiện tại. */
function updateSpMetric(row: SanPhamRow, key: SpMetricKey, value: string): SanPhamRow {
  const next: SanPhamRow = { ...row, [key]: value, nguon_quy_doi: 'tay' };
  if (key !== 'kg_1_sp') return next;
  const qtyNum = Number(str(row.so_luong).replace(',', '.'));
  const kgNum = Number(str(value).replace(',', '.'));
  if (Number.isFinite(qtyNum) && qtyNum > 0 && Number.isFinite(kgNum) && kgNum > 0) {
    next.trong_luong = productDecimal([String(qtyNum), String(kgNum)], true);
  }
  return next;
}

/** Map 1 dòng SP form → JSON lưu DB (kèm snapshot quy đổi 1 SP). */
function toBangSanPhamLine(row: SanPhamRow, machine = '') {
  const kg = parsePositiveOrUndefined(row.kg_1_sp);
  const m2 = parsePositiveOrUndefined(row.m2_1_sp);
  const mDai = parsePositiveOrUndefined(row.m_dai_1_sp);
  const weightNoMembrane = weightWithoutMembrane(row, machine);
  return {
    ma_lenh_sx: row.ma_lenh_sx,
    ...(str(row.san_pham_id) ? { san_pham_id: str(row.san_pham_id) } : {}),
    ma_sp: row.ma_sp.trim(),
    ten_sp: row.ten_sp.trim(),
    mang: normalizeMang(row.mang),
    so_luong: row.so_luong.trim(),
    dinh_muc: row.dinh_muc.trim(),
    trong_luong: row.trong_luong.trim(),
    ...(kg !== undefined ? { kg_1_sp: kg } : {}),
    ...(m2 !== undefined ? { m2_1_sp: m2 } : {}),
    ...(mDai !== undefined ? { m_dai_1_sp: mDai } : {}),
    ...(weightNoMembrane !== undefined ? { trong_luong_khong_mang: weightNoMembrane } : {}),
    ...(str(row.nguon_quy_doi) && (kg !== undefined || m2 !== undefined || mDai !== undefined)
      ? { nguon_quy_doi: str(row.nguon_quy_doi) }
      : {}),
    ghi_chu: row.ghi_chu.trim()
  };
}

function machineMembraneContext(machineCode: string, machineName: string, machines: MachineRow[]): string {
  const found = findMachineByRef(machines, machineCode) || findMachineByRef(machines, machineName);
  return [found?.type, found?.name, machineName, machineCode].filter(Boolean).join(' ');
}

function splitShifts(raw: string) {
  return str(raw)
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
}

function normalizeShiftKey(value: string) {
  return str(value).toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
}

function machineMatches(orderMachine: string, code: string, name: string) {
  const ref = str(orderMachine).toLowerCase();
  if (!ref || ref === '-') return true;
  const keys = [code, name].map(v => str(v).toLowerCase()).filter(Boolean);
  if (keys.length === 0) return true;
  return keys.some(key => ref.includes(key) || key.includes(ref));
}

/** Lệnh khớp ca đã chọn (chuỗi ca của lệnh nối bằng ","). Rỗng = tất cả. */
function shiftMatchesSingle(orderShift: string, selectedCa: string) {
  if (!str(selectedCa)) return true;
  const parts = splitShifts(orderShift).map(p => normalizeShiftKey(p));
  if (parts.length === 0 || parts.every(p => !p)) return true;
  const target = normalizeShiftKey(selectedCa);
  if (!target) return true;
  return parts.some(part => part && (part === target || part.includes(target) || target.includes(part)));
}

/** Phiếu kho NVL cấp cho máy: xuất từ kho tới máy + nhập thẳng vào máy, đúng ngày - máy - ca. */
async function fetchXuatKhoNvl(ngay: string, maMay: string, tenMay: string, ca: string) {
  const params = new URLSearchParams({ ngay_phieu: ngay, loai_kho: 'nvl' });
  const res = await fetch(`/api/phieu-xuat-nhap-kho?${params.toString()}`);
  if (!res.ok) throw new Error('Không tải được phiếu xuất kho');
  const rows = normalizeWarehouseMovements(await res.json());
  return rows.filter(row => {
    if (row.warehouseKind !== 'nvl') return false;
    if (row.slipType !== 'xuat' && row.slipType !== 'nhap') return false;
    if (row.slipDate && row.slipDate !== ngay) return false;
    if (!machineMatches(row.machine, maMay, tenMay)) return false;
    if (ca && !shiftMatchesSingle(row.shift, ca)) return false;
    const tenKho = String(row.warehouseName || '').trim();
    // Xuất từ kho tới máy = nhập trong ngày. Nhập thẳng vào máy (ten_kho trống) cũng tính.
    // Xuất khỏi máy (không tên kho) không cộng vào Nhập Trong Ngày.
    if (row.slipType === 'xuat' && !tenKho) return false;
    if (row.slipType === 'nhap' && tenKho) return false;
    return true;
  });
}

/** Như trên, gọn lại cho phiếu giao ca. Hàm cố định ngoài component để modal không tải lại mỗi lần render. */
async function taiXuatKhoChoPhieu(ngay: string, maMay: string, tenMay: string, ca: string) {
  const rows = await fetchXuatKhoNvl(ngay, maMay, tenMay, ca);
  return rows.map(row => ({
    itemCode: row.itemCode,
    itemProductionName: row.itemProductionName || '',
    quantity: row.quantity
  }));
}

function pickRecordText(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = str(record[key]);
    if (value && value !== '-') return value;
  }
  return '';
}

function normalizeStaffDirectory(data: unknown): Map<string, string> {
  const map = new Map<string, string>();
  const visitMember = (item: unknown) => {
    if (!item || typeof item !== 'object') return;
    const record = item as Record<string, unknown>;
    const code = pickRecordText(record, ['ma_nhan_su', 'ma_nv', 'code', 'id']);
    const name = pickRecordText(record, ['ten_nhan_su', 'ho_ten', 'ten', 'name']);
    if (code && name && !map.has(code)) map.set(code, name);
    if (name && !map.has(name)) map.set(name, name);
  };
  const visitUnknown = (value: unknown, depth: number) => {
    if (depth > 4 || !value) return;
    if (typeof value === 'string') {
      const name = value.trim();
      if (name && !map.has(name)) map.set(name, name);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(item => visitUnknown(item, depth + 1));
      return;
    }
    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if (Array.isArray(record.branches) || Array.isArray(record.departments) || Array.isArray(record.members)) {
        visitUnknown(record.branches ?? record.departments ?? record.members, depth + 1);
        return;
      }
      if (Array.isArray(record.staff) || Array.isArray(record.data) || Array.isArray(record.items)) {
        visitUnknown(record.staff ?? record.data ?? record.items, depth + 1);
        return;
      }
      visitMember(value);
    }
  };
  visitUnknown(data, 0);
  return map;
}

function normalizePhanCong(data: unknown, staffMap: Map<string, string>): PhanCongItem[] {
  const raw = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? (data as Record<string, unknown>).items
      : [];
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map(item => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const ma = pickRecordText(record, ['ma_nhan_su', 'ma_nv', 'code']);
      const tenTrucTiep = pickRecordText(record, ['ten_nhan_su', 'ho_ten', 'ten', 'name']);
      const ten = isExternalStaffCode(ma)
        ? resolveScheduleStaffName(ma)
        : tenTrucTiep || (ma ? staffMap.get(ma) || '' : '') || ma;
      const vaiTro = pickRecordText(record, ['vai_tro', 'role', 'chuc_vu']);
      if (!ma && !ten) return null;
      return { ma_nhan_su: ma || ten, ten, vai_tro: vaiTro };
    })
    .filter((item): item is PhanCongItem => Boolean(item));
}

function normalizeCoiMauNvl(raw: unknown, productTotalKg = 0): CoiMauNvl[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map(rawLine => {
      if (!rawLine || typeof rawLine !== 'object') return null;
      const line = rawLine as Record<string, unknown>;
      // Bỏ dòng NVL phụ — chỉ lấy NVL cối chính.
      if (String(line.loai ?? '').trim() === 'nvl_phu') return null;
      const ma = pickRecordText(line, ['ma_nvl', 'materialCode', 'code']);
      const sx = pickRecordText(line, ['ten_nvl_san_xuat', 'tenNvlSanXuat']);
      const ten = pickRecordText(line, ['ten_nvl', 'materialName', 'name']) || sx;
      if (!ma && !ten) return null;
      const dvtRaw = pickRecordText(line, ['don_vi', 'dvt', 'unit', 'don_vi_dinh_muc']) || 'kg';
      return {
        material_id: str(line.material_id ?? line.materialId ?? ''),
        ma_nvl: ma || ten,
        ten_nvl: ten || ma,
        ten_nvl_sx: sx,
        dvt: dvtRaw === '%' ? '%' : 'kg',
        gia_tri: str(line.gia_tri ?? line.dinh_muc ?? ''),
        tong_khoi_luong: (() => {
          const kg = mainLineTotalWeightKg(line, productTotalKg);
          return kg > 0 ? String(kg) : '';
        })()
      };
    })
    .filter((line): line is CoiMauNvl => Boolean(line));
}

/** Block sản phẩm trong chi_tiet: { ma_sp, nvl|chi_tiet } — không phải dòng NVL phẳng. */
function isCoiMauProductBlock(item: Record<string, unknown>) {
  if (Array.isArray(item.nvl)) return true;
  if (Array.isArray(item.chi_tiet) && (item.ma_sp || item.ten_sp)) return true;
  return Boolean(str(item.ma_sp)) && !str(item.ma_nvl);
}

/** Chuẩn hóa mọi dạng ngày (ISO YYYY-MM-DD, DD/MM/YYYY) về key YYYYMMDD để so sánh. */
function toSortableDateKey(value: unknown) {
  const s = str(value);
  if (!s || s === '-') return '';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}${iso[2]}${iso[3]}`;
  const vn = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (vn) return `${vn[3]}${vn[2].padStart(2, '0')}${vn[1].padStart(2, '0')}`;
  return '';
}

/** Ngày bắt đầu / kết thúc của lệnh (ưu tiên field thô ISO, fallback field đã format). */
function orderDateKey(order: ProductionOrderRow, kind: 'start' | 'end') {
  const candidates =
    kind === 'start'
      ? [order.ngay_gio_bat_dau, order.ngay_bat_dau, order.startDate]
      : [order.ngay_gio_ket_thuc, order.endDate];
  for (const c of candidates) {
    const key = toSortableDateKey(c);
    if (key) return key;
  }
  return '';
}

function normalizeCoiMau(data: unknown): { products: CoiMauItem[] } {
  const container =
    data && typeof data === 'object' && Array.isArray((data as { records?: unknown }).records)
      ? (data as { records: unknown[] }).records
      : [];
  const products: CoiMauItem[] = [];
  const pushBlock = (maLenh: string, tenPhieu: string, dinhMucId: string, prod: Record<string, unknown>, nvl: CoiMauNvl[]) => {
    // Bỏ cả block NVL phụ — chỉ lấy NVL cối chính.
    if (String(prod.loai ?? '').trim() === 'nvl_phu') return;
    const ma_sp = pickRecordText(prod, ['ma_sp', 'productCode']);
    const ten_sp = pickRecordText(prod, ["ten_san_xuat", 'ten_sp', 'productName']) || ma_sp;
    if (!ma_sp && !ten_sp && nvl.length === 0) return;
    products.push({
      ma_lenh_sx: maLenh,
      ten_phieu: tenPhieu,
      ...(dinhMucId ? { dinh_muc_id: dinhMucId } : {}),
      ma_sp,
      ten_sp,
      dinh_luong_coi: str(prod.dinh_luong_coi ?? ''),
      tong_trong_luong: str(prod.tong_trong_luong ?? ''),
      ghi_chu: str(prod.ghi_chu ?? ''),
      nvl
    });
  };
  for (const raw of container) {
    if (!raw || typeof raw !== 'object') continue;
    const record = raw as Record<string, unknown>;
    const maLenh = pickRecordText(record, ['ma_lenh_sx', 'maLenhSx']);
    const tenPhieu = pickRecordText(record, ['ten_phieu', 'tenPhieu']);
    const dinhMucId = str(record.id ?? record.dinh_muc_id ?? '');
    // 1) products[] nếu có (kể cả khi các block đều là NVL phụ và bị bỏ qua)
    if (Array.isArray(record.products) && (record.products as unknown[]).length > 0) {
      for (const rawProd of record.products as unknown[]) {
        if (!rawProd || typeof rawProd !== 'object') continue;
        const prod = rawProd as Record<string, unknown>;
        pushBlock(maLenh, tenPhieu, dinhMucId, prod, normalizeCoiMauNvl(prod.nvl ?? prod.chi_tiet, parseNum(prod.tong_trong_luong)));
      }
      continue;
    }
    const chiTiet = record.chi_tiet;
    if (Array.isArray(chiTiet) && chiTiet.length > 0) {
      const first = chiTiet[0];
      if (first && typeof first === 'object' && isCoiMauProductBlock(first as Record<string, unknown>)) {
        // 2) NEW: chi_tiet = các block sản phẩm { ma_sp, nvl|chi_tiet }
        for (const entry of chiTiet as unknown[]) {
          if (!entry || typeof entry !== 'object') continue;
          const prod = entry as Record<string, unknown>;
          pushBlock(maLenh, tenPhieu, dinhMucId, prod, normalizeCoiMauNvl(prod.nvl ?? prod.chi_tiet, parseNum(prod.tong_trong_luong)));
        }
      } else {
        // 3) LEGACY: chi_tiet = các dòng NVL phẳng + SP ở cấp phiếu
        pushBlock(maLenh, tenPhieu, dinhMucId, record, normalizeCoiMauNvl(chiTiet, parseNum(record.tong_trong_luong)));
      }
    } else {
      // 4) Phiếu chỉ có cột SP/NVL cấp phiếu
      const ma = pickRecordText(record, ['ma_nvl']);
      const ten = pickRecordText(record, ['ten_nvl']);
      const hasSp = Boolean(pickRecordText(record, ['ma_sp', 'ten_sp']));
      if (ma || ten || hasSp) {
        const fallbackLines: unknown[] =
          ma || ten
            ? [
                {
                  ma_nvl: ma,
                  ten_nvl: ten,
                  don_vi: pickRecordText(record, ['don_vi_dinh_muc']),
                  dinh_muc: record.dinh_muc
                }
              ]
            : [];
        pushBlock(maLenh, tenPhieu, dinhMucId, record, normalizeCoiMauNvl(fallbackLines, parseNum(record.tong_trong_luong)));
      }
    }
  }
  return { products };
}

/** Combo Máy-Ca rút từ lệnh SX đã chọn (1 lệnh có thể gồm nhiều ca nối ","). */
type MayCaCombo = { machine: string; ca: string };

function combosFromOrders(ordersList: ProductionOrderRow[]): MayCaCombo[] {
  const map = new Map<string, MayCaCombo>();
  for (const order of ordersList) {
    const rawMachine = str(order.machine);
    const machine = rawMachine === '-' ? '' : rawMachine;
    const rawParts = splitShifts(order.shift);
    const parts = (rawParts.length > 0 ? rawParts : ['']).map(p => (p === '-' ? '' : p));
    for (const ca of parts) {
      const key = `${machine}|||${ca}`;
      if (!map.has(key)) map.set(key, { machine, ca });
    }
  }
  return [...map.values()];
}

function phanCongItemMay(item: unknown) {
  if (!item || typeof item !== 'object') return '';
  const rec = item as Record<string, unknown>;
  return `${str(rec.ma_may)} ${str(rec.may)}`.trim();
}

function formatMayCa(machine: string, shift: string) {
  const may = str(machine) && str(machine) !== '-' ? str(machine) : '—';
  const ca = str(shift) && str(shift) !== '-' ? str(shift) : '—';
  return `${may} - ${ca}`;
}

function normalizeSoTronReports(data: unknown): SoTronSavedReport[] {
  const raw = data && typeof data === 'object' ? (data as Record<string, unknown>).reports : data;
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map(item => {
      if (!item || typeof item !== 'object') return null;
      const r = item as Record<string, unknown>;
      const asArray = (value: unknown) => (Array.isArray(value) ? value : []);
      const asNum = (value: unknown) => {
        const parsed = Number(str(value).replace(',', '.'));
        return Number.isFinite(parsed) ? parsed : 0;
      };
      return {
        id: str(r.id),
        chi_nhanh: str(r.chi_nhanh) || CHI_NHANH_MAC_DINH,
        ngay: str(r.ngay).slice(0, 10),
        ma_may: str(r.ma_may),
        ten_may: str(r.ten_may),
        ca: str(r.ca),
        nhan_su: str(r.nhan_su),
        nhan_su_chi_tiet: asArray(r.nhan_su_chi_tiet),
        lenh_sx: asArray(r.lenh_sx) as { id: string; ma_lenh: string }[],
        coi_tron_mau: asArray(r.coi_tron_mau) as CoiMauItem[],
        bang_nvl: asArray(r.bang_nvl) as SoTronSavedReport['bang_nvl'],
        bang_san_pham: asArray(r.bang_san_pham) as SoTronSavedReport['bang_san_pham'],
        bang_hang_loi: asArray(r.bang_hang_loi) as SoTronSavedReport['bang_hang_loi'],
        bang_ban_giao: asArray(r.bang_ban_giao) as SoTronSavedReport['bang_ban_giao'],
        tra_kho: r.tra_kho as SoTronTraKho | undefined,
        ghi_chu: str(r.ghi_chu),
        giao_ca_note: str((r as Record<string, unknown>).giao_ca_note),
        tong_nvl: asNum(r.tong_nvl),
        tong_nhap_nvl: asNum(r.tong_nhap_nvl),
        tong_sp_co_mang: asNum(r.tong_sp_co_mang),
        tong_sp_khong_mang: asNum(r.tong_sp_khong_mang),
        tong_loi_hong: asNum(r.tong_loi_hong),
        chi_tieu_phan_tram: asNum(r.chi_tieu_phan_tram),
        created_at: str(r.created_at),
        updated_at: str(r.updated_at)
      } as SoTronSavedReport;
    })
    .filter((item): item is SoTronSavedReport => Boolean(item && item.id));
}

/** Sổ trộn trong khoảng ngày đang lọc, tải riêng nên không bị giới hạn 100 phiếu mới nhất của form. */
function useSoTronTheoKhoang(dangXem: boolean) {
  const [khoang, setKhoang] = useState<KhoangNgay>(() => khoangMacDinh(todayLocal()));
  const [reports, setReports] = useState<SoTronSavedReport[]>([]);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState('');

  useEffect(() => {
    if (!dangXem) return;
    let alive = true;
    setDangTai(true);
    setLoi('');
    void (async () => {
      let ds: SoTronSavedReport[] = [];
      let loiMoi = '';
      try {
        const res = await fetch(`/api/so-tron?tu_ngay=${khoang.tu}&den_ngay=${khoang.den}&limit=1000`);
        const data = await res.json().catch(() => ({}));
        if (res.ok) ds = normalizeSoTronReports(data);
        else loiMoi = str(data.error) || 'Không thể tải danh sách sổ trộn.';
      } catch {
        loiMoi = 'Không thể tải danh sách sổ trộn.';
      }
      if (!alive) return;
      setReports(ds);
      setLoi(loiMoi);
      setDangTai(false);
    })();
    return () => {
      alive = false;
    };
  }, [dangXem, khoang.tu, khoang.den]);

  return { khoang, setKhoang, reports, setReports, dangTai, loi };
}

const chuKhoangNgay = ({ tu, den }: KhoangNgay) =>
  tu === den ? `Ngày ${formatNgayVN(tu)}` : `Từ ${formatNgayVN(tu)} đến ${formatNgayVN(den)}`;

/** Hai ô Từ ngày, Đến ngày của bộ lọc danh sách. */
function OChonKhoangNgay({ khoang, onChange }: { khoang: KhoangNgay; onChange: (khoang: KhoangNgay) => void }) {
  return (
    <>
      <div>
        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Từ ngày:</label>
        <SoTronDatePicker value={khoang.tu} onChange={v => onChange(doiKhoangNgay(khoang, 'tu', v, todayLocal()))} />
      </div>
      <div>
        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Đến ngày:</label>
        <SoTronDatePicker value={khoang.den} onChange={v => onChange(doiKhoangNgay(khoang, 'den', v, todayLocal()))} />
      </div>
    </>
  );
}

/** Cụm nút thao tác inline cho 1 dòng sổ trộn (không dùng three-dots): tự xuống dòng, không chen lấn.
 *  Theo yêu cầu: CHỈ giữ `In phiếu giao ca` (đã bỏ nút `In A4`). */
function SoTronRowActions({
  onEdit,
  onDelete,
  onPrintGiaoCa,
  allowDelete = false
}: {
  onEdit: () => void;
  onDelete: () => void;
  onPrintGiaoCa: () => void;
  allowDelete?: boolean;
}) {
  const btnClass =
    'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1 text-xs font-bold transition';
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={onPrintGiaoCa}
        title="In phiếu giao ca (cho xem và sửa trước khi in)"
        className={`${btnClass} border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100`}
      >
        <Printer className="h-3.5 w-3.5" /> In phiếu giao ca
      </button>
      <button
        type="button"
        onClick={onEdit}
        className={`${btnClass} border-slate-200 text-slate-600 hover:bg-slate-50`}
      >
        Sửa
      </button>
      {allowDelete && (
        <button
          type="button"
          onClick={onDelete}
          className={`${btnClass} border-rose-200 text-rose-600 hover:bg-rose-50`}
        >
          Xóa
        </button>
      )}
    </div>
  );
}

const inputClass =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[13px] font-semibold text-slate-800 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-500/20';
const numInputClass = `${inputClass} whitespace-nowrap text-right tabular-nums`;
const labelClass = 'mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500';
const cardClass = 'rounded-xl border border-slate-200 bg-white shadow-card';
const sectionTitleClass = 'font-display text-[14px] font-semibold tracking-tight text-slate-900';

function SectionHeader({ index, title, desc }: { index: string; title: string; desc: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white">
        {index}
      </span>
      <span className="min-w-0">
        <span className={`block ${sectionTitleClass}`}>{title}</span>
        <span className="mt-0.5 block text-[11.5px] leading-snug text-slate-500">{desc}</span>
      </span>
    </div>
  );
}

/** Mục cố định trong hộp Hướng dẫn sổ trộn, mỗi mục một ô link. */
const GUIDE_ROWS = ['Trả lại kho'];

export function SoTronPanel({
  onBack,
  onOpenList,
  editReport,
  onEditConsumed,
  currentUser
}: {
  onBack: () => void;
  onOpenList: () => void;
  editReport?: SoTronSavedReport | null;
  onEditConsumed?: () => void;
  currentUser?: AuthUser | null;
}) {
  const { canEdit: canEditGuide } = useTabAccess('so-tron');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [showReauth, setShowReauth] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  const [machines, setMachines] = useState<MachineRow[]>([]);
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [shiftOptions, setShiftOptions] = useState<{ value: string; label: string }[]>([]);
  /** Raw settings ca (giu nhom Loai ca + thu tu) — de giai chuoi ca truoc theo vong lap. */
  const [shiftSettingsRaw, setShiftSettingsRaw] = useState<ShiftSetting[]>([]);
  const [orders, setOrders] = useState<ProductionOrderRow[]>([]);
  // Tổng số lệnh tải được (null = chưa tải xong / tải lỗi) — để chẩn đoán lọc
  const [ordersTotal, setOrdersTotal] = useState<number | null>(null);
  const [staffMap, setStaffMap] = useState<Map<string, string>>(new Map());
  const [savedReports, setSavedReports] = useState<SoTronSavedReport[]>([]);
  // Map mã SP (thường) → màng (ECO/STD/...) từ danh mục, để tự điền cột Màng
  const [mangByCode, setMangByCode] = useState<Map<string, string>>(new Map());

  const [ngay, setNgay] = useState(todayLocal());
  // Máy (chọn 1) + Ca (chọn 1) để lọc lệnh SX
  const [machineRef, setMachineRef] = useState('');
  const [selectedCa, setSelectedCa] = useState('');
  /** Phạm vi máy của người đăng nhập (null = không giới hạn). */
  const { scope: machineScope } = useMyMachineScope();
  /** Máy hiện trong các ô chọn (đã giới hạn theo phân công). */
  const scopedMachines = useMemo(
    () => filterMachinesByScope(machines, machineScope),
    [machines, machineScope]
  );
  /** Khóa mã + tên máy được phân công (dữ liệu có chỗ lưu mã, chỗ lưu tên). */
  const scopeKeys = useMemo(
    () => buildScopeKeys(machines, machineScope),
    [machines, machineScope]
  );
  const [phanCong, setPhanCong] = useState<PhanCongItem[]>([]);
  // Nhân sự gom theo từng combo Máy-Ca (để hiển thị theo máy và ca)
  const [staffGroups, setStaffGroups] = useState<{ key: string; label: string; staff: PhanCongItem[] }[]>([]);
  // true khi người dùng đã sửa tay ô Nhân sự ca (không tự ghi đè nữa)
  const [nhanSuTouched, setNhanSuTouched] = useState(false);
  // Tăng để đồng bộ lại nhân sự sau khi sắp xếp lịch mới xong
  const [staffTick, setStaffTick] = useState(0);

  // Đồng bộ: tải lại danh mục nhân viên (mã → tên) rồi tải lại phân công
  const handleSyncStaff = async () => {
    setIsLoadingStaff(true);
    try {
      const res = await fetch('/api/nhan-su?format=groups&scope=all');
      const data = await res.json().catch(() => ({}));
      if (res.ok) setStaffMap(normalizeStaffDirectory(data));
    } catch {
      /* bỏ qua, vẫn đồng bộ phân công bên dưới */
    }
    setStaffTick(t => t + 1);
  };
  const [nhanSuText, setNhanSuText] = useState('');
  const [isLoadingStaff, setIsLoadingStaff] = useState(false);

  const [selectedLenh, setSelectedLenh] = useState<string[]>([]);
  /** Mọi khối cối trên phiếu trộn định mức của các lệnh đã chọn. */
  const [coiNguon, setCoiNguon] = useState<CoiMauItem[]>([]);
  /** Khối cối đã lưu trong sổ đang mở, và khối của phiếu chọn tay cho lệnh chưa có phiếu. */
  const [coiDaLuu, setCoiDaLuu] = useState<CoiMauItem[]>([]);
  /** Khóa các phiếu trộn định mức đang chọn (khoaPhieu). */
  const [phieuChon, setPhieuChon] = useState<string[]>([]);
  /** Lệnh vừa thêm, chờ tải phiếu để tự chọn hết phiếu của lệnh. */
  const lenhChoTuChonRef = useRef<Set<string>>(new Set());
  /** Lệnh đã tải xong phiếu trộn định mức. */
  const [lenhDaTaiPhieu, setLenhDaTaiPhieu] = useState<string[]>([]);
  /** Khối cối của mọi phiếu trộn định mức, tải khi có lệnh chưa có phiếu. null = chưa tải. */
  const [danhMucPhieu, setDanhMucPhieu] = useState<CoiMauItem[] | null>(null);
  /** Máy (mã hoặc tên) của từng phiếu trong danhMucPhieu, theo id phiếu. */
  const [mayCuaPhieu, setMayCuaPhieu] = useState<Map<string, string>>(new Map());
  const [loiDanhMucPhieu, setLoiDanhMucPhieu] = useState(false);
  /** Lệnh đang chọn không có phiếu trộn định mức nào: người dùng phải chọn phiếu. */
  const lenhThieuPhieu = useMemo(() => {
    const co = new Set(danhSachPhieu(coiNguon, [], selectedLenh).flatMap(item => item.lenh));
    return selectedLenh.filter(code => lenhDaTaiPhieu.includes(code) && !co.has(code));
  }, [coiNguon, selectedLenh, lenhDaTaiPhieu]);
  /** Phiếu của các lệnh đã có phiếu. */
  const phieuOptions = useMemo(
    () => danhSachPhieu(coiNguon, coiDaLuu, selectedLenh.filter(code => !lenhThieuPhieu.includes(code))),
    [coiNguon, coiDaLuu, selectedLenh, lenhThieuPhieu]
  );
  const coiMau = useMemo(
    () => khoiTheoPhieu(coiNguon, coiDaLuu, selectedLenh, phieuChon),
    [coiNguon, coiDaLuu, selectedLenh, phieuChon]
  );
  const [isLoadingCoi, setIsLoadingCoi] = useState(false);

  const [numLan, setNumLan] = useState(SO_LAN_TRON_MAC_DINH);
  const [lanIndex, setLanIndex] = useState(0);
  const [coiRowLans, setCoiRowLans] = useState<number[]>([0]);
  const [lanCoi, setLanCoi] = useState<LanCoiItem[]>([]);
  /** Các lần vừa gõ cối thực tế, đang chờ điền NVL: lần → id hẹn giờ. */
  const coiChoRef = useRef(new Map<number, number>());
  /** Hàm của lần render mới nhất, để hẹn giờ và nút Lưu không dùng số cũ. */
  const moiNhatRef = useRef<{
    dienCoiCho: (lan: number) => void;
    luuSo: () => Promise<void>;
    luuLan: (lan: number) => Promise<void>;
  }>({ dienCoiCho: () => {}, luuSo: async () => {}, luuLan: async () => {} });
  useEffect(() => () => coiChoRef.current.forEach(timer => window.clearTimeout(timer)), []);
  const [lanCoiNote, setLanCoiNote] = useState('');
  /** Trạng thái lưu phiếu theo từng Lần (key = lan index). */
  const [phieuThucTeSaving, setPhieuThucTeSaving] = useState<Record<number, boolean>>({});
  const [phieuThucTeNote, setPhieuThucTeNote] = useState<Record<number, string>>({});
  /**
   * Id phiếu sổ trộn vừa tạo. Có giá trị thì các lần lưu sau là cập nhật;
   * trống thì lần lưu kế tiếp là thêm mới. Ref cập nhật ngay để lần bấm sau không tạo phiếu thứ hai.
   */
  const [createdSoTronId, setCreatedSoTronId] = useState('');
  const createdSoTronIdRef = useRef('');
  /** Popup Xả cối: mở theo Lần, nhập kg xả rồi trừ vào Cối thực tế + tính lại NVL. */
  const [xaCoiLan, setXaCoiLan] = useState<number | null>(null);
  const [xaCoiValue, setXaCoiValue] = useState('');
  /** Thu gọn/mở rộng danh sách NVL (mặc định hiện). */
  const [nvlListOpen, setNvlListOpen] = useState(true);
  /** Accordion từng khối: cối mẫu mở theo key (mặc định rỗng = ẩn hết), NVL đóng theo key (mặc định rỗng = mở hết). */

  const [coiMauOpenKeys, setCoiMauOpenKeys] = useState<Set<string>>(new Set());
  const [nvlClosedKeys, setNvlClosedKeys] = useState<Set<string>>(new Set());
  const toggleCoiMauKey = (key: string) =>
    setCoiMauOpenKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const toggleNvlKey = (key: string) =>
    setNvlClosedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const [nvlRows, setNvlRows] = useState<NvlRow[]>([]);
  const [spRows, setSpRows] = useState<SanPhamRow[]>([]);
  const [loiRows, setLoiRows] = useState<HangLoiRow[]>([]);
  const [banGiaoRows, setBanGiaoRows] = useState<BanGiaoRow[]>([]);
  /** Mã NVL đang tích để trả lại kho ở bảng Nhựa bàn giao ca sau. */
  const [traKhoMa, setTraKhoMa] = useState<string[]>([]);
  /** Mã NVL → SL kho đã xác nhận trả của phiếu đang mở. */
  const [traKho, setTraKho] = useState<SoTronTraKho>({});
  const [yeuCauTra, setYeuCauTra] = useState<TraKhoRequest[]>([]);
  const [ghiChu, setGhiChu] = useState('');
  /** Sự cố sản xuất sửa trên form chính (khối thành phẩm) — init từ parse ghi_chu, lúc lưu compose lại. */
  const [suCoMainRows, setSuCoMainRows] = useState<SuCoRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slipGate, setSlipGate] = useState<SoTronSlipGate | null>(null);
  // Thêm mới + chỉ được phân công đúng 1 máy: tự chọn sẵn máy đó.
  useEffect(() => {
    if (editingId || machineRef.trim()) return;
    if (scopedMachines.length !== 1) return;
    setMachineRef(machineSelectValue(scopedMachines[0]));
  }, [editingId, machineRef, scopedMachines]);
  const soTronActor = useMemo(() => actorForSoTron(currentUser), [currentUser]);
  const soTronAccess = useMemo(() => {
    const gate: SoTronSlipGate = editingId
      ? slipGate ?? { ca: selectedCa, khoa_ca: false, vat_tu_owner_id: '' }
      : { ca: selectedCa, khoa_ca: false, vat_tu_owner_id: '' };
    const action = editingId ? 'update' : 'create';
    const vat = assertSoTron(soTronActor, action, 'vat_tu', gate);
    const tp = assertSoTron(soTronActor, action, 'thanh_pham', gate);
    const lock = assertSoTron(soTronActor, 'lock', 'thanh_pham', gate);
    const locked = Boolean(editingId && gate.khoa_ca);
    return {
      canVatTu: vat.ok && !locked,
      canThanhPham: tp.ok && !locked,
      canSave: (vat.ok || tp.ok) && !locked,
      canDelete: canDeleteSoTron(soTronActor?.roles),
      canLock: Boolean(editingId && !gate.khoa_ca && lock.ok),
      canUnlock: Boolean(locked && soTronActor?.roles.includes('ADMIN')),
      canSeeThanhPham: canSeeSoTronThanhPham(soTronActor?.roles ?? []),
      locked,
      note: !soTronActor
        ? 'Đăng nhập lại để áp dụng phân quyền sổ trộn.'
        : soTronActor.roles.length === 0
          ? 'Tài khoản chưa gán Trưởng ca, Tổ trộn hoặc Nhân viên phân xưởng. Chỉ được xem.'
          : locked
            ? 'Ca đã chốt. Muốn sửa phải nhờ quản trị mở khóa và nhập lý do.'
            : !vat.ok && tp.ok
              ? 'Bạn được ghi thành phẩm. Vật tư chỉ xem.'
              : vat.ok && !tp.ok
                ? 'Bạn được ghi vật tư.'
                : ''
    };
  }, [soTronActor, slipGate, selectedCa, editingId]);
  /** Giao diện trưởng ca (ghi thành phẩm, không ghi vật tư): ẩn khối Lần trộn + DS NVL, giữ SP/sự cố/bàn giao. */
  const [tabSoTron, setTabSoTron] = useState<TabSoTron>('ty-le');
  const [hienLenhDaXong, setHienLenhDaXong] = useState(false);
  const isTruongCaView = soTronAccess.canSeeThanhPham && !soTronAccess.canVatTu;
  const [previewPhieuGiaoCaReport, setPreviewPhieuGiaoCaReport] = useState<SoTronSavedReport | null>(null);
  const [prevTonMap, setPrevTonMap] = useState<Map<string, number>>(new Map());
  const [hasPrevReport, setHasPrevReport] = useState<boolean | null>(null);
  /** O ca truoc da dong bo (ngay + ca cua phieu nguon) — chi set sau khi bam Dong bo. */
  const [prevSource, setPrevSource] = useState<{ ngay: string; ca: string } | null>(null);
  /** Chon tay ca truoc de lay Nhap Ca Truoc (mac dinh = o logic, doi khi bam Dong bo moi fill). */
  const [prevDatePick, setPrevDatePick] = useState('');
  const [prevCaPick, setPrevCaPick] = useState('');
  const [prevPickTouched, setPrevPickTouched] = useState(false);
  const [isSyncingPrev, setIsSyncingPrev] = useState(false);
  const [prevSyncNote, setPrevSyncNote] = useState('');
  const [activeTab, setActiveTab] = useState<'list' | 'form'>('list');
  const {
    khoang: listKhoang,
    setKhoang: setListKhoang,
    reports: listReports,
    setReports: setListReports,
    dangTai: listDangTai,
    loi: listLoi
  } = useSoTronTheoKhoang(activeTab === 'list');
  const [listFilterMachine, setListFilterMachine] = useState('');
  const [listFilterCa, setListFilterCa] = useState('');

  const hasPrevTon = useMemo(() => {
    if (hasPrevReport === false) return false;
    if (prevTonMap.size > 0 && Array.from(prevTonMap.values()).some(v => v > 0)) return true;
    if (banGiaoRows.some(r => parseNum(r.ton_dau_ca) > 0)) return true;
    if (hasPrevReport === true && prevTonMap.size > 0) return true;
    return false;
  }, [hasPrevReport, prevTonMap, banGiaoRows]);
  // Tổng xuất kho NVL theo ngày-máy-ca (Nhập Trong Ngày trong bảng Bàn Giao Ca Sau)
  const [nhapTrongNgayMap, setNhapTrongNgayMap] = useState<Map<string, number>>(new Map());
  /** Ngày + máy + ca mà nhapTrongNgayMap thuộc về — tránh điền số của ca khác khi vừa đổi sổ. */
  const [nhapTrongNgaySlot, setNhapTrongNgaySlot] = useState('');
  const [layKhoTick, setLayKhoTick] = useState(0);
  const [layKhoGhiDe, setLayKhoGhiDe] = useState(false);
  const [isLayKhoLoading, setIsLayKhoLoading] = useState(false);
  const [layKhoNote, setLayKhoNote] = useState('');
  const layKhoGhiDeRef = useRef(false);
  const [nhapTrongNgayNvls, setNhapTrongNgayNvls] = useState<NhapTrongNgayNvl[]>([]);

  const selectedOrders = useMemo(
    () => selectedLenh.map(code => orders.find(o => o.code === code)).filter((o): o is ProductionOrderRow => Boolean(o)),
    [selectedLenh, orders]
  );

  // Combo Máy-Ca rút từ các lệnh đã chọn
  const orderCombos = useMemo(() => combosFromOrders(selectedOrders), [selectedOrders]);

  /**
   * Combo Máy-Ca sẽ LƯU phiếu: khi đã chọn Ca ở mục 1 (Lọc theo ca) thì CHỈ giữ
   * combo khớp ca đó — tránh tạo phiếu cho tất cả các ca trong lệnh
   * (vd lệnh ghi "HC1,HC2" mà lọc HC1 thì chỉ lưu HC1). Chưa chọn ca = giữ tất cả.
   */
  const saveCombos = useMemo(() => {
    const caVal = selectedCa.trim();
    if (!caVal) return orderCombos;
    return orderCombos.filter(c => shiftMatchesSingle(c.ca, caVal));
  }, [orderCombos, selectedCa]);

  // Ca hien tai de xac dinh ca truoc / ca sau logic (uu tien ca da chon o muc 1).
  const currentCaForChain = (selectedCa.trim() || orderCombos[0]?.ca || '').trim();
  /** O ca truoc LOGIC theo vong lap loai ca (Ca8H: HC1→HC2→HC3, Ca12H: 12C1→12C2; ca dem tinh theo ngay bat dau). */
  const prevSlotLogic = useMemo(() => {
    if (!ngay || !currentCaForChain || shiftOptions.length === 0) return null;
    try {
      return resolveLogicalPreviousShiftSlot(ngay, currentCaForChain, shiftOptions, shiftSettingsRaw);
    } catch {
      return null;
    }
  }, [ngay, currentCaForChain, shiftOptions, shiftSettingsRaw]);
  /** O ca sau LOGIC (doi xung ca truoc) — ton cuoi ca nay se la Nhap Ca Truoc cua ca sau. */
  const nextSlotLogic = useMemo(() => {
    if (!ngay || !currentCaForChain || shiftOptions.length === 0) return null;
    try {
      return resolveLogicalNextShiftSlot(ngay, currentCaForChain, shiftOptions, shiftSettingsRaw);
    } catch {
      return null;
    }
  }, [ngay, currentCaForChain, shiftOptions, shiftSettingsRaw]);
  /** Ca hien tai co thuoc chuoi loai ca nao khong (da xep loai ca + thu tu o /cai-dat). */
  const inChainForDisplay = useMemo(() => {
    if (!currentCaForChain || shiftOptions.length === 0) return null;
    try {
      return findShiftChainMeta(currentCaForChain, shiftOptions, shiftSettingsRaw);
    } catch {
      return null;
    }
  }, [currentCaForChain, shiftOptions, shiftSettingsRaw]);
  /**
   * Tooltip (!) cot Nhap Ca Truoc:
   * - Co phieu ca truoc: ton cuoi ca truoc (o ngay + ca nguon) = Nhap Ca Truoc.
   * - Chua co phieu: hien ro o ca truoc logic dang cho (de biet vi sao trong).
   */
  const prevSourceText = prevSource
    ? `Tồn cuối ca ${prevSource.ca || '—'} ngày ${formatNgayVN(prevSource.ngay) || prevSource.ngay} = Nhập Ca Trước ca hiện tại`
    : prevSlotLogic
      ? `Ca trước logic: ca ${prevSlotLogic.shift} ngày ${formatNgayVN(prevSlotLogic.ngay) || prevSlotLogic.ngay} — chưa có phiếu (Nhập Ca Trước đang trống)`
      : 'Chưa có bàn giao ca trước';

  // O "Chon ca truoc" an theo Ngay + Ca + May o muc 1 phia tren (doi muc 1 thi reset).
  useEffect(() => {
    setPrevPickTouched(false);
    setPrevSyncNote('');
  }, [ngay, currentCaForChain, machineRef]);
  // Mac dinh o chon = o ca truoc logic suy tu Ngay + Ca + May o muc 1 phia tren. Chi fill sau khi bam.
  useEffect(() => {
    if (prevPickTouched) return;
    if (prevSlotLogic) {
      setPrevDatePick(prevSlotLogic.ngay);
      setPrevCaPick(prevSlotLogic.shift);
    }
  }, [prevSlotLogic, prevPickTouched]);

  // ---- Resolve máy theo danh mục (phục vụ nhân sự / tồn / lưu phiếu) ----
  const resolveComboMachine = (machineRaw: string) => {
    const found = findMachineByRef(machines, machineRaw);
    return {
      code: found?.code || machineRaw,
      name: found?.name || machineRaw,
      display: found ? machineSelectValue(found) : machineRaw
    };
  };

  const resolveComboIdentity = (combo: MayCaCombo) => {
    const resolved = resolveComboMachine(combo.machine);
    return { ma_may: resolved.code, ten_may: resolved.name, ca: combo.ca };
  };

  /** Chuẩn hoá tên ca về key so sánh (khớp cả phiếu ghi tay). */
  const canonCaKey = (value: string) => {
    const v = str(value);
    if (!v) return '';
    if (shiftOptions.length > 0) {
      try {
        return resolveShiftName(v, shiftOptions).trim().toLowerCase();
      } catch {
        return v.toLowerCase();
      }
    }
    return v.toLowerCase();
  };

  /**
   * Ca đã có sổ trộn theo Ngày + Máy đang chọn ở mục 1 (trừ phiếu đang sửa).
   * Ô Ca ở Thêm mới chỉ hiện ca chưa tạo.
   */
  const usedCaKeysForDateMachine = useMemo(() => {
    const set = new Set<string>();
    const machineRaw = machineRef.trim();
    if (!ngay || !machineRaw) return set;
    const resolved = resolveComboMachine(machineRaw);
    for (const r of savedReports) {
      if (r.id === editingId) continue;
      if (r.ngay !== ngay) continue;
      if (!machineMatches(r.ma_may || r.ten_may, resolved.code, resolved.name)) continue;
      const key = canonCaKey(r.ca || '');
      if (key) set.add(key);
    }
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedReports, ngay, machineRef, machines, shiftOptions, editingId]);

  /** Option Ca ở Thêm mới: loại ca đã có sổ trộn của ngày + máy đang chọn. */
  const caCreateOptions = useMemo(() => {
    if (usedCaKeysForDateMachine.size === 0) return shiftOptions;
    return shiftOptions.filter(o => !usedCaKeysForDateMachine.has(canonCaKey(o.value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shiftOptions, usedCaKeysForDateMachine]);

  /** Ca đang chọn đã có sổ trộn của ngày + máy này (lưu sẽ cập nhật phiếu cũ). */
  const selectedCaAlreadyCreated = useMemo(() => {
    const caVal = selectedCa.trim();
    if (!caVal || usedCaKeysForDateMachine.size === 0) return false;
    return usedCaKeysForDateMachine.has(canonCaKey(caVal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCa, usedCaKeysForDateMachine, shiftOptions]);

  // Danh mục kho NVL: tra id + tên sản xuất theo id/mã (gộp NVL theo id)
  const materialById = useMemo(() => new Map(materials.map(m => [m.id, m])), [materials]);
  const materialByCode = useMemo(() => {
    const map = new Map<string, MaterialRow>();
    for (const m of materials) {
      const key = str(m.code).toLowerCase();
      if (key && !map.has(key)) map.set(key, m);
    }
    return map;
  }, [materials]);

  const resolveNvlDisplay = (materialId: string, ma: string, ten: string, sx: string) => {
    const candidates = materials.filter(item => str(item.code).toLowerCase() === str(ma).toLowerCase()
      && (!str(sx) || str(item.productionName).toLowerCase() === str(sx).toLowerCase()));
    const dir = (str(materialId) && materialById.get(str(materialId))) || (candidates.length === 1 ? candidates[0] : undefined);
    if (!dir) {
      return { material_id: str(materialId), ma_nvl: str(ma), ten_nvl: str(ten), ten_nvl_sx: str(sx) };
    }
    return {
      material_id: dir.id,
      ma_nvl: dir.code || str(ma),
      ten_nvl: '',
      ten_nvl_sx: str(sx) || dir.productionName || ''
    };
  };

  // Mã tổng (kho_nvl.ma_nhom) để hiển thị; ma_nvl là mã con, chỉ dùng làm khóa.
  const nvlGroupCodeOf = useNvlGroupCodeOf();

  const nvlRowKey = (materialId: string, ma: string) => {
    const disp = resolveNvlDisplay(materialId, ma, '', '');
    return (disp.material_id || disp.ma_nvl).toLowerCase();
  };

  // Nạp danh mục dùng chung 1 lần
  useEffect(() => {
    let alive = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const [machineRes, materialRes, settingRes, orderRes, staffRes, reportRes, productRes] = await Promise.all([
          fetch('/api/danh-sach-may'),
          fetch('/api/kho-nvl'),
          fetch('/api/cai-dat'),
          fetch('/api/lenh-sx'),
          // format=groups để có cả mã + tên nhân viên (API thường chỉ trả tên)
          fetch('/api/nhan-su?format=groups&scope=all'),
          fetch('/api/so-tron?limit=100'),
          // Danh mục SP để tự tra màng theo mã SP
          fetch('/api/san-pham?limit=5000')
        ]);
        const [machineData, materialData, settingData, orderData, staffData, reportData, productData] = await Promise.all([
          machineRes.json().catch(() => ({})),
          materialRes.json().catch(() => ({})),
          settingRes.json().catch(() => ({})),
          orderRes.json().catch(() => ({})),
          staffRes.json().catch(() => ({})),
          reportRes.json().catch(() => ({})),
          productRes.json().catch(() => ({}))
        ]);
        if (!alive) return;
        if (machineRes.ok) {
          const list = normalizeMachines(machineData).filter(
            m => !m.branch || m.branch === '-' || /phú thọ/i.test(m.branch)
          );
          setMachines(list.length > 0 ? list : normalizeMachines(machineData));
        }
        if (materialRes.ok) {
          try {
            setMaterials(normalizeMaterialsInventory(materialData));
          } catch {
            setMaterials([]);
          }
        }
        if (settingRes.ok) {
          const rawSettings = normalizeShiftSettings(settingData);
          setShiftSettingsRaw(rawSettings);
          const options = getProductionShiftOptions(rawSettings);
          setShiftOptions(options.length > 0 ? options : STANDARD_SHIFTS.map(s => ({ value: s, label: s })));
        } else {
          setShiftOptions(STANDARD_SHIFTS.map(s => ({ value: s, label: s })));
        }
        if (orderRes.ok) {
          try {
            const list = normalizeProductionOrders(orderData);
            setOrders(list);
            setOrdersTotal(list.length);
          } catch {
            setOrders([]);
            setOrdersTotal(0);
          }
        }
        if (staffRes.ok) setStaffMap(normalizeStaffDirectory(staffData));
        if (reportRes.ok) setSavedReports(normalizeSoTronReports(reportData));
        if (productRes.ok) {
          try {
            const map = new Map<string, string>();
            for (const p of normalizeProducts(productData)) {
              const mang = normalizeMang(p.mang || '');
              if (!mang) continue;
              for (const code of [p.code, p.amisCode, p.newCode]) {
                const key = str(code).toLowerCase();
                if (key && !map.has(key)) map.set(key, mang);
              }
            }
            setMangByCode(map);
          } catch {
            setMangByCode(new Map());
          }
        }
      } finally {
        if (alive) setIsLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, []);

  // Lệnh SX bắt buộc có cả ngày bắt đầu và ngày kết thúc,
  // ngày chọn phải nằm trong khoảng ngay_bat_dau → ngay_ket_thuc
  const dateMatchedOrders = useMemo(() => {
    if (!ngay) return [];
    const dayKey = ngay.replace(/-/g, '');
    return orders
      .filter(order => {
        const start = orderDateKey(order, 'start');
        const end = orderDateKey(order, 'end');
        if (!start || !end) return false;
        if (start > dayKey || dayKey > end) return false;
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code, 'vi'));
  }, [orders, ngay]);

  const orderHasRef = (order: ProductionOrderRow) =>
    (str(order.machine) && str(order.machine) !== '-') ||
    (str(order.shift) && str(order.shift) !== '-');

  // Lệnh thiếu ngày bắt đầu hoặc ngày kết thúc (hiện kèm để kiểm tra lại)
  const datelessOrders = useMemo(() => {
    if (!ngay) return [];
    return orders
      .filter(order => (!orderDateKey(order, 'start') || !orderDateKey(order, 'end')) && orderHasRef(order))
      .sort((a, b) => a.code.localeCompare(b.code, 'vi'));
  }, [orders, ngay]);

  /** Nhãn 1 lệnh: `<mã> - <máy> · <ngày> · <ca>`. */
  const lenhOrderLabel = (order: ProductionOrderRow) => {
    const machine = str(order.machine) && str(order.machine) !== '-' ? str(order.machine) : '';
    const base = machine ? `${order.code} - ${machine}` : order.code;
    const dispDay = (k: string) => (k ? `${k.slice(6, 8)}/${k.slice(4, 6)}/${k.slice(0, 4)}` : '');
    const start = orderDateKey(order, 'start');
    const end = orderDateKey(order, 'end');
    const range = start || end ? ` · ${dispDay(start) || '—'} → ${dispDay(end) || '—'}` : ' · thiếu ngày';
    const shift = str(order.shift) && str(order.shift) !== '-' ? ` · ${str(order.shift)}` : '';
    return `${base}${range}${shift}`;
  };

  const lenhOptionSearchText = (order: ProductionOrderRow) => {
    const products = Array.isArray(order.products)
      ? (order.products as OrderProductLine[])
          .map(p => `${str(p.productCode)} ${str(p.productionName || p.productName)}`)
          .join(' ')
      : '';
    return `${order.code} ${str(order.machine)} ${str(order.shift)} ${products}`;
  };

  /** Mã lệnh đã sản xuất xong: trạng thái Hoàn thành, hoặc SL trên các sổ trộn đã lưu đủ SL đặt (không tính sổ đang mở). */
  const lenhDaXong = useMemo(() => {
    const boQua = new Set([editingId, createdSoTronId].filter(Boolean));
    const daGhi = savedReports
      .filter(report => !boQua.has(report.id))
      .flatMap(report => {
        const lenhDuyNhat = report.lenh_sx.length === 1 ? str(report.lenh_sx[0]?.ma_lenh) : '';
        return report.bang_san_pham.map(line => {
          const split = str(line.ma_sp) ? { ma: str(line.ma_sp), ten: str(line.ten_sp) } : splitMaTenSp(line.ten_sp);
          return {
            maLenh: str(line.ma_lenh_sx) || lenhDuyNhat,
            maSp: split.ma,
            tenSp: tenSpHienThi(split.ma, split.ten),
            soLuong: line.so_luong
          };
        });
      });
    const xong = new Set<string>();
    for (const order of orders) {
      if (str(order.status).normalize('NFC').toLowerCase() === 'hoàn thành') {
        xong.add(order.code);
        continue;
      }
      const dongLenh = (Array.isArray(order.products) ? (order.products as OrderProductLine[]) : [])
        .map(p => {
          const maSp = str(p.productCode);
          const tenSp = tenSpHienThi(maSp, str(p.productionName || p.productName)) || maSp;
          return { maLenh: order.code, maSp, tenSp, dat: round2(parseNum(p.quantity)) };
        })
        .filter(line => line.maSp || line.tenSp);
      if (lenhDaSanXuatDu(tinhSanXuatConLai(dongLenh, [], daGhi).rows)) xong.add(order.code);
    }
    return xong;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, savedReports, editingId, createdSoTronId]);

  // Lọc lệnh theo máy (chọn 1) + ca (chọn 1) đã chọn ở mục 1 (trống = tất cả).
  // Options ô chọn lệnh: lệnh trong ngày + lệnh thiếu ngày, đã lọc máy/ca.
  const lenhTheoMayCa = useMemo(() => {
    const machine = machineRef.trim();
    const resolved = machine ? resolveComboMachine(machine) : null;
    const passRef = (order: ProductionOrderRow) => {
      if (resolved && !machineMatches(order.machine, resolved.code, resolved.name)) return false;
      if (!shiftMatchesSingle(order.shift, selectedCa)) return false;
      return true;
    };
    const dated = dateMatchedOrders.filter(passRef);
    const seen = new Set(dated.map(o => o.code));
    return [...dated, ...datelessOrders.filter(o => !seen.has(o.code) && passRef(o))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateMatchedOrders, datelessOrders, machineRef, selectedCa, machines]);
  const lenhOptions = useMemo(
    () => (hienLenhDaXong ? lenhTheoMayCa : lenhTheoMayCa.filter(order => !lenhDaXong.has(order.code))),
    [lenhTheoMayCa, lenhDaXong, hienLenhDaXong]
  );
  const soLenhDaXong = lenhTheoMayCa.filter(order => lenhDaXong.has(order.code) && !selectedLenh.includes(order.code)).length;

  const ordersForPicks = useMemo(() => {
    const map = new Map(lenhOptions.map(order => [order.code, order]));
    for (const code of selectedLenh) {
      if (map.has(code)) continue;
      const order = orders.find(item => item.code === code);
      if (order) map.set(code, order);
    }
    return [...map.values()];
  }, [lenhOptions, selectedLenh, orders]);

  const lenhDangChon = useMemo(
    () => selectedLenh.map(code => ordersForPicks.find(item => item.code === code)).filter((o): o is ProductionOrderRow => Boolean(o)),
    [selectedLenh, ordersForPicks]
  );

  /** Đổi danh sách lệnh: bỏ phiếu của lệnh vừa bỏ, lệnh mới thêm chờ tải phiếu. */
  const doiLenh = (codes: string[]) => {
    for (const code of codes) if (!selectedLenh.includes(code)) lenhChoTuChonRef.current.add(code);
    for (const code of [...lenhChoTuChonRef.current]) if (!codes.includes(code)) lenhChoTuChonRef.current.delete(code);
    const con = new Set(danhSachPhieu(coiNguon, coiDaLuu, codes).map(item => item.key));
    setPhieuChon(prev => prev.filter(key => con.has(key)));
    setSelectedLenh(codes);
  };

  const phieuCuaLenhThieu = (code: string) =>
    danhSachPhieu(coiDaLuu, [], [code]).filter(item => phieuChon.includes(item.key));
  /** Máy đang chọn ở mục 1, chưa chọn thì lấy máy của lệnh. */
  const mayCuaLenh = (code: string) => {
    const may = machineRef.trim() || str(orders.find(order => order.code === code)?.machine);
    return may && may !== '-' ? resolveComboMachine(may) : null;
  };
  /** Phiếu trộn định mức cùng máy, để chọn cho lệnh chưa có phiếu. */
  const phieuTheoMay = (code: string): PhieuOption[] => {
    const may = mayCuaLenh(code);
    const khoi = (danhMucPhieu || []).filter(item => {
      if (!may) return true;
      const mayPhieu = mayCuaPhieu.get(item.dinh_muc_id || '');
      if (!mayPhieu) return item.ten_phieu.toLowerCase().includes(may.name.toLowerCase());
      return resolveComboMachine(mayPhieu).code.toLowerCase() === may.code.toLowerCase();
    });
    return danhSachPhieu(khoi, [], [...new Set(khoi.flatMap(item => splitLenhCodes(item.ma_lenh_sx)))]);
  };
  /** Lệnh chưa có phiếu mà người dùng cũng chưa chọn phiếu: chưa cho lưu, trừ khi máy không có phiếu nào để chọn. */
  const lenhPhaiChonPhieu = lenhThieuPhieu.filter(
    code => phieuCuaLenhThieu(code).length === 0 && (danhMucPhieu === null || phieuTheoMay(code).length > 0)
  );
  const nhacChonPhieu = lenhPhaiChonPhieu.length > 0
    ? `Lệnh ${lenhPhaiChonPhieu.join(', ')} chưa có phiếu trộn. Chọn phiếu trộn ở mục 2 trước khi lưu.`
    : '';

  /** Mọi phiếu chọn được trong ô Phiếu trộn định mức: phiếu của lệnh, rồi phiếu cùng máy cho lệnh chưa có phiếu. */
  const phieuTrongO = [
    ...phieuOptions,
    ...lenhThieuPhieu.flatMap(code => [...phieuCuaLenhThieu(code), ...phieuTheoMay(code)])
  ].filter((item, index, all) => all.findIndex(other => other.key === item.key) === index);
  const phieuDaChon = phieuTrongO.filter(item => phieuChon.includes(item.key));
  /**
   * Đổi phiếu đang chọn. Phiếu vừa thêm không thuộc lệnh nào đang chọn thì gắn cho các lệnh chưa có phiếu cùng máy.
   * `dungChoLenh`: lệnh chưa có phiếu dùng luôn các phiếu cùng máy đang chọn.
   */
  const doiPhieu = (keys: string[], dungChoLenh: string[] = []) => {
    const cuaLenh = new Set(phieuOptions.map(item => item.key));
    let moi = coiDaLuu;
    for (const code of lenhThieuPhieu) {
      const daGan = new Set(phieuCuaLenhThieu(code).map(item => item.key));
      const cungMay = new Set(phieuTheoMay(code).map(item => item.key));
      const gan = keys.filter(
        key =>
          daGan.has(key) ||
          (cungMay.has(key) && (dungChoLenh.includes(code) || (!cuaLenh.has(key) && !phieuChon.includes(key))))
      );
      moi = ganPhieuChoLenh(moi, danhMucPhieu || [], code, gan);
    }
    setCoiDaLuu(moi);
    setPhieuChon(keys);
  };

  const canDanhMucPhieu = lenhThieuPhieu.length > 0 && danhMucPhieu === null;
  useEffect(() => {
    if (!canDanhMucPhieu) return;
    let alive = true;
    setLoiDanhMucPhieu(false);
    (async () => {
      try {
        const res = await fetch('/api/bang-tron-vat-tu-dinh-muc?limit=200');
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!alive) return;
        const records: Array<Record<string, unknown>> = Array.isArray(data?.records) ? data.records : [];
        setMayCuaPhieu(new Map(records.map(row => [str(row.id), str(row.may ?? row.ma_may ?? row.ten_may)])));
        setDanhMucPhieu(normalizeCoiMau({ records }).products);
      } catch {
        if (alive) setLoiDanhMucPhieu(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [canDanhMucPhieu, lenhThieuPhieu]);

  // Mã lệnh đã chọn nhưng không còn trong danh sách tải về (chip cảnh báo kiểu định mức)
  const unresolvedLenhCodes = useMemo(() => {
    const known = new Set(orders.map(o => o.code));
    return selectedLenh.filter(code => !known.has(code));
  }, [selectedLenh, orders]);

  // Luôn hiển thị TÊN nhân viên: tra mã → tên (khớp cả hoa thường),
  // rớt lại tên đã lưu, cuối cùng mới hiện mã
  const lookupStaffName = (map: Map<string, string>, ma: string, fallback: string) => {
    const code = str(ma);
    if (!code) return str(fallback);
    if (isExternalStaffCode(code)) return resolveScheduleStaffName(code) || str(fallback);
    return map.get(code) || map.get(code.toLowerCase()) || str(fallback) || code;
  };
  const staffDisplayName = (p: PhanCongItem) => lookupStaffName(staffMap, p.ma_nhan_su, p.ten);

  const staffTextFrom = (map: Map<string, string>, list: PhanCongItem[]) =>
    list.map(p => lookupStaffName(map, p.ma_nhan_su, p.ten)).filter(Boolean).join(', ');

  // Danh mục nhân viên về sau (vd bấm Đồng bộ) mà ô chưa sửa tay → dựng lại tên
  useEffect(() => {
    if (nhanSuTouched || phanCong.length === 0) return;
    setNhanSuText(staffTextFrom(staffMap, phanCong));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staffMap]);
  // Tự động fill nhân sự CHỈ theo ngày + máy + ca đã chọn ở mục 1
  // (không fill theo lệnh SX)
  useEffect(() => {
    if (isLoading || !ngay) {
      setPhanCong([]);
      setStaffGroups([]);
      return;
    }
    const machine = machineRef.trim();
    if (!machine) {
      setPhanCong([]);
      setStaffGroups([]);
      return;
    }
    const combos = [{ machine, ca: selectedCa.trim() }];
    let alive = true;
    setIsLoadingStaff(true);
    const timer = setTimeout(() => {
      (async () => {
        try {
          const perCombo = await Promise.all(
            combos.map(async combo => {
              try {
                const params = new URLSearchParams({ ngay_lam_viec: ngay });
                if (combo.ca) params.set('ca', combo.ca);
                const res = await fetch(`/api/phan-cong-nhan-su?${params.toString()}`);
                const data = await res.json().catch(() => ({}));
                if (!alive || !res.ok) return [];
                const itemsRaw =
                  data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)
                    ? (data as { items: unknown[] }).items
                    : [];
                const found = findMachineByRef(machines, combo.machine);
                const code = found?.code || combo.machine;
                const name = found?.name || combo.machine;
                const filtered = itemsRaw.filter(item => machineMatches(phanCongItemMay(item), code, name));
                return normalizePhanCong(filtered, staffMap);
              } catch {
                return [];
              }
            })
          );
          if (!alive) return;
          const merged = new Map<string, PhanCongItem>();
          for (const person of perCombo.flat()) {
            if (!merged.has(person.ma_nhan_su)) merged.set(person.ma_nhan_su, person);
          }
          const list = [...merged.values()];
          // Truy vấn trực tiếp bảng nhan_su theo mã để lấy tên
          const nameMap = new Map(staffMap);
          const codes = [...new Set(list.map(p => p.ma_nhan_su).filter(Boolean))];
          const missing = codes.filter(
            code => !isExternalStaffCode(code) && !nameMap.has(code) && !nameMap.has(code.toLowerCase())
          );
          if (missing.length > 0) {
            try {
              const nameRes = await fetch(
                `/api/nhan-su/by-code?codes=${encodeURIComponent(missing.join(','))}`
              );
              const nameData = await nameRes.json().catch(() => ({}));
              if (alive && nameRes.ok && nameData && typeof nameData.names === 'object') {
                for (const [code, name] of Object.entries(nameData.names as Record<string, unknown>)) {
                  const text = str(name);
                  if (!text) continue;
                  nameMap.set(code, text);
                  nameMap.set(code.toLowerCase(), text);
                }
                setStaffMap(nameMap);
              }
            } catch {
              /* bỏ qua, dùng tên đã có */
            }
          }
          if (!alive) return;
          setPhanCong(list);
          setNhanSuTouched(false);
          setStaffGroups(
            combos.map((combo, i) => ({
              key: `${combo.machine}|||${combo.ca}`,
              label: formatMayCa(combo.machine, combo.ca),
              staff: perCombo[i] || []
            }))
          );
          setNhanSuText(staffTextFrom(nameMap, list));
        } catch {
          if (alive) {
            setPhanCong([]);
            setStaffGroups([]);
            setNhanSuText('');
          }
        } finally {
          if (alive) setIsLoadingStaff(false);
        }
      })();
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ngay, machineRef, selectedCa, machines, staffMap, staffTick, isLoading]);

  // Lấy phiếu trộn định mức theo các lệnh SX đã chọn.
  // Nhiều mã lệnh ngăn nhau bằng dấu phẩy trong 1 request;
  // server tách token [,;|/] và khớp từng mã trong ma_lenh_sx của phiếu
  // (1 phiếu có thể gộp nhiều lệnh, 1 lệnh có thể có nhiều phiếu).
  useEffect(() => {
    if (selectedLenh.length === 0) {
      setCoiNguon([]);
      return;
    }
    let alive = true;
    setIsLoadingCoi(true);
    (async () => {
      try {
        const res = await fetch(
          `/api/bang-tron-vat-tu-dinh-muc?ma_lenh_sx=${encodeURIComponent(selectedLenh.join(','))}&limit=200`
        );
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) {
          setCoiNguon([]);
          return;
        }
        const { products } = normalizeCoiMau({ records: Array.isArray(data?.records) ? data.records : [] });
        setCoiNguon(products);
        setLenhDaTaiPhieu(selectedLenh);
        const tuChon = danhSachPhieu(products, [], [...lenhChoTuChonRef.current]).map(item => item.key);
        lenhChoTuChonRef.current.clear();
        if (tuChon.length > 0) setPhieuChon(prev => [...new Set([...prev, ...tuChon])]);
      } catch {
        if (alive) setCoiNguon([]);
      } finally {
        if (alive) setIsLoadingCoi(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [selectedLenh]);

  // Gộp NVL từ cối mẫu vào bảng 1 (giữ số đã nhập).
  // Fill toàn bộ NVL của mọi lệnh đã chọn; gộp theo ID kho NVL
  // (fallback mã khi chưa khớp danh mục); trùng thì gộp 1 dòng,
  // cộng dồn nguồn lệnh vào cột Lệnh SX.
  useEffect(() => {
    const selectedSet = new Set(selectedLenh.map(c => c.trim().toLowerCase()));
    const desired = new Map<
      string,
      { material_id: string; ma: string; ten: string; sx: string; dvt: string; nguon: Set<string>; dinhMucKg: number }
    >();
    const nvlProductOwners = new Map<string, Set<string>>();
    const isPhuMaterial = (materialId: string, ma: string) => {
      const dir =
        (str(materialId) && materialById.get(str(materialId))) ||
        materialByCode.get(str(ma).toLowerCase());
      if (!dir) return false;
      const group = str(dir.auxiliaryMaterialGroup);
      return Boolean(group && group !== '-');
    };
    for (const item of coiMau) {
      if (isLanCoiMarker(item)) continue;
      const tokens = splitLenhCodes(item.ma_lenh_sx);
      const matched = tokens.filter(t => selectedSet.has(t.toLowerCase()));
      const owners = matched.length > 0 ? matched : [...selectedLenh];
      for (const line of item.nvl || []) {
        if (!line.ma_nvl) continue;
        if (isPhuMaterial(line.material_id, line.ma_nvl)) continue;
        const disp = resolveNvlDisplay(line.material_id, line.ma_nvl, line.ten_nvl, line.ten_nvl_sx);
        if (isPhuMaterial(disp.material_id, disp.ma_nvl)) continue;
        const key = (disp.material_id || disp.ma_nvl).toLowerCase();
        if (!key) continue;
        const entry = desired.get(key) || {
          material_id: disp.material_id,
          ma: disp.ma_nvl,
          ten: disp.ten_nvl,
          sx: disp.ten_nvl_sx,
          dvt: line.dvt,
          nguon: new Set<string>(),
          dinhMucKg: 0
        };
        if (disp.ten_nvl && !entry.ten) entry.ten = disp.ten_nvl;
        if (disp.ten_nvl_sx && !entry.sx) entry.sx = disp.ten_nvl_sx;
        if (line.dvt && (!entry.dvt || entry.dvt === 'kg')) entry.dvt = line.dvt;
        entry.dinhMucKg = round2(entry.dinhMucKg + parseNum(line.tong_khoi_luong));
        for (const code of owners) {
          const original = selectedLenh.find(c => c.trim().toLowerCase() === code.trim().toLowerCase()) || code;
          entry.nguon.add(original);
        }
        const productKey = item.ma_sp || item.ten_sp || item.ten_phieu || key;
        const productOwners = nvlProductOwners.get(key) || new Set<string>();
        productOwners.add(productKey);
        nvlProductOwners.set(key, productOwners);
        desired.set(key, entry);
      }
    }
    // NVL được cấp từ kho nhưng không nằm trong PTĐM vẫn cần có dòng để ghi sử dụng thực tế.
    // Định mức để trống vì NVL phát sinh không có lượng chuẩn trên phiếu trộn.
    for (const issued of nhapTrongNgayNvls) {
      if (issued.la_nvl_phu) continue;
      const disp = resolveNvlDisplay(issued.material_id, issued.ma_nvl, issued.ten_nvl, issued.ten_nvl_sx);
      const key = (disp.material_id || disp.ma_nvl).toLowerCase();
      if (!key || desired.has(key)) continue;
      desired.set(key, {
        material_id: disp.material_id,
        ma: disp.ma_nvl,
        ten: disp.ten_nvl,
        sx: disp.ten_nvl_sx,
        dvt: issued.dvt || 'kg',
        nguon: new Set<string>(),
        dinhMucKg: 0
      });
    }
    const foldRow = (map: Map<string, NvlRow>, row: NvlRow) => {
      const disp = resolveNvlDisplay(row.material_id, row.ma_nvl, row.ten_nvl, row.ten_nvl_sx);
      const key = (disp.material_id || disp.ma_nvl || row.key).toLowerCase();
      const normalized: NvlRow = { ...row, ...disp };
      const cur = map.get(key);
      if (!cur) {
        map.set(key, normalized);
        return;
      }
      const curHas = cur.lan.some(v => str(v) !== '');
      const rowHas = normalized.lan.some(v => str(v) !== '');
      const keep = rowHas && !curHas ? normalized : cur;
      const other = keep === normalized ? cur : normalized;
      map.set(key, {
        ...keep,
        nguon: [...new Set([...keep.nguon, ...other.nguon])],
        gan_sp: [...new Set([...(keep.gan_sp || []), ...(other.gan_sp || [])])]
      });
    };
    setNvlRows(prev => {
      const map = new Map<string, NvlRow>();
      for (const row of prev) foldRow(map, row);
      for (const [key, meta] of desired) {
        const cur = map.get(key);
        const nguon = [...meta.nguon];
        if (cur) {
          map.set(key, {
            ...cur,
            material_id: meta.material_id || cur.material_id,
            ten_nvl: cur.ten_nvl || meta.ten,
            ten_nvl_sx: cur.ten_nvl_sx || meta.sx,
            dvt: cur.dvt || meta.dvt,
            dinh_muc: meta.dinhMucKg > 0 ? formatKg3(meta.dinhMucKg) : cur.dinh_muc,
            nguon: [...new Set([...cur.nguon, ...nguon])]
          });
        } else {
          map.set(key, {
            key: uid(),
            material_id: meta.material_id,
            ma_nvl: meta.ma,
            ten_nvl: meta.ten,
            ten_nvl_sx: meta.sx,
            dvt: meta.dvt,
            dinh_muc: meta.dinhMucKg > 0 ? formatKg3(meta.dinhMucKg) : '',
            lan: Array(numLan).fill(''),
            nguon
          });
        }
      }
      // Giữ dòng đã nhập số hoặc dòng mới thêm tay (chưa có mã), dù không còn trong cối mẫu.
      // NVL có ở nhiều sản phẩm (chung) lên trên, NVL chỉ một sản phẩm xuống dưới.
      const nvlRank = (row: NvlRow) => {
        const ownerCount = nvlProductOwners.get((row.material_id || row.ma_nvl).toLowerCase())?.size || 0;
        if (ownerCount > 1) return 0;
        if (ownerCount === 1) return 1;
        return 2;
      };
      return [...map.values()]
        .filter(
          row =>
            !isPhuMaterial(row.material_id, row.ma_nvl) &&
            ((row.gan_sp && row.gan_sp.length > 0) ||
              desired.has((row.material_id || row.ma_nvl).toLowerCase()) ||
              row.lan.some(v => str(v) !== '') ||
              Boolean(row.tong_tay) ||
              !row.ma_nvl.trim())
        )
        .sort((a, b) => nvlRank(a) - nvlRank(b));
    });
    setBanGiaoRows(prev => {
      // Cối mẫu đang tải / trống nhưng vẫn còn lệnh → giữ bàn giao đã lưu, tránh xóa mất.
      if (desired.size === 0) {
        return selectedLenh.length === 0 ? [] : prev;
      }
      const prevMap = new Map(
        prev.map(row => {
          const disp = resolveNvlDisplay(row.material_id, row.ma_nvl, row.ten_nvl, row.ten_nvl_sx);
          return [(disp.material_id || disp.ma_nvl || row.key).toLowerCase(), { ...row, ...disp }] as const;
        })
      );
      const next: BanGiaoRow[] = [];
      const used = new Set<string>();
      for (const [key, meta] of desired) {
        const old = prevMap.get(key);
        if (old) {
          used.add(key);
          next.push({
            ...old,
            material_id: meta.material_id || old.material_id,
            ten_nvl: old.ten_nvl || meta.ten,
            ten_nvl_sx: old.ten_nvl_sx || meta.sx,
            lay_kho_tu_dong: old.lay_kho_tu_dong !== false,
            ton_dau_tu_dong: old.ton_dau_tu_dong !== false
          });
        } else {
          used.add(key);
          next.push({
            key: uid(),
            material_id: meta.material_id,
            ma_nvl: meta.ma,
            ten_nvl: meta.ten,
            ten_nvl_sx: meta.sx,
            lay_trong_kho: nhapTrongNgayMap.has(key) ? formatQty(nhapTrongNgayMap.get(key) || 0) : '',
            // Nhap Ca Truoc de trong — chi fill sau khi bam Dong bo o khoi Chon ca truoc.
            ton_dau_ca: '',
            lay_kho_tu_dong: true,
            ton_dau_tu_dong: true
          });
        }
      }
      // Giữ dòng bàn giao đã lưu / thêm tay không còn trong cối mẫu (tránh mất Nhựa Bàn Giao Ca Sau).
      for (const [key, old] of prevMap) {
        if (used.has(key)) continue;
        if (!old.ma_nvl.trim() && !old.ten_nvl.trim()) continue;
        if (!old.them_tay && isPhuMaterial(old.material_id, old.ma_nvl)) continue;
        next.push(old);
      }
      const banGiaoRank = (row: BanGiaoRow) => {
        const ownerCount = nvlProductOwners.get((row.material_id || row.ma_nvl).toLowerCase())?.size || 0;
        if (ownerCount > 1) return 0;
        if (ownerCount === 1) return 1;
        return 2;
      };
      next.sort((a, b) => banGiaoRank(a) - banGiaoRank(b));
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coiMau, materials, selectedLenh, numLan, nhapTrongNgayNvls]);

  // Nhập Ca Trước = tồn cuối ĐÚNG ô ca trước logic (ngày + ca + máy, không tự lùi).
  useEffect(() => {
    const machineRaw = machineRef.trim() || orderCombos[0]?.machine || '';
    const resolved = machineRaw ? resolveComboMachine(machineRaw) : null;
    const maMay = resolved?.code || machineRaw;
    const tenMay = resolved?.name || machineRaw;
    if (!maMay) {
      setPrevTonMap(new Map());
      setHasPrevReport(null);
      setPrevSource(null);
      return;
    }
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/so-tron?ma_may=${encodeURIComponent(maMay)}&limit=300`);
        const data = await res.json().catch(() => ({}));
        if (!alive || !res.ok) return;
        const allReports = normalizeSoTronReports(data);

        // Ca chuẩn hoá: khớp phiếu lịch sử (ghi tay) với value trong /cai-dat.
        const canonShift = (value: string) => {
          if (!value) return '';
          if (shiftOptions.length > 0) {
            try {
              return resolveShiftName(value, shiftOptions);
            } catch {
              return value.trim();
            }
          }
          return value.trim();
        };
        const slotKey = (ngayVal: string, caRaw: string) =>
          `${ngayVal}||${canonShift(caRaw).trim().toLowerCase()}`;

        // Index phiếu cùng máy theo (ngày, ca chuẩn) — bỏ phiếu tương lai.
        const bySlot = new Map<string, (typeof allReports)[number]>();
        for (const r of allReports) {
          if (!machineMatches(r.ma_may || r.ten_may, maMay, tenMay)) continue;
          if (r.ngay > ngay) continue;
          const key = slotKey(r.ngay, r.ca || '');
          if (!bySlot.has(key)) bySlot.set(key, r);
        }

        // Chi lay ĐÚNG o ca truoc logic (khong tu lui ve qua khu).
        let prev: (typeof allReports)[number] | undefined;
        if (prevSlotLogic) {
          prev = bySlot.get(slotKey(prevSlotLogic.ngay, prevSlotLogic.shift));
        }

        setHasPrevReport(Boolean(prev));
        setPrevSource(prev ? { ngay: prev.ngay, ca: prev.ca } : null);
        const map = new Map<string, number>();
        if (prev) {
          for (const line of prev.bang_ban_giao) {
            const value = tonSauTraKho(prev, line);
            // Index cả key thô (tương thích phiếu cũ) lẫn key chuẩn id kho
            const rawKey = (str(line.material_id) || str(line.ma_nvl)).toLowerCase();
            if (rawKey) map.set(rawKey, value);
            const disp = resolveNvlDisplay(str(line.material_id), str(line.ma_nvl), '', '');
            const canonKey = (disp.material_id || disp.ma_nvl).toLowerCase();
            if (canonKey) map.set(canonKey, value);
          }
        }
        if (!alive) return;
        // Chi luu map tham khao — KHONG tu fill Nhap Ca Truoc.
        // Nguoi dung chon ngay + ca o khoi "Chon ca truoc" roi bam Dong bo moi fill.
        setPrevTonMap(map);
      } catch {
        /* bỏ qua */
      }
    })();
    return () => {
      alive = false;
    };
  }, [machineRef, selectedCa, orderCombos, machines, materials, ngay, shiftOptions, shiftSettingsRaw, prevSlotLogic]);

  // Nhập Trong Ngày = tổng xuất kho NVL (loại xuat, kho nvl) theo ngày + máy + ca hiện tại
  useEffect(() => {
    const machineRaw = machineRef.trim() || orderCombos[0]?.machine || '';
    const caVal = selectedCa.trim() || orderCombos[0]?.ca || '';
    const ghiDe = layKhoGhiDeRef.current;
    layKhoGhiDeRef.current = false;
    if (!ghiDe) setLayKhoNote('');
    if (!ngay || !machineRaw) {
      setIsLayKhoLoading(false);
      setNhapTrongNgaySlot('');
      setNhapTrongNgayMap(new Map());
      setNhapTrongNgayNvls([]);
      return;
    }
    const resolved = resolveComboMachine(machineRaw);
    const maMay = resolved.code || machineRaw;
    const tenMay = resolved.name || machineRaw;
    let alive = true;
    (async () => {
      try {
        const filtered = await fetchXuatKhoNvl(ngay, maMay, tenMay, caVal);
        if (!alive) return;
        // Gộp số lượng theo mã NVL (itemCode = ma_npl), index thêm canonical key từ kho NVL
        const map = new Map<string, number>();
        const issuedMaterials = new Map<string, NhapTrongNgayNvl>();
        for (const row of filtered) {
          const rawKey = (row.itemCode || '').toLowerCase();
          if (!rawKey) continue;
          const qty = Number(row.quantity) || 0;
          map.set(rawKey, round2((map.get(rawKey) || 0) + qty));
          if (qty <= 0) continue;
          const productionName = str(row.itemProductionName);
          const catalog = vatTuCuaDongXuat(materials, row);
          const materialId = catalog?.id || '';
          // Chỉ gắn lượng vào ID khi xác định được đúng một dòng danh mục.
          if (materialId) {
            const idKey = materialId.toLowerCase();
            if (idKey !== rawKey) map.set(idKey, round2((map.get(idKey) || 0) + qty));
          }
          const key = (materialId || rawKey).toLowerCase();
          if (!issuedMaterials.has(key)) {
            const auxiliaryGroup = str(catalog?.auxiliaryMaterialGroup);
            const materialClass = str(row.materialClass).toLowerCase();
            issuedMaterials.set(key, {
              material_id: materialId,
              ma_nvl: catalog?.code || row.itemCode,
              ten_nvl: catalog?.name || row.itemName,
              ten_nvl_sx: productionName || catalog?.productionName || '',
              dvt: catalog?.unit || row.unit || 'kg',
              la_nvl_phu: Boolean(auxiliaryGroup && auxiliaryGroup !== '-') ||
                materialClass.includes('phụ') ||
                materialClass.includes('nvl_phu')
            });
          }
        }
        if (!alive) return;
        setNhapTrongNgayMap(map);
        setNhapTrongNgayNvls([...issuedMaterials.values()]);
        setNhapTrongNgaySlot(`${ngay}|${maMay}|${caVal}`);
        if (ghiDe) setLayKhoGhiDe(true);
      } catch {
        if (alive && ghiDe) setLayKhoNote('Không tải được phiếu xuất kho, hãy thử lại.');
      } finally {
        if (alive) setIsLayKhoLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [ngay, machineRef, selectedCa, orderCombos, machines, materials, materialByCode, layKhoTick]);

  // Điền Lấy kho: dòng còn trống / tự động lấy theo phiếu xuất; số đã lưu hoặc nhập tay chỉ thay khi bấm nút.
  // Sổ đã lưu mà người xem không sửa được vật tư (khóa, không quyền) thì giữ nguyên số đã lưu.
  useEffect(() => {
    const machineRaw = machineRef.trim() || orderCombos[0]?.machine || '';
    const caVal = selectedCa.trim() || orderCombos[0]?.ca || '';
    const maMay = machineRaw ? resolveComboMachine(machineRaw).code || machineRaw : '';
    if (!nhapTrongNgaySlot || nhapTrongNgaySlot !== `${ngay}|${maMay}|${caVal}`) return;
    if (editingId && !soTronAccess.canVatTu) return;
    const { rows, soDongDoi } = dienLayKho(banGiaoRows, nhapTrongNgayMap, formatQty, layKhoGhiDe);
    if (soDongDoi) setBanGiaoRows(rows);
    if (layKhoGhiDe) {
      setLayKhoGhiDe(false);
      setLayKhoNote(
        nhapTrongNgayMap.size === 0
          ? 'Chưa có phiếu xuất kho cho ngày, máy, ca này.'
          : soDongDoi
            ? `Đã cập nhật ${soDongDoi} dòng. Bấm lưu để ghi vào sổ.`
            : 'Lấy kho đã khớp với phiếu xuất kho.'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banGiaoRows, nhapTrongNgayMap, nhapTrongNgaySlot, layKhoGhiDe, ngay, machineRef, selectedCa, orderCombos, machines, editingId, soTronAccess.canVatTu]);

  // Tổng sử dụng theo NVL (key = id kho, fallback mã, chữ thường) — cộng dồn khi trùng
  const spTheoLan = useMemo(() => lanCoi.map(item => [item.ma_sp, item.ten_sp, item.ty_le].join('|')), [lanCoi]);
  /** Ô Tổng sử dụng đang gõ dở (ghi vào dòng khi rời ô). */
  const [tongDangGo, setTongDangGo] = useState<{ id: string; text: string } | null>(null);
  const nvlTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of nvlRows) {
      const key = (row.material_id || row.ma_nvl).toLowerCase();
      if (!key) continue;
      const total = round2(tongSuDungDong(row, spTheoLan));
      map.set(key, round2((map.get(key) || 0) + total));
    }
    return map;
  }, [nvlRows, spTheoLan]);
  const nvlUsageOf = (materialId: string, ma: string) =>
    round2(nvlTotals.get((materialId || ma).toLowerCase()) || 0);

  /** SL kho đã xác nhận trả theo key dòng bàn giao. */
  const daTraTheoDong = useMemo(() => {
    const daTra = traKhoTheoDong(banGiaoRows, traKho);
    return new Map(banGiaoRows.map((row, i) => [row.key, daTra[i]]));
  }, [banGiaoRows, traKho]);
  /** SL đang chờ kho xác nhận, chỉ ghi chú chứ chưa trừ. */
  const choTraTheoDong = useMemo(() => {
    const cho: SoTronTraKho = {};
    for (const line of yeuCauTra.filter(item => item.trang_thai === 'cho_xac_nhan').flatMap(item => item.chi_tiet)) {
      cho[line.ma_nvl] = round3((cho[line.ma_nvl] || 0) + line.so_luong);
    }
    const theoDong = traKhoTheoDong(banGiaoRows, cho);
    return new Map(banGiaoRows.map((row, i) => [row.key, theoDong[i]]));
  }, [banGiaoRows, yeuCauTra]);
  /**
   * Số của dòng bàn giao, ưu tiên số gõ tay ở dòng thêm tay. `tonCuoi` đã trừ trả kho để hiện;
   * `tonTruocTra` là số lưu vào sổ. Ô Tồn cuối gõ tay là số đã trừ.
   */
  const soDongBanGiao = (row: BanGiaoRow) => {
    const daTra = daTraTheoDong.get(row.key) || 0;
    const { suDung, tonCuoi } = soBanGiao(row, round2(nvlTotals.get((row.material_id || row.ma_nvl).toLowerCase()) || 0));
    return str(row.cuoi_tay)
      ? { suDung, daTra, tonCuoi, tonTruocTra: round3(tonCuoi + daTra) }
      : { suDung, daTra, tonCuoi: tonCuoiSauTra(tonCuoi, daTra), tonTruocTra: tonCuoi };
  };
  /** Nhận số trả kho mới của phiếu đang mở mà không làm đổi số lưu của ô Tồn cuối gõ tay. */
  const capNhatTraKho = (moi: SoTronTraKho) => {
    setBanGiaoRows(rows => {
      const cu = traKhoTheoDong(rows, traKho);
      const sau = traKhoTheoDong(rows, moi);
      return rows.map((row, i) =>
        str(row.cuoi_tay) && cu[i] !== sau[i]
          ? { ...row, cuoi_tay: formatKg3(parseNum(row.cuoi_tay) + cu[i] - sau[i]) || '0' }
          : row
      );
    });
    setTraKho(moi);
  };
  /** Dòng bàn giao để lưu / in. */
  const dongBanGiaoLuu = (row: BanGiaoRow): SoTronSavedReport['bang_ban_giao'][number] => {
    const { suDung, tonTruocTra } = soDongBanGiao(row);
    return {
      material_id: row.material_id,
      ma_nvl: row.ma_nvl.trim(),
      ten_nvl: row.ten_nvl.trim(),
      ten_nvl_sx: row.ten_nvl_sx.trim(),
      lay_trong_kho: round2(parseNum(row.lay_trong_kho)),
      ton_dau_ca: round2(parseNum(row.ton_dau_ca)),
      tong_su_dung: suDung,
      ton_cuoi_ca: tonTruocTra,
      ...(row.them_tay ? { them_tay: true } : {}),
      ...(str(row.sd_tay) ? { sd_tay: true } : {}),
      ...(str(row.cuoi_tay) ? { cuoi_tay: true } : {})
    };
  };

  // Thêm NVL khác: chỉ dòng Kho NVL Chính và phân loại Nguyên vật liệu chính.
  const mainMaterials = useMemo(() => {
    return materials
      .filter(m => {
        const warehouse = normalizeWarehouseName(str(m.warehouse) === '-' ? '' : str(m.warehouse));
        return warehouse === 'kho nvl chinh' &&
          str(m.phanLoai) === 'Nguyên vật liệu chính' &&
          (str(m.code) || str(m.name));
      })
      .sort((a, b) => str(a.code || a.name).localeCompare(str(b.code || b.name), 'vi'));
  }, [materials]);

  /** NVL cho nút Thêm NVL ở Nhựa bàn giao ca sau: chỉ mã hạt (MN03, MN04, MN06), mỗi tên sản xuất một dòng (trùng tên thì ưu tiên kho NVL chính). */
  const nvlTheoTenSx = useMemo(() => {
    const chuan = (v: unknown) => str(v).normalize('NFC').replace(/\s+/g, ' ').toLowerCase();
    const daCo = new Set(banGiaoRows.map(row => chuan(row.ten_nvl_sx)));
    const laKhoChinh = (m: MaterialRow) => normalizeWarehouseName(str(m.warehouse)) === 'kho nvl chinh';
    const theoTen = new Map<string, MaterialRow>();
    for (const m of materials) {
      if (!laMaHat(m)) continue;
      const ten = chuan(m.productionName);
      if (!ten || ten === '-' || !str(m.code) || daCo.has(ten)) continue;
      const cu = theoTen.get(ten);
      if (!cu || (!laKhoChinh(cu) && laKhoChinh(m))) theoTen.set(ten, m);
    }
    return [...theoTen.values()].sort((a, b) => str(a.productionName).localeCompare(str(b.productionName), 'vi'));
  }, [materials, banGiaoRows]);
  /** Dòng Tồn trên phễu giao ca (nhập tay cả bốn ô, không tính vào Giao ca). null = chưa thêm dòng. */
  const [tonPheu, setTonPheu] = useState<TonPheu | null>(null);
  const [moThemNvlBanGiao, setMoThemNvlBanGiao] = useState(false);
  const themNvlBanGiao = (mats: MaterialRow[]) =>
    setBanGiaoRows(rows => {
      const keys = new Set(rows.map(r => (r.material_id || r.ma_nvl).toLowerCase()));
      const adds = mats.filter(m => !keys.has((str(m.id) || str(m.code)).toLowerCase()));
      return adds.length === 0
        ? rows
        : [
            ...rows,
            ...adds.map(m => ({
              key: uid(),
              material_id: str(m.id),
              ma_nvl: str(m.code),
              ten_nvl: '',
              ten_nvl_sx: str(m.productionName),
              lay_trong_kho: '',
              ton_dau_ca: '',
              lay_kho_tu_dong: true,
              ton_dau_tu_dong: true,
              them_tay: true
            }))
          ];
    });

  /** `mã tổng · tên sản xuất`, không hiện mã con. */
  const nhanNvl = (materialId: string, ma: string, tenSx: string) =>
    [nvlGroupCodeOf(materialId, ma, tenSx), str(tenSx)].filter(Boolean).join(' · ') || '—';
  const materialOptionLabel = (m: MaterialRow) => nhanNvl(str(m.id), str(m.code), str(m.productionName) || str(m.name));

  const materialOptionSearch = (m: MaterialRow) =>
    `${materialOptionLabel(m)} ${m.code} ${m.name} ${m.productionName}`;

  // Thêm NVL khác từ picker (chỉ NVL chính): thêm đồng thời vào bảng 1 và bảng 4
  /** Xóa NVL ở một tỷ lệ. NVL thêm tay còn nằm ở tỷ lệ khác thì chỉ bỏ khỏi tỷ lệ này, không mất số của tỷ lệ kia. */
  const xoaNvlKhoiKhoi = (row: NvlRow, khoi: string, lans: number[]) => {
    const conOKhoiKhac = nvlPaperSections.some(
      item => item.key !== khoi && item.key !== 'nvl-khac' && item.lines.some(line => line.row.key === row.key)
    );
    if (!conOKhoiKhac || !row.gan_sp?.includes(khoi)) {
      setNvlRows(rows => rows.filter(item => item.key !== row.key));
      return;
    }
    const lanRieng = new Set(
      lans.filter(lan => !nvlPaperSections.some(item => item.key !== khoi && item.lanIndexes.includes(lan)))
    );
    setNvlRows(rows =>
      rows.map(item => {
        if (item.key !== row.key) return item;
        return {
          ...boKhoiKhoi(item, khoi, lanRieng, spTheoLan),
          gan_sp: (item.gan_sp || []).filter(key => key !== khoi)
        };
      })
    );
  };

  const addExtraNvls = (mats: MaterialRow[], sectionKey = '') => {
    const norm = mats
      .map(m => ({
        key: `${str(m.id) || str(m.code)}`.toLowerCase(),
        material_id: str(m.id),
        ma_nvl: str(m.code),
        ten_nvl: str(m.name),
        ten_nvl_sx: str(m.productionName),
        dvt: str(m.unit) && str(m.unit) !== '-' ? str(m.unit) : 'kg',
        gan_sp: sectionKey ? [sectionKey] : []
      }))
      .filter(m => m.key);
    if (norm.length === 0) return;
    // NVL đã có trong sổ (ở bảng ngoài tỷ lệ hoặc ở tỷ lệ khác) thì hiện thêm ở đúng tỷ lệ đang chọn.
    const daHien = new Set(
      sectionKey
        ? (nvlPaperSections.find(item => item.key === sectionKey)?.lines || []).map(({ row }) => row.key)
        : nvlRows.map(row => row.key)
    );
    setNvlRows(prev => {
      const chon = new Set(norm.map(m => m.key));
      const canGan = (r: NvlRow) => !daHien.has(r.key) && chon.has((r.material_id || r.ma_nvl).toLowerCase());
      const rows =
        sectionKey && prev.some(canGan)
          ? prev.map(r => (canGan(r) ? { ...r, gan_sp: [...new Set([...(r.gan_sp || []), sectionKey])] } : r))
          : prev;
      const keys = new Set(rows.map(r => (r.material_id || r.ma_nvl).toLowerCase()));
      const adds = norm.filter(m => !keys.has(m.key));
      if (adds.length === 0) return rows;
      return [
        ...rows,
        ...adds.map(m => ({
          key: uid(),
          material_id: m.material_id,
          ma_nvl: m.ma_nvl,
          ten_nvl: m.ten_nvl,
          ten_nvl_sx: m.ten_nvl_sx,
          dvt: m.dvt,
          dinh_muc: '',
          lan: Array(numLan).fill('') as string[],
          nguon: [] as string[],
          gan_sp: m.gan_sp
        }))
      ];
    });
    setBanGiaoRows(rows => {
      const keys = new Set(rows.map(r => (r.material_id || r.ma_nvl).toLowerCase()));
      const adds = norm.filter(m => !keys.has(m.key));
      if (adds.length === 0) return rows;
      return [
        ...rows,
        ...adds.map(m => ({
          key: uid(),
          material_id: m.material_id,
          ma_nvl: m.ma_nvl,
          ten_nvl: m.ten_nvl,
          ten_nvl_sx: m.ten_nvl_sx,
          lay_trong_kho: nhapTrongNgayMap.has(m.key) ? formatQty(nhapTrongNgayMap.get(m.key) || 0) : '',
          // Nhap Ca Truoc de trong — chi fill sau khi bam Dong bo o khoi Chon ca truoc.
          ton_dau_ca: '',
          lay_kho_tu_dong: true,
          ton_dau_tu_dong: true
        }))
      ];
    });
  };

  const tongSuDungChung = useMemo(
    () =>
      round2(
        [...nvlTotals.values()].reduce((sum, v) => sum + v, 0) +
          // Tổng SD gõ tay ở dòng thêm tay: cộng phần chênh so với số tự tính.
          banGiaoRows.reduce((sum, row) => {
            const tuTinh = nvlTotals.get((row.material_id || row.ma_nvl).toLowerCase()) || 0;
            return sum + soBanGiao(row, tuTinh).suDung - tuTinh;
          }, 0)
      ),
    [nvlTotals, banGiaoRows]
  );

  /** Tổng Nhập Trong Ngày (tong_nhap_nvl) = Σ Nhập Trong Ngày (lay_trong_kho) bảng bàn giao */
  const tongNhapTrongNgay = useMemo(
    () => round2(banGiaoRows.reduce((sum, row) => sum + parseNum(row.lay_trong_kho), 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [banGiaoRows]
  );
  /** Giao ca = Σ (Tồn đầu ca + Lấy kho − Tổng SD − Trả lại kho), làm tròn 1 số. */
  const giaoCaNoteTinh = useMemo(() => {
    const kg = tongGiaoCaKg(
      banGiaoRows.map(row => ({
        tonDau: row.ton_dau_ca,
        layKho: row.lay_trong_kho,
        tongSd: 0,
        tonCuoi: soDongBanGiao(row).tonCuoi
      }))
    );
    return formatGiaoCaKg(kg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banGiaoRows, nvlTotals, daTraTheoDong]);

  // Gom cối mẫu theo SẢN PHẨM (tên hiển thị cho công nhân trộn, không hiện tên phiếu
  // trộn định mức). Chỉ lấy NVL cối chính — NVL phụ (nvl_phu) không đọc vào.
  const coiMauGroups = useMemo(() => {
    const map = new Map<
      string,
      { key: string; ma_sp: string; ten_sp: string; ratioLabel: string; lenh: Set<string>; blocks: CoiMauItem[] }
    >();
    for (const b of coiMau) {
      if (isLanCoiMarker(b)) continue;
      const ratioLabel = nhanTyLe(b);
      const key = khoaTyLe(b);
      const g = map.get(key) || {
        key,
        ma_sp: b.ma_sp,
        ten_sp: b.ten_sp,
        ratioLabel,
        lenh: new Set<string>(),
        blocks: [] as CoiMauItem[]
      };
      g.blocks.push(b);
      if (!g.ten_sp && b.ten_sp) g.ten_sp = b.ten_sp;
      if (!g.ma_sp && b.ma_sp) g.ma_sp = b.ma_sp;
      for (const token of splitLenhCodes(b.ma_lenh_sx)) g.lenh.add(token);
      map.set(key, g);
    }
    return [...map.values()];
  }, [coiMau]);

  // Đổi lệnh hoặc phiếu: lần nào đang giữ sản phẩm không còn trong phiếu thì bỏ sản phẩm đó.
  // Lần đã có kg thì giữ lại (dòng báo đỏ để người dùng chọn lại), tránh mất số đã nhập.
  useEffect(() => {
    if (!soTronAccess.canVatTu || isLoadingCoi || !selectedLenh.every(code => lenhDaTaiPhieu.includes(code))) return;
    const thua = (item: LanCoiItem, lan: number) =>
      Boolean(item.ma_sp || item.ten_sp) && !nhomCuaLan(item) && !nvlRows.some(row => parseNum(row.lan[lan] || '') !== 0);
    if (!lanCoi.some(thua)) return;
    setLanCoi(prev =>
      prev.map((item, lan) => (thua(item, lan) ? { ...item, ma_sp: '', ten_sp: '', ty_le: '', so_lan_tron: '' } : item))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coiMauGroups, lanCoi, nvlRows, isLoadingCoi, lenhDaTaiPhieu, selectedLenh, soTronAccess.canVatTu]);

  // Lệnh có phiếu trộn định mức nhưng đang không chọn phiếu nào.
  const uncoveredLenh = useMemo(() => {
    const daCo = new Set(danhSachPhieu(coiMau, [], selectedLenh).flatMap(item => item.lenh));
    return selectedLenh.filter(code => !daCo.has(code) && phieuOptions.some(item => item.lenh.includes(code)));
  }, [coiMau, selectedLenh, phieuOptions]);

  /** Tách "Mã — Tên" (nối bằng gạch dài) thành {ma, ten}. Chỉ nhận gạch dài — tên có gạch ngang giữ nguyên. */
  function splitMaTenSp(value: string): { ma: string; ten: string } {
    const v = str(value);
    const m = v.match(/^(.*?)\s+[—–]\s+(.*)$/);
    if (m && m[1].trim() && m[2].trim()) return { ma: m[1].trim(), ten: m[2].trim() };
    return { ma: '', ten: v };
  }

  /** Tên hàng hóa hiển thị: chỉ tên, bỏ tiền tố mã (bản ghi cũ lưu "Mã — Tên"). */
  function tenSpHienThi(maSp: string, tenSp: string): string {
    const t = str(tenSp);
    const ma = str(maSp);
    if (ma && t.startsWith(ma)) {
      const rest = t.slice(ma.length).replace(/^[—–\-\s]+/, '').trim();
      if (rest) return rest;
    }
    if (!ma) {
      const split = splitMaTenSp(t);
      if (split.ma) return split.ten;
    }
    return t;
  }

  /** Màng của 1 SP: ưu tiên tra danh mục theo mã, rớt lại tách từ tên hàng (ECO/STD/...),
   *  cuối cùng là rỗng (= không màng). */
  const resolveMang = (maSp: string, tenSp: string) => {
    const byCode = mangByCode.get(str(maSp).toLowerCase());
    if (byCode) return byCode;
    try {
      const parsed = parseProductionNameParts(str(tenSp), '');
      return normalizeMang(parsed.mang || '');
    } catch {
      return '';
    }
  };

  const productSuggestions = useMemo(() => {
    const list: {
      value: string;
      label: string;
      maLenh: string;
      sanPhamId: string;
      maSp: string;
      tenSp: string;
      mang: string;
      /** Snapshot quy đổi 1 SP lấy từ dòng lệnh SX (kg_1_sp có sẵn; m2/m dài = tổng dòng / SL đặt) */
      kg1Sp: string;
      m2MotSp: string;
      mDaiMotSp: string;
      nguonQuyDoi: string;
    }[] = [];
    for (const order of selectedOrders) {
      const products: OrderProductLine[] = Array.isArray(order.products) ? order.products : [];
      for (const p of products) {
        const maSp = str(p.productCode);
        const tenSp = str(p.productionName || p.productName) || maSp;
        if (!maSp && !tenSp) continue;
        list.push({
          value: `${maSp} — ${tenSp}`,
          label: `${maSp} — ${tenSp} (${order.code})`,
          maLenh: order.code,
          sanPhamId: str(p.productId),
          maSp,
          tenSp,
          mang: resolveMang(maSp, str(p.productionName) || tenSp),
          kg1Sp: str(p.kg1Sp) || perUnitFromOrderTotal(p.tongKg, p.quantity),
          m2MotSp: perUnitFromOrderTotal(p.m2, p.quantity),
          mDaiMotSp: perUnitFromOrderTotal(p.mDai, p.quantity),
          nguonQuyDoi: str(p.conversionSource) || 'lenh-sx'
        });
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOrders, mangByCode]);

  /** Điền SP từ gợi ý lệnh SX kèm snapshot quy đổi 1 SP (kg/m2/m dài). */
  const applySpSuggestion = (row: SanPhamRow, value: string, selected?: (typeof productSuggestions)[number]): SanPhamRow => {
    const cands = productSuggestions.filter(
      s => s.value === value || s.label === value || s.tenSp === value || s.maSp === value
    );
    // Ưu tiên SP thuộc đúng Mã lệnh của dòng (cùng mã SP có thể nằm ở nhiều lệnh)
    const hit = selected || cands.find(s => str(row.ma_lenh_sx) && s.maLenh === str(row.ma_lenh_sx)) || cands[0];
    if (!hit) {
      const split = splitMaTenSp(value);
      const ma = split.ma || row.ma_sp;
      return { ...row, ma_sp: ma, ten_sp: split.ten, mang: row.mang || resolveMang(ma, split.ten) };
    }
    const next: SanPhamRow = {
      ...row,
      ten_sp: hit.tenSp,
      ma_sp: hit.maSp,
      san_pham_id: hit.sanPhamId,
      ma_lenh_sx: hit.maLenh,
      mang: hit.mang || resolveMang(hit.maSp, hit.tenSp),
      dinh_muc: hit.kg1Sp || '',
      kg_1_sp: hit.kg1Sp || '',
      m2_1_sp: hit.m2MotSp || '',
      m_dai_1_sp: hit.mDaiMotSp || '',
      nguon_quy_doi: hit.nguonQuyDoi || 'lenh-sx',
      trong_luong: ''
    };
    return withAutoTrongLuong(next, next.so_luong);
  };

  const renderSpPicker = (row: SanPhamRow, codeOnly: boolean, fieldClass: string) => {
    const options = productSuggestions
      .map((suggestion, index) => ({ ...suggestion, selectionKey: String(index) }))
      .filter(suggestion => !str(row.ma_lenh_sx) || suggestion.maLenh === str(row.ma_lenh_sx));
    const current = options.find(suggestion =>
      suggestion.maSp === row.ma_sp && suggestion.tenSp === row.ten_sp &&
      (!row.san_pham_id || suggestion.sanPhamId === row.san_pham_id)
    );
    return (
      <SearchableSelect
        value={current?.selectionKey ?? (codeOnly ? row.ma_sp : row.ten_sp)}
        options={options}
        onChange={value => {
          const selected = options.find(suggestion => suggestion.selectionKey === value);
          setSpRows(rows => rows.map(item => item.key !== row.key ? item : selected
            ? applySpSuggestion(item, selected.value, selected)
            : value === '' ? {
              ...item, san_pham_id: '', ma_sp: '', ten_sp: '', mang: '',
              kg_1_sp: '', m2_1_sp: '', m_dai_1_sp: '', nguon_quy_doi: '', dinh_muc: '', trong_luong: ''
            } : item));
        }}
        getValue={item => (item as (typeof options)[number]).selectionKey}
        getLabel={item => {
          const suggestion = item as (typeof options)[number];
          return codeOnly ? suggestion.maSp : suggestion.tenSp;
        }}
        getOptionLabel={item => (item as (typeof options)[number]).label}
        getSearchText={item => {
          const suggestion = item as (typeof options)[number];
          return `${suggestion.maSp} ${suggestion.tenSp} ${suggestion.maLenh}`;
        }}
        placeholder={codeOnly ? 'Tìm mã SP...' : 'Tìm mã / tên sản xuất...'}
        inputClassName={fieldClass}
        dropdownMinWidth={codeOnly ? 340 : 900}
        comboboxMode
        multiline={!codeOnly}
        desktopAutoFlip
        maxResults={Math.max(1, options.length)}
        showAllWhenQueryMatchesSelection
        skipUnchangedBlurCommit
      />
    );
  };

  // Các combo sẽ lưu mà ngày này đã có sổ trộn (trừ phiếu đang sửa) — theo ca đã lọc
  const existingForCombos = useMemo(() => {
    if (!ngay || saveCombos.length === 0) return [];
    return saveCombos
      .map(combo => {
        const id = resolveComboIdentity(combo);
        const hit = savedReports.find(
          r => r.ngay === ngay && r.ma_may === id.ma_may && r.ca === id.ca && r.id !== editingId
        );
        return hit ? { combo, report: hit } : null;
      })
      .filter((x): x is { combo: MayCaCombo; report: SoTronSavedReport } => Boolean(x));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedReports, ngay, saveCombos, machines, editingId]);

  const resizeLan = (next: number, selectIndex?: number) => {
    const clamped = Math.max(1, Math.min(SO_LAN_TRON_TOI_DA, next));
    setNumLan(clamped);
    setLanIndex(index => {
      const kept = Math.min(index, clamped - 1);
      if (selectIndex === undefined) return kept;
      return Math.max(0, Math.min(selectIndex, clamped - 1));
    });
    setCoiRowLans(rows => {
      const kept = rows.filter(lan => lan < clamped);
      return kept.length > 0 ? kept : [0];
    });
    setLanCoi(prev => prev.slice(0, clamped));
    setNvlRows(rows =>
      rows.map(row => {
        const lan = [...row.lan];
        while (lan.length < clamped) lan.push('');
        return { ...row, lan: lan.slice(0, clamped) };
      })
    );
  };

  const saveLanDraft = (index: number, next: LanCoiItem) => {
    setLanCoi(prev => {
      const copy = [...prev];
      while (copy.length <= index) copy.push(emptyLanCoi());
      copy[index] = next;
      return copy;
    });
    setLanCoiNote('');
  };

  /** Bật/tắt tẩy lồng của một lần, giữ sản phẩm đã chọn. Tắt thì trả lại bội số / cối trước khi tick. */
  const datTayLong = (lan: number, bat: boolean) => {
    const current = lanCoi[lan] || emptyLanCoi();
    if (Boolean(current.tay_long) === bat) return;
    huyCoiCho(lan);
    setLanIndex(lan);
    const sanPham = { ma_sp: current.ma_sp, ten_sp: current.ten_sp, ty_le: current.ty_le };
    if (!bat) {
      const truoc = current.truoc_tay_long;
      const cungSp = truoc && truoc.ma_sp === sanPham.ma_sp && truoc.ten_sp === sanPham.ten_sp && truoc.ty_le === sanPham.ty_le;
      const group = coiMauGroups.find(item => item.key === fieldOf(lan).key);
      const soLan = group ? soLanTronTuCacCoi(group.blocks) : 0;
      saveLanDraft(lan, cungSp ? truoc : { ...emptyLanCoi(), ...sanPham, so_lan_tron: soLan > 0 ? String(soLan) : '' });
      return;
    }
    saveLanDraft(lan, { ...emptyLanCoi(), ...sanPham, tay_long: true, truoc_tay_long: current });
    const daCo = round2(nvlRows.reduce((sum, row) => sum + parseNum(row.lan[lan] || ''), 0));
    if (daCo > 0) {
      setLanCoiNote(`L${lan + 1} đã chuyển sang tẩy lồng nhưng vẫn giữ ${formatQty(daCo)} kg NVL đã nhập. Bấm Xem để sửa nếu cần.`);
    }
  };

  const nhomCuaLan = (item: LanCoiItem) => {
    const savedKey = item.ma_sp || item.ten_sp;
    return (
      coiMauGroups.find(entry => entry.key === savedKey) ||
      (item.ty_le
        ? coiMauGroups.find(entry => entry.ratioLabel === item.ty_le && (entry.ma_sp === item.ma_sp || entry.ten_sp === item.ten_sp))
        : undefined) ||
      coiMauGroups.find(entry => item.ten_sp && (entry.ten_sp === item.ten_sp || entry.key === item.ten_sp)) ||
      coiMauGroups.find(entry => item.ma_sp && entry.ma_sp === item.ma_sp)
    );
  };

  const huyCoiCho = (lan?: number) => {
    for (const [key, timer] of [...coiChoRef.current]) {
      if (lan !== undefined && key !== lan) continue;
      window.clearTimeout(timer);
      coiChoRef.current.delete(key);
    }
  };

  /**
   * Lưu dòng lần trộn rồi tự điền kg NVL bên dưới theo cối thực tế.
   * Cối trống thì xóa kg đã tính. Đổi sản phẩm thì xóa kg của phiếu cũ trước khi điền;
   * phiếu cũ không còn được chọn (`mat-phieu`) thì xóa hết kg của lần đó.
   */
  const dienNvlLan = (index: number, item: LanCoiItem, nhomCu?: { key: string; blocks: CoiMauItem[] } | 'mat-phieu') => {
    huyCoiCho(index);
    const group = nhomCuaLan(item);
    const soLan = group ? soLanTronTuCacCoi(group.blocks) : 0;
    saveLanDraft(index, group ? { ...item, so_lan_tron: soLan > 0 ? String(soLan) : '' } : item);
    setLanIndex(index);
    const potText = item.trong_luong_coi.trim();
    if (!group) {
      if (potText || item.boi_so.trim()) setLanCoiNote(`L${index + 1}: chọn sản phẩm để tự điền NVL.`);
      return;
    }
    const pot = parseNum(potText);
    if (potText && !(pot > 0) && !/^0*[.,]?0*$/.test(potText)) {
      setLanCoiNote(`L${index + 1}: trọng lượng cối thực tế không hợp lệ.`);
      return;
    }
    const goc =
      nhomCu === 'mat-phieu'
        ? nvlRows.map(row => ({ ...row, lan: row.lan.map((cell, i) => (i === index ? '' : cell)) }))
        : nhomCu && nhomCu.key !== group.key
          ? xoaKgLanCuaPhieu(nvlRows, nhomCu.blocks, index)
          : nvlRows;
    if (!(pot > 0)) {
      setNvlRows(xoaKgLanCuaPhieu(goc, group.blocks, index));
      return;
    }
    const applied = applyLanCoiWeights(goc, group.blocks, index, pot);
    setNvlRows(applied.rows);
    if (applied.warning) setLanCoiNote(applied.warning);
  };

  /** Nhập bội số: cối thực tế = bội số × cối mẫu, NVL tự điền ngay. */
  const nhapBoiSo = (lan: number, text: string) => {
    const current = lanCoi[lan] || emptyLanCoi();
    const dinhMau = coiMauCuaNhom(nhomCuaLan(current)?.blocks);
    const boiSo = parseNum(text);
    const next = { ...current, boi_so: text };
    if (dinhMau > 0) next.trong_luong_coi = boiSo > 0 ? String(round3(dinhMau * boiSo)) : '';
    dienNvlLan(lan, next);
    if (nhomCuaLan(current) && !(dinhMau > 0) && boiSo > 0) {
      setLanCoiNote(`L${lan + 1}: phiếu trộn thiếu định lượng cối mẫu, hãy nhập cối thực tế.`);
    }
  };

  /** Nhập cối thực tế: bỏ bội số, ngừng gõ 1 giây (hoặc rời ô) thì điền NVL theo kg. */
  const nhapCoiThucTe = (lan: number, text: string) => {
    huyCoiCho(lan);
    saveLanDraft(lan, { ...(lanCoi[lan] || emptyLanCoi()), trong_luong_coi: text, boi_so: '' });
    setLanIndex(lan);
    coiChoRef.current.set(lan, window.setTimeout(() => moiNhatRef.current.dienCoiCho(lan), CHO_DIEN_NVL_MS));
  };

  const dienCoiCho = (lan: number) => {
    if (!coiChoRef.current.has(lan)) return;
    dienNvlLan(lan, lanCoi[lan] || emptyLanCoi());
  };

  /** Bấm Lưu khi còn cối chưa kịp điền NVL: điền xong rồi mới lưu. Trả về true nếu có điền. */
  const dienHetCoiCho = () => {
    if (coiChoRef.current.size === 0) return false;
    for (const lan of [...coiChoRef.current.keys()]) flushSync(() => moiNhatRef.current.dienCoiCho(lan));
    return true;
  };

  /** Xác nhận Xả cối từ popup: Cối thực tế = Cối hiện tại − xả, rồi tự tính lại NVL lần đó. */
  const confirmXaCoi = () => {
    if (xaCoiLan === null) return;
    const index = xaCoiLan;
    const next = lanCoi[index] || emptyLanCoi();
    const pot = parseNum(next.trong_luong_coi);
    if (!(pot > 0)) {
      setLanCoiNote(`L${index + 1}: chưa có Cối thực tế — nhập cối trước khi xả.`);
      return;
    }
    const xa = parseNum(xaCoiValue);
    if (!(xa > 0)) {
      setLanCoiNote(`L${index + 1}: nhập trọng lượng xả trước khi xác nhận.`);
      return;
    }
    if (xa >= pot) {
      setLanCoiNote(`L${index + 1}: xả ${formatKg3(xa)} kg ≥ cối thực tế — kiểm tra lại.`);
      return;
    }
    const group = nhomCuaLan(next);
    if (!group) {
      setLanCoiNote(`L${index + 1}: chọn sản phẩm trước khi xả cối.`);
      return;
    }
    const effPot = round3(pot - xa);
    huyCoiCho(index);
    // Cối không còn bằng bội số × cối mẫu nên bỏ bội số.
    saveLanDraft(index, { ...next, trong_luong_coi: String(effPot), boi_so: '', xa_coi: '' });
    const applied = applyLanCoiWeights(nvlRows, group.blocks, index, effPot);
    setNvlRows(applied.rows);
    setLanIndex(index);
    setXaCoiLan(null);
    setXaCoiValue('');
    setLanCoiNote(
      applied.warning
        ? applied.warning
        : `Đã xả L${index + 1} ${formatKg3(xa)} kg — cối còn ${formatKg3(effPot)} kg, NVL tính lại theo cối mới.`
    );
  };

  const rememberCreatedSoTronId = (id: string) => {
    createdSoTronIdRef.current = id;
    setCreatedSoTronId(id);
    setEditingId(id || null);
  };

  /**
   * Nút Lưu dưới từng lần ghi sổ trộn đang mở.
   * createdSoTronId trống → thêm mới và giữ id trả về. Có id → cập nhật đúng phiếu đó.
   * Không tải lại trang, không đòi phiếu định mức hay chọn sản phẩm.
   */
  const saveLanSoTron = async (index: number): Promise<void> => {
    if (dienHetCoiCho()) return moiNhatRef.current.luuLan(index);
    if (!ngay) {
      setLanCoiNote(`L${index + 1}: chọn Ngày trước khi lưu.`);
      return;
    }
    if (nhacChonPhieu) {
      setLanCoiNote(`L${index + 1}: ${nhacChonPhieu}`);
      return;
    }
    const identities = saveCombos
      .map(resolveComboIdentity)
      .filter(id => id.ma_may && id.ma_may !== '-' && id.ca && id.ca !== '-');
    if (identities.length === 0) {
      setLanCoiNote(`L${index + 1}: thiếu máy hoặc ca. Chọn lệnh SX có máy và ca rồi lưu lại.`);
      return;
    }
    const idn = identities[0];
    const knownId = createdSoTronIdRef.current.trim();
    const existing = knownId
      ? undefined
      : savedReports.find(r => r.ngay === ngay && r.ma_may === idn.ma_may && r.ca === idn.ca);
    const phieuId = knownId || existing?.id || '';
    const isUpdate = Boolean(phieuId);
    setPhieuThucTeSaving(prev => ({ ...prev, [index]: true }));
    try {
      const bangNvl = nvlRows
        .filter(row => row.ma_nvl.trim() !== '')
        .map(row => {
          const lan = row.lan.map(parseNum).map(round3);
          return {
            material_id: row.material_id,
            ma_nvl: row.ma_nvl.trim(),
            ten_nvl: row.ten_nvl.trim(),
            ten_nvl_sx: row.ten_nvl_sx.trim(),
            dvt: row.dvt.trim() || 'kg',
            dinh_muc: row.dinh_muc.trim(),
            lan,
            tong: round2(tongSuDungDong(row, spTheoLan)),
            ...(tongTayHieuLuc(row, spTheoLan) ? { tong_tay: row.tong_tay } : {}),
            ...(row.gan_sp?.length ? { gan_sp: row.gan_sp } : {}),
            lenh_sx: row.nguon
          };
        });
      const bangBanGiao = banGiaoRows
        .filter(row => row.ma_nvl.trim() !== '')
        .map(dongBanGiaoLuu);
      const scopes = soTronScopesFor(soTronActor, isUpdate ? 'update' : 'create', {
        ca: idn.ca,
        khoa_ca: slipGate?.khoa_ca || false,
        vat_tu_owner_id: slipGate?.vat_tu_owner_id || ''
      });
      if (scopes.length === 0) {
        throw new Error(soTronActor ? 'Bạn không được ghi sổ trộn này.' : 'Đăng nhập lại để lưu sổ trộn.');
      }
      const res = await fetch(isUpdate ? `/api/so-tron/${encodeURIComponent(phieuId)}` : '/api/so-tron', {
        method: isUpdate ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', ...soTronAuthHeaders() },
        body: serializeNvlDocument({
          chi_nhanh: CHI_NHANH_MAC_DINH,
          ngay,
          ma_may: idn.ma_may,
          ten_may: idn.ten_may,
          ca: idn.ca,
          nhan_su: nhanSuText.trim(),
          nhan_su_chi_tiet: phanCong,
          lenh_sx: selectedOrders.map(o => ({ id: o.id, ma_lenh: o.code })),
          coi_tron_mau: withLanCoi(coiMau, lanCoi.slice(0, numLan), tonPheu),
          bang_nvl: bangNvl,
          bang_san_pham: spRows
            .filter(row => row.ten_sp.trim() !== '' || row.ma_sp.trim() !== '')
            .map(row => toBangSanPhamLine(row, machineMembraneContext(idn.ma_may, idn.ten_may, machines))),
          bang_hang_loi: loiRows
            .filter(row => row.ten_loi.trim() !== '')
            .map(row => ({ ten_loi: row.ten_loi.trim(), so_luong: row.so_luong.trim() })),
          bang_ban_giao: bangBanGiao,
          tong_nvl: soTronSummary.tong_nvl,
          tong_nhap_nvl: round2(bangBanGiao.reduce((s, line) => s + (Number(line.lay_trong_kho) || 0), 0)),
          tong_sp_co_mang: soTronSummary.tong_sp_co_mang,
          tong_sp_khong_mang: soTronSummary.tong_sp_khong_mang,
          tong_loi_hong: soTronSummary.tong_loi_hong,
          chi_tieu_phan_tram: soTronSummary.chi_tieu_phan_tram,
          ghi_chu: soTronAccess.canSeeThanhPham ? composeSuCo(suCoMainRows, ghiChu) : ghiChu.trim(),
          giao_ca_note: giaoCaNoteTinh,
          scope: scopes
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(str(data.error) || 'Không lưu được sổ trộn.');
      const nextId = str(data?.report?.id || phieuId);
      if (!nextId) throw new Error('Máy chủ không trả id phiếu.');
      rememberCreatedSoTronId(nextId);
      const report = data?.report;
      if (report && typeof report === 'object') {
        setSlipGate({
          ca: str((report as { ca?: unknown }).ca) || idn.ca,
          khoa_ca: Boolean((report as { khoa_ca?: unknown }).khoa_ca),
          vat_tu_owner_id: str((report as { vat_tu_owner_id?: unknown }).vat_tu_owner_id)
        });
        const [normalized] = normalizeSoTronReports({ reports: [report] });
        if (normalized) {
          setSavedReports(prev => {
            const rest = prev.filter(item => item.id !== normalized.id);
            // Phản hồi lưu không kèm số trả kho: giữ số đã tải.
            return [{ ...normalized, tra_kho: prev.find(item => item.id === normalized.id)?.tra_kho }, ...rest];
          });
        }
      }
      const time = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const verb = isUpdate ? 'Đã cập nhật' : 'Đã lưu mới';
      setPhieuThucTeNote(prev => ({ ...prev, [index]: `${verb} L${index + 1} (${time}).` }));
      setLanCoiNote(
        isUpdate
          ? `Đã cập nhật phiếu. Các lần lưu sau vẫn dùng id này.`
          : `Đã lưu phiếu mới. Id đã được giữ, lần sau sẽ cập nhật phiếu này.`
      );
      setMessage({ text: isUpdate ? 'Đã cập nhật sổ trộn.' : 'Đã lưu sổ trộn.', type: 'success' });
    } catch (e) {
      setLanCoiNote(`L${index + 1}: ${e instanceof Error ? e.message : 'không lưu được sổ trộn.'}`);
    } finally {
      setPhieuThucTeSaving(prev => ({ ...prev, [index]: false }));
    }
  };

  const addCoiRow = () => {
    const last = coiRowLans[coiRowLans.length - 1] ?? 0;
    const next = last + 1;
    if (next >= SO_LAN_TRON_TOI_DA) {
      setLanCoiNote('Đã đủ số lần tối đa.');
      return;
    }
    const prevItem = lanCoi[last] || emptyLanCoi();
    if (next >= numLan) resizeLan(next + 1);
    setCoiRowLans(rows => (rows.includes(next) ? rows : [...rows, next]));
    setLanIndex(next);
    setLanCoi(prev => {
      const copy = [...prev];
      while (copy.length <= next) copy.push(emptyLanCoi());
      // Lần trước là tẩy lồng thì lấy sản phẩm của lần trộn gần nhất phía trên.
      const source = [...coiRowLans].reverse().map(lan => copy[lan]).find(item => item && !item.tay_long)
        || prevItem;
      const sourceKey = source.ma_sp || source.ten_sp;
      const sourceGroup =
        coiMauGroups.find(item => item.key === sourceKey) ||
        (source.ty_le
          ? coiMauGroups.find(item => item.ratioLabel === source.ty_le && (item.ma_sp === source.ma_sp || item.ten_sp === source.ten_sp))
          : undefined);
      const soLan = sourceGroup ? soLanTronTuCacCoi(sourceGroup.blocks) : 0;
      copy[next] = {
        ma_sp: source.ma_sp,
        ten_sp: source.ten_sp,
        ty_le: source.ty_le,
        trong_luong_coi: '',
        so_lan_tron: soLan > 0 ? String(soLan) : '',
        boi_so: '',
        xa_coi: ''
      };
      return copy;
    });
    setNvlRows(rows =>
      rows.map(row => {
        const lan = [...row.lan];
        while (lan.length <= next) lan.push('');
        return { ...row, lan };
      })
    );
    setLanCoiNote('');
  };

  /** Nút Xem: mở khối NVL rồi chạy tới. Lần tẩy lồng chạy tới đúng cột của lần đó (khối của SP đã chọn, chưa chọn thì khối có số). */
  const xemLan = (lan: number, productKey: string) => {
    const tayLong = Boolean(lanCoi[lan]?.tay_long);
    const section = tayLong
      ? nvlPaperSections.find(item => item.key === productKey && item.lanIndexes.includes(lan)) ||
        nvlPaperSections.find(item => item.lines.some(({ row }) => str(row.lan[lan]) !== '') && item.lanIndexes.includes(lan)) ||
        nvlPaperSections.find(item => item.lanIndexes.includes(lan))
      : undefined;
    const key = tayLong ? section?.key || '' : productKey;
    if (!key) return;
    setNvlClosedKeys(prev => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
    setNvlListOpen(true);
    window.setTimeout(() => {
      const el = document.getElementById(`so-tron-section-${key.replace(/[^a-zA-Z0-9]+/g, '-')}`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (tayLong) {
        const cot = el.querySelector<HTMLElement>(`th[data-lan="${lan}"]`);
        const khung = cot?.closest<HTMLElement>('.overflow-x-auto');
        if (cot && khung) khung.scrollLeft = cot.offsetLeft + cot.offsetWidth / 2 - khung.clientWidth / 2;
      }
      el.classList.add('ring-2', 'ring-amber-400');
      window.setTimeout(() => el.classList.remove('ring-2', 'ring-amber-400'), 1800);
    }, 60);
  };

  const removeCoiRow = (rowPos: number) => {
    const lanIdx = coiRowLans[rowPos];
    huyCoiCho(lanIdx);
    const stillUsed = coiRowLans.some((lan, index) => index !== rowPos && lan === lanIdx);
    if (!stillUsed && lanIdx !== undefined) {
      setNvlRows(rows =>
        rows.map(row => {
          const lan = [...row.lan];
          if (lanIdx < lan.length) lan[lanIdx] = '';
          return { ...row, lan };
        })
      );
      setLanCoi(prev => {
        const copy = [...prev];
        if (lanIdx < copy.length) copy[lanIdx] = emptyLanCoi();
        return copy;
      });
    }
    setCoiRowLans(rows => {
      const next = rows.filter((_, index) => index !== rowPos);
      return next.length > 0 ? next : [0];
    });
    setLanCoiNote('');
  };

  const applyPrevTon = () => {
    setBanGiaoRows(rows =>
      rows.map(row => {
        const key = (row.material_id || row.ma_nvl).toLowerCase();
        return {
          ...row,
          lay_trong_kho: nhapTrongNgayMap.has(key) ? formatQty(nhapTrongNgayMap.get(key) || 0) : row.lay_trong_kho,
          ton_dau_ca: prevTonMap.has(key) ? formatQty(prevTonMap.get(key) || 0) : row.ton_dau_ca,
          lay_kho_tu_dong: true,
          ton_dau_tu_dong: true
        };
      })
    );
  };

  /** Dong bo Nhap Ca Truoc DUNG o ngay + ca da chon + may o muc 1 phia tren (khong tu tinh lui).
   *  Chi fill sau khi bam nut. */
  const handleSyncPrevTon = async () => {
    const machineRaw = machineRef.trim() || orderCombos[0]?.machine || '';
    if (!machineRaw) {
      setPrevSyncNote('Chọn máy ở mục 1 trước khi đồng bộ ca trước.');
      return;
    }
    if (!prevDatePick || !prevCaPick) {
      setPrevSyncNote('Chọn ngày và ca rồi bấm Đồng bộ.');
      return;
    }
    const resolved = resolveComboMachine(machineRaw);
    const maMay = resolved.code || machineRaw;
    const tenMay = resolved.name || machineRaw;
    setIsSyncingPrev(true);
    setPrevSyncNote('');
    try {
      const res = await fetch(`/api/so-tron?ma_may=${encodeURIComponent(maMay)}&limit=300`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPrevSyncNote('Không tải được phiếu ca trước — thử lại.');
        return;
      }
      const allReports = normalizeSoTronReports(data);
      const canonShift = (value: string) => {
        if (!value) return '';
        if (shiftOptions.length > 0) {
          try {
            return resolveShiftName(value, shiftOptions);
          } catch {
            return value.trim();
          }
        }
        return value.trim();
      };
      const slotKey = (ngayVal: string, caRaw: string) =>
        `${ngayVal}||${canonShift(caRaw).trim().toLowerCase()}`;
      const bySlot = new Map<string, (typeof allReports)[number]>();
      for (const r of allReports) {
        if (r.id === editingId) continue;
        if (!machineMatches(r.ma_may || r.ten_may, maMay, tenMay)) continue;
        if (r.ngay > prevDatePick) continue;
        const key = slotKey(r.ngay, r.ca || '');
        if (!bySlot.has(key)) bySlot.set(key, r);
      }
      // Lay DUNG o ngay + ca da chon cua dung may (khong tu tinh lui).
      const prev = bySlot.get(slotKey(prevDatePick, prevCaPick));
      if (!prev) {
        setHasPrevReport(false);
        setPrevSyncNote(
          `Ca ${prevCaPick} ngày ${formatNgayVN(prevDatePick) || prevDatePick} chưa có phiếu — Tồn đầu ca đang trống.`
        );
        return;
      }
      const map = new Map<string, number>();
      const ton: TonCaTruoc<BanGiaoRow>[] = [];
      for (const line of prev.bang_ban_giao) {
        const value = tonSauTraKho(prev, line);
        const rawKey = (str(line.material_id) || str(line.ma_nvl)).toLowerCase();
        if (rawKey) map.set(rawKey, value);
        const disp = resolveNvlDisplay(str(line.material_id), str(line.ma_nvl), str(line.ten_nvl), str(line.ten_nvl_sx));
        const canonKey = (disp.material_id || disp.ma_nvl).toLowerCase();
        if (canonKey) map.set(canonKey, value);
        const danhMuc = materialById.get(disp.material_id) || materialByCode.get(disp.ma_nvl.toLowerCase());
        const nhomPhu = str(danhMuc?.auxiliaryMaterialGroup);
        // NVL phụ không tự thêm dòng, trừ dòng ca trước đã chủ động thêm tay.
        if (!line.them_tay && nhomPhu && nhomPhu !== '-') continue;
        ton.push({
          keys: [...new Set([canonKey, rawKey])].filter(Boolean),
          kg: value,
          taoDong: () => ({
            key: uid(),
            ...disp,
            lay_trong_kho: nhapTrongNgayMap.has(canonKey) ? formatQty(nhapTrongNgayMap.get(canonKey) || 0) : '',
            ton_dau_ca: '',
            lay_kho_tu_dong: true,
            ton_dau_tu_dong: true,
            them_tay: line.them_tay === true
          })
        });
      }
      setPrevTonMap(map);
      setPrevSource({ ngay: prev.ngay, ca: prev.ca });
      setHasPrevReport(true);
      const coSuDung = (row: BanGiaoRow) =>
        nvlUsageOf(row.material_id, row.ma_nvl) !== 0 || Boolean(str(row.sd_tay) || str(row.cuoi_tay));
      const { them } = dongBoTon(banGiaoRows, ton, formatQty, coSuDung);
      setBanGiaoRows(rows => dongBoTon(rows, ton, formatQty, coSuDung).rows);
      setPrevSyncNote(
        `Đã đồng bộ tồn cuối ca ${prev.ca} ngày ${formatNgayVN(prev.ngay) || prev.ngay} → Tồn đầu ca.` +
          (them.length > 0
            ? ` Đã thêm ${them.length} NVL không có trong tỷ lệ vào Nhựa bàn giao ca sau: ${them.map(row => row.ten_nvl_sx || row.ma_nvl).join(', ')}.`
            : '')
      );
    } catch {
      setPrevSyncNote('Không đồng bộ được ca trước — thử lại.');
    } finally {
      setIsSyncingPrev(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    createdSoTronIdRef.current = '';
    setCreatedSoTronId('');
    setSlipGate(null);
    setMachineRef('');
    setSelectedCa('');
    setSelectedLenh([]);
    lenhChoTuChonRef.current.clear();
    setPhieuChon([]);
    setCoiNguon([]);
    setCoiDaLuu([]);
    setLenhDaTaiPhieu([]);
    setPhanCong([]);
    setNhanSuText('');
    setNhanSuTouched(false);
    setStaffGroups([]);
    huyCoiCho();
    setLanCoi([]);
    setCoiRowLans([0]);
    setLanIndex(0);
    setLanCoiNote('');
    setPhieuThucTeNote({});
    setPhieuThucTeSaving({});
    setNvlRows([]);
    setSpRows([]);
    setLoiRows([]);
    setBanGiaoRows([]);
    setTraKho({});
    setPrevSource(null);
    setPrevDatePick('');
    setPrevCaPick('');
    setPrevPickTouched(false);
    setPrevSyncNote('');
    setGhiChu('');
    setTonPheu(null);
    setSuCoMainRows([]);
    setNumLan(SO_LAN_TRON_MAC_DINH);
    setMessage(null);
  };

  const loadReportToForm = (report: SoTronSavedReport) => {
    setEditingId(report.id);
    createdSoTronIdRef.current = report.id;
    setCreatedSoTronId(report.id);
    setSlipGate({
      ca: report.ca,
      khoa_ca: Boolean(report.khoa_ca),
      vat_tu_owner_id: String(report.vat_tu_owner_id || '')
    });
    setNgay(report.ngay);
    const found =
      findMachineByRef(machines, report.ma_may) ?? findMachineByRef(machines, report.ten_may);
    setMachineRef(found ? machineSelectValue(found) : report.ten_may || report.ma_may);
    setSelectedCa(report.ca || '');
    setStaffGroups([]);
    setNhanSuText(report.nhan_su);
    setNhanSuTouched(true);
    setPhanCong(
      (Array.isArray(report.nhan_su_chi_tiet) ? report.nhan_su_chi_tiet : [])
        .map(item => {
          if (!item || typeof item !== 'object') return null;
          const rec = item as Record<string, unknown>;
          return {
            ma_nhan_su: str(rec.ma_nhan_su),
            ten: str(rec.ten) || str(rec.ma_nhan_su),
            vai_tro: str(rec.vai_tro)
          };
        })
        .filter((x): x is PhanCongItem => Boolean(x))
    );
    const codes = report.lenh_sx.map(l => str(l.ma_lenh)).filter(Boolean);
    setSelectedLenh(codes);
    setTonPheu(docTonPheu(report.coi_tron_mau));
    const savedCoiEarly = splitSavedCoiMau(report.coi_tron_mau || []);
    setCoiNguon([]);
    setCoiDaLuu(savedCoiEarly.blocks);
    setPhieuChon([...new Set(savedCoiEarly.blocks.map(khoaPhieu))]);
    // Lệnh trong sổ chưa có cối mẫu nào thì tự lấy phiếu của lệnh, giống lúc chọn mới.
    const daLuuLenh = new Set(danhSachPhieu(savedCoiEarly.blocks, [], codes).flatMap(item => item.lenh));
    lenhChoTuChonRef.current = new Set(codes.filter(code => !daLuuLenh.has(code)));
    setLenhDaTaiPhieu([]);
    const savedCoi = savedCoiEarly;
    huyCoiCho();
    setLanCoi(savedCoi.lanCoi);
    const savedRows = savedCoi.lanCoi
      .map((item, index) => (item.tay_long || item.ma_sp || item.ten_sp || item.trong_luong_coi || item.boi_so || item.xa_coi ? index : -1))
      .filter(index => index >= 0);
    setCoiRowLans(savedRows.length > 0 ? savedRows : [0]);
    setLanIndex(savedRows[0] ?? 0);
    setLanCoiNote('');
    const maxLan = Math.max(
      SO_LAN_TRON_MAC_DINH,
      savedCoi.lanCoi.length,
      ...report.bang_nvl.map(l => (Array.isArray(l.lan) ? l.lan.length : 0))
    );
    setNumLan(Math.min(SO_LAN_TRON_TOI_DA, maxLan));
    setNvlRows(
      report.bang_nvl.map(line => ({
        key: uid(),
        material_id: str((line as { material_id?: unknown }).material_id),
        ma_nvl: str(line.ma_nvl),
        ten_nvl: str(line.ten_nvl),
        ten_nvl_sx: str((line as { ten_nvl_sx?: unknown }).ten_nvl_sx),
        dvt: str(line.dvt) || 'kg',
        dinh_muc: (() => {
          const raw = str((line as { dinh_muc?: unknown }).dinh_muc);
          return raw && parseNum(raw) ? formatKg3(parseNum(raw)) : '';
        })(),
        lan: Array.from({ length: Math.min(SO_LAN_TRON_TOI_DA, maxLan) }, (_, i) => {
          const raw = Array.isArray(line.lan) ? line.lan[i] : undefined;
          if (raw === undefined || raw === null || String(raw) === '') return '';
          const kg = parseNum(raw);
          return kg ? formatKg3(kg) : '';
        }),
        nguon: Array.isArray(line.lenh_sx) ? line.lenh_sx.map((c: unknown) => str(c)).filter(Boolean) : [],
        gan_sp: Array.isArray(line.gan_sp) ? line.gan_sp.map(k => str(k)).filter(Boolean) : [],
        tong_tay: docTongTay((line as { tong_tay?: unknown }).tong_tay)
      }))
    );
    setSpRows(
      report.bang_san_pham.map(line => {
        const rawMa = str(line.ma_sp);
        const rawTen = str(line.ten_sp);
        // Bản ghi cũ lưu ten_sp dạng "Mã — Tên" → tách về Mã + Tên riêng
        const split = !rawMa ? splitMaTenSp(rawTen) : { ma: '', ten: '' };
        const maSp = rawMa || split.ma;
        const tenSp = rawMa ? tenSpHienThi(rawMa, rawTen) : split.ten || rawTen;
        return {
        key: uid(),
        ma_lenh_sx: str(line.ma_lenh_sx),
        san_pham_id: str((line as { san_pham_id?: unknown }).san_pham_id),
        ma_sp: maSp,
        ten_sp: tenSp,
        mang: normalizeMang(str((line as { mang?: unknown }).mang)) || resolveMang(maSp, tenSp),
        so_luong: str(line.so_luong),
        dinh_muc: str(line.dinh_muc),
        trong_luong: str(line.trong_luong),
        kg_1_sp: str((line as { kg_1_sp?: unknown }).kg_1_sp),
        m2_1_sp: str((line as { m2_1_sp?: unknown }).m2_1_sp),
        m_dai_1_sp: str((line as { m_dai_1_sp?: unknown }).m_dai_1_sp),
        nguon_quy_doi: str((line as { nguon_quy_doi?: unknown }).nguon_quy_doi),
        ghi_chu: str(line.ghi_chu)
        };
      })
    );
    setLoiRows(
      report.bang_hang_loi.map(line => ({
        key: uid(),
        ten_loi: str(line.ten_loi),
        so_luong: str(line.so_luong)
      }))
    );
    const daTraDaLuu = traKhoTheoDong(report.bang_ban_giao, report.tra_kho);
    setTraKho(report.tra_kho || {});
    setBanGiaoRows(
      report.bang_ban_giao.map((line, i) => ({
        key: uid(),
        material_id: str(line.material_id),
        ma_nvl: str(line.ma_nvl),
        ten_nvl: str(line.ten_nvl),
        ten_nvl_sx: str(line.ten_nvl_sx),
        lay_trong_kho:
          line.lay_trong_kho !== undefined && line.lay_trong_kho !== null && parseNum(line.lay_trong_kho)
            ? formatKg3(parseNum(line.lay_trong_kho))
            : '',
        ton_dau_ca:
          line.ton_dau_ca !== undefined && line.ton_dau_ca !== null && parseNum(line.ton_dau_ca)
            ? formatKg3(parseNum(line.ton_dau_ca))
            : '',
        // Phiếu đã lưu: giữ số Lấy kho đã có; dòng còn trống (lưu trước khi có phiếu xuất) thì tự lấy.
        lay_kho_tu_dong: !parseNum(line.lay_trong_kho),
        them_tay: line.them_tay === true,
        ...(line.sd_tay ? { sd_tay: formatKg3(parseNum(line.tong_su_dung)) || '0' } : {}),
        ...(line.cuoi_tay ? { cuoi_tay: formatKg3(tonCuoiSauTra(parseNum(line.ton_cuoi_ca), daTraDaLuu[i])) || '0' } : {}),
        ton_dau_tu_dong: false
      }))
    );
    // Khối sự cố trên form chính: tách dòng sự cố ra editor, phần còn lại giữ ở ô Ghi chú
    if (canSeeSoTronThanhPham(soTronActor?.roles ?? [])) {
      const parsed = parseSuCo(report.ghi_chu || '');
      setSuCoMainRows(parsed.rows);
      setGhiChu(parsed.note);
    } else {
      setGhiChu(report.ghi_chu);
      setSuCoMainRows([]);
    }
    setMessage(null);
    // Mo lai chon ca truoc theo logic cho phieu dang sua (chi fill khi bam Dong bo).
    setPrevPickTouched(false);
    setPrevSyncNote('');
  };

  const handleSave = async (): Promise<void> => {
    if (dienHetCoiCho()) return moiNhatRef.current.luuSo();
    if (!ngay) {
      setMessage({ text: 'Vui lòng chọn Ngày.', type: 'error' });
      return;
    }
    if (selectedLenh.length === 0) {
      setMessage({ text: 'Vui lòng chọn ít nhất 1 lệnh sản xuất.', type: 'error' });
      return;
    }
    if (nhacChonPhieu) {
      setMessage({ text: nhacChonPhieu, type: 'error' });
      return;
    }
    if (orderCombos.length === 0) {
      setMessage({ text: 'Lệnh đã chọn chưa có thông tin máy-ca.', type: 'error' });
      return;
    }
    // Chi tao phieu cho ca da chon o muc 1 (Loc theo ca) — saveCombos da loc san.
    const caLoc = selectedCa.trim();
    if (caLoc && saveCombos.length === 0) {
      setMessage({
        text: `Ca đã chọn (${caLoc}) không khớp với ca của lệnh đã chọn (${orderCombos.map(c => c.ca || '—').join(', ')}). Phiếu chỉ được tạo cho ca ${caLoc} — kiểm tra lại lệnh SX hoặc chọn ca khác.`,
        type: 'error'
      });
      return;
    }
    const identities = saveCombos
      .map(resolveComboIdentity)
      .filter(id => id.ma_may && id.ma_may !== '-' && id.ca && id.ca !== '-');
    const skipped = saveCombos.length - identities.length;
    if (identities.length === 0) {
      setMessage({ text: 'Lệnh đã chọn thiếu máy hoặc ca. Bổ sung máy/ca cho lệnh SX rồi thử lại.', type: 'error' });
      return;
    }
    setIsSaving(true);
    setMessage(null);
    try {
      const bangNvl = nvlRows
        .filter(row => row.ma_nvl.trim() !== '')
        .map(row => {
          const lan = row.lan.map(parseNum).map(round3);
          return {
            material_id: row.material_id,
            ma_nvl: row.ma_nvl.trim(),
            ten_nvl: row.ten_nvl.trim(),
            ten_nvl_sx: row.ten_nvl_sx.trim(),
            dvt: row.dvt.trim() || 'kg',
            dinh_muc: row.dinh_muc.trim(),
            lan,
            tong: round2(tongSuDungDong(row, spTheoLan)),
            ...(tongTayHieuLuc(row, spTheoLan) ? { tong_tay: row.tong_tay } : {}),
            ...(row.gan_sp?.length ? { gan_sp: row.gan_sp } : {}),
            lenh_sx: row.nguon
          };
        });
      const bangBanGiao = banGiaoRows
        .filter(row => row.ma_nvl.trim() !== '')
        .map(dongBanGiaoLuu);
      const basePayload = {
        chi_nhanh: CHI_NHANH_MAC_DINH,
        ngay,
        nhan_su: nhanSuText.trim(),
        nhan_su_chi_tiet: phanCong,
        lenh_sx: selectedOrders.map(o => ({ id: o.id, ma_lenh: o.code })),
        coi_tron_mau: withLanCoi(coiMau, lanCoi.slice(0, numLan), tonPheu),
        bang_nvl: bangNvl,
        bang_san_pham: spRows
          .filter(row => row.ten_sp.trim() !== '' || row.ma_sp.trim() !== '')
          .map(toBangSanPhamLine),
        bang_hang_loi: loiRows
          .filter(row => row.ten_loi.trim() !== '')
          .map(row => ({ ten_loi: row.ten_loi.trim(), so_luong: row.so_luong.trim() })),
        bang_ban_giao: bangBanGiao,
        tong_nvl: soTronSummary.tong_nvl,
        tong_nhap_nvl: round2(bangBanGiao.reduce((s, line) => s + (Number(line.lay_trong_kho) || 0), 0)),
        tong_sp_co_mang: soTronSummary.tong_sp_co_mang,
        tong_sp_khong_mang: soTronSummary.tong_sp_khong_mang,
        tong_loi_hong: soTronSummary.tong_loi_hong,
        chi_tieu_phan_tram: soTronSummary.chi_tieu_phan_tram,
        // Khối sự cố trên form chính (trưởng ca): gộp dòng sự cố + ghi chú như phiếu giao ca
        ghi_chu: soTronAccess.canSeeThanhPham ? composeSuCo(suCoMainRows, ghiChu) : ghiChu.trim(),
        giao_ca_note: giaoCaNoteTinh
      };
      const sendOne = async (idn: { ma_may: string; ten_may: string; ca: string }) => {
        const dup = editingId
          ? null
          : savedReports.find(r => r.ngay === ngay && r.ma_may === idn.ma_may && r.ca === idn.ca);
        const url = editingId
          ? `/api/so-tron/${encodeURIComponent(editingId)}`
          : dup
            ? `/api/so-tron/${encodeURIComponent(dup.id)}`
            : '/api/so-tron';
        const writing = editingId || dup ? 'update' : 'create';
        const scopes = soTronScopesFor(soTronActor, writing, {
          ca: idn.ca,
          khoa_ca: slipGate?.khoa_ca || false,
          vat_tu_owner_id: slipGate?.vat_tu_owner_id || ''
        });
        const res = await fetch(url, {
          method: editingId || dup ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json', ...soTronAuthHeaders() },
          body: serializeNvlDocument({
            ...basePayload,
            ma_may: idn.ma_may,
            ten_may: idn.ten_may,
            ca: idn.ca,
            bang_san_pham: spRows
              .filter(row => row.ten_sp.trim() !== '' || row.ma_sp.trim() !== '')
              .map(row => toBangSanPhamLine(row, machineMembraneContext(idn.ma_may, idn.ten_may, machines))),
            scope: scopes
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          setNeedsReauth(true);
          setShowReauth(true);
        }
        return { idn, ok: res.ok, updated: Boolean(editingId || dup), error: str(data.error), id: str(data?.report?.id || dup?.id) };
      };
      const targets = editingId ? [identities[0]] : identities;
      const results = [];
      for (const idn of targets) {
        // eslint-disable-next-line no-await-in-loop
        results.push(await sendOne(idn));
      }
      const failed = results.filter(r => !r.ok);
      if (failed.length > 0) {
        setMessage({
          text: `Lưu lỗi ${failed.length}/${results.length} phiếu: ${failed.map(f => `${f.idn.ten_may || f.idn.ma_may} - ${f.idn.ca} (${f.error || 'lỗi'})`).join('; ')}`,
          type: 'error'
        });
      } else {
        const label = results
          .map(r => `${r.idn.ten_may || r.idn.ma_may} - ${r.idn.ca}`)
          .join('; ');
        const skipNote = skipped > 0 ? ` (bỏ qua ${skipped} combo thiếu máy/ca)` : '';
        const caNote =
          caLoc && orderCombos.length > saveCombos.length
            ? ` (chỉ tạo cho ca ${caLoc}; bỏ qua ${orderCombos.length - saveCombos.length} combo ca khác trong lệnh)`
            : '';
        setMessage({
          text:
            results.length > 1
              ? `Đã lưu ${results.length} sổ trộn (${label})${skipNote}${caNote}.`
              : `${results[0].updated ? 'Đã cập nhật sổ trộn.' : 'Đã lưu sổ trộn.'}${skipNote}${caNote}`,
          type: 'success'
        });
        if (results.length === 1 && results[0].id) {
          createdSoTronIdRef.current = results[0].id;
          setCreatedSoTronId(results[0].id);
          setEditingId(results[0].id);
        }
      }
      const listRes = await fetch('/api/so-tron?limit=100');
      const listData = await listRes.json().catch(() => ({}));
      if (listRes.ok) {
        const list = normalizeSoTronReports(listData);
        setSavedReports(list);
        const daLuu = results.length === 1 && results[0].ok ? list.find(item => item.id === results[0].id) : undefined;
        if (daLuu) capNhatTraKho(daLuu.tra_kho || {});
      }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Không thể lưu sổ trộn.', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!editReport || isLoading || machines.length === 0) return;
    loadReportToForm(editReport);
    setActiveTab('form');
    onEditConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editReport, isLoading, machines]);

  // Tổng + style dùng cho tờ phiếu nhập liệu kiểu sổ giấy (giống mẫu hình)
  const paperSpTotalSoLuong = spRows.reduce((s, r) => s + parseNum(r.so_luong), 0);
  const paperSpTotalTrongLuong = productDecimal(spRows.map(row => row.trong_luong));
  const paperLoiTotal = loiRows.reduce((s, r) => s + parseNum(r.so_luong), 0);
  // 5 số tổng hợp lưu cùng phiếu: Tổng NVL (kg) / SP có màng (kg) / SP không màng (kg) /
  // Tổng lỗi hỏng (kg) / Chỉ tiêu % = tổng SP / 3100 * 100 (xem summary.ts)
  const soTronSummary = useMemo(
    () =>
      computeSoTronSummary({
        spLines: spRows.map(r => ({ trong_luong: r.trong_luong, mang: r.mang })),
        tongNvl: tongSuDungChung,
        tongLoi: paperLoiTotal
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spRows, tongSuDungChung, paperLoiTotal]
  );
  const paperCellInput =
    'w-full bg-transparent px-1 py-1 text-center text-[16px] font-semibold tabular-nums text-slate-900 outline-none focus:bg-brand-50';
  const paperNumInput =
    'w-full overflow-hidden whitespace-nowrap bg-transparent px-0.5 py-1 text-center text-[16px] font-semibold tabular-nums text-slate-900 outline-none focus:bg-brand-50';
  const paperCellInputLeft =
    'w-full bg-transparent px-1 py-1 text-left text-[16px] font-semibold text-slate-900 outline-none focus:bg-brand-50';
  const paperTh =
    'border border-slate-800 bg-slate-100 px-1 py-1 text-[13px] font-bold uppercase tracking-wide text-slate-700';
  const paperTd = 'border border-slate-700 px-0.5 py-0.5';
  const fieldOf = (index: number) => {
    const item = lanCoi[index] || emptyLanCoi();
    const group =
      (item.ty_le
        ? coiMauGroups.find(entry => entry.ratioLabel === item.ty_le && (entry.ma_sp === item.ma_sp || entry.ten_sp === item.ten_sp))
        : undefined) ||
      coiMauGroups.find(entry => entry.key === (item.ma_sp || item.ten_sp)) ||
      coiMauGroups.find(entry => item.ten_sp && (entry.ten_sp === item.ten_sp || entry.key === item.ten_sp)) ||
      coiMauGroups.find(entry => item.ma_sp && entry.ma_sp === item.ma_sp);
    return { item, key: group?.key || item.ma_sp || item.ten_sp };
  };

  const tabHienThi = TAB_SO_TRON.filter(tab => {
    if (tab.key === 'ban-giao') return true;
    if (tab.key === 'ty-le') return !isTruongCaView || coiMauGroups.length > 0;
    return soTronAccess.canSeeThanhPham;
  });
  const tabDangMo: TabSoTron = tabHienThi.some(tab => tab.key === tabSoTron) ? tabSoTron : tabHienThi[0].key;

  moiNhatRef.current = { dienCoiCho, luuSo: handleSave, luuLan: saveLanSoTron };

  const nvlPaperSections = useMemo(() => {
    const materialKey = (materialId: string, ma: string) => (materialId || ma).trim().toLowerCase();
    const groupKeyOfLan = (index: number) => {
      const item = lanCoi[index] || emptyLanCoi();
      const matched =
        (item.ty_le
          ? coiMauGroups.find(entry => entry.ratioLabel === item.ty_le && (entry.ma_sp === item.ma_sp || entry.ten_sp === item.ten_sp))
          : undefined) ||
        coiMauGroups.find(entry => entry.key === (item.ma_sp || item.ten_sp)) ||
        coiMauGroups.find(entry => item.ten_sp && (entry.ten_sp === item.ten_sp || entry.key === item.ten_sp)) ||
        coiMauGroups.find(entry => item.ma_sp && entry.ma_sp === item.ma_sp);
      return matched?.key || '';
    };
    const dinhByGroup = new Map<string, Map<string, number>>();
    const membersByGroup = new Map<string, Set<string>>();
    for (const group of coiMauGroups) {
      const dinh = new Map<string, number>();
      const members = new Set<string>();
      for (const block of group.blocks) {
        for (const line of block.nvl || []) {
          const key = materialKey(line.material_id, line.ma_nvl);
          if (!key) continue;
          members.add(key);
          dinh.set(key, round2((dinh.get(key) || 0) + parseNum(line.tong_khoi_luong)));
        }
      }
      dinhByGroup.set(group.key, dinh);
      membersByGroup.set(group.key, members);
    }
    // Chỉ hiện cột của lần đang có ở bảng trên, hoặc lần đã có kg (để không giấu số của sổ cũ).
    const coKg = (lan: number) => nvlRows.some(row => parseNum(row.lan[lan] || '') !== 0);
    const allLan = Array.from({ length: numLan }, (_, index) => index).filter(lan => coiRowLans.includes(lan) || coKg(lan));
    if (coiMauGroups.length <= 1) {
      const group = coiMauGroups[0];
      const dinh = group ? dinhByGroup.get(group.key) : undefined;
      return [{
        key: group?.key || 'tat-ca',
        title: group
          ? `${group.ten_sp || group.ma_sp || 'Sản phẩm'}${group.ratioLabel ? ` · ${group.ratioLabel}` : ''}`
          : 'Tất cả',
        showTitle: !group,
        lanIndexes: allLan,
        lines: nvlRows.map(row => {
          const kg = dinh?.get(materialKey(row.material_id, row.ma_nvl)) || 0;
          return { row, dinhMuc: kg > 0 ? formatKg3(kg) : row.dinh_muc };
        })
      }];
    }
    // Tẩy lồng chỉ hiện cột ở khối của sản phẩm đã chọn; sổ cũ chưa chọn sản phẩm thì hiện ở mọi khối để không giấu số.
    const tayLongLan = allLan.filter(index => lanCoi[index]?.tay_long);
    const unassigned = allLan.filter(index => !tayLongLan.includes(index) && !groupKeyOfLan(index) && coKg(index));
    const used = new Set<string>();
    const sections = coiMauGroups.map((group, index) => {
      const members = membersByGroup.get(group.key) || new Set<string>();
      const dinh = dinhByGroup.get(group.key) || new Map<string, number>();
      const ownedLan = allLan.filter(lan => groupKeyOfLan(lan) === group.key);
      const shownLan = allLan.filter(lan => ownedLan.includes(lan) || (tayLongLan.includes(lan) && !groupKeyOfLan(lan)));
      const lanIndexes = index === 0 ? [...shownLan, ...unassigned] : shownLan;
      const lines = nvlRows
        .filter(row => {
          const key = materialKey(row.material_id, row.ma_nvl);
          if (!key) return false;
          const pinned = row.gan_sp || [];
          if (pinned.includes(group.key)) return true;
          if (members.has(key)) return true;
          if (tongTayHieuLuc(row, spTheoLan)?.chenh[group.key] !== undefined) return true;
          return ownedLan.some(lan => str(row.lan[lan]) !== '');
        })
        .map(row => {
          const key = materialKey(row.material_id, row.ma_nvl);
          used.add(key);
          const kg = dinh.get(key) || 0;
          return { row, dinhMuc: kg > 0 ? formatKg3(kg) : '' };
        });
      return {
        key: group.key,
        title: `${group.ten_sp || group.ma_sp || 'Sản phẩm'}${group.ratioLabel ? ` · ${group.ratioLabel}` : ''}`,
        showTitle: true,
        lanIndexes,
        lines
      };
    });
    const extras = nvlRows.filter(row => !used.has(materialKey(row.material_id, row.ma_nvl)));
    if (extras.length > 0) {
      sections.push({
        key: 'nvl-khac',
        title: 'NVL xuất từ kho nhưng không có trong tỷ lệ',
        showTitle: true,
        // Không hiện cột Lần ở bảng này, trừ sổ cũ có kg ở lần tẩy lồng chưa chọn sản phẩm (để không giấu số).
        lanIndexes: tayLongLan.filter(
          lan => !groupKeyOfLan(lan) && extras.some(row => parseNum(row.lan[lan] || '') !== 0)
        ),
        lines: extras.map(row => ({ row, dinhMuc: row.dinh_muc }))
      });
    }
    return sections;
  }, [coiMauGroups, nvlRows, lanCoi, coiRowLans, numLan, spTheoLan]);
  /** Tổng sử dụng của một dòng trong một khối: tổng các lần của khối + phần sửa tay. */
  const tongTrongKhoi = (row: NvlRow, khoi: string, lans: number[]) =>
    round3(congLan(row.lan, lans) + (tongTayHieuLuc(row, spTheoLan)?.chenh[khoi] || 0));

  const filteredSavedReports = useMemo(() => {
    return listReports.filter(r => {
      if (listFilterMachine) {
        const m = listFilterMachine.toLowerCase();
        if (!(r.ma_may?.toLowerCase().includes(m) || r.ten_may?.toLowerCase().includes(m))) return false;
      } else if (scopeKeys.length > 0) {
        // Chưa chọn máy nhưng người này chỉ được phân công một số máy → chỉ hiện máy đó.
        if (!matchesScopeKeys(r.ma_may, scopeKeys) && !matchesScopeKeys(r.ten_may, scopeKeys)) return false;
      }
      if (listFilterCa && r.ca !== listFilterCa) return false;
      return true;
    });
  }, [listReports, listFilterMachine, listFilterCa, scopeKeys]);

  const handleDeleteSavedReport = async (id: string) => {
    if (!window.confirm('Xóa sổ trộn này?')) return;
    try {
      const res = await fetch(`/api/so-tron/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: soTronAuthHeaders()
      });
      if (res.ok) {
        setSavedReports(prev => prev.filter(r => r.id !== id));
        setListReports(prev => prev.filter(r => r.id !== id));
        if (editingId === id) resetForm();
      } else {
        alert('Không thể xóa sổ trộn.');
      }
    } catch {
      alert('Không thể xóa sổ trộn.');
    }
  };

  const handleLockCa = async (unlock: boolean) => {
    if (!editingId) return;
    const lyDo = unlock ? window.prompt('Lý do mở khóa') || '' : '';
    if (unlock && !lyDo.trim()) {
      setMessage({ text: 'Mở khóa phải nhập lý do.', type: 'error' });
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch(`/api/so-tron/${encodeURIComponent(editingId)}/${unlock ? 'unlock' : 'lock'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...soTronAuthHeaders() },
        body: serializeNvlDocument({ ly_do: lyDo.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ text: str(data.error) || 'Không thực hiện được.', type: 'error' });
        return;
      }
      setSlipGate(prev => ({
        ca: prev?.ca || selectedCa,
        khoa_ca: !unlock,
        vat_tu_owner_id: prev?.vat_tu_owner_id || ''
      }));
      setMessage({ text: unlock ? 'Đã mở khóa ca.' : 'Đã chốt ca.', type: 'success' });
    } catch {
      setMessage({ text: 'Không thực hiện được.', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm font-semibold text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" /> Đang tải sổ trộn...
      </div>
    );
  }

  return (
    <div
      className="space-y-3"
      data-lock-vat-tu={soTronAccess.canVatTu ? '0' : '1'}
      data-lock-thanh-pham={soTronAccess.canThanhPham ? '0' : '1'}
    >
      <style>{`
        [data-lock-vat-tu="1"] [data-so-tron-scope="vat-tu"] { pointer-events: none; }
        [data-lock-vat-tu="1"] [data-so-tron-scope="vat-tu"] :is(input, textarea, select) {
          background: #f1f5f9 !important;
          border-color: #cbd5e1 !important;
          color: #334155 !important;
        }
        [data-lock-vat-tu="1"] [data-so-tron-scope="vat-tu"] button,
        [data-lock-vat-tu="1"] [data-so-tron-scope="vat-tu"] .so-tron-edit-only { display: none !important; }
        [data-lock-thanh-pham="1"] [data-so-tron-scope="thanh-pham"] { pointer-events: none; }
        [data-lock-thanh-pham="1"] [data-so-tron-scope="thanh-pham"] :is(input, textarea, select) {
          background: #f1f5f9 !important;
          border-color: #cbd5e1 !important;
          color: #334155 !important;
        }
        [data-lock-thanh-pham="1"] [data-so-tron-scope="thanh-pham"] button { display: none !important; }
      `}</style>
      {soTronAccess.note ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] font-semibold text-amber-800">
          {soTronAccess.note}
        </p>
      ) : null}
      {/* 2 Tabs ở đầu: 1. Danh sách, 2. Thêm sổ trộn */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 pt-2 rounded-xl shadow-2xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition -mb-[1px] ${
              activeTab === 'list'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Danh sách
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeTab === 'list' && !editingId) {
                resetForm();
              }
              setActiveTab('form');
            }}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition -mb-[1px] ${
              activeTab === 'form'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Plus className="h-4 w-4" />
            {editingId ? 'Sửa sổ trộn' : 'Thêm sổ trộn'}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2 pb-1">
          <GuideButton screen="so-tron" title="Hướng dẫn sổ trộn" rows={GUIDE_ROWS} mainLink canEdit={canEditGuide} compact />
          {activeTab === 'list' && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setActiveTab('form');
              }}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm sổ trộn mới
            </button>
          )}
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-3 py-2.5 text-[12.5px] font-semibold ${
            message.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : message.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-sky-200 bg-sky-50 text-sky-700'
          }`}
        >
          {message.text}
          {needsReauth && currentUser?.username && (
            <button type="button" onClick={() => setShowReauth(true)} className="ml-3 rounded-lg border border-rose-300 bg-white px-3 py-1 font-bold text-rose-700">Xác thực lại</button>
          )}
        </div>
      )}
      {showReauth && currentUser?.username && (
        <SoTronReauthDialog
          username={currentUser.username}
          onClose={() => setShowReauth(false)}
          onDone={() => {
            setShowReauth(false);
            setNeedsReauth(false);
            setMessage({ type: 'info', text: 'Đã xác thực lại. Dữ liệu trên form được giữ nguyên; bấm Lưu để tiếp tục.' });
          }}
        />
      )}

      {/* TAB 1: DANH SÁCH */}
      {activeTab === 'list' && (
        <div className="space-y-3">
          {/* Bộ lọc cho danh sách */}
          <div className={`${cardClass} p-3`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
              <OChonKhoangNgay khoang={listKhoang} onChange={setListKhoang} />
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Lọc theo máy:</label>
                <select
                  value={listFilterMachine}
                  onChange={e => setListFilterMachine(e.target.value)}
                  className={inputClass}
                >
                  <option value="">-- Tất cả máy --</option>
                  {scopedMachines.map(m => {
                    const value = m.code || m.name;
                    const label =
                      m.name && m.code && m.name !== m.code ? `${m.name} (${m.code})` : m.name || m.code;
                    return (
                      <option key={m.id || value} value={value}>
                        {label}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Lọc theo ca:</label>
                <select
                  value={listFilterCa}
                  onChange={e => setListFilterCa(e.target.value)}
                  className={inputClass}
                >
                  <option value="">-- Tất cả ca --</option>
                  {shiftOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-100 pt-2.5">
              <p className="text-[11.5px] font-semibold text-slate-500">
                {chuKhoangNgay(listKhoang)}
              </p>
            </div>
          </div>

          {/* Bảng danh sách */}
          <div className={`${cardClass} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="w-12 px-3 py-2.5 text-center">STT</th>
                    <th className="w-24 px-3 py-2.5">Ngày</th>
                    <th className="w-28 px-3 py-2.5">Máy</th>
                    <th className="w-20 px-3 py-2.5">Ca</th>
                    <th className="px-3 py-2.5">Lệnh SX</th>
                    <th className="px-3 py-2.5">Nhân sự</th>
                    <th className="w-[300px] px-3 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSavedReports.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center font-semibold text-slate-400">
                        {listDangTai
                          ? 'Đang tải danh sách...'
                          : listLoi || `${chuKhoangNgay(listKhoang)} chưa có sổ trộn nào phù hợp.`}
                      </td>
                    </tr>
                  ) : (
                    filteredSavedReports.map((report, idx) => (
                      <tr key={report.id} className="border-b border-slate-50 hover:bg-slate-50/70 transition last:border-0">
                        <td className="px-3 py-2.5 text-center text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2.5 font-bold tabular-nums text-slate-800">{formatNgayVN(report.ngay)}</td>
                        <td className="px-3 py-2.5 font-semibold text-slate-800">{report.ten_may || report.ma_may}</td>
                        <td className="px-3 py-2.5">
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {report.ca}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11.5px] text-slate-700">
                          {report.lenh_sx.map(l => l.ma_lenh).join(', ') || '—'}
                        </td>
                        <td className="max-w-[220px] truncate px-3 py-2.5 text-slate-600" title={report.nhan_su}>
                          {report.nhan_su || '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <SoTronRowActions
                            onEdit={() => {
                              loadReportToForm(report);
                              setActiveTab('form');
                            }}
                            allowDelete={soTronAccess.canDelete}
                            onDelete={() => void handleDeleteSavedReport(report.id)}
                            onPrintGiaoCa={() => setPreviewPhieuGiaoCaReport(report)}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NHẬP / SỬA SỔ TRỘN */}
      {activeTab === 'form' && (
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-semibold tracking-tight text-slate-900">
                {editingId ? 'Chỉnh sửa sổ trộn' : 'Báo cáo theo ngày - máy - ca - lệnh sản xuất'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 flex items-center gap-1"
            >
              <ClipboardList className="w-3.5 h-3.5" /> Xem danh sách
            </button>
          </div>

          {/* 1. Header: ngày + máy + ca */}
          <section className={`${cardClass} space-y-3 p-4`}>
            <SectionHeader
              index="1"
              title="Ngày — Máy — Ca"
              desc="Chọn ngày + máy + 1 ca. Lệnh SX bên dưới lọc theo máy + ngày trong khoảng ngay_bat_dau → ngay_ket_thuc + ca. Khi lưu, chỉ tạo phiếu cho ca đã chọn ở đây (không tạo cho các ca khác trong lệnh)."
            />
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
              <div>
                <label className={labelClass}>Chi nhánh</label>
                <input value={CHI_NHANH_MAC_DINH} disabled className={`${inputClass} bg-slate-50 text-slate-500`} />
              </div>
              <div>
                <label className={labelClass}>Ngày</label>
                <SoTronDatePicker value={ngay} onChange={setNgay} />
              </div>
              <div>
                <label className={labelClass}>Máy</label>
                <SearchableSelect
                  value={machineRef}
                  onChange={setMachineRef}
                  options={scopedMachines as unknown[]}
                  placeholder="Chọn máy..."
                  inputClassName={inputClass}
                  getLabel={item => {
                    const m = item as MachineRow;
                    return m.code && m.name && m.code !== m.name ? `${m.code} · ${m.name}` : m.name || m.code;
                  }}
                  getValue={item => machineSelectValue(item as MachineRow)}
                  getSearchText={item => {
                    const m = item as MachineRow;
                    return `${m.code} ${m.name}`;
                  }}
                />
              </div>
              <div>
                <label className={labelClass}>Ca (chọn 1)</label>
                <SearchableSelect
                  value={selectedCa}
                  onChange={setSelectedCa}
                  options={caCreateOptions as unknown[]}
                  placeholder="Tất cả ca..."
                  inputClassName={inputClass}
                  getLabel={item => (item as { label: string }).label || (item as { value: string }).value}
                  getValue={item => (item as { value: string }).value}
                  getSearchText={item =>
                    `${(item as { value: string }).value} ${(item as { label: string }).label}`
                  }
                />
                {ngay && machineRef.trim() ? (
                  <p className="mt-1 text-[11px] font-semibold text-slate-500">
                    {shiftOptions.length > 0 && caCreateOptions.length === 0
                      ? 'Máy này ngày này đã tạo đủ các ca — chọn ngày/máy khác hoặc sửa phiếu cũ.'
                      : 'Chỉ hiện ca chưa tạo sổ trộn cho máy này ngày này.'}
                  </p>
                ) : null}
                {selectedCaAlreadyCreated ? (
                  <p className="mt-1 text-[11px] font-bold text-amber-700">
                    Ca {selectedCa.trim()} ngày {formatNgayVN(ngay) || ngay} của máy này đã có sổ trộn — lưu sẽ cập nhật phiếu cũ.
                  </p>
                ) : null}
              </div>
            </div>
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <label className={`${labelClass} !mb-0`}>
                  Nhân sự trong ca {isLoadingStaff ? '(đang fill...)' : '(tự động từ lịch phân công)'}
                </label>
                <a
                  href={`${pathFromTab('production-plan-history')}?tab=lich-lam-viec${ngay ? `&ngay=${encodeURIComponent(ngay)}` : ''}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Mở Kế hoạch sản xuất (tab Sắp xếp lịch làm việc) trong tab mới"
                  className="inline-flex items-center gap-0.5 text-[11px] font-bold text-brand-600 hover:text-brand-700 hover:underline"
                >
                  Sắp xếp lịch
                  <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => void handleSyncStaff()}
                  disabled={isLoadingStaff}
                  title="Đồng bộ lại nhân sự sau khi sắp xếp lịch mới xong"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${isLoadingStaff ? 'animate-spin' : ''}`} />
                  Đồng bộ
                </button>
              </div>
              {staffGroups.length > 0 ? (
                <div className="mb-1.5 space-y-1.5">
                  {staffGroups.map(group => (
                    <div key={group.key} className="flex flex-wrap items-center gap-1.5">
                      <span className="min-w-[140px] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        {group.label}
                      </span>
                      {group.staff.length > 0 ? (
                        group.staff.map((p, i) => (
                          <span
                            key={`${p.ma_nhan_su}-${i}`}
                            className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] font-bold text-slate-700"
                          >
                            {staffDisplayName(p)}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11.5px] font-semibold text-slate-400">Chưa phân công</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : phanCong.length > 0 ? (
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  {phanCong.map((p, i) => (
                    <span
                      key={`${p.ma_nhan_su}-${i}`}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] font-bold text-slate-700"
                    >
                      {staffDisplayName(p)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mb-1.5 text-[11.5px] text-slate-400">
                  {ngay && (machineRef || selectedLenh.length > 0)
                    ? 'Không tìm thấy lịch phân công — nhập tay bên dưới hoặc mở sắp xếp lịch.'
                    : 'Chọn ngày, máy, ca để tự động fill nhân sự.'}
                </p>
              )}
              <input
                value={nhanSuText}
                onChange={e => {
                  setNhanSuTouched(true);
                  setNhanSuText(e.target.value);
                }}
                placeholder="Nhân sự ca (có thể sửa tay)"
                className={inputClass}
              />
            </div>
            {existingForCombos.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800">
                <span>Ngày này đã có sổ trộn — bấm để mở:</span>
                {existingForCombos.map(({ combo, report }) => (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => loadReportToForm(report)}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-amber-700"
                  >
                    {formatMayCa(combo.machine, combo.ca)}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 2. Lệnh sản xuất */}
          <section className={`${cardClass} space-y-3 p-4`}>
            <SectionHeader
              index="2"
              title="Lệnh sản xuất"
              desc="Lọc theo máy + ngày trong khoảng ngay_bat_dau → ngay_ket_thuc + ca đã chọn. Bên trái chọn lệnh, bên phải chọn phiếu trộn định mức của những lệnh đó."
            />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <div className="min-w-0 space-y-2">
            <div>
              <label className={labelClass}>
                Lệnh SX (chọn nhiều) <span className="text-rose-500">*</span>
              </label>
              <SearchableMultiSelect<ProductionOrderRow>
                values={lenhDangChon}
                onChange={sel => {
                  // Giữ mã lệnh không còn trong danh sách (có nút bỏ riêng ở dưới).
                  doiLenh([...new Set([...unresolvedLenhCodes, ...sel.map(order => order.code)])]);
                }}
                options={ordersForPicks}
                placeholder={
                  ordersForPicks.length > 0
                    ? 'Gõ để tìm lệnh SX...'
                    : 'Chưa có lệnh SX phù hợp ngày chọn'
                }
                getValue={order => order.code}
                getLabel={lenhOrderLabel}
                getSearchText={lenhOptionSearchText}
                allowCustomValues={false}
                hideSelectedFromList
                keepOptionsOrder
                maxResults={200}
                inputClassName={inputClass}
              />
              {unresolvedLenhCodes.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                  {unresolvedLenhCodes.map(code => (
                    <span
                      key={code}
                      title="Không tìm thấy trong danh sách lệnh SX (có thể đã xóa/đổi mã)"
                      className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800"
                    >
                      <span className="truncate">{code}</span>
                      <button
                        type="button"
                        onClick={() => doiLenh(selectedLenh.filter(c => c !== code))}
                        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-amber-800 transition hover:bg-amber-100"
                        title="Bỏ mã này"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <span className="text-[11px] font-semibold text-amber-700">
                    Không tìm thấy trong danh sách lệnh — kiểm tra lại mã lệnh.
                  </span>
                </div>
              ) : null}
            </div>
            {ordersTotal === null ? (
              <p className="text-[12px] font-semibold text-rose-500">
                Không tải được danh sách lệnh SX — kiểm tra mạng hoặc tab Lệnh sản xuất.
              </p>
            ) : (
              <p className="text-[11.5px] font-semibold text-slate-500">
                Đã tải {ordersTotal} lệnh · {dateMatchedOrders.length} lệnh trong khoảng ngày
                {datelessOrders.length > 0 ? ` · ${datelessOrders.length} lệnh thiếu ngày` : ''}
                {(machineRef || selectedCa) ? ` · ${lenhTheoMayCa.length} lệnh sau lọc máy-ca` : ''}
                .
                {soLenhDaXong > 0 ? (
                  <>
                    {' '}{hienLenhDaXong ? 'Đang hiện cả' : 'Đã ẩn'} {soLenhDaXong} lệnh đã sản xuất xong.{' '}
                    <button
                      type="button"
                      onClick={() => setHienLenhDaXong(v => !v)}
                      className="font-bold text-brand-600 hover:underline"
                    >
                      {hienLenhDaXong ? 'Ẩn đi' : 'Hiện lại'}
                    </button>
                  </>
                ) : null}
              </p>
            )}
            </div>
            <div className="min-w-0 space-y-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className={labelClass}>
                    Phiếu trộn định mức (chọn nhiều){' '}
                    {lenhPhaiChonPhieu.length > 0 ? <span className="text-rose-500">*</span> : null}
                  </label>
                  {phieuOptions.some(item => !phieuChon.includes(item.key)) ? (
                    <button
                      type="button"
                      onClick={() => doiPhieu([...new Set([...phieuChon, ...phieuOptions.map(item => item.key)])])}
                      className="mb-1 text-[11.5px] font-bold text-brand-600 hover:underline"
                    >
                      Chọn tất cả ({phieuOptions.length})
                    </button>
                  ) : null}
                </div>
                <SearchableMultiSelect<PhieuOption>
                  values={phieuDaChon}
                  onChange={sel => doiPhieu(sel.map(item => item.key))}
                  options={phieuTrongO}
                  placeholder={
                    selectedLenh.length === 0
                      ? 'Chọn lệnh SX ở bên trái trước'
                      : phieuTrongO.length === 0 && (isLoadingCoi || (canDanhMucPhieu && !loiDanhMucPhieu))
                        ? 'Đang tải phiếu...'
                        : phieuTrongO.length > 0
                          ? 'Gõ để tìm phiếu...'
                          : 'Chưa có phiếu trộn định mức'
                  }
                  getValue={item => item.key}
                  getLabel={item => item.ten}
                  getSearchText={item => `${item.ten} ${item.lenh.join(' ')} ${item.sanPham.join(' ')}`}
                  allowCustomValues={false}
                  hideSelectedFromList
                  keepOptionsOrder
                  maxResults={200}
                  inputClassName={inputClass}
                />
              </div>
              {phieuTrongO.length > 0 ? (
                <p className="text-[11.5px] font-semibold text-slate-500">
                  {lenhThieuPhieu.length === 0
                    ? `Đã chọn ${phieuDaChon.length}/${phieuTrongO.length} phiếu.`
                    : `Đã chọn ${phieuDaChon.length} phiếu.`}
                </p>
              ) : null}
              {lenhThieuPhieu
                .filter(code => phieuCuaLenhThieu(code).length === 0)
                .map(code => {
                  const phieuCungMay = phieuTheoMay(code);
                  const tenMay = mayCuaLenh(code)?.name;
                  return (
                    <p key={code} className="text-[12.5px] font-semibold text-amber-700">
                      {code} chưa có phiếu trộn
                      {loiDanhMucPhieu && danhMucPhieu === null
                        ? '. Không tải được danh sách phiếu, chọn lại lệnh để thử lại.'
                        : danhMucPhieu === null
                          ? ', đang tải danh sách phiếu...'
                          : phieuCungMay.length === 0
                            ? `, ${tenMay || 'máy này'} cũng chưa có phiếu nào.`
                            : `: chọn thêm phiếu${tenMay ? ` của ${tenMay}` : ''} ở ô trên`}
                      {phieuCungMay.some(item => phieuChon.includes(item.key)) ? (
                        <>
                          {' hoặc '}
                          <button
                            type="button"
                            onClick={() => doiPhieu(phieuDaChon.map(item => item.key), [code])}
                            className="font-bold text-brand-600 hover:underline"
                          >
                            dùng phiếu đang chọn
                          </button>
                        </>
                      ) : null}
                    </p>
                  );
                })}
            </div>
            </div>
            {isLoadingCoi && (
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Đang lấy phiếu trộn mẫu...
              </p>
            )}
            {(coiMau.length > 0 || uncoveredLenh.length > 0) && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-[12px] font-bold uppercase tracking-wider text-slate-500">
                    Cối trộn mẫu của các lệnh
                    {coiMauGroups.length > 0 ? ` (${coiMauGroups.length} sản phẩm)` : ''}
                  </h4>
                  {coiMauGroups.length > 1 ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCoiMauOpenKeys(new Set(coiMauGroups.map(g => g.key)))}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Mở tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoiMauOpenKeys(new Set())}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Thu gọn
                      </button>
                    </div>
                  ) : null}
                </div>
                <div className="space-y-2">
                {coiMauGroups.map(group => {
                  const open = coiMauOpenKeys.has(group.key);
                  return (
                    <div key={group.key} className="overflow-hidden rounded-lg border border-slate-200">
                      <button
                        type="button"
                        onClick={e => {
                          toggleCoiMauKey(group.key);
                          if (!open) {
                            const el = (e.currentTarget as HTMLElement).closest('div.rounded-lg');
                            window.setTimeout(
                              () => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
                              60
                            );
                          }
                        }}
                        title={open ? 'Thu gọn cối mẫu này' : 'Mở xem cối mẫu này'}
                        className="flex w-full items-center justify-between gap-2 bg-slate-50 px-3 py-1.5 text-left text-[14px] font-bold text-slate-800 hover:bg-slate-100"
                      >
                        <span className="min-w-0 truncate">
                          {group.ten_sp || group.ma_sp || 'Sản phẩm'}
                          {group.ratioLabel ? ` · ${group.ratioLabel}` : ''}
                        </span>
                        <span className="shrink-0 text-[11px] font-bold text-slate-500">{open ? '▾ Thu gọn' : '▸ Mở'}</span>
                      </button>
                      {open ? (
                      <div>
                      {group.blocks.map((block, bi) => (
                        <div key={`${group.key}-${bi}`} className="overflow-x-auto border-t border-slate-100">
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 px-3 pt-1.5 text-[13px] font-semibold text-slate-500">
                            {block.ma_lenh_sx ? <span>Lệnh SX: {block.ma_lenh_sx}</span> : null}
                            {str(block.ten_phieu).match(/tỷ lệ\s+\d+/iu)?.[0] ? (
                              <span>{str(block.ten_phieu).match(/tỷ lệ\s+\d+/iu)?.[0]}</span>
                            ) : null}
                            {block.tong_trong_luong ? (
                              <span>Tổng trọng lượng sản phẩm: <span className="tabular-nums text-slate-700">{formatTongTrongLuongSp(block.tong_trong_luong)} kg</span></span>
                            ) : null}
                            {block.dinh_luong_coi ? (
                              <span>Định lượng cối: <span className="tabular-nums text-slate-700">{formatKg3(parseNum(block.dinh_luong_coi))} kg</span></span>
                            ) : null}
                          </div>
                          <table className="w-full min-w-[480px] text-left text-[12px]">
                            <thead>
                              <tr className="border-y border-slate-100 text-[10.5px] uppercase tracking-wider text-slate-400">
                                <th className="px-3 py-1.5">Tên sản xuất</th>
                                <th className="px-3 py-1.5">ĐVT</th>
                                <th className="px-3 py-1.5 text-right">Giá trị</th>
                              </tr>
                            </thead>
                            <tbody>
                              {block.nvl.length === 0 ? (
                                <tr>
                                  <td colSpan={3} className="px-3 py-4 text-center text-[13px] font-semibold text-slate-400">
                                    Không có NVL chính.
                                  </td>
                                </tr>
                              ) : (
                                block.nvl.map((line, li) => (
                                  <tr key={li} className="border-b border-slate-50 last:border-0">
                                    <td className="px-3 py-1.5">
                                      <div>{line.ten_nvl_sx || '—'}</div>
                                    </td>
                                    <td className="px-3 py-1.5">{line.dvt}</td>
                                    <td className="px-3 py-1.5 text-right tabular-nums">{line.gia_tri ? formatKg3(parseNum(line.gia_tri)) : ''}</td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      ))}
                      </div>
                      ) : null}
                    </div>
                  );
                })}
                </div>
                {(isLoadingCoi ? [] : uncoveredLenh).map(code => (
                  <p key={code} className="text-[13px] font-semibold text-amber-700">
                    {code}: chưa chọn phiếu trộn định mức.
                  </p>
                ))}
              </div>
            )}
          </section>

          {/* Chưa chọn lệnh SX — chỉ hiện gợi ý, ẩn toàn bộ phần nhập liệu */}
          {selectedLenh.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-[13px] font-semibold text-slate-400">
              Chọn ít nhất 1 lệnh SX ở mục 2 để nhập dữ liệu sổ trộn.
            </div>
          )}
          {/* Giao diện cũ (không dùng — giữ lại để tham khảo) */}
          {false && (<>
          {/* 3.1 Bảng NVL thực tế */}
          <section className={`${cardClass} space-y-3 p-4`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <SectionHeader
                index="3.1"
                title="NVL trộn thực tế"
                desc="Fill toàn bộ NVL của các lệnh đã chọn (mã + tên + tên SX theo kho NVL). Trùng NVL được gộp theo id kho thành 1 dòng và cộng dồn vào tổng sử dụng."
              />
              <span className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => resizeLan(numLan - 1)}
                  disabled={numLan <= 1}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  title="Bớt 1 lần trộn"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-[52px] text-center text-[12px] font-bold tabular-nums">{numLan} lần</span>
                <button
                  type="button"
                  onClick={() => resizeLan(numLan + 1)}
                  disabled={numLan >= SO_LAN_TRON_TOI_DA}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  title="Thêm 1 lần trộn"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="px-2 py-2">Nguyên liệu</th>
                    <th className="px-2 py-2">Lệnh SX</th>
                    <th className="w-[70px] px-2 py-2">ĐVT</th>
                    {Array.from({ length: numLan }, (_, i) => (
                      <th key={i} className="w-[72px] px-1 py-2 text-center">L{i + 1}</th>
                    ))}
                    <th className="w-[84px] px-2 py-2 text-right">Tổng</th>
                    <th className="w-[36px] px-1 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {nvlRows.length === 0 && (
                    <tr>
                      <td colSpan={numLan + 5} className="px-3 py-5 text-center font-semibold text-slate-400">
                        Chọn lệnh SX để tự fill NVL theo phiếu trộn.
                      </td>
                    </tr>
                  )}
                  {nvlRows.map((row, ri) => (
                    <tr key={row.key} className="border-b border-slate-100 last:border-0">
                      <td className="px-2 py-1.5">
                        <div className="text-[12.5px] font-bold text-slate-800">{row.ten_nvl_sx || '—'}</div>
                      </td>
                      <td className="max-w-[140px] px-2 py-1.5 text-[11.5px] font-semibold text-slate-600">
                        {row.nguon.length > 0 ? row.nguon.join(', ') : '—'}
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.dvt}
                          onChange={e =>
                            setNvlRows(rows => rows.map((r, i) => (i === ri ? { ...r, dvt: e.target.value } : r)))
                          }
                          className={inputClass}
                        />
                      </td>
                      {row.lan.map((cell, li) => (
                        <td key={li} className="px-1 py-1.5">
                          <input
                            inputMode="decimal"
                            value={cell}
                            onChange={e =>
                              setNvlRows(rows =>
                                rows.map((r, i) =>
                                  i === ri ? { ...r, lan: r.lan.map((c, j) => (j === li ? e.target.value : c)) } : r
                                )
                              )
                            }
                            className={numInputClass}
                          />
                        </td>
                      ))}
                      <td className="px-2 py-1.5 text-right text-[13px] font-bold tabular-nums">
                        {formatQty(round2(row.lan.reduce((sum, v) => sum + parseNum(v), 0)))}
                      </td>
                      <td className="px-1 py-1.5">
                        <button
                          type="button"
                          onClick={() => setNvlRows(rows => rows.filter((_, i) => i !== ri))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-[220px] flex-1">
                <SearchableMultiSelect<MaterialRow>
                  values={[]}
                  onChange={sel => addExtraNvls(sel)}
                  options={mainMaterials}
                  placeholder="Thêm NVL chính: tìm nhiều từ khóa cách nhau bằng dấu ,"
                  getValue={m => m.id || m.code}
                  getLabel={materialOptionLabel}
                  getSearchText={materialOptionSearch}
                  commaSeparatedSearch
                  allowCustomValues={false}
                  hideSelectedFromList
                  keepOptionsOrder
                  maxResults={100}
                  inputClassName={inputClass}
                />
              </div>
              <span className="text-[12.5px] font-bold text-slate-700">
                Tổng sử dụng: <span className="tabular-nums text-brand-600">{formatQty(tongSuDungChung)} kg</span>
                <span className="ml-2">
                  Tổng Nhập Trong Ngày: <span className="tabular-nums text-indigo-600">{formatQty(tongNhapTrongNgay)} kg</span>
                </span>
              </span>
            </div>
          </section>

          {/* 3.2 Bảng sản phẩm */}
          <section className={`${cardClass} space-y-3 p-4`}>
            <SectionHeader
              index="3.2"
              title="Sản phẩm"
              desc="Nhập các sản phẩm trong lệnh và số lượng. Cột lệnh SX cho biết SP thuộc lệnh nào."
            />
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[1020px] text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="w-[130px] px-2 py-2">Lệnh SX</th>
                    <th className="px-2 py-2">Tên hàng hóa</th>
                    <th className="w-[80px] px-2 py-2">Số lượng</th>
                    <th className="w-[90px] px-2 py-2">Định mức</th>
                    <th className="w-[90px] px-2 py-2">Trọng lượng</th>
                    <th className="w-[80px] px-2 py-2" title="KG / 1 sản phẩm — tự fill từ lệnh SX, sửa tay được">KG/1 SP</th>
                    <th className="w-[80px] px-2 py-2" title="M2 / 1 sản phẩm — tự fill từ lệnh SX, sửa tay được">M2/1 SP</th>
                    <th className="w-[80px] px-2 py-2" title="M dài / 1 sản phẩm — tự fill từ lệnh SX, sửa tay được">M dài/1 SP</th>
                    <th className="w-[110px] px-2 py-2">Ghi chú</th>
                    <th className="w-[36px] px-1 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {spRows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-3 py-5 text-center font-semibold text-slate-400">
                        Chưa có sản phẩm — bấm “Thêm sản phẩm”.
                      </td>
                    </tr>
                  )}
                  {spRows.map((row, ri) => (
                    <tr key={row.key} className="border-b border-slate-100 align-top last:border-0">
                      <td className="px-2 py-1.5">
                        <select
                          value={row.ma_lenh_sx}
                          onChange={e =>
                            setSpRows(rows => rows.map((r, i) => (i === ri ? { ...r, ma_lenh_sx: e.target.value } : r)))
                          }
                          className={inputClass}
                        >
                          <option value="">—</option>
                          {selectedLenh.map(code => (
                            <option key={code} value={code}>
                              {code}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        {renderSpPicker(row, false, inputClass)}
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.so_luong}
                          onChange={e =>
                            setSpRows(rows =>
                              rows.map((r, i) => (i === ri ? withAutoTrongLuong(r, e.target.value) : r))
                            )
                          }
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.dinh_muc}
                          onChange={e =>
                            setSpRows(rows => rows.map((r, i) => (i === ri ? { ...r, dinh_muc: e.target.value } : r)))
                          }
                          className={inputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.trong_luong}
                          onChange={e =>
                            setSpRows(rows => rows.map((r, i) => (i === ri ? { ...r, trong_luong: e.target.value } : r)))
                          }
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.kg_1_sp}
                          title={row.nguon_quy_doi === 'tay' ? 'Sửa tay' : 'Từ lệnh SX'}
                          onChange={e =>
                            setSpRows(rows =>
                              rows.map((r, i) => (i === ri ? updateSpMetric(r, 'kg_1_sp', e.target.value) : r))
                            )
                          }
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.m2_1_sp}
                          title={row.nguon_quy_doi === 'tay' ? 'Sửa tay' : 'Từ lệnh SX'}
                          onChange={e =>
                            setSpRows(rows =>
                              rows.map((r, i) => (i === ri ? updateSpMetric(r, 'm2_1_sp', e.target.value) : r))
                            )
                          }
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.m_dai_1_sp}
                          title={row.nguon_quy_doi === 'tay' ? 'Sửa tay' : 'Từ lệnh SX'}
                          onChange={e =>
                            setSpRows(rows =>
                              rows.map((r, i) => (i === ri ? updateSpMetric(r, 'm_dai_1_sp', e.target.value) : r))
                            )
                          }
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.ghi_chu}
                          onChange={e =>
                            setSpRows(rows => rows.map((r, i) => (i === ri ? { ...r, ghi_chu: e.target.value } : r)))
                          }
                          className={inputClass}
                        />
                      </td>
                      <td className="px-1 py-1.5">
                        <button
                          type="button"
                          onClick={() => setSpRows(rows => rows.filter((_, i) => i !== ri))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() =>
                setSpRows(rows => [
                  ...rows,
                  {
                    key: uid(),
                    ma_lenh_sx: selectedLenh[0] || '',
                    san_pham_id: '',
                    ma_sp: '',
                    ten_sp: '',
                    mang: '',
                    so_luong: '',
                    dinh_muc: '',
                    trong_luong: '',
                    kg_1_sp: '',
                    m2_1_sp: '',
                    m_dai_1_sp: '',
                    nguon_quy_doi: '',
                    ghi_chu: ''
                  }
                ])
              }
              className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Thêm sản phẩm
            </button>
          </section>

          {/* 3.3 Hàng lỗi hỏng */}
          <section className={`${cardClass} space-y-3 p-4`}>
            <SectionHeader index="3.3" title="Hàng lỗi hỏng" desc="Tên lỗi và số lượng (kg)." />
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[420px] text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="px-2 py-2">Tên lỗi</th>
                    <th className="w-[140px] px-2 py-2">Số lượng (kg)</th>
                    <th className="w-[36px] px-1 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {loiRows.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-3 py-5 text-center font-semibold text-slate-400">
                        Không có hàng lỗi — bấm “Thêm lỗi” nếu phát sinh.
                      </td>
                    </tr>
                  )}
                  {loiRows.map((row, ri) => (
                    <tr key={row.key} className="border-b border-slate-100 last:border-0">
                      <td className="px-2 py-1.5">
                        <input
                          value={row.ten_loi}
                          onChange={e =>
                            setLoiRows(rows => rows.map((r, i) => (i === ri ? { ...r, ten_loi: e.target.value } : r)))
                          }
                          placeholder="VD: PDK, P-02(D)..."
                          className={inputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          inputMode="decimal"
                          value={row.so_luong}
                          onChange={e =>
                            setLoiRows(rows => rows.map((r, i) => (i === ri ? { ...r, so_luong: e.target.value } : r)))
                          }
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-1 py-1.5">
                        <button
                          type="button"
                          onClick={() => setLoiRows(rows => rows.filter((_, i) => i !== ri))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => setLoiRows(rows => [...rows, { key: uid(), ten_loi: '', so_luong: '' }])}
              className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Thêm lỗi
            </button>
          </section>

          {/* 3.4 Bàn giao ca sau — Nhập Ca Trước = tồn cuối ca trước logic */}
          <section className={`${cardClass} space-y-3 p-4`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <SectionHeader
                index="3.4"
                title="Nhựa bàn giao ca sau"
                desc="Loại nhựa tự fill theo phiếu trộn. Nhập Trong Ngày = tự lấy từ phiếu xuất kho NVL theo ngày-máy-ca. Nhập Ca Trước = tồn cuối ca trước logic theo vòng lặp Loại ca (Ca8H: HC1→HC2→HC3, Ca12H: 12C1→12C2 — xem /cai-dat, ca đêm tính theo ngày bắt đầu), thiếu phiếu thì lùi tiếp về quá khứ. Tồn cuối = Nhập Trong Ngày + Nhập Ca Trước − tổng sử dụng."
              />
              {!hasPrevTon && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600">
                  Chưa có bàn giao ca trước
                </div>
              )}
              <button
                type="button"
                onClick={applyPrevTon}
                disabled={prevTonMap.size === 0 && nhapTrongNgayMap.size === 0}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Đồng bộ xuất kho & tồn ca trước
              </button>
            </div>
            {/* Xac dinh ca truoc / ca sau logic (lay tu /cai-dat) + nguon ton dang dung */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] font-semibold leading-5 text-slate-600">
              {currentCaForChain ? (
                inChainForDisplay ? (
                  <>
                    <span>
                      Ca trước logic:{' '}
                      <span className="font-bold text-slate-800">
                        {prevSlotLogic ? `${prevSlotLogic.shift} · ${formatNgayVN(prevSlotLogic.ngay) || prevSlotLogic.ngay}` : '—'}
                      </span>
                      {' '}· Ca sau logic:{' '}
                      <span className="font-bold text-slate-800">
                        {nextSlotLogic ? `${nextSlotLogic.shift} · ${formatNgayVN(nextSlotLogic.ngay) || nextSlotLogic.ngay}` : '—'}
                      </span>
                      <span className="text-slate-400"> (chuỗi {inChainForDisplay.meta.group}: {inChainForDisplay.list.map(m => m.value).join(' → ')} ↺)</span>
                    </span>
                    <br />
                    <span title={prevSourceText}>
                      {prevSource
                        ? `Tồn cuối ca ${prevSource.ca} ngày ${formatNgayVN(prevSource.ngay) || prevSource.ngay} = Nhập Ca Trước ca hiện tại.`
                        : `Ô ca trước logic${prevSlotLogic ? ` (${prevSlotLogic.shift} · ${formatNgayVN(prevSlotLogic.ngay) || prevSlotLogic.ngay})` : ''} chưa có phiếu — Nhập Ca Trước đang trống.`}
                      {' '}Tồn cuối ca này sẽ là Nhập Ca Trước của ca sau{nextSlotLogic ? ` (${nextSlotLogic.shift} · ${formatNgayVN(nextSlotLogic.ngay) || nextSlotLogic.ngay})` : ''}.
                    </span>
                  </>
                ) : (
                  <span title={prevSourceText}>
                    Ca {currentCaForChain} chưa xếp Loại ca / thứ tự ở /cai-dat nên dùng phiếu gần nhất cùng máy làm ca trước
                    {prevSource ? `: đang lấy tồn cuối ca ${prevSource.ca} ngày ${formatNgayVN(prevSource.ngay) || prevSource.ngay} = Nhập Ca Trước.` : ': chưa có phiếu phù hợp.'}
                  </span>
                )
              ) : (
                <span>Chọn ca ở mục 1 để xác định ca trước / ca sau logic.</span>
              )}
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[680px] text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="px-2 py-2">Loại nhựa</th>
                    <th className="w-[110px] px-2 py-2">Nhập Trong Ngày</th>
                    <th className="w-[130px] px-2 py-2">
                      Tồn đầu ca
                    </th>
                    <th className="w-[100px] px-2 py-2 text-right">Tổng sử dụng</th>
                    <th className="w-[110px] px-2 py-2 text-right">Tồn cuối ca</th>
                  </tr>
                </thead>
                <tbody>
                  {banGiaoRows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-5 text-center font-semibold text-slate-400">
                        Chọn lệnh SX để tự fill loại nhựa.
                      </td>
                    </tr>
                  )}
                  {banGiaoRows.map((row, ri) => {
                    const suDung = nvlUsageOf(row.material_id, row.ma_nvl);
                    const tonCuoi = round1(parseNum(row.lay_trong_kho) + parseNum(row.ton_dau_ca) - suDung);
                    return (
                      <tr key={row.key} className="border-b border-slate-100 last:border-0">
                        <td className="px-2 py-1.5">
                          <div className="text-[12.5px] font-bold text-slate-800">{row.ten_nvl_sx || '—'}</div>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            inputMode="decimal"
                            value={row.lay_trong_kho}
                            onChange={e =>
                              setBanGiaoRows(rows =>
                                rows.map((r, i) =>
                                  i === ri ? { ...r, lay_trong_kho: e.target.value, lay_kho_tu_dong: false } : r
                                )
                              )
                            }
                            className={numInputClass}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            inputMode="decimal"
                            value={row.ton_dau_ca}
                            onChange={e =>
                              setBanGiaoRows(rows =>
                                rows.map((r, i) =>
                                  i === ri ? { ...r, ton_dau_ca: e.target.value, ton_dau_tu_dong: false } : r
                                )
                              )
                            }
                            className={numInputClass}
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-600">
                          {formatQty(suDung)}
                        </td>
                        <td className="px-2 py-1.5 text-right text-[13px] font-bold tabular-nums text-brand-700">
                          {formatTonCuoi(tonCuoi)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          </>)}
          {/* 3. Tờ phiếu nhập liệu kiểu sổ giấy (hiện sau khi chọn lệnh SX — giống mẫu hình) */}
          {selectedLenh.length > 0 && (
            <section className="overflow-x-auto rounded-xl border-2 border-slate-800 bg-white shadow-card">
              <div className="min-w-0">
                {/* Đầu phiếu: Ngày + Nhân sự chạy máy */}
                <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 border-b-2 border-slate-800 px-3 py-2 text-[13px] font-semibold text-slate-900">
                  <span>
                    Ngày{' '}
                    <span className="inline-block min-w-[28px] border-b border-dotted border-slate-400 px-1 text-center font-bold tabular-nums">
                      {ngay.slice(8, 10) || '...'}
                    </span>{' '}
                    Tháng{' '}
                    <span className="inline-block min-w-[28px] border-b border-dotted border-slate-400 px-1 text-center font-bold tabular-nums">
                      {ngay.slice(5, 7) || '...'}
                    </span>{' '}
                    Năm{' '}
                    <span className="inline-block min-w-[48px] border-b border-dotted border-slate-400 px-1 text-center font-bold tabular-nums">
                      {ngay.slice(0, 4) || '...'}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 text-right">
                    Nhân sự chạy máy:{' '}
                    <span className="font-bold text-slate-900">{nhanSuText.trim() || '...'}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 px-3 py-1.5 text-[11.5px] font-semibold text-slate-600">
                  <span className="min-w-0">
                    Máy-Ca sẽ lưu: <span className="font-bold text-slate-800" title={selectedCa.trim() ? `Chỉ tạo phiếu cho ca ${selectedCa.trim()} (Lọc theo ca ở mục 1)` : 'Chưa lọc ca — sẽ tạo cho tất cả combo máy-ca của lệnh'}>{saveCombos.map(c => formatMayCa(c.machine, c.ca)).join(' · ') || '...'}</span>
                    {' '}· Lệnh: <span className="font-bold text-slate-800">{selectedLenh.join(', ')}</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5" data-so-tron-scope="vat-tu" inert={!soTronAccess.canVatTu}>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Tồn cuối ca</span>
                    <div className="w-[148px]">
                      <SoTronDatePicker
                        value={prevDatePick}
                        onChange={v => {
                          setPrevPickTouched(true);
                          setPrevDatePick(v);
                          setPrevSyncNote('');
                        }}
                        placeholder="Chọn ngày"
                      />
                    </div>
                    <select
                      value={prevCaPick}
                      onChange={e => {
                        setPrevPickTouched(true);
                        setPrevCaPick(e.target.value);
                        setPrevSyncNote('');
                      }}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-[12.5px] font-bold text-slate-800 outline-none focus:border-brand-400"
                      aria-label="Chọn ca để lấy tồn cuối ca"
                    >
                      <option value="">Chọn ca</option>
                      {shiftOptions.map(opt => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleSyncPrevTon()}
                      disabled={isSyncingPrev || !prevDatePick || !prevCaPick}
                      title="Đồng bộ tồn cuối đúng ô ngày/ca đã chọn (máy ở mục 1) vào Tồn đầu ca"
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-[12px] font-bold text-white transition hover:bg-slate-800 disabled:opacity-40"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isSyncingPrev ? 'animate-spin' : ''}`} />
                      Đồng bộ
                    </button>
                  </div>
                </div>
                {prevSyncNote ? (
                  <p className="border-b border-slate-200 bg-slate-50 px-3 py-1 text-[11.5px] font-semibold text-slate-700">
                    {prevSyncNote}
                  </p>
                ) : null}
                {currentCaForChain ? (
                  <p className="border-b border-slate-200 bg-white px-3 py-1 text-[11.5px] font-semibold text-slate-500">
                    Ca trước logic:{' '}
                    <b className="text-slate-800">
                      {prevSlotLogic ? `${prevSlotLogic.shift} · ${formatNgayVN(prevSlotLogic.ngay) || prevSlotLogic.ngay}` : '—'}
                    </b>
                    {' '}· Ca sau logic:{' '}
                    <b className="text-slate-800">
                      {nextSlotLogic ? `${nextSlotLogic.shift} · ${formatNgayVN(nextSlotLogic.ngay) || nextSlotLogic.ngay}` : '—'}
                    </b>
                    {' '}·{' '}
                    <a
                      href={pathFromTab('settings')}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-brand-600 hover:underline"
                      title="Xem/sửa thứ tự + ca trước/sau ở màn hình Cài đặt"
                    >
                      Xem ca trước/sau ở Cài đặt
                    </a>
                  </p>
                ) : null}
                <div role="tablist" aria-label="Các phần của sổ trộn" className="flex overflow-x-auto border-b-2 border-slate-800 bg-slate-100">
                  {tabHienThi.map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={tabDangMo === tab.key}
                      onClick={() => setTabSoTron(tab.key)}
                      className={`shrink-0 whitespace-nowrap border-r border-slate-300 px-4 py-2.5 text-[13px] font-bold transition sm:flex-1 ${
                        tabDangMo === tab.key ? 'bg-yellow-200 text-black' : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div role="tabpanel" className={tabDangMo === 'ty-le' ? '' : 'hidden'}>
                {(() => {
                  const lines = coiMauGroups.map(group => {
                    const total = group.blocks.reduce((sum, block) => sum + parseNum(block.tong_trong_luong), 0);
                    const note = Array.from(
                      new Set(group.blocks.map(b => str(b.ghi_chu)).filter(Boolean))
                    ).join(' · ');
                    return {
                      key: group.key,
                      name: `${group.ten_sp || group.ma_sp || 'Sản phẩm'}${group.ratioLabel ? ` · ${group.ratioLabel}` : ''}`,
                      total: formatTongTrongLuongSp(String(total)) || '0.00',
                      note
                    };
                  });
                  if (lines.length === 0) return null;
                  return (
                    <div className="overflow-x-auto px-2 pt-3">
                      <table className="w-full min-w-[560px] border-collapse">
                        <thead>
                          <tr>
                            <th className={`${paperTh} text-left`}>Tỷ lệ trộn</th>
                            <th className={`${paperTh} w-[210px]`}>Tổng trọng lượng SP (kg)</th>
                            <th className={`${paperTh} text-left`}>Ghi chú</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lines.map(line => (
                            <tr key={line.key} className="bg-yellow-200 text-black">
                              <td className="border border-slate-700 px-2 py-1 text-[15px] font-bold leading-snug">{line.name}</td>
                              <td className="border border-slate-700 px-2 py-1 text-right text-[16px] font-bold tabular-nums">{line.total}</td>
                              <td className="border border-slate-700 px-2 py-1 text-[13px] font-semibold italic leading-snug">{line.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
                {!isTruongCaView ? (
                <>
                <div className="overflow-x-auto border-b border-slate-300 bg-slate-50 px-3 py-2" data-so-tron-scope="vat-tu" inert={!soTronAccess.canVatTu}>
                  <table className="w-[912px] table-fixed border-collapse bg-white text-center">
                    <thead>
                      <tr>
                        <th className={`${paperTh} w-[56px]`}>Lần</th>
                        <th className={`${paperTh} w-[300px] text-left`}>Sản phẩm</th>
                        <th className={`${paperTh} w-[80px]`}>Tẩy lồng</th>
                        <th className={`${paperTh} w-[110px]`}>Cối mẫu (kg)</th>
                        <th className={`${paperTh} w-[100px]`}>Số lần trộn</th>
                        <th className={`${paperTh} w-[90px]`}>Bội số</th>
                        <th className={`${paperTh} w-[120px]`}>Cối thực tế (kg)</th>
                        <th className={`${paperTh} w-[56px]`}><span className="sr-only">Thao tác</span></th>
                      </tr>
                    </thead>
                    <tbody>
                    {coiRowLans.map((rowLan, rowPos) => {
                      const field = fieldOf(rowLan);
                      const tayLong = Boolean(field.item.tay_long);
                      const group = coiMauGroups.find(item => item.key === field.key);
                      const dinhMau = coiMauCuaNhom(group?.blocks);
                      const soLan = group ? soLanTronTuCacCoi(group.blocks) : 0;
                      return (
                        <tr key={`${rowLan}-${rowPos}`} data-coi-lan={rowLan} className={tayLong ? 'bg-yellow-200' : ''}>
                          <td className="border border-slate-700 px-1 py-1 text-[14px] font-bold text-black">L{rowLan + 1}</td>
                          <td className="border border-slate-700 px-1 py-1">
                            {/* Ô chọn gốc không xuống dòng được: chữ hiện ở lớp dưới, ô chọn trong suốt phủ lên trên. */}
                            <div className="relative flex min-h-[40px] items-center gap-1 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-left focus-within:border-brand-400 focus-within:ring-1 focus-within:ring-brand-400">
                              <span className="min-w-0 flex-1 break-words text-[13px] font-bold leading-[1.3] text-slate-800">
                                {group
                                  ? `${group.ten_sp || group.ma_sp || 'Sản phẩm'}${group.ratioLabel ? ` · ${group.ratioLabel}` : ''}`
                                  : field.item.ten_sp || field.item.ma_sp || 'Chọn sản phẩm'}
                              </span>
                              <ChevronDown className="h-4 w-4 shrink-0 text-slate-600" />
                      <select
                        aria-label={`Sản phẩm L${rowLan + 1}`}
                        value={field.key}
                        onChange={e => {
                          const key = e.target.value;
                          const group = coiMauGroups.find(item => item.key === key);
                          const current = lanCoi[rowLan] || emptyLanCoi();
                          const soLan = group ? soLanTronTuCacCoi(group.blocks) : 0;
                          if (tayLong) {
                            saveLanDraft(rowLan, {
                              ...current,
                              ma_sp: group?.ma_sp || '',
                              ten_sp: group?.ten_sp || group?.ma_sp || '',
                              ty_le: group?.ratioLabel || ''
                            });
                            setLanIndex(rowLan);
                            return;
                          }
                          const next: LanCoiItem = group
                              ? {
                                  ma_sp: group.ma_sp,
                                  ten_sp: group.ten_sp || group.ma_sp,
                                  ty_le: group.ratioLabel,
                                  trong_luong_coi:
                                    parseNum(current.boi_so) > 0 && coiMauCuaNhom(group.blocks) > 0
                                      ? String(round3(coiMauCuaNhom(group.blocks) * parseNum(current.boi_so)))
                                      : current.trong_luong_coi,
                                  so_lan_tron: soLan > 0 ? String(soLan) : '',
                                  boi_so: current.boi_so || '',
                                  xa_coi: current.xa_coi || ''
                                }
                              : { ...emptyLanCoi(), trong_luong_coi: current.trong_luong_coi };
                          // Chưa nhập cối thì giữ nguyên kg NVL đã gõ tay.
                          if (group && next.trong_luong_coi.trim()) {
                            dienNvlLan(rowLan, next, nhomCuaLan(current) || (current.ma_sp || current.ten_sp ? 'mat-phieu' : undefined));
                            return;
                          }
                          huyCoiCho(rowLan);
                          saveLanDraft(rowLan, next);
                          setLanIndex(rowLan);
                        }}
                        title={field.item.ten_sp || field.item.ma_sp || 'Chọn sản phẩm'}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      >
                        <option value="">Chọn sản phẩm</option>
                        {coiMauGroups.map(group => (
                          <option key={group.key} value={group.key}>
                            {group.ten_sp || group.ma_sp || 'Sản phẩm'}
                            {group.ratioLabel ? ` · ${group.ratioLabel}` : ''}
                          </option>
                        ))}
                      </select>
                            </div>
                            {field.key && !group && !isLoadingCoi ? (
                              <p className="mt-0.5 text-left text-[11.5px] font-semibold leading-tight text-rose-700">
                                Không có trong phiếu trộn đang chọn. Hãy chọn lại.
                              </p>
                            ) : null}
                          </td>
                          <td className="border border-slate-700 px-1 py-1">
                      <input
                        type="checkbox"
                        aria-label={`Tẩy lồng L${rowLan + 1}`}
                        title="Tick nếu lần này là tẩy lồng"
                        checked={tayLong}
                        onChange={e => datTayLong(rowLan, e.target.checked)}
                        className="h-4 w-4 accent-amber-500"
                      />
                          </td>
                          <td className="border border-slate-700 px-1 py-1 text-[15px] font-bold tabular-nums text-black">
                            {tayLong || !group ? '' : dinhMau > 0 ? formatKg3(dinhMau) : '—'}
                          </td>
                          <td className="border border-slate-700 px-1 py-1 text-[15px] font-bold tabular-nums text-black">
                            {tayLong || !group ? '' : soLan > 0 ? soLan : '—'}
                          </td>
                          <td className="border border-slate-700 px-1 py-1">
                            {tayLong ? null : (
                      <input
                        aria-label={`Bội số L${rowLan + 1}`}
                        inputMode="decimal"
                        value={field.item.boi_so || ''}
                        onChange={e => nhapBoiSo(rowLan, e.target.value)}
                        placeholder="×"
                        title="Bội số × Trọng lượng cối trộn mẫu = Cối thực tế, NVL tự điền"
                        className="h-8 w-full rounded-md border border-amber-400 bg-amber-50 px-1.5 text-center text-[14px] font-bold tabular-nums text-slate-900 outline-none focus:border-amber-500"
                      />
                            )}
                          </td>
                          <td className="border border-slate-700 px-1 py-1">
                            {tayLong ? null : (
                      <input
                        aria-label={`Cối thực tế L${rowLan + 1}`}
                        inputMode="decimal"
                        value={field.item.trong_luong_coi}
                        onChange={e => nhapCoiThucTe(rowLan, e.target.value)}
                        onBlur={() => dienCoiCho(rowLan)}
                        placeholder="kg"
                        title="Trọng lượng cối trộn thực tế. Nhập ở đây thì bỏ bội số, NVL tự điền theo kg"
                        className="h-8 w-full rounded-md border border-rose-400 bg-rose-50 px-1.5 text-center text-[14px] font-bold tabular-nums text-slate-900 outline-none focus:border-rose-500"
                      />
                            )}
                          </td>
                          <td className="border border-slate-700 px-1 py-1">
                            <div className="flex items-center justify-center gap-1.5">
                            <RowActionsMenu label={`Thao tác L${rowLan + 1}`}>
                              <button
                                type="button"
                                disabled={!field.key && !tayLong}
                                onClick={() => xemLan(rowLan, String(field.key || ''))}
                                className="disabled:opacity-40"
                              >
                                Xem
                              </button>
                              {!tayLong || (rowPos === coiRowLans.length - 1 && coiRowLans.every(lan => lanCoi[lan]?.tay_long)) ? (
                                <button type="button" onClick={addCoiRow}>
                                  Thêm
                                </button>
                              ) : null}
                              {rowPos > 0 ? (
                                <button type="button" onClick={() => removeCoiRow(rowPos)} className="text-rose-700">
                                  Bỏ
                                </button>
                              ) : null}
                            </RowActionsMenu>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    </tbody>
                  </table>
                </div>
                {lanCoiNote ? (
                  <p className="border-b border-amber-200 bg-amber-50 px-3 py-1 text-[12px] font-semibold text-amber-800">
                    {lanCoiNote}
                  </p>
                ) : null}
                {coiRowLans.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-300 bg-slate-50 px-3 py-1.5">
                    {coiRowLans.map(lan => {
                      const total = round2(nvlRows.reduce((s, r) => s + parseNum(r.lan[lan] || ''), 0));
                      return (
                        <span key={lan} className="text-[16px] font-bold tabular-nums text-slate-900">
                          Tổng NVL L{lan + 1}: {formatQty(total)} kg
                        </span>
                      );
                    })}
                  </div>
                ) : null}
                {xaCoiLan !== null
                  ? (() => {
                      const item = lanCoi[xaCoiLan] || emptyLanCoi();
                      const pot = parseNum(item.trong_luong_coi);
                      const xa = parseNum(xaCoiValue);
                      const conLai = pot > 0 && xa > 0 ? round3(pot - xa) : null;
                      const name = item.ten_sp || item.ma_sp || `Lần ${xaCoiLan + 1}`;
                      return (
                        <div
                          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-4"
                          onClick={() => {
                            setXaCoiLan(null);
                            setXaCoiValue('');
                          }}
                        >
                          <div
                            className="w-full max-w-sm rounded-xl bg-white p-4 shadow-2xl"
                            onClick={e => e.stopPropagation()}
                          >
                            <h4 className="text-[15px] font-bold text-slate-900">
                              Xả cối L{xaCoiLan + 1}
                              {item.ty_le ? ` · ${item.ty_le}` : ''}
                            </h4>
                            <p className="mt-0.5 truncate text-[13px] font-semibold text-slate-600" title={name}>
                              {name}
                            </p>
                            <p className="mt-2 text-[14px] font-semibold text-slate-800">
                              Cối thực tế hiện tại:{' '}
                              <span className="font-bold tabular-nums text-black">
                                {pot > 0 ? `${formatKg3(pot)} kg` : '—'}
                              </span>
                            </p>
                            <label className="mt-2 block">
                              <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Trọng lượng xả (kg)
                              </span>
                              <input
                                autoFocus
                                inputMode="decimal"
                                value={xaCoiValue}
                                onChange={e => setXaCoiValue(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') confirmXaCoi();
                                }}
                                placeholder="Nhập kg xả..."
                                className="w-full rounded-lg border border-orange-400 bg-orange-50 px-2.5 py-2 text-center text-[16px] font-bold tabular-nums text-slate-900 outline-none focus:border-orange-500"
                              />
                            </label>
                            {conLai !== null ? (
                              <p className="mt-2 text-[14px] font-semibold text-slate-800">
                                Cối còn lại:{' '}
                                <span className={`font-bold tabular-nums ${conLai <= 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                  {formatKg3(conLai)} kg
                                </span>
                              </p>
                            ) : null}
                            <div className="mt-3 flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setXaCoiLan(null);
                                  setXaCoiValue('');
                                }}
                                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                onClick={confirmXaCoi}
                                disabled={!(pot > 0) || !(xa > 0) || xa >= pot}
                                title="Cối thực tế = Cối hiện tại − xả, tự tính lại NVL lần này"
                                className="flex-1 rounded-lg bg-orange-600 px-3 py-2 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-40"
                              >
                                Xác nhận xả
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  : null}

                <div className="flex items-center justify-between border-b border-slate-300 bg-yellow-200 px-3 py-1.5">
                  <span className="text-[12px] font-bold uppercase tracking-wide text-black">
                    Danh sách NVL theo sản phẩm
                  </span>
                  <button
                    type="button"
                    onClick={() => setNvlListOpen(v => !v)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {nvlListOpen ? 'Ẩn danh sách' : 'Hiện danh sách'}
                  </button>
                </div>
                {nvlListOpen ? (
                <>
                <div className="flex flex-col gap-5 px-2 py-3" data-so-tron-scope="vat-tu" inert={!soTronAccess.canVatTu}>
                {nvlPaperSections.map(section => {
                const nvlClosed = nvlClosedKeys.has(section.key);
                return (
                <div
                  key={section.key}
                  id={`so-tron-section-${section.key.replace(/[^a-zA-Z0-9]+/g, '-')}`}
                  className="overflow-hidden rounded-md border border-slate-800 bg-white scroll-mt-3"
                >
                  {section.showTitle ? (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleNvlKey(section.key)}
                        title={nvlClosed ? 'Mở xem khối NVL này' : 'Thu gọn khối NVL này'}
                        className="flex w-full items-center justify-between gap-2 border-b border-slate-800 bg-yellow-200 px-3 py-1.5 text-left text-[14px] font-bold text-black hover:bg-yellow-300"
                      >
                        <span className="min-w-0 truncate">{section.title}</span>
                        <span className="shrink-0 text-[11px]">{nvlClosed ? '▸ Mở' : '▾ Thu gọn'}</span>
                      </button>
                      {nvlClosed ? null : (
                      <>
                      {(() => {
                        const group = coiMauGroups.find(g => g.key === section.key);
                        const notes = Array.from(
                          new Set(
                            (group?.blocks || [])
                              .map(b => str(b.ghi_chu))
                              .filter(Boolean)
                          )
                        );
                        if (notes.length === 0) return null;
                        return (
                          <div className="border-b border-slate-200 bg-yellow-50 px-3 py-1 text-[13px] italic leading-snug text-slate-700">
                            {notes.map((n, i) => (
                              <p key={i}>{n}</p>
                            ))}
                          </div>
                        );
                      })()}
                      </>
                      )}
                    </>
                  ) : null}
                  {nvlClosed && section.showTitle ? null : (
                  <>
                <div className="overflow-x-auto">
                  <table className="w-full table-fixed border-collapse text-center" style={{ minWidth: 520 + (section.lanIndexes.length > 0 ? section.lanIndexes.length + 1 : 0) * 104 }}>
                    <colgroup>
                      <col style={{ width: '320px', minWidth: '320px' }} />
                      <col style={{ width: '56px', minWidth: '56px' }} />
                      <col style={{ width: '110px', minWidth: '110px' }} />
                      {section.lanIndexes.map(lan => (
                        <col key={lan} style={{ width: '104px', minWidth: '104px' }} />
                      ))}
                      {section.lanIndexes.length > 0 ? <col style={{ width: '104px', minWidth: '104px' }} /> : null}
                      <col style={{ width: '34px', minWidth: '34px' }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th rowSpan={2} className={`${paperTh} w-[320px] min-w-[320px]`}>Nguyên Liệu</th>
                        <th rowSpan={2} className={`${paperTh} w-[56px] min-w-[56px]`}>ĐVT</th>
                        <th rowSpan={2} className={`${paperTh} w-[96px] min-w-[96px] leading-tight`} title="Tổng trọng lượng NVL trên phiếu trộn định mức của sản phẩm này">Định mức vật tư</th>
                        {section.lanIndexes.length > 0 ? (
                          <>
                            <th colSpan={section.lanIndexes.length} className={paperTh}>SỬ DỤNG</th>
                            <th rowSpan={2} className={`${paperTh} w-[104px] min-w-[104px] leading-tight`} title="Tự cộng các lần. Gõ vào để sửa, xóa trống để tự tính lại.">Tổng sử dụng</th>
                          </>
                        ) : null}
                        <th rowSpan={2} className={`${paperTh} w-[34px] min-w-[34px]`} />
                      </tr>
                      <tr>
                        {section.lanIndexes.map(lan => (
                          <th
                            key={lan}
                            data-lan={lan}
                            className={`w-[104px] min-w-[104px] border border-slate-800 px-0 py-1 text-[11px] font-bold tabular-nums text-slate-700 ${
                              lanCoi[lan]?.tay_long ? 'bg-yellow-200' : 'bg-slate-50'
                            }`}
                          >
                            L{lan + 1}
                            {lanCoi[lan]?.tay_long ? <div className="leading-tight">Tẩy lồng</div> : null}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.lines.length === 0 && (
                        <tr>
                          <td colSpan={section.lanIndexes.length + (section.lanIndexes.length > 0 ? 5 : 4)} className="border border-slate-700 px-3 py-5 text-center font-semibold text-slate-400">
                            Chưa có NVL của sản phẩm này.
                          </td>
                        </tr>
                      )}
                      {section.lines.map(({ row, dinhMuc }) => {
                        const sx = row.ten_nvl_sx.trim();
                        const maTong = nvlGroupCodeOf(row.material_id, row.ma_nvl, row.ten_nvl_sx);
                        return (
                        <tr key={row.key}>
                          <td className="border border-slate-700 px-2 py-1 text-left w-[320px] min-w-[320px]">
                            <div className="truncate font-semibold leading-snug" style={{ fontSize: 16, color: '#000' }} title={sx}>
                              {sx || '—'}
                            </div>
                            <div className="whitespace-nowrap font-semibold leading-snug" style={{ fontSize: 14, color: '#000' }} title={maTong}>
                              {maTong || '—'}
                            </div>
                          </td>
                          <td className={`${paperTd} w-[56px] min-w-[56px]`}>
                            <input
                              value={row.dvt}
                              onChange={e =>
                                setNvlRows(rows => rows.map(item => (item.key === row.key ? { ...item, dvt: e.target.value } : item)))
                              }
                              className={paperCellInput}
                            />
                          </td>
                          <td className="w-[110px] min-w-[110px] overflow-hidden whitespace-nowrap border border-slate-700 px-1 py-0.5 text-right text-[16px] font-bold leading-none tabular-nums text-slate-800" title="Tổng trọng lượng NVL trên phiếu trộn định mức của sản phẩm này">
                            {dinhMuc ? formatKg3(parseNum(dinhMuc)) : ''}
                          </td>
                          {section.lanIndexes.map(lan => (
                            <td key={lan} className={`${paperTd} w-[104px] min-w-[104px] overflow-hidden ${lanCoi[lan]?.tay_long ? 'bg-yellow-200' : ''}`}>
                              <input
                                inputMode="decimal"
                                value={formatSoTronInput(row.lan[lan] || '')}
                                onChange={e =>
                                  setNvlRows(rows =>
                                    rows.map(item =>
                                      item.key === row.key
                                        ? { ...item, lan: item.lan.map((cell, index) => (index === lan ? e.target.value : cell)) }
                                        : item
                                    )
                                  )
                                }
                                onBlur={e => {
                                  const next = str(e.target.value) ? formatKg3(parseNum(e.target.value)) : '';
                                  setNvlRows(rows =>
                                    rows.map(item =>
                                      item.key === row.key
                                        ? { ...item, lan: item.lan.map((cell, index) => (index === lan ? next : cell)) }
                                        : item
                                    )
                                  );
                                }}
                                className={paperNumInput}
                              />
                            </td>
                          ))}
                          {section.lanIndexes.length > 0 ? (() => {
                            const id = `${section.key}|${row.key}`;
                            const tong = tongTrongKhoi(row, section.key, section.lanIndexes);
                            const suaTay = tongTayHieuLuc(row, spTheoLan)?.chenh[section.key] !== undefined;
                            return (
                              <td className={`${paperTd} w-[104px] min-w-[104px] overflow-hidden ${suaTay ? 'bg-amber-100' : 'bg-slate-50'}`}>
                                <input
                                  inputMode="decimal"
                                  aria-label="Tổng sử dụng"
                                  value={tongDangGo?.id === id ? tongDangGo.text : tong ? formatKg3(tong) : ''}
                                  onChange={e => setTongDangGo({ id, text: e.target.value })}
                                  onBlur={() => {
                                    if (tongDangGo?.id !== id) return;
                                    const text = tongDangGo.text;
                                    setNvlRows(rows =>
                                      rows.map(item =>
                                        item.key === row.key ? datTongTay(item, section.key, section.lanIndexes, text, spTheoLan) : item
                                      )
                                    );
                                    setTongDangGo(null);
                                  }}
                                  title={
                                    suaTay
                                      ? `Đã sửa tay. Các lần cộng được ${formatKg3(congLan(row.lan, section.lanIndexes)) || '0'} kg. Xóa trống để tự tính lại.`
                                      : 'Tự cộng các lần. Gõ vào để sửa.'
                                  }
                                  className={`${paperNumInput} !font-bold ${suaTay ? 'text-amber-800' : 'text-black'}`}
                                />
                              </td>
                            );
                          })() : null}
                          <td className="border border-slate-700 px-0.5 py-0.5 w-[34px] min-w-[34px]">
                            <button
                              type="button"
                              onClick={() => xoaNvlKhoiKhoi(row, section.key, section.lanIndexes)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                              title="Xóa NVL khỏi sổ"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                    {section.lanIndexes.length > 0 && section.lines.length > 0 ? (
                      <tfoot>
                        <tr className="bg-yellow-50 font-bold">
                          <td colSpan={3} className="border border-slate-700 px-2 py-1 text-left text-[12px] text-black">
                            Tổng NVL {section.showTitle ? section.title : 'lần trộn'}
                          </td>
                          {section.lanIndexes.map(lan => {
                            const total = round2(
                              section.lines.reduce((s, { row }) => s + parseNum(row.lan[lan] || ''), 0)
                            );
                            return (
                              <td
                                key={lan}
                                className="overflow-hidden whitespace-nowrap border border-slate-700 px-1 py-1 text-center text-[16px] tabular-nums text-black"
                              >
                                {total > 0 ? formatQty(total) : ''}
                              </td>
                            );
                          })}
                          <td className="overflow-hidden whitespace-nowrap border border-slate-700 px-1 py-1 text-center text-[16px] tabular-nums text-black">
                            {formatQty(round2(section.lines.reduce((s, { row }) => s + tongTrongKhoi(row, section.key, section.lanIndexes), 0)))}
                          </td>
                          <td className="border border-slate-700" />
                        </tr>
                        <tr>
                          <td colSpan={3} className="border border-slate-700 bg-white px-2 py-1 text-left text-[12px] font-bold text-slate-600">
                            Lưu phiếu trộn
                          </td>
                          {section.lanIndexes.map(lan => {
                            const saving = Boolean(phieuThucTeSaving[lan]);
                            const anySaving = Object.values(phieuThucTeSaving).some(Boolean);
                            return (
                              <td key={lan} className="border border-slate-700 bg-white px-1 py-1 text-center">
                                <button
                                  type="button"
                                  disabled={saving || anySaving || !soTronAccess.canSave}
                                  onClick={event => {
                                    event.preventDefault();
                                    void saveLanSoTron(lan);
                                  }}
                                  title={
                                    createdSoTronId
                                      ? `Cập nhật phiếu ${createdSoTronId}`
                                      : 'Lưu phiếu mới. Id trả về được giữ lại, lần sau sẽ cập nhật.'
                                  }
                                  className="h-7 rounded-md bg-emerald-600 px-2.5 text-[12px] font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                                >
                                  {saving ? 'Đang lưu...' : createdSoTronId ? `Cập nhật L${lan + 1}` : `Lưu L${lan + 1}`}
                                </button>
                                {phieuThucTeNote[lan] ? (
                                  <div className="mt-0.5 text-[11px] font-semibold leading-tight text-emerald-700">
                                    {phieuThucTeNote[lan]}
                                  </div>
                                ) : null}
                              </td>
                            );
                          })}
                          <td className="border border-slate-700 bg-white" />
                          <td className="border border-slate-700 bg-white" />
                        </tr>
                      </tfoot>
                    ) : null}
                  </table>
                </div>
                {section.key !== 'nvl-khac' ? (
                  <div className="so-tron-edit-only border-t border-slate-300 px-3 py-2">
                    <SearchableMultiSelect<MaterialRow>
                      values={[]}
                      onChange={sel => addExtraNvls(sel, section.key)}
                      options={mainMaterials}
                      placeholder="Thêm NVL chính: tìm nhiều từ khóa cách nhau bằng dấu ,"
                      getValue={m => m.id || m.code}
                      getLabel={materialOptionLabel}
                      getSearchText={materialOptionSearch}
                      commaSeparatedSearch
                      allowCustomValues={false}
                      hideSelectedFromList
                      keepOptionsOrder
                      maxResults={100}
                      inputClassName={inputClass}
                    />
                  </div>
                ) : null}
              </>
              )}
                </div>
                );
                })}
                </div>
                <div className="mx-2 mb-1 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-300 px-3 py-1.5">
                  <span className="text-[12.5px] font-bold text-slate-700" title="Tồn đầu ca + Lấy kho − Tổng SD − Trả lại kho, cộng mọi dòng nhựa">
                    Giao ca: <span className="tabular-nums text-black">{giaoCaNoteTinh || '—'}</span>
                  </span>
                  <span className="text-[12.5px] font-bold text-slate-700">
                    Tổng sử dụng: <span className="tabular-nums text-brand-600">{formatQty(tongSuDungChung)} kg</span>
                    <span className="ml-2">
                      Tổng Nhập Trong Ngày: <span className="tabular-nums text-indigo-600">{formatQty(tongNhapTrongNgay)} kg</span>
                    </span>
                  </span>
                </div>
                </>
                ) : null}
                </>
                ) : null}

                </div>
                {/* Sản phẩm và Hàng lỗi: mỗi phần một tab. Tổ trộn không thấy khối này. */}
                {soTronAccess.canSeeThanhPham ? (
                <div data-so-tron-scope="thanh-pham" className={`mx-2 my-3 overflow-hidden rounded-md border border-slate-800 ${tabDangMo === 'san-pham' || tabDangMo === 'hang-loi' ? '' : 'hidden'}`} inert={!soTronAccess.canThanhPham}>
                  {/* Sản phẩm */}
                  <div role="tabpanel" className={`min-w-0 ${tabDangMo === 'san-pham' ? '' : 'hidden'}`}>
                    <div>
                      <p className="border-b border-slate-800 bg-yellow-200 py-1 text-center text-[12px] font-bold uppercase tracking-wide">
                        Sản Phẩm
                      </p>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[1280px] border-collapse text-center">
                          <thead>
                            <tr>
                              <th className={`${paperTh} w-[120px] min-w-[110px]`}>Mã lệnh</th>
                              <th className={`${paperTh} w-[110px] min-w-[100px]`}>Mã sản phẩm</th>
                              <th className={`${paperTh} min-w-[200px]`}>Tên Hàng Hóa</th>
                              <th className={`${paperTh} w-[70px] min-w-[64px]`} title="M dài / 1 tấm — tự fill từ lệnh SX, sửa tay được">M dài/1 tấm</th>
                              <th className={`${paperTh} w-[80px] min-w-[72px]`} title="Màng SP: tự tra theo mã SP từ danh mục (không chọn/sửa tay)">Màng</th>
                              <th className={`${paperTh} w-[120px] min-w-[120px]`}>SL</th>
                              <th className={`${paperTh} w-[150px] min-w-[150px]`} title="Trọng lượng định mức trên một tấm">TL Định Mức/Tấm</th>
                              <th className={`${paperTh} w-[180px] min-w-[180px]`}>Trọng lượng</th>
                              <th className={`${paperTh} min-w-[90px]`}>Ghi chú</th>
                              <th className={`${paperTh} w-[28px] min-w-[28px]`} />
                            </tr>
                          </thead>
                          <tbody>
                            {spRows.length === 0 && (
                              <tr>
                                <td colSpan={10} className="border border-slate-700 px-3 py-5 text-center font-semibold text-slate-400">
                                  Chưa có sản phẩm — bấm “Thêm sản phẩm”.
                                </td>
                              </tr>
                            )}
                            {spRows.map((row, ri) => (
                              <tr key={row.key}>
                                <td className={`${paperTd} w-[120px] min-w-[110px]`}>
                                  <select
                                    value={row.ma_lenh_sx}
                                    onChange={e =>
                                      setSpRows(rows => rows.map((r, i) => (i === ri ? { ...r, ma_lenh_sx: e.target.value } : r)))
                                    }
                                    className={`${paperCellInput} truncate font-mono text-[12px]`}
                                    title={row.ma_lenh_sx || 'Chọn mã lệnh'}
                                  >
                                    <option value="">—</option>
                                    {selectedLenh.map(code => (
                                      <option key={code} value={code}>
                                        {code}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className={`${paperTd} w-[110px] min-w-[100px]`}>
                                  {renderSpPicker(row, true, `${paperCellInput} font-mono`)}
                                </td>
                                <td className={`${paperTd} min-w-[200px]`}>
                                  {renderSpPicker(row, false, paperCellInputLeft)}
                                </td>
                                <td className={`${paperTd} w-[70px] min-w-[64px]`}>
                                  <input
                                    value={row.m_dai_1_sp}
                                    title={row.nguon_quy_doi === 'tay' ? 'Sửa tay' : 'Từ lệnh SX'}
                                    onChange={e =>
                                      setSpRows(rows =>
                                        rows.map((r, i) => (i === ri ? updateSpMetric(r, 'm_dai_1_sp', e.target.value) : r))
                                      )
                                    }
                                    className={paperNumInput}
                                  />
                                </td>
                                <td className={`${paperTd} w-[80px] min-w-[72px]`}>
                                  <span
                                    className={`block px-1 py-1 text-center text-[16px] font-semibold ${
                                      row.mang ? 'text-emerald-700' : 'text-slate-400'
                                    }`}
                                    title={row.mang ? `Có màng ${row.mang}` : 'Không màng'}
                                  >
                                    {row.mang || '—'}
                                  </span>
                                </td>
                                <td className={`${paperTd} w-[120px] min-w-[120px]`}>
                                  <input
                                    value={row.so_luong}
                                    onChange={e =>
                                      setSpRows(rows =>
                                        rows.map((r, i) => (i === ri ? withAutoTrongLuong(r, e.target.value) : r))
                                      )
                                    }
                                    className={paperNumInput}
                                  />
                                </td>
                                <td className={`${paperTd} w-[150px] min-w-[150px]`}>
                                  <input
                                    value={row.dinh_muc}
                                    onChange={e =>
                                      setSpRows(rows => rows.map((r, i) => (i === ri ? { ...r, dinh_muc: e.target.value } : r)))
                                    }
                                    className={paperNumInput}
                                  />
                                </td>
                                <td className={`${paperTd} w-[180px] min-w-[180px]`}>
                                  <input
                                    value={row.trong_luong}
                                    onChange={e =>
                                      setSpRows(rows => rows.map((r, i) => (i === ri ? { ...r, trong_luong: e.target.value } : r)))
                                    }
                                    className={paperNumInput}
                                  />
                                </td>
                                <td className={`${paperTd} w-[70px] min-w-[64px]`}>
                                  <input
                                    value={row.ghi_chu}
                                    onChange={e =>
                                      setSpRows(rows => rows.map((r, i) => (i === ri ? { ...r, ghi_chu: e.target.value } : r)))
                                    }
                                    className={paperCellInputLeft}
                                  />
                                </td>
                                <td className="border border-slate-700 px-0.5 py-0.5 w-[28px] min-w-[28px]">
                                  <button
                                    type="button"
                                    onClick={() => setSpRows(rows => rows.filter((_, i) => i !== ri))}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                            {spRows.length > 0 && (
                              <tr className="bg-slate-50 font-bold">
                                <td colSpan={5} className="border border-slate-700 px-1 py-1 text-left text-[12px]">Cộng</td>
                                <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">{formatQty(round2(paperSpTotalSoLuong))}</td>
                                <td className="border border-slate-700" />
                                <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">{formatProductDecimal(paperSpTotalTrongLuong)}</td>
                                <td colSpan={2} className="border border-slate-700" />
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div className="p-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSpRows(rows => [
                            ...rows,
                            {
                              key: uid(),
                              // 1 lệnh → gán sẵn để gợi ý lọc đúng; nhiều lệnh → để trống, chọn lệnh trước rồi chọn SP
                              ma_lenh_sx: selectedLenh.length === 1 ? selectedLenh[0] : '',
                              san_pham_id: '',
                              ma_sp: '',
                              ten_sp: '',
                              mang: '',
                              so_luong: '',
                              dinh_muc: '',
                              trong_luong: '',
                              kg_1_sp: '',
                              m2_1_sp: '',
                              m_dai_1_sp: '',
                              nguon_quy_doi: '',
                              ghi_chu: ''
                            }
                          ])
                        }
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" /> Thêm sản phẩm
                      </button>
                    </div>
                  </div>

                  {/* Hàng lỗi hỏng */}
                  <div role="tabpanel" className={`min-w-0 ${tabDangMo === 'hang-loi' ? '' : 'hidden'}`}>
                    <div>
                      <p className="border-b border-slate-800 bg-yellow-200 py-1 text-center text-[12px] font-bold uppercase tracking-wide">
                        Hàng Lỗi Hỏng
                      </p>
                      <table className="w-full border-collapse text-center">
                        <thead>
                          <tr>
                            <th className={`${paperTh} w-[36px] min-w-[36px]`}>Stt</th>
                            <th className={`${paperTh} min-w-[140px]`}>Tên Lỗi</th>
                            <th className={`${paperTh} w-[76px] min-w-[70px]`}>Số lượng</th>
                            <th className={`${paperTh} w-[28px] min-w-[28px]`} />
                          </tr>
                        </thead>
                        <tbody>
                          {loiRows.length === 0 && (
                            <tr>
                              <td colSpan={4} className="border border-slate-700 px-3 py-5 text-center font-semibold text-slate-400">
                                Không có hàng lỗi.
                              </td>
                            </tr>
                          )}
                          {loiRows.map((row, ri) => (
                            <tr key={row.key}>
                              <td className="border border-slate-700 px-1 py-1 tabular-nums text-slate-500 w-[36px]">{ri + 1}</td>
                              <td className={`${paperTd} min-w-[140px]`}>
                                <input
                                  value={row.ten_loi}
                                  onChange={e =>
                                    setLoiRows(rows => rows.map((r, i) => (i === ri ? { ...r, ten_loi: e.target.value } : r)))
                                  }
                                  placeholder="VD: PDK..."
                                  className={paperCellInputLeft}
                                  title={row.ten_loi}
                                />
                              </td>
                              <td className={`${paperTd} w-[76px] min-w-[70px]`}>
                                <input
                                  inputMode="decimal"
                                  value={row.so_luong}
                                  onChange={e =>
                                    setLoiRows(rows => rows.map((r, i) => (i === ri ? { ...r, so_luong: e.target.value } : r)))
                                  }
                                  className={paperNumInput}
                                />
                              </td>
                              <td className="border border-slate-700 px-0.5 py-0.5 w-[28px] min-w-[28px]">
                                <button
                                  type="button"
                                  onClick={() => setLoiRows(rows => rows.filter((_, i) => i !== ri))}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                          {loiRows.length > 0 && (
                            <tr className="bg-slate-50 font-bold">
                              <td colSpan={2} className="border border-slate-700 px-1 py-1 text-left text-[12px]">Cộng tổng</td>
                              <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">{formatQty(round2(paperLoiTotal))}</td>
                              <td className="border border-slate-700" />
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div className="p-1.5">
                      <button
                        type="button"
                        onClick={() => setLoiRows(rows => [...rows, { key: uid(), ten_loi: '', so_luong: '' }])}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" /> Thêm lỗi
                      </button>
                    </div>
                  </div>
                </div>
                ) : null}
                {soTronAccess.canSeeThanhPham ? (
                <div role="tabpanel" className={`mx-2 my-3 overflow-x-auto rounded-md border border-slate-800 ${tabDangMo === 'su-co' ? '' : 'hidden'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-yellow-200 px-2 py-1">
                    <p className="text-[12px] font-bold uppercase tracking-wide">
                      Sự cố sản xuất
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSuCoMainRows(rows => [...rows, { key: uid(), kind: 'mau', ten: '', lan: '' }])}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" /> Thêm sự cố cố định
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSuCoMainRows(rows => [
                            ...rows,
                            { key: uid(), kind: 'tu_do', ten: '', lan: '', ghi_chu: '', gio_tu: '', gio_den: '', tong_gio: '', giam_tru_kg: '' }
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                        title="Nhập ghi chú + từ giờ đến giờ, tự tính tổng giờ"
                      >
                        <Plus className="h-3 w-3" /> Thêm sự cố
                      </button>
                    </div>
                  </div>
                  <table className="w-full border-collapse text-center">
                    <thead>
                      <tr>
                        <th className={`${paperTh} min-w-[200px]`}>Sự cố / Ghi chú</th>
                        <th className={`${paperTh} w-[72px] min-w-[64px]`}>Số lần</th>
                        <th className={`${paperTh} w-[72px] min-w-[64px]`}>Số giờ</th>
                        <th className={`${paperTh} w-[88px] min-w-[80px]`}>Giảm trừ kg</th>
                        <th className={`${paperTh} w-[28px] min-w-[28px]`} />
                      </tr>
                    </thead>
                    <tbody>
                      {suCoMainRows.length === 0 && (
                        <tr>
                          <td colSpan={5} className="border border-slate-700 px-3 py-4 text-center text-[13px] font-semibold italic text-slate-400">
                            Chưa có sự cố. Bấm Thêm sự cố cố định / Thêm sự cố.
                          </td>
                        </tr>
                      )}
                      {suCoMainRows.map((row, index) => {
                        if (row.kind === 'tu_do') {
                          return (
                            <tr key={row.key}>
                              <td className="border border-slate-700 p-0.5 text-left">
                                <input
                                  value={row.ghi_chu || ''}
                                  onChange={e =>
                                    setSuCoMainRows(rows => rows.map((item, i) => (i === index ? { ...item, ghi_chu: e.target.value } : item)))
                                  }
                                  placeholder="Ghi chú sự cố..."
                                  className={`${paperCellInputLeft} text-[16px]`}
                                />
                                <div className="flex items-center gap-1 px-1 pb-1">
                                  <SuCoTimeInput
                                    value={row.gio_tu || ''}
                                    onChange={gioTu => {
                                      setSuCoMainRows(rows =>
                                        rows.map((item, i) => {
                                          if (i !== index) return item;
                                          const auto = tinhTongGioTuKhoang(gioTu, item.gio_den || '');
                                          return { ...item, gio_tu: gioTu, tong_gio: auto || item.tong_gio || '' };
                                        })
                                      );
                                    }}
                                    title="Từ giờ"
                                  />
                                  <span className="text-[13px] font-bold">→</span>
                                  <SuCoTimeInput
                                    value={row.gio_den || ''}
                                    onChange={gioDen => {
                                      setSuCoMainRows(rows =>
                                        rows.map((item, i) => {
                                          if (i !== index) return item;
                                          const auto = tinhTongGioTuKhoang(item.gio_tu || '', gioDen);
                                          return { ...item, gio_den: gioDen, tong_gio: auto || item.tong_gio || '' };
                                        })
                                      );
                                    }}
                                    title="Đến giờ"
                                  />
                                </div>
                              </td>
                              <td className="border border-slate-700 px-1 py-1 text-center text-[11px] font-semibold text-slate-500">
                                Tự do
                              </td>
                              <td className="border border-slate-700 p-0.5">
                                <input
                                  inputMode="decimal"
                                  value={row.tong_gio || ''}
                                  onChange={e =>
                                    setSuCoMainRows(rows => rows.map((item, i) => (i === index ? { ...item, tong_gio: e.target.value } : item)))
                                  }
                                  placeholder="giờ"
                                  title="Tổng giờ (tự tính từ khoảng giờ, sửa được)"
                                  className={paperNumInput}
                                />
                              </td>
                              <td className="border border-slate-700 p-0.5">
                                <input
                                  inputMode="decimal"
                                  value={row.giam_tru_kg || ''}
                                  onChange={e =>
                                    setSuCoMainRows(rows => rows.map((item, i) => (i === index ? { ...item, giam_tru_kg: e.target.value } : item)))
                                  }
                                  placeholder="kg"
                                  title="Giảm trừ kg (nhập tay)"
                                  className={paperNumInput}
                                />
                              </td>
                              <td className="border border-slate-700 text-center">
                                <button
                                  type="button"
                                  onClick={() => setSuCoMainRows(rows => rows.filter((_, i) => i !== index))}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <Trash2 className="mx-auto h-3 w-3" />
                                </button>
                              </td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={row.key}>
                            <td className="border border-slate-700 p-0.5">
                              <select
                                value={row.ten}
                                onChange={e =>
                                  setSuCoMainRows(rows => rows.map((item, i) => (i === index ? { ...item, ten: e.target.value } : item)))
                                }
                                className={`${paperCellInputLeft} text-[16px]`}
                              >
                                <option value="">Chọn sự cố</option>
                                {SU_CO_MAU.map(item => (
                                  <option key={item.ten} value={item.ten}>
                                    {suCoOptionLabel(item)}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="border border-slate-700 p-0.5">
                              <input
                                inputMode="decimal"
                                value={row.lan}
                                onChange={e =>
                                  setSuCoMainRows(rows => rows.map((item, i) => (i === index ? { ...item, lan: e.target.value } : item)))
                                }
                                className={paperNumInput}
                              />
                            </td>
                            <td className="border border-slate-700 px-1 py-1 text-center text-[16px] font-bold tabular-nums text-black">
                              {gioSuCoRow(row) || '—'}
                            </td>
                            <td className="border border-slate-700 px-1 py-1 text-center text-[16px] font-bold tabular-nums text-black">
                              {kgSuCoRow(row) || '—'}
                            </td>
                            <td className="border border-slate-700 text-center">
                              <button
                                type="button"
                                onClick={() => setSuCoMainRows(rows => rows.filter((_, i) => i !== index))}
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="mx-auto h-3 w-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {suCoMainRows.length > 0 && (
                        <tr className="bg-slate-50 font-bold">
                          <td colSpan={5} className="border border-slate-700 px-2 py-1 text-left text-[13px] text-black">
                            Tổng: {formatTongSuCo(tongSuCo(suCoMainRows).gio)} giờ | {formatTongSuCo(tongSuCo(suCoMainRows).kg)} kg
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                ) : null}
                <div role="tabpanel" data-so-tron-scope={isTruongCaView ? 'thanh-pham' : 'vat-tu'} className={`mx-2 my-3 overflow-hidden rounded-md border border-slate-800 ${tabDangMo === 'ban-giao' ? '' : 'hidden'}`} inert={isTruongCaView ? !soTronAccess.canThanhPham : !soTronAccess.canVatTu}>
                  <p className="border-b border-slate-800 bg-yellow-200 py-1 text-center text-[12px] font-bold uppercase tracking-wide">
                    Nhựa bàn giao ca sau
                  </p>
                  {soTronAccess.canVatTu ? (
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-300 px-2 py-1.5">
                      <button
                        type="button"
                        disabled={isLayKhoLoading}
                        onClick={() => {
                          layKhoGhiDeRef.current = true;
                          setLayKhoNote('');
                          setIsLayKhoLoading(true);
                          setLayKhoTick(tick => tick + 1);
                        }}
                        title="Lấy lại cột Lấy kho theo phiếu xuất kho đúng ngày, máy, ca. Số đã nhập tay cũng được thay."
                        className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isLayKhoLoading ? 'animate-spin' : ''}`} /> Cập nhật lại từ phiếu xuất kho
                      </button>
                      {layKhoNote ? <span className="text-xs font-semibold text-slate-600">{layKhoNote}</span> : null}
                      <button
                        type="button"
                        disabled={tonPheu !== null}
                        onClick={() => setTonPheu(TON_PHEU_TRONG)}
                        title={tonPheu !== null ? 'Đã có dòng Tồn trên phễu giao ca trong bảng' : 'Thêm dòng nhập tay, không tính vào Giao ca'}
                        className="ml-auto flex items-center gap-1.5 rounded-lg border border-slate-800 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" /> Thêm tồn ca trên phễu
                      </button>
                      <button
                        type="button"
                        aria-expanded={moThemNvlBanGiao}
                        onClick={() => setMoThemNvlBanGiao(v => !v)}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" /> Thêm NVL
                      </button>
                      {moThemNvlBanGiao ? (
                        <div className="w-full">
                          <SearchableMultiSelect<MaterialRow>
                            values={[]}
                            onChange={themNvlBanGiao}
                            options={nvlTheoTenSx}
                            placeholder="Tìm theo mã hoặc tên sản xuất, nhiều từ khóa cách nhau bằng dấu ,"
                            getValue={m => m.id || m.code}
                            getLabel={materialOptionLabel}
                            getSearchText={materialOptionLabel}
                            commaSeparatedSearch
                            allowCustomValues={false}
                            hideSelectedFromList
                            keepOptionsOrder
                            maxResults={300}
                            inputClassName={inputClass}
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[830px] border-collapse text-center">
                      <thead>
                        <tr>
                          <th className={`${paperTh} min-w-[220px]`}>Loại nhựa</th>
                          <th className={`${paperTh} w-[110px]`}>Tồn đầu ca</th>
                          <th className={`${paperTh} w-[110px]`} title="Nhập trong ngày">Lấy kho</th>
                          <th className={`${paperTh} w-[110px]`}>Tổng SD</th>
                          <th className={`${paperTh} w-[110px]`} title="Số kho đã xác nhận nhận lại">Trả lại kho</th>
                          <th className={`${paperTh} w-[110px]`} title="Tồn đầu ca + Lấy kho − Tổng SD − Trả lại kho">Tồn cuối</th>
                        </tr>
                      </thead>
                      <tbody>
                        {banGiaoRows.length === 0 && (
                          <tr>
                            <td colSpan={6} className="border border-slate-700 px-3 py-5 text-center font-semibold text-slate-400">
                              Chưa có nhựa bàn giao.
                            </td>
                          </tr>
                        )}
                        {banGiaoRows.map(row => {
                          const suDungTuTinh = nvlUsageOf(row.material_id, row.ma_nvl);
                          const { suDung, daTra, tonCuoi } = soDongBanGiao(row);
                          const choTra = choTraTheoDong.get(row.key) || 0;
                          const suaO = (patch: Partial<BanGiaoRow>) =>
                            setBanGiaoRows(rows => rows.map(item => (item.key === row.key ? { ...item, ...patch } : item)));
                          const ten = row.ten_nvl_sx.trim();
                          return (
                            <tr key={row.key}>
                              <td className="border border-slate-700 px-2 py-1 text-left">
                                <div className="flex items-center justify-between gap-2">
                                  {soTronAccess.canVatTu ? <OTichTraKho ma={row.ma_nvl} ten={ten} chon={traKhoMa} setChon={setTraKhoMa} /> : null}
                                  <div className="flex-1 font-semibold leading-snug" style={{ fontSize: 16, color: '#000' }}>{nhanNvl(row.material_id, row.ma_nvl, ten)}</div>
                                  {row.them_tay && suDungTuTinh === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => setBanGiaoRows(rows => rows.filter(item => item.key !== row.key))}
                                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                      title="Bỏ NVL thêm tay này"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  ) : null}
                                </div>
                              </td>
                              <td className={paperTd}>
                                <input
                                  inputMode="decimal"
                                  value={formatSoTronInput(row.ton_dau_ca)}
                                  onChange={e =>
                                    setBanGiaoRows(rows =>
                                      rows.map(item =>
                                        item.key === row.key ? { ...item, ton_dau_ca: e.target.value, ton_dau_tu_dong: false } : item
                                      )
                                    )
                                  }
                                  onBlur={e => {
                                    const next = str(e.target.value) ? formatKg3(parseNum(e.target.value)) : '';
                                    setBanGiaoRows(rows =>
                                      rows.map(item =>
                                        item.key === row.key ? { ...item, ton_dau_ca: next, ton_dau_tu_dong: false } : item
                                      )
                                    );
                                  }}
                                  className={`${paperNumInput} text-black`}
                                />
                              </td>
                              <td className={paperTd}>
                                <input
                                  inputMode="decimal"
                                  value={formatSoTronInput(row.lay_trong_kho)}
                                  onChange={e =>
                                    setBanGiaoRows(rows =>
                                      rows.map(item =>
                                        item.key === row.key ? { ...item, lay_trong_kho: e.target.value, lay_kho_tu_dong: false } : item
                                      )
                                    )
                                  }
                                  onBlur={e => {
                                    const next = str(e.target.value) ? formatKg3(parseNum(e.target.value)) : '';
                                    setBanGiaoRows(rows =>
                                      rows.map(item =>
                                        item.key === row.key ? { ...item, lay_trong_kho: next, lay_kho_tu_dong: false } : item
                                      )
                                    );
                                  }}
                                  title="Nhập trong ngày"
                                  className={`${paperNumInput} text-black`}
                                />
                              </td>
                              {([
                                ['sd_tay', 'Tổng SD', formatKg3(suDung)],
                                ['tra_kho', 'Trả lại kho', daTra ? formatKg3(daTra) : ''],
                                ['cuoi_tay', 'Tồn cuối', formatTonCuoi(tonCuoi)]
                              ] as const).map(([o, ten, hien]) =>
                                o === 'tra_kho' ? (
                                  <td key={o} className="border border-slate-700 px-1 py-0.5 text-right text-[16px] font-bold tabular-nums text-black">
                                    {hien}
                                    {choTra ? <span className="block text-[11px] font-semibold leading-tight text-amber-700">chờ kho {formatKg3(choTra)}</span> : null}
                                  </td>
                                ) : row.them_tay ? (
                                  <td key={o} className={`${paperTd} ${str(row[o]) ? 'bg-amber-100' : ''}`}>
                                    <input
                                      inputMode="decimal"
                                      aria-label={`${ten} ${row.ten_nvl_sx.trim()}`}
                                      value={str(row[o]) ? formatSoTronInput(row[o] || '') : ''}
                                      placeholder={hien}
                                      onChange={e => suaO({ [o]: e.target.value })}
                                      onBlur={e => suaO({ [o]: str(e.target.value) ? formatKg3(parseNum(e.target.value)) || '0' : '' })}
                                      title={str(row[o]) ? 'Số gõ tay. Xóa trống để tự tính lại.' : 'Tự tính. Gõ vào để sửa.'}
                                      className={`${paperNumInput} !text-right !font-bold text-black placeholder:text-black`}
                                    />
                                  </td>
                                ) : (
                                  <td key={o} className="overflow-hidden whitespace-nowrap border border-slate-700 px-1 py-0.5 text-right text-[16px] font-bold tabular-nums text-black">
                                    {hien}
                                  </td>
                                )
                              )}
                            </tr>
                          );
                        })}
                        {tonPheu !== null ? (
                          <tr>
                            <td className="border border-slate-700 px-2 py-1 text-left">
                              <div className="flex items-center justify-between gap-2">
                                <div className="font-semibold leading-snug" style={{ fontSize: 16, color: '#000' }}>Tồn trên phễu giao ca</div>
                                {soTronAccess.canVatTu ? (
                                  <button
                                    type="button"
                                    onClick={() => setTonPheu(null)}
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    title="Bỏ dòng Tồn trên phễu giao ca"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                ) : null}
                              </div>
                            </td>
                            {([
                              ['dau', 'Tồn đầu ca'],
                              ['kho', 'Lấy kho'],
                              ['sd', 'Tổng SD'],
                              ['tra', 'Trả lại kho'],
                              ['cuoi', 'Tồn cuối']
                            ] as const).map(([o, ten]) => o === 'tra' ? <td key={o} className={paperTd} /> : (
                              <td key={o} className={paperTd}>
                                <input
                                  autoFocus={o === 'dau' && tonPheu === TON_PHEU_TRONG}
                                  inputMode="decimal"
                                  aria-label={`Tồn trên phễu giao ca: ${ten}`}
                                  value={tonPheu[o]}
                                  disabled={!soTronAccess.canVatTu}
                                  onChange={e => setTonPheu({ ...tonPheu, [o]: e.target.value })}
                                  onBlur={e => {
                                    const kg = str(e.target.value) ? formatKg3(parseNum(e.target.value)) : '';
                                    setTonPheu(prev => (prev ? { ...prev, [o]: kg } : prev));
                                  }}
                                  placeholder="Nhập kg"
                                  title="Nhập tay, không tính vào Giao ca"
                                  className={`${paperNumInput} text-black ${o === 'sd' || o === 'cuoi' ? '!text-right !font-bold' : ''}`}
                                />
                              </td>
                            ))}
                          </tr>
                        ) : null}
                        {banGiaoRows.length > 0 ? (
                          <tr className="bg-slate-50 font-bold">
                            <td colSpan={5} className="border border-slate-700 px-2 py-1 text-right text-[13px] text-black">
                              Giao ca
                            </td>
                            <td className="border border-slate-700 px-1 py-1 text-right text-[16px] font-bold tabular-nums text-black" title="Cộng cột Tồn cuối của mọi dòng, trừ dòng Tồn trên phễu giao ca">
                              {giaoCaNoteTinh || '—'}
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                  <TraKhoSoTron
                    soTronId={editingId || createdSoTronId}
                    maMay={saveCombos[0] ? resolveComboIdentity(saveCombos[0]).ma_may : ''}
                    chon={traKhoMa}
                    setChon={setTraKhoMa}
                    tonCuoi={Object.fromEntries(banGiaoRows.map(row => [
                      row.ma_nvl.trim(),
                      round1(soDongBanGiao(row).tonTruocTra)
                    ]))}
                    userName={currentUser?.name || currentUser?.username || ''}
                    canEdit={soTronAccess.canVatTu}
                    onSave={handleSave}
                    onRequests={setYeuCauTra}
                    traKho={traKho}
                    saveError={message?.type === 'error' ? message.text : ''}
                  />
                </div>
              </div>
            </section>
          )}
          {/* Ghi chú + Lưu (chỉ hiện sau khi chọn lệnh SX) */}
          {selectedLenh.length > 0 && (
          <section className={`${cardClass} space-y-3 p-4`}>
            <div>
              <label className={labelClass}>Ghi chú</label>
              <textarea
                value={ghiChu}
                onChange={e => setGhiChu(e.target.value)}
                rows={2}
                disabled={!soTronAccess.canSave}
                className={`${inputClass} resize-y disabled:bg-slate-50`}
                placeholder="Ghi chú thêm của ca..."
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {soTronAccess.canSave && (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={isSaving}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {editingId ? 'Cập nhật sổ trộn' : 'Lưu sổ trộn'}
              </button>
              )}
              {soTronAccess.canLock && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleLockCa(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" /> Chốt ca
                </button>
              )}
              {soTronAccess.canUnlock && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleLockCa(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                >
                  <Unlock className="h-4 w-4" /> Mở khóa
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const firstCombo = orderCombos[0];
                  const machineIdn = firstCombo ? resolveComboMachine(firstCombo.machine) : null;
                  const reportSnapshot: SoTronSavedReport = {
                    id: editingId || '',
                    chi_nhanh: CHI_NHANH_MAC_DINH,
                    ngay,
                    ma_may: machineIdn?.code || (firstCombo?.machine ?? ''),
                    ten_may: machineIdn?.name || (firstCombo?.machine ?? ''),
                    ca: selectedCa || (firstCombo?.ca ?? ''),
                    nhan_su: nhanSuText.trim(),
                    nhan_su_chi_tiet: phanCong,
                    lenh_sx: selectedOrders.map(o => ({ id: o.id, ma_lenh: o.code })),
                    coi_tron_mau: withLanCoi(coiMau, lanCoi.slice(0, numLan), tonPheu),
                    bang_nvl: nvlRows.map(row => {
                      const lan = row.lan.map(parseNum).map(round3);
                      return {
                        material_id: row.material_id,
                        ma_nvl: row.ma_nvl.trim(),
                        ten_nvl: row.ten_nvl.trim(),
                        ten_nvl_sx: row.ten_nvl_sx.trim(),
                        dvt: row.dvt.trim() || 'kg',
                        dinh_muc: row.dinh_muc.trim(),
                        lan,
                        tong: round2(tongSuDungDong(row, spTheoLan)),
                        ...(tongTayHieuLuc(row, spTheoLan) ? { tong_tay: row.tong_tay } : {}),
                        ...(row.gan_sp?.length ? { gan_sp: row.gan_sp } : {}),
                        lenh_sx: row.nguon
                      };
                    }),
                    bang_san_pham: spRows.map(row => toBangSanPhamLine(row, machineMembraneContext(machineRef, machineRef, machines))),
                    bang_hang_loi: loiRows.map(row => ({ ten_loi: row.ten_loi.trim(), so_luong: row.so_luong.trim() })),
                    bang_ban_giao: banGiaoRows.map(dongBanGiaoLuu),
                    tra_kho: traKho,
                    tong_nvl: soTronSummary.tong_nvl,
                    tong_nhap_nvl: tongNhapTrongNgay,
                    tong_sp_co_mang: soTronSummary.tong_sp_co_mang,
                    tong_sp_khong_mang: soTronSummary.tong_sp_khong_mang,
                    tong_loi_hong: soTronSummary.tong_loi_hong,
                    chi_tieu_phan_tram: soTronSummary.chi_tieu_phan_tram,
                    ghi_chu: soTronAccess.canSeeThanhPham ? composeSuCo(suCoMainRows, ghiChu) : ghiChu.trim(),
                    giao_ca_note: giaoCaNoteTinh
                  };
                  setPreviewPhieuGiaoCaReport(reportSnapshot);
                }}
                disabled={nvlRows.length === 0 && spRows.length === 0}
                className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
              >
                <Printer className="h-4 w-4" /> In phiếu giao ca
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-500 hover:bg-slate-50"
              >
                Phiếu mới
              </button>
            </div>
          </section>
          )}
        </div>
      )}

      {previewPhieuGiaoCaReport && (
        <PhieuGiaoCaModal
          open={!!previewPhieuGiaoCaReport}
          report={previewPhieuGiaoCaReport}
          actor={soTronActor}
          onClose={() => setPreviewPhieuGiaoCaReport(null)}
          onSaved={updated => {
            setPreviewPhieuGiaoCaReport(null);
            loadReportToForm(updated);
          }}
        />
      )}
    </div>
  );
}

export default SoTronPanel;

export function SoTronListView({
  onBack,
  onCreate,
  onEdit,
  currentUser
}: {
  onBack: () => void;
  onCreate: () => void;
  onEdit: (report: SoTronSavedReport) => void;
  currentUser?: AuthUser | null;
}) {
  const { khoang, setKhoang, reports, setReports, dangTai: isLoading, loi } = useSoTronTheoKhoang(true);
  const [selectedPhieuGiaoCa, setSelectedPhieuGiaoCa] = useState<SoTronSavedReport | null>(null);
  const [message, setMessage] = useState('');
  const [machines, setMachines] = useState<MachineRow[]>([]);
  const [shiftOptions, setShiftOptions] = useState<{ value: string; label: string }[]>([]);
  const [filterMachine, setFilterMachine] = useState('');
  const [filterCa, setFilterCa] = useState('');
  /** Phạm vi máy của người đăng nhập (null = không giới hạn). */
  const { scope: machineScope } = useMyMachineScope();
  const scopedMachines = useMemo(
    () => filterMachinesByScope(machines, machineScope),
    [machines, machineScope]
  );
  const scopeKeys = useMemo(
    () => buildScopeKeys(machines, machineScope),
    [machines, machineScope]
  );
  // Người chỉ được phân công đúng 1 máy: tự lọc sẵn máy đó khi chưa chọn gì.
  useEffect(() => {
    if (filterMachine || scopedMachines.length !== 1) return;
    setFilterMachine(scopedMachines[0].code || scopedMachines[0].name);
  }, [filterMachine, scopedMachines]);
  const soTronActor = useMemo(() => actorForSoTron(currentUser), [currentUser]);
  const allowDelete = useMemo(() => canDeleteSoTron(soTronActor?.roles), [soTronActor]);

  const load = async () => {
    // Danh mục máy + ca tải riêng, lỗi thì bỏ qua (không làm trắng danh sách).
    try {
      const [machineRes, settingRes] = await Promise.all([
        fetch('/api/danh-sach-may'),
        fetch('/api/cai-dat')
      ]);
      const [machineData, settingData] = await Promise.all([
        machineRes.json().catch(() => ({})),
        settingRes.json().catch(() => ({}))
      ]);
      if (machineRes.ok) {
        try {
          const list = normalizeMachines(machineData).filter(
            m => !m.branch || m.branch === '-' || /phú thọ/i.test(m.branch)
          );
          setMachines(list.length > 0 ? list : normalizeMachines(machineData));
        } catch {
          setMachines([]);
        }
      }
      if (settingRes.ok) {
        try {
          const options = getProductionShiftOptions(normalizeShiftSettings(settingData));
          setShiftOptions(options.length > 0 ? options : STANDARD_SHIFTS.map(s => ({ value: s, label: s })));
        } catch {
          setShiftOptions(STANDARD_SHIFTS.map(s => ({ value: s, label: s })));
        }
      } else {
        setShiftOptions(STANDARD_SHIFTS.map(s => ({ value: s, label: s })));
      }
    } catch {
      setShiftOptions(prev => (prev.length > 0 ? prev : STANDARD_SHIFTS.map(s => ({ value: s, label: s }))));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filteredReports = useMemo(() => {
    return reports.filter(r => {
      if (filterMachine) {
        const m = filterMachine.toLowerCase();
        if (!(r.ma_may?.toLowerCase().includes(m) || r.ten_may?.toLowerCase().includes(m))) return false;
      } else if (scopeKeys.length > 0) {
        // Chưa chọn máy nhưng người này chỉ được phân công một số máy → chỉ hiện máy đó.
        if (!matchesScopeKeys(r.ma_may, scopeKeys) && !matchesScopeKeys(r.ten_may, scopeKeys)) return false;
      }
      if (filterCa && r.ca !== filterCa) return false;
      return true;
    });
  }, [reports, filterMachine, filterCa, scopeKeys]);

  const hasExtraFilter = Boolean(filterMachine || filterCa);
  const clearFilters = () => {
    setFilterMachine('');
    setFilterCa('');
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Xóa sổ trộn này?')) return;
    const res = await fetch(`/api/so-tron/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: soTronAuthHeaders()
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(str(data.error) || 'Không thể xóa sổ trộn.');
      return;
    }
    setReports(prev => prev.filter(r => r.id !== id));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-semibold tracking-tight text-slate-900">
            Danh sách phiếu giao ca
          </h2>
        </div>
        <button
          type="button"
          onClick={onCreate}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Nhập sổ trộn
        </button>
      </div>

      {message && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] font-semibold text-rose-700">
          {message}
        </div>
      )}

      <div className={`${cardClass} p-3`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          <OChonKhoangNgay khoang={khoang} onChange={setKhoang} />
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Lọc theo máy:</label>
            <select value={filterMachine} onChange={e => setFilterMachine(e.target.value)} className={inputClass}>
              <option value="">-- Tất cả máy --</option>
              {scopedMachines.map(m => {
                const value = m.code || m.name;
                const label =
                  m.name && m.code && m.name !== m.code ? `${m.name} (${m.code})` : m.name || m.code;
                return (
                  <option key={m.id || value} value={value}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Lọc theo ca:</label>
            <select value={filterCa} onChange={e => setFilterCa(e.target.value)} className={inputClass}>
              <option value="">-- Tất cả ca --</option>
              {shiftOptions.map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <p className="text-[11.5px] font-semibold text-slate-500">
            {isLoading
              ? 'Đang tải...'
              : `${chuKhoangNgay(khoang)}: ${filteredReports.length} phiếu`}
          </p>
          {hasExtraFilter && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11.5px] font-bold text-slate-600 transition hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" /> Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      <div className={`${cardClass} overflow-hidden`}>
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm font-semibold text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" /> Đang tải danh sách...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="w-24 px-3 py-2">Ngày</th>
                  <th className="w-32 px-3 py-2">Máy</th>
                  <th className="w-20 px-3 py-2">Ca</th>
                  <th className="px-3 py-2">Lệnh SX</th>
                  <th className="px-3 py-2">Nhân sự</th>
                  <th className="w-[300px] px-3 py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center font-semibold text-slate-400">
                      {loi || `${chuKhoangNgay(khoang)} chưa có sổ trộn nào phù hợp.`}
                    </td>
                  </tr>
                )}
                {filteredReports.map(report => (
                  <tr key={report.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-3 py-2 font-bold tabular-nums">{formatNgayVN(report.ngay)}</td>
                    <td className="px-3 py-2 font-semibold">{report.ten_may || report.ma_may}</td>
                    <td className="px-3 py-2">{report.ca}</td>
                    <td className="px-3 py-2 text-slate-600">{report.lenh_sx.map(l => l.ma_lenh).join(', ')}</td>
                    <td className="max-w-[220px] truncate px-3 py-2 text-slate-600">{report.nhan_su}</td>
                    <td className="px-3 py-2">
                      <SoTronRowActions
                        allowDelete={allowDelete}
                        onEdit={() => onEdit(report)}
                        onDelete={() => void handleDelete(report.id)}
                        onPrintGiaoCa={() => setSelectedPhieuGiaoCa(report)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedPhieuGiaoCa && (
        <PhieuGiaoCaModal
          open={!!selectedPhieuGiaoCa}
          report={selectedPhieuGiaoCa}
          actor={soTronActor}
          loadXuatKho={taiXuatKhoChoPhieu}
          onClose={() => setSelectedPhieuGiaoCa(null)}
          onSaved={updated => {
            setReports(prev => prev.map(r => (r.id === updated.id ? updated : r)));
            setSelectedPhieuGiaoCa(updated);
          }}
        />
      )}
    </div>
  );
}

export { PhieuGiaoCaModal } from './PhieuGiaoCaModal';
export { printPhieuGiaoCaSlip } from './printPhieuGiaoCa';

