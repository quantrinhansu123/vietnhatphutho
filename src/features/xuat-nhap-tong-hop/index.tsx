import { NVL_NO_GROUP_LABEL } from '../../utils/nvlGroupCode';
import { useNvlGroupCodeOf } from '../../components/NvlGroupCode';
import { serializeNvlDocument } from '../../utils/nvlDocument';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronDown, ChevronLeft, Home, Loader2, Plus, Printer, RefreshCw, Search, Trash2, X } from 'lucide-react';
import WarehouseSlipPrintModal, { type WarehouseSlipPrintData } from '../../components/WarehouseSlipPrintModal';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import SearchableMultiSelect from '../../components/SearchableMultiSelect';
import { VnCalendarPicker } from '../so-che-do-may';
import {
  formatWarehouseShiftSelection,
  lenhSxInstanceKey,
  normalizeWarehouseProductionOrders,
  parseWarehouseShiftSelection
} from '../phieu-xuat-nhap-kho';
import { resolveDefaultTonDauRef, validateWarehouseShiftsSameLoaiCa } from '../phieu-xuat-nhap-kho/nvlSlipLogic';
import { getProductionShiftOptions, normalizeShiftSettings, shiftNamesMatch } from '../../utils/shiftSettings';
import { compareNormCoverage, orderQuantity, readNormOrderQuantities } from '../../utils/mixingNormCoverage';
import { normalizeMixingProductionOrders } from '../../utils/mixingOrderAutofill';
import { buildMixingNormProductSignals } from '../../utils/mixingNormProductCategories';
import { formatMixingNormSlipName, resolveWorkshopType } from '../../utils/mixingNormAuxiliary';
import { mergeNormMaterialLines, normalizeMaterialKey, parseNormJson } from '../../utils/warehouseNormMerge';
import { convertWarehouseQuantityToKg, formatWarehouseWeightKg, isWarehouseKgUnit } from '../../utils/warehouseWeight';
import { fetchSoTronTonCuoiCaSlot, lookupSoTronPrevTon } from '../../utils/soTronPrevShiftTon';
import type { MaterialOption } from '../san-pham/types';
import { normalizeWarehouseName } from '../kho-hang';
import {
  defaultNguonLoaiForLoaiNhap,
  formatTongHopDate,
  isNhapLaiTheoPhanXuong,
  isNhapCoreWarehouse,
  isNvlWarehouseName,
  isSxRelatedLoaiNhap,
  DOT_SAN_XUAT_OPTIONS,
  formatDotSoLabel,
  isXuatTheoPhanXuong,
  LOAI_NHAP_OPTIONS,
  LOAI_SAN_XUAT_LABEL,
  LOAI_SAN_XUAT_OPTIONS,
  LOAI_XUAT_OPTIONS,
  needsDotSo,
  needsLoaiSanXuat,
  isGranulationOrShreddingFlow,
  normalizeDotSo,
  parseNvlPrice,
  pickNhapCoreWarehouses,
  takePendingTongHopEdit,
  takePendingTongHopMachineReturn,
  takePendingTongHopMode,
  takePendingTongHopProcess,
  takePendingTongHopView,
  xuatDenKind,
  type TongHopHeader,
  type MachineReturnDraft,
  type TongHopMode
} from './model';
import {
  getNvlProcessRecipe,
  listNvlProcessOptions,
  machineNeedsLoaiSanXuat,
  suggestedKhoForPheMa,
  type NvlProcessStep
} from './nvlProcessRecipes';
import { emptyXuatNvlFields, XuatNvlDetail, type XuatNvlLine } from './xuatNvlDetail';
import { NvlPriceSelect } from './NvlPriceSelect';
import { ReturnLotField, useReturnLots } from './ReturnLotField';
import { isReturnLoaiNhap, planPrice } from './returnLots';
import { ChiPhiLineModal } from './ChiPhiLineModal';
import {
  kemDraftError,
  kemDraftFromStored,
  kemStoredFromDraft,
  roundKem,
  sumKemDraft
} from './chiPhiKemTheo';
import { formatMoney, formatMoneyExact, formatMoneyVN, formatNumber, formatQty, parseLocalizedNumber } from '../../utils';

type Mode = TongHopMode;
type Option = { id: string; label: string; kind: 'kho' | 'may' | 'ncc'; vatTu?: boolean; maKho?: string };

type KhoNvlOption = MaterialOption & { tenKho: string; loaiKho: string };

type Line = XuatNvlLine & {
  /** Nhập: kho hoặc nhà cung cấp (nguồn header). Xuất: loại nơi XUẤT ĐẾN của dòng. */
  sourceLoai: 'kho' | 'ncc' | 'may';
  /** Nhập: kho nhập. Xuất: kho/máy/nhà cung cấp xuất đến. */
  khoId: string;
  /** Xuất: loại nguồn riêng từng dòng. */
  srcLoai: 'kho' | 'may';
  /** Xuất: kho/máy nguồn riêng từng dòng. */
  srcId: string;
  ton: number | null;
  /** Liên kết dòng nhập lại trực tiếp từ tab Kiểm tra theo máy. */
  soTronId?: string;
  tonMayNhomKho?: string;
  /** Nhập lại: xác nhận tạo lô mới vì kho chưa có lô nào của NVL. */
  loMoi?: boolean;
};

const emptyLine = (): Line => ({
  ...emptyXuatNvlFields(),
  sourceLoai: 'kho',
  khoId: '',
  srcLoai: 'kho',
  srcId: '',
  ton: null
});

function mapKhoNvlRows(rows: Array<Record<string, unknown>>): KhoNvlOption[] {
  return rows
    .map(row => ({
      id: String(row.id ?? '').trim(),
      groupCode: String(row.ma_nhom ?? '').trim() || NVL_NO_GROUP_LABEL,
      code: String(row.ma_npl ?? '').trim(),
      name: String(row.ten_npl ?? '').trim(),
      unit: String(row.don_vi ?? '').trim(),
      totalWeight: String(row.tong_trong_luong ?? '').trim(),
      productionName: String(row.ten_nvl_sx ?? '').trim(),
      phanLoai: String(row.phan_loai ?? '').trim(),
      nhomVatTuPhu: String(row.nhom_vat_tu_phu ?? row.nhomVatTuPhu ?? '').trim(),
      tenKho: String(row.ten_kho ?? row.warehouse ?? '').trim(),
      loaiKho: String(row.loai_kho ?? '').trim()
    }))
    .filter(row => row.code);
}

/** Chuẩn hóa để so trùng NVL trong phiên: trim + gộp khoảng trắng + không phân biệt hoa thường. */
function normNvlIdentityText(value: string) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}

/** Đúng một kho: tên kho khớp, hoặc ten_kho trống và loai_kho = mã kho. Không lấy cả bảng kho_nvl. */
function materialInWarehouse(item: { tenKho?: string; loaiKho?: string }, ten: string, maKho: string) {
  const rowTen = normalizeWarehouseName(item.tenKho || '');
  const wantTen = normalizeWarehouseName(ten);
  if (!wantTen) return false;
  if (rowTen) return rowTen === wantTen;
  return Boolean(maKho && item.loaiKho && item.loaiKho === maKho);
}

type WarehouseMaterialRef = {
  id?: string;
  code: string;
  name: string;
  productionName?: string;
  unit?: string;
};

function sameWarehouseText(left: string, right: string) {
  return left.trim().toLocaleLowerCase('vi') === right.trim().toLocaleLowerCase('vi');
}

/**
 * Id trên phiếu trộn có thể thuộc kho khác kho đang xuất.
 * Giữ id nếu đúng kho; không thì gắn dòng cùng mã + tên + tên SX trong kho xuất.
 * Không khớp thì bỏ id — ô hiện mã và tên SX, không hiện UUID.
 */
function bindMaterialInWarehouse<T extends {
  materialId: string;
  maHang: string;
  tenHang: string;
  tenSanXuat: string;
  donVi: string;
}>(line: T, pool: WarehouseMaterialRef[]): T {
  const id = line.materialId.trim();
  if (id && pool.some(item => String(item.id || '').trim() === id)) return line;
  const code = line.maHang.trim();
  if (!code || !pool.length) return line;
  const name = line.tenHang.trim();
  const sx = line.tenSanXuat.trim();
  const matches = pool.filter(item => {
    if (!sameWarehouseText(item.code, code)) return false;

    if (sx && !sameWarehouseText(String(item.productionName || ''), sx)) return false;
    return true;
  });
  if (matches.length !== 1) return line;
  const hit = matches[0];
  const nextId = String(hit.id || '').trim();
  if (!nextId) return line;
  return {
    ...line,
    materialId: nextId,
    maHang: hit.code || line.maHang,
    tenHang: hit.name || line.tenHang,
    tenSanXuat: String(hit.productionName || line.tenSanXuat).trim(),
    donVi: String(hit.unit || line.donVi).trim() || line.donVi
  };
}

function warehouseClassFromPhanLoai(value: string): 'nvl_chinh' | 'nvl_phu' | 'chua_phan_loai' {
  const normalized = value
    .trim()
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  if (normalized === 'nvl_phu' || normalized.includes('phu')) return 'nvl_phu';
  if (normalized === 'nvl_chinh' || normalized.includes('chinh')) return 'nvl_chinh';
  return 'chua_phan_loai';
}

function doneOrderStatus(status: string) {
  const normalized = status.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  return normalized === 'hoan thanh' || normalized === 'huy';
}

function todayIso() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Khóa chống ghi trùng; crypto.randomUUID không có khi mở web bằng http trong mạng nội bộ. */
const newSaveKey = () => {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export function TongHopPanel({
  onBack,
  onHome,
  onOpenList,
  viewOnly,
  initialProcessId,
  initialStepId
}: {
  onBack: () => void;
  onHome?: () => void;
  onOpenList?: () => void;
  viewOnly?: boolean;
  initialProcessId?: string;
  initialStepId?: string;
}) {
  const nvlGroupCodeOf = useNvlGroupCodeOf();
  const [mode, setMode] = useState<Mode>('nhap');
  const [ngay, setNgay] = useState(todayIso());
  const [cas, setCas] = useState<string[]>([]);
  const [shiftSettings, setShiftSettings] = useState<ReturnType<typeof normalizeShiftSettings>>([]);
  const fieldClass = viewOnly
    ? 'h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-600 bg-zinc-50'
    : 'h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';
  /** Nhãn dòng trong thông báo: mã tổng · tên sản xuất. */
  const lineLabel = (line: Pick<XuatNvlLine, 'materialId' | 'maHang' | 'tenSanXuat' | 'tenHang'>) => {
    const name = line.tenSanXuat || line.tenHang;
    return [nvlGroupCodeOf(line.materialId, line.maHang, name), name].filter(Boolean).join(' · ') || 'NVL';
  };
  const [warehouses, setWarehouses] = useState<Option[]>([]);
  const [machines, setMachines] = useState<Option[]>([]);
  const [suppliers, setSuppliers] = useState<Option[]>([]);
  const [materials, setMaterials] = useState<KhoNvlOption[]>([]);
  const [products, setProducts] = useState<Array<{ code: string; name: string; unit: string; tenKho: string; totalWeight: string }>>([]);
  const [nguonLoai, setNguonLoai] = useState<'' | 'kho' | 'may' | 'ncc'>('');
  const [nguonId, setNguonId] = useState('');
  /** Kho mặc định cho dòng thêm sau; kho của dòng đã có không thay đổi theo header. */
  const [nhapKhoDefault, setNhapKhoDefault] = useState('');
  const [loaiNhap, setLoaiNhap] = useState('');
  const [loaiXuat, setLoaiXuat] = useState('');
  const [xuatDenLoai, setXuatDenLoai] = useState<'kho' | 'may'>('kho');
  const [xuatDenId, setXuatDenId] = useState('');
  /** Xuất trả NCC: nhà cung cấp nhận hàng (chọn dưới danh sách chi tiết). */
  const [xuatNccId, setXuatNccId] = useState('');
  const [ptdmKeys, setPtdmKeys] = useState<string[]>([]);
  const [orderProductsOpen, setOrderProductsOpen] = useState(false);
  const [ptdmOpen, setPtdmOpen] = useState(false);
  const [ptdmSearch, setPtdmSearch] = useState('');
  const [mixingNorms, setMixingNorms] = useState<Array<Record<string, unknown>>>([]);
  const [coverageOrders, setCoverageOrders] = useState<ReturnType<typeof normalizeMixingProductionOrders>>([]);
  const [productionOrders, setProductionOrders] = useState<ReturnType<typeof normalizeWarehouseProductionOrders>>([]);
  const [loadingNorms, setLoadingNorms] = useState(false);
  const [refreshingCatalog, setRefreshingCatalog] = useState(false);
  const [loadingMaster, setLoadingMaster] = useState(false);
  const ptdmTriggerRef = useRef<HTMLButtonElement | null>(null);
  const ptdmPanelRef = useRef<HTMLDivElement | null>(null);
  const [ptdmMenu, setPtdmMenu] = useState<{ top: number; left: number; width: number } | null>(null);
  const [ghiChu, setGhiChu] = useState('');
  const [nguoiLap, setNguoiLap] = useState('');
  const [nguoiGiao, setNguoiGiao] = useState('');
  const [diaDiem, setDiaDiem] = useState('Phú Thọ');
  const [lyDo, setLyDo] = useState('');
  /** Loại sản xuất (Đặc/Sóng/Rỗng/Nẹp) — lưu cột `phan_xuong`. */
  const [loaiSanXuat, setLoaiSanXuat] = useState('');
  const [dotSo, setDotSo] = useState('');
  const [processId, setProcessId] = useState(initialProcessId || '');
  const [processStepId, setProcessStepId] = useState(initialStepId || '');
  const [tonCuoiRef, setTonCuoiRef] = useState<number | null>(null);
  const [staff, setStaff] = useState<Array<{ id: string; label: string }>>([]);
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [newMaterial, setNewMaterial] = useState({ code: '', name: '', productionName: '', unit: 'kg', warehouseClass: 'nvl_chinh' });
  const [addingMaterial, setAddingMaterial] = useState(false);
  const [chiPhiLineKey, setChiPhiLineKey] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [stockRev, setStockRev] = useState(0);
  const [editingSlipCodes, setEditingSlipCodes] = useState('');
  const [editingCode, setEditingCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [saving, setSaving] = useState(false);
  const saveKey = useRef({ content: '', key: '' });
  const [printSlips, setPrintSlips] = useState<WarehouseSlipPrintData[] | null>(null);
  const [headerOpen, setHeaderOpen] = useState(true);

  /** Tên SX theo mã (ưu tiên snapshot dòng, fallback kho_nvl). */
  function resolveTenSx(maHang: string, snap: string, materialId = '') {
    const direct = String(snap || '').trim();
    if (direct) return direct;
    const id = materialId.trim();
    if (id) {
      const byId = materials.find(item => String(item.id || '').trim() === id);
      if (byId) return String(byId.productionName || '').trim();
    }
    const code = String(maHang || '').trim().toLowerCase();
    if (!code) return '';
    const sameCode = materials.filter(item => String(item.code || '').trim().toLowerCase() === code);
    return sameCode.length === 1 ? String(sameCode[0].productionName || '').trim() : '';
  }

  function srcIsNvl(srcLoai: string, srcId: string) {
    if (srcLoai === 'may') return true;
    const kho = warehouses.find(item => item.id === srcId);
    return kho ? Boolean(kho.vatTu) : true;
  }

  function srcLabel(srcLoai: string, srcId: string) {
    if (!srcId) return '';
    if (srcLoai === 'may') return machines.find(item => item.id === srcId)?.label || srcId;
    return srcId;
  }

  async function loadMasterData(showNotice = false) {
    setLoadingMaster(true);
    try {
      const [khoRes, mayRes, nccRes, caRes, nvlRes, spRes, nsRes] = await Promise.all([
        fetch('/api/quan-ly-kho').then(r => r.json()).catch(() => ({})),
        fetch('/api/danh-sach-may').then(r => r.json()).catch(() => ({})),
        fetch('/api/nha-cung-cap').then(r => r.json()).catch(() => ({})),
        fetch('/api/cai-dat').then(r => r.json()).catch(() => ({})),
        fetch('/api/kho-nvl').then(r => r.json()).catch(() => ({})),
        fetch('/api/nhap-kho').then(r => r.json()).catch(() => ({})),
        fetch('/api/nhan-su?format=groups&scope=all').then(r => r.json()).catch(() => ({}))
      ]);
      const khoRows = Array.isArray(khoRes.records) ? khoRes.records : [];
      setWarehouses(
        khoRows
          .map((row: Record<string, unknown>) => {
            const ten = String(row.ten_kho ?? '').trim();
            return ten ? { id: ten, label: ten, kind: 'kho' as const, vatTu: isNvlWarehouseName(ten) || isNhapCoreWarehouse(ten), maKho: String(row.ma_kho ?? '').trim() } : null;
          })
          .filter(Boolean) as Option[]
      );
      const mayRows = Array.isArray(mayRes.machines) ? mayRes.machines : [];
      setMachines(
        mayRows
          .map((row: Record<string, unknown>) => {
            const id = String(row.ma_may ?? '').trim();
            const ten = String(row.ten_may ?? '').trim();
            return id ? { id, label: ten ? `${id} — ${ten}` : id, kind: 'may' as const, vatTu: true } : null;
          })
          .filter(Boolean) as Option[]
      );
      const nccRows = Array.isArray(nccRes.suppliers) ? nccRes.suppliers : Array.isArray(nccRes.records) ? nccRes.records : [];
      setSuppliers(
        nccRows
          .map((row: Record<string, unknown>) => {
            const id = String(row.ma_nha_cung_cap ?? row.id ?? '').trim();
            const ten = String(row.ten_nha_cung_cap ?? '').trim();
            return id ? { id, label: ten ? `${id} — ${ten}` : id, kind: 'ncc' as const } : null;
          })
          .filter(Boolean) as Option[]
      );
      setShiftSettings(normalizeShiftSettings(caRes));
      const nvlRows = Array.isArray(nvlRes.materials) ? nvlRes.materials : Array.isArray(nvlRes.records) ? nvlRes.records : [];
      setMaterials(mapKhoNvlRows(nvlRows));
      const spRows = Array.isArray(spRes.records) ? spRes.records : [];
      setProducts(
        spRows
          .filter((row: Record<string, unknown>) => !String(row.ma_may ?? '').trim())
          .map((row: Record<string, unknown>) => ({
            code: String(row.ma_sp ?? '').trim(),
            name: String(row.ten_sp ?? '').trim(),
            unit: String(row.don_vi ?? '').trim(),
            tenKho: String(row.ten_kho ?? '').trim(),
            totalWeight: String(row.trong_luong_kg_mot_sp ?? row.tong_trong_luong ?? '').trim()
          }))
          .filter((row: { code: string }) => row.code)
      );
      const branches = Array.isArray(nsRes.branches) ? nsRes.branches : [];
      const people = new Map<string, { id: string; label: string }>();
      for (const branch of branches) {
        const departments = Array.isArray(branch?.departments) ? branch.departments : [];
        for (const department of departments) {
          const departmentName = String(department?.name || '')
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
          if (!/(?:^|[^a-z0-9])kho(?:$|[^a-z0-9])/.test(departmentName)) continue;
          const members = Array.isArray(department?.members) ? department.members : [];
          for (const member of members) {
            const name = String(member?.name || '').trim();
            const status = String(member?.status || '').trim();
            if (!name || status !== 'Đang làm') continue;
            const code = String(member?.code || name).trim();
            people.set(code, { id: name, label: code && code !== name ? `${code} — ${name}` : name });
          }
        }
      }
      setStaff([...people.values()].sort((a, b) => a.label.localeCompare(b.label, 'vi')));
      if (showNotice) setInfo('Đã tải lại danh mục kho / máy / NVL / nhân sự.');
    } finally {
      setLoadingMaster(false);
    }
  }

  useEffect(() => {
    void loadMasterData(false);
  }, []);

  function patchLine(index: number, patch: Partial<Line>) {
    setLines(current => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  function moveNhapLineToKho(line: Line, khoId: string): Line {
    if (line.khoId === khoId) return line;
    return {
      ...line,
      khoId,
      ...(mode === 'nhap' ? { sourceInboundLineId: '', sourceInboundSlipCode: '', loMoi: false } : {}),
      ton: null
    };
  }

  function selectDefaultNhapKho(value: string) {
    // Phiếu mới có sẵn một dòng trống: chọn kho lần đầu thì điền cho dòng này.
    // Những lần đổi sau chỉ ảnh hưởng các dòng được thêm tiếp theo.
    if (!nhapKhoDefault && value) {
      setLines(current => current.length === 1 && !current[0].khoId && !current[0].maHang.trim()
        ? [{ ...current[0], khoId: value }]
        : current);
    }
    setNhapKhoDefault(value);
  }

  async function refreshTon(index: number, line: Line) {
    // Tồn theo NGUỒN từng dòng (xuất) hoặc nguồn header (nhập).
    const srcLoai = mode === 'xuat' ? line.srcLoai : nguonLoai;
    const srcId = mode === 'xuat' ? line.srcId : nguonId;
    if (!line.maHang || !srcId) {
      patchLine(index, { ton: null });
      return;
    }
    const nvl = srcLoai === 'may' || srcIsNvl(srcLoai, srcId);
    const params = new URLSearchParams({ ma_hang: line.maHang, catalog: nvl ? 'nvl' : 'san_pham' });
    if (srcLoai === 'may') params.set('ma_may', srcId);
    else params.set('ten_kho', srcId);
    const res = await fetch(`/api/xuat-nhap-tong-hop/ton?${params.toString()}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const ton = Number(data.ton) || 0;
      // Nguồn kho: mirror tồn sổ sang tồn đầu khi chưa sửa tay (đích máy lấy từ sổ trộn).
      const patch: Partial<Line> = { ton };
      const destKindNow = xuatDenKind(loaiXuat);
      const destMay = destKindNow === 'may' || destKindNow === 'may-ptdm' || (destKindNow === 'flex' && xuatDenLoai === 'may');
      if (mode === 'xuat' && srcLoai === 'kho' && !destMay && !line.tonDauDirty && line.tonDau === null) {
        patch.tonDau = ton;
      }
      patchLine(index, patch);
    }
  }

  const allShifts = [...cas, ...lines.map(line => line.caDong).filter(Boolean)];
  const shiftError = validateWarehouseShiftsSameLoaiCa(allShifts, shiftSettings);
  const destKind = xuatDenKind(loaiXuat);
  const headerMay = mode === 'xuat' && (destKind === 'may' || destKind === 'may-ptdm' || (destKind === 'flex' && xuatDenLoai === 'may'))
    ? xuatDenId
    : '';
  const lineMayDest = Boolean(headerMay);
  const warning = '';

  // Tồn đầu ca từng dòng: nguồn máy → tồn cuối đúng ô (ngày dòng, ca dòng, máy nguồn) trong sổ trộn.
  const tonDauFingerprint = mode === 'xuat'
    ? `${headerMay}|${lines.map(line => `${line.key}|${line.maHang}|${line.materialId}|${line.ngayDong}|${line.caDong}|${line.srcId}|${ngay}|${cas.join(',')}`).join(';;')}`
    : '';
  useEffect(() => {
    if (mode !== 'xuat' || !lineMayDest) return;
    const shiftRows = getProductionShiftOptions(shiftSettings);
    const tonDefault = resolveDefaultTonDauRef(ngay, cas[0] || '', shiftRows, shiftSettings);
    const jobs: Array<{ key: string; maHang: string; materialId: string; may: string; ngay: string; ca: string }> = [];
    for (const line of lines) {
      const may = headerMay;
      if (!may || !line.maHang.trim() || line.tonDauDirty) continue;
      const lineNgay = line.ngayDong || tonDefault.ngay || ngay;
      const lineCa = line.caDong || tonDefault.ca || cas[0] || '';
      if (!lineNgay || !lineCa) continue;
      jobs.push({ key: line.key, maHang: line.maHang.trim(), materialId: line.materialId, may, ngay: lineNgay, ca: lineCa });
    }
    if (jobs.length === 0) return;
    let alive = true;
    const controller = new AbortController();
    void (async () => {
      const slotCache = new Map<string, Map<string, number>>();
      const fetchSlot = async (ngayV: string, caV: string, may: string) => {
        const cacheKey = `${ngayV}||${caV}||${may}`.toLowerCase();
        const cached = slotCache.get(cacheKey);
        if (cached) return cached;
        try {
          const result = await fetchSoTronTonCuoiCaSlot({
            ngay: ngayV,
            ca: caV,
            maMay: may,
            tenMay: may,
            shiftOptions: [],
            signal: controller.signal
          });
          slotCache.set(cacheKey, result.tonByMaterialKey);
          return result.tonByMaterialKey;
        } catch {
          const empty = new Map<string, number>();
          slotCache.set(cacheKey, empty);
          return empty;
        }
      };
      const tonByKey = new Map<string, number | undefined>();
      for (const job of jobs) {
        const map = await fetchSlot(job.ngay, job.ca, job.may);
        tonByKey.set(job.key, lookupSoTronPrevTon(map, job.materialId, job.maHang));
      }
      if (!alive) return;
      setLines(current => {
        let changed = false;
        const next = current.map(line => {
          if (!tonByKey.has(line.key) || line.tonDauDirty) return line;
          const ton = tonByKey.get(line.key);
          if (ton === undefined || line.tonDau === ton) return line;
          changed = true;
          return { ...line, tonDau: ton };
        });
        return changed ? next : current;
      });
    })();
    return () => {
      alive = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, lineMayDest, ngay, tonDauFingerprint, shiftSettings]);

  function resetLines() {
    setLines([emptyLine()]);
    setChiPhiLineKey(null);
    setEditingId(null);
    setEditingSlipCodes('');
    setEditingCode('');
    setNguonLoai('');
    setNguonId('');
    setNhapKhoDefault('');
    setCas([]);
    setLoaiNhap('');
    setLoaiXuat('');
    setXuatDenLoai('kho');
    setXuatDenId('');
    setXuatNccId('');
    setPtdmKeys([]);
    setOrderProductsOpen(false);
    setNguoiLap('');
    setNguoiGiao('');
    setDiaDiem('Phú Thọ');
    setLyDo('');
    setGhiChu('');
    setLoaiSanXuat('');
    setDotSo('');
    setTonCuoiRef(null);
    setError('');
  }

  function exportDestination() {
    const kind = xuatDenKind(loaiXuat);
    if (kind === 'ncc') return { loai: 'ncc' as const, id: xuatNccId };
    // Deprecated: phiếu cũ «Xuất theo phân xưởng» — UI mới không tạo mới kiểu này.
    if (kind === 'phan-xuong') return { loai: 'phan_xuong' as const, id: loaiSanXuat.trim() };
    if (kind === 'may' || kind === 'may-ptdm') return { loai: 'may' as const, id: xuatDenId };
    return { loai: xuatDenLoai, id: xuatDenId };
  }

  /**
   * Dòng xuất vắt nhiều lô: hiển thị 1 dòng giá trung bình, nhưng lưu tách mỗi lô 1 dòng
   * (đúng SL + đúng giá lô để trừ tồn theo lô). Tổng tiền bằng SL × giá trung bình.
   * Nếu người dùng gõ tay giá khác giá trung bình thì giữ giá tay cho mọi dòng tách.
   */
  function splitLinesByLot(source: Line[]): Line[] {
    return source.flatMap(line => {
      const allocs = line.lotAllocs || [];
      if (line.srcLoai === 'may' || allocs.length < 2) return [line];
      const qty = parseLocalizedNumber(line.soLuong);
      const total = allocs.reduce((sum, item) => sum + item.qty * item.donGia, 0);
      const allocated = allocs.reduce((sum, item) => sum + item.qty, 0);
      const avgText = formatMoneyVN(allocated > 0 ? total / allocated : 0, 0);
      const manual = line.donGia.trim() !== '' && line.donGia.trim() !== avgText;
      const slCt = parseLocalizedNumber(line.slCt);
      return allocs.map((alloc, allocIndex) => ({
        ...line,
        key: `${line.key}-lot${allocIndex}`,
        soLuong: String(alloc.qty),
        slCt: Number.isFinite(slCt) && Number.isFinite(qty) && qty > 0
          ? String(Math.round(slCt * (alloc.qty / qty) * 1000) / 1000)
          : line.slCt,
        donGia: manual ? line.donGia : String(alloc.donGia),
        sourceInboundLineId: alloc.id,
        sourceInboundSlipCode: alloc.maPhieu,
        lotAllocs: [],
        chiPhiKemTheo: allocIndex === 0 ? line.chiPhiKemTheo : []
      }));
    });
  }

  function buildPayload() {
    const isSupplierInbound = mode === 'nhap' && loaiNhap === 'Nhập kho từ Nhà cung cấp';
    const payloadCaList = isSupplierInbound ? [] : cas;
    const tonRef = resolveDefaultTonDauRef(ngay, payloadCaList[0] || '', getProductionShiftOptions(shiftSettings), shiftSettings);
    const payloadLines = mode === 'xuat' ? lines.filter(line => line.maHang.trim()) : lines;
    const dest = mode === 'xuat' ? exportDestination() : { loai: '' as const, id: '' };
    const isReturn = mode === 'nhap' && isReturnLoaiNhap(loaiNhap);
    return {
      loai: mode,
      ngay,
      ca: formatWarehouseShiftSelection(payloadCaList),
      ca_list: payloadCaList,
      // Xuất: nguồn nằm trên từng dòng (src_*), header để trống, BE tự suy nguồn chung.
      nguon_loai: mode === 'nhap' && nguonId ? nguonLoai : null,
      nguon_id: mode === 'nhap' && nguonId ? nguonId : null,
      dich_loai: null,
      dich_id: null,
      loai_nhap: mode === 'nhap' ? loaiNhap : null,
      loai_xuat: mode === 'xuat' ? loaiXuat : null,
      nguoi_lap: nguoiLap,
      nguoi_giao: nguoiGiao,
      dia_diem: diaDiem,
      ly_do: lyDo,
      ghi_chu: ghiChu,
      dot_san_xuat_id: null,
      // Đợt chỉ theo dõi ở xuất NVL cho sản xuất; phiếu nhập không có đợt.
      dot_so: needsDotSo(mode, loaiXuat) ? normalizeDotSo(dotSo) || null : null,
      phan_xuong: mode === 'nhap' && (
        isGranulationOrShreddingFlow(loaiNhap) ||
        (nguonLoai === 'may' && isGranulationOrShreddingFlow(machines.find(item => item.id === nguonId)?.label || ''))
      ) ? null : loaiSanXuat || null,
      phieu_xuat_goc_id: null,
      phieu_xuat_goc_ma: null,
      lines: (mode === 'xuat' ? splitLinesByLot(payloadLines) : payloadLines).map((line, lineIndex) => ({
        ma_hang: line.maHang,
        material_id: line.materialId,
        loai_danh_muc: (mode === 'xuat' ? srcIsNvl(line.srcLoai, line.srcId) : warehouses.find(kho => kho.id === line.khoId)?.vatTu !== false) ? 'kho_nvl' : 'san_pham',
        ...((mode === 'xuat' ? !srcIsNvl(line.srcLoai, line.srcId) : warehouses.find(kho => kho.id === line.khoId)?.vatTu === false) ? { ten_hang: line.tenHang } : {}),
        ten_nvl_sx: resolveTenSx(line.maHang, line.tenSanXuat, line.materialId),
        ghi_chu_dong: mode === 'nhap' && nguonLoai === 'ncc' ? String(line.lineNote || '').trim() || null : null,
        don_vi: line.donVi,
        so_luong: line.soLuong,
        don_gia: isReturn && !line.donGia.trim() ? '0' : line.donGia,
        quy_doi_kg: lineWeight(line),
        phan_loai_nvl: line.warehouseClass,
        ...(mode === 'xuat'
          ? {
            src_loai: line.srcLoai === 'may' ? 'may' : 'kho',
            src_id: line.srcId,
            src_ten: line.srcLoai === 'may'
              ? (machines.find(item => item.id === line.srcId)?.label || line.srcId)
              : line.srcId,
            ngay_dong: line.ngayDong || tonRef.ngay || ngay,
            ca_dong: line.caDong || tonRef.ca || cas[0] || '',
            ...(line.tonDau !== null ? { ton_dau_ca: line.tonDau } : {}),
            so_luong_ct: line.slCt,
            nhom_vthh: line.nhomVthh,
            ...(line.normPerKg ? { norm_kg_per_unit: line.normPerKg } : {}),
            ...(line.srcLoai !== 'may' && line.sourceInboundLineId
              ? {
                id_dong_nhap_nguon: line.sourceInboundLineId,
                sourceInboundLineId: line.sourceInboundLineId,
                ma_phieu_nhap_nguon: line.sourceInboundSlipCode,
                sourceInboundSlipCode: line.sourceInboundSlipCode
              }
              : {}),
            ...(line.imageUrl ? { link_anh_can_thuc_te: line.imageUrl } : {}),
            ...(line.imagePublicId ? { link_anh_can_thuc_te_public_id: line.imagePublicId } : {})
          }
          : {}),
        ...(isReturn && line.sourceInboundLineId ? { id_dong_nhap_nguon: line.sourceInboundLineId } : {}),
        ...(isReturn && line.loMoi ? { lo_moi: true } : {}),
        kho_dong: mode === 'xuat' ? (dest.loai === 'kho' ? dest.id : '') : line.khoId,
        dich_dong_loai: mode === 'xuat' ? dest.loai : '',
        dich_dong_id: mode === 'xuat' ? dest.id : '',
        chi_phi_kem_theo: kemStoredFromDraft(line.chiPhiKemTheo),
        ...(line.soTronId ? {
          so_tron_id: line.soTronId,
          ...(line.tonMayNhomKho ? { ton_may_nhom_kho: line.tonMayNhomKho } : {}),
          ngay_dong: ngay,
          ca_dong: cas[0] || ''
        } : {})
      }))
    };
  }

  async function onSave() {
    setError('');
    setInfo('');
    const isSupplierInbound = mode === 'nhap' && loaiNhap === 'Nhập kho từ Nhà cung cấp';
    const linkedMachineReturn = mode === 'nhap' && lines.some(line => Boolean(line.soTronId));
    if (linkedMachineReturn && !['Nhập lại từ máy giữa đợt', 'Nhập lại từ máy cuối đợt'].includes(loaiNhap)) {
      setError('Chọn loại nhập lại: Giữa đợt hoặc Cuối đợt.');
      return;
    }
    if (linkedMachineReturn) {
      // Dòng trả về lô lấy giá của lô; chỉ lô mới và dòng phiếu cũ mới cần tự nhập giá.
      const invalidPriceLine = lines.find((line, index) => {
        if (returnLots.lines[index]?.plan?.allocs.length) return false;
        const price = parseNvlPrice(line.donGia);
        return !line.donGia.trim() || !Number.isFinite(price) || price < 0;
      });
      if (invalidPriceLine) {
        setError(`Dòng ${lineLabel(invalidPriceLine)}: nhập đơn giá hợp lệ trước khi lưu.`);
        return;
      }
    }
    if (!isSupplierInbound && cas.length && shiftError) {
      setError(shiftError);
      return;
    }
    if (returnActive && returnLots.loading) {
      setError('Đang tìm lô đã xuất cho máy, chờ một chút rồi lưu lại.');
      return;
    }
    if (returnActive) {
      const unresolved = lines.findIndex((line, index) => !keepsOwnLot(line) && returnLots.lines[index]?.plan?.problem);
      if (unresolved >= 0) {
        setError(`${lineLabel(lines[unresolved])}: chọn lô nhận hàng trả trước khi lưu.`);
        return;
      }
      const newLot = lines.find(line => line.loMoi && !line.donGia.trim());
      if (newLot) {
        setError(`${lineLabel(newLot)}: nhập đơn giá cho lô mới.`);
        return;
      }
    }
    if (mode === 'nhap' && isSxRelatedLoaiNhap(loaiNhap) && nguonLoai === 'kho') {
      setError('Loại nhập này lấy hàng từ máy: đặt Nguồn nhập = Máy và chọn máy nguồn.');
      return;
    }
    if (mode === 'nhap' && nguonLoai === 'kho' && !nguonId) {
      setError('Nguồn nhập là Kho: chọn 1 kho nguồn (không để trống).');
      return;
    }
    if (mode === 'nhap') {
      const missingKho = lines.some(line => !line.khoId);
      if (missingKho) {
        setError('Mỗi dòng cần chọn kho NVL.');
        return;
      }
    }
    if (mode === 'nhap' && isSxRelatedLoaiNhap(loaiNhap)) {
      const foldedNhap = loaiNhap.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
      const isGeneralScrapInbound = foldedNhap.includes('nhap phe cua cac may song rong dac');
      const sourceMachine = nguonLoai === 'may' ? machines.find(item => item.id === nguonId) : undefined;
      const sourceMachineLabel = sourceMachine ? machineChoiceLabel(sourceMachine) : '';
      const isGranulationOrShreddingInbound =
        isGranulationOrShreddingFlow(sourceMachineLabel) ||
        (!isGeneralScrapInbound && isGranulationOrShreddingFlow(loaiNhap));
      if (!isGranulationOrShreddingInbound && !loaiSanXuat.trim()) {
        setError(`Chọn ${LOAI_SAN_XUAT_LABEL} (Đặc / Sóng / Rỗng / Nẹp) cho phiếu nhập SX.`);
        return;
      }
      if ((foldedNhap.includes('nhap lai') || foldedNhap.includes('phe')) && (nguonLoai !== 'may' || !nguonId)) {
        setError('Chọn Máy trong Nguồn nhập cho phiếu nhập lại / phế.');
        return;
      }
      if (foldedNhap.includes('phe')) {
        for (const line of lines) {
          const ma = line.maHang.trim();
          if (!ma || !line.khoId) continue;
          const suggested = suggestedKhoForPheMa(ma);
          if (!suggested) continue;
          const khoLabel =
            warehouses.find(item => item.id === line.khoId)?.label ||
            nhapCoreWarehouses.find(item => item.id === line.khoId)?.label ||
            line.khoId;
          const fold = (s: string) =>
            s
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/đ/g, 'd')
              .replace(/\s+/g, ' ')
              .trim();
          if (fold(khoLabel) !== fold(suggested)) {
            setError(`${lineLabel(line)}: kho nhập phải là ${suggested} (quy tắc phế SX).`);
            return;
          }
        }
      }
    }
    if (mode === 'xuat') {
      if (!loaiXuat.trim()) {
        setError('Chọn loại xuất.');
        return;
      }
      if (needsDotSo(mode, loaiXuat) && !normalizeDotSo(dotSo)) {
        setError('Chọn đợt sản xuất (Đợt 1 – Đợt 10) cho phiếu xuất NVL sản xuất.');
        return;
      }
      const mayLabel =
        destKind === 'may' || destKind === 'may-ptdm'
          ? machines.find(item => item.id === xuatDenId)?.label || ''
          : '';
      const isGranulationOrShredding =
        isGranulationOrShreddingFlow(loaiXuat) || isGranulationOrShreddingFlow(mayLabel);
      if (needsLoaiSanXuat('xuat', '', loaiXuat) && !isGranulationOrShredding && !loaiSanXuat.trim()) {
        setError(`Chọn ${LOAI_SAN_XUAT_LABEL} (Đặc / Sóng / Rỗng).`);
        return;
      }
      if (mayLabel && machineNeedsLoaiSanXuat(mayLabel) && !isGranulationOrShredding && !loaiSanXuat.trim()) {
        setError(`Máy «${mayLabel}» cần chọn ${LOAI_SAN_XUAT_LABEL} (vd. Đặc hoặc Sóng).`);
        return;
      }
      if (destKind === 'phan-xuong') {
        setError('Loại «Xuất theo phân xưởng» đã ngừng dùng. Chọn «Xuất theo máy» và chọn Loại sản xuất.');
        return;
      }
      const dest = exportDestination();
      if (!dest.id) {
        setError(
          destKind === 'may-ptdm'
            ? 'Tick phiếu trộn định mức để lấy máy xuất đến.'
            : destKind === 'ncc'
              ? 'Chọn nhà cung cấp xuất đến.'
              : destKind === 'phan-xuong'
                ? 'Chọn xuất đến phân xưởng (Đặc / Sóng / Rỗng / Nẹp).'
                : 'Chọn xuất đến.'
        );
        return;
      }
      const filled = lines.filter(line => line.maHang.trim());
      if (filled.some(line => !line.srcId)) {
        setError('Mỗi dòng cần chọn xuất từ.');
        return;
      }
      if (filled.some(line => (line.srcLoai === 'may' ? 'may' : 'kho') === dest.loai && line.srcId === dest.id)) {
        setError('Xuất từ và xuất đến phải khác nhau.');
        return;
      }
      if (!filled.length) {
        setError('Nhập ít nhất một dòng NVL.');
        return;
      }
      for (let i = 0; i < filled.length; i += 1) {
        const line = filled[i];
        const qty = parseLocalizedNumber(line.soLuong);
        if (!Number.isFinite(qty) || qty <= 0) {
          setError(`Dòng ${lineLabel(line)}: nhập SL thực lớn hơn 0.`);
          return;
        }
        if (line.srcLoai !== 'may') {
          // Tồn đầu kỳ không có lô/giá FIFO; vẫn cho xuất theo số tồn kho tổng hợp.
          // API sẽ kiểm tra tồn gồm tồn đầu kỳ và các phiếu nhập/xuất trước khi ghi.
          if (line.sourceInboundLineId && line.lotTonCon !== null && qty > line.lotTonCon + 1e-9) {
            setError(
              `${lineLabel(line)}: SL ${formatQty(qty)} vượt tồn khả dụng ${formatQty(line.lotTonCon)}.`
            );
            return;
          }
        }
        // Tồn đầu ca không bắt buộc (để trống thì không gửi ton_dau_ca).
        // Tạm thời không bắt buộc ảnh số cân thực tế. Bật lại khi cần chụp trước khi lưu.
      }
    }
    if (mode === 'xuat') {
      for (const line of lines) {
        const qty = parseLocalizedNumber(line.soLuong);
        if (line.ton !== null && qty > line.ton + 1e-9) {
          setError(`${lineLabel(line)}: số lượng ${formatQty(qty)} vượt tồn ${line.ton === null ? '—' : formatQty(line.ton)}.`);
          return;
        }
      }
    }
    {
      const costLines = lines.filter(line => line.maHang.trim());
      for (const line of costLines) {
        const kemError = kemDraftError(lineLabel(line), line.chiPhiKemTheo);
        if (kemError) {
          setError(kemError);
          return;
        }
      }
    }
    setSaving(true);
    try {
      const payload = buildPayload();
      // Bấm Lưu lại với nội dung y hệt thì dùng lại khóa cũ: phiếu đã ghi rồi thì server không ghi thêm.
      const content = JSON.stringify(payload);
      if (saveKey.current.content !== content) saveKey.current = { content, key: newSaveKey() };
      const res = await fetch(editingId ? `/api/xuat-nhap-tong-hop/${editingId}` : '/api/xuat-nhap-tong-hop', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: serializeNvlDocument({ ...payload, request_key: saveKey.current.key }, 'warehouse')
      }).catch(() => null);
      const data = res ? await res.json().catch(() => null) : null;
      if (!res?.ok || !data) {
        setError(data?.error || 'Máy chủ không phản hồi kịp nên chưa rõ phiếu đã lưu hay chưa. Giữ nguyên nội dung và bấm Lưu phiếu lại, hệ thống sẽ không ghi trùng.');
        return;
      }
      saveKey.current = { content: '', key: '' };
      setStockRev(current => current + 1);
      const saved = data.record as TongHopHeader | null | undefined;
      const code = String(saved?.ma_phieu_chung || editingCode || '').trim();
      if (editingId) {
        if (saved?.id) setEditingId(saved.id);
        setEditingSlipCodes(String(saved?.ma_phieu_xuat || ''));
        if (code) setEditingCode(code);
        setInfo(`Đã cập nhật phiếu ${code || 'này'}.`);
      } else {
        setInfo(code ? `Đã ghi phiếu ${code}.` : 'Đã ghi phiếu.');
        resetLines();
      }
    } finally {
      setSaving(false);
    }
  }

  function loadRecord(row: TongHopHeader) {
    setMode(row.loai);
    setEditingId(row.id);
    setEditingSlipCodes(row.ma_phieu_xuat || '');
    setEditingCode(row.ma_phieu_chung || '');
    setNgay(String(row.ngay || '').slice(0, 10));
    setCas(row.loai === 'nhap' && row.loai_nhap === 'Nhập kho từ Nhà cung cấp' ? [] : parseWarehouseShiftSelection(row.ca || ''));
    setLoaiNhap(row.loai_nhap || '');
    setNguonLoai(
      row.loai === 'nhap'
        ? row.nguon_loai === 'ncc'
          ? 'ncc'
          : row.nguon_loai === 'may'
            ? 'may'
            : row.nguon_id
              ? 'kho'
              : ''
        : ''
    );
    setNguonId(row.loai === 'nhap' ? row.nguon_id || '' : '');
    setLoaiXuat(row.loai_xuat || '');
    const detail = Array.isArray(row.chi_tiet) ? row.chi_tiet : [];
    const first = (detail[0] || {}) as Record<string, unknown>;
    setNhapKhoDefault(row.loai === 'nhap'
      ? String(first.kho_dong_id || first.kho_dong_ten || (row.nguon_loai === 'kho' ? row.nguon_id : '') || '')
      : '');
    const firstDestKind = String(
      first.dich_dong_loai
      || row.dich_loai
      || (first.nguon_dong_loai === 'may' ? 'may' : 'kho')
    );
    const firstDestId = String(first.dich_dong_id || first.kho_dong_id || first.kho_dong_ten || first.nguon_dong_id || '');
    const isPhanXuongDest = firstDestKind === 'phan_xuong' || isXuatTheoPhanXuong(row.loai_xuat || '');
    setXuatDenLoai(firstDestKind === 'may' ? 'may' : 'kho');
    setXuatDenId(row.loai === 'xuat' && firstDestKind !== 'ncc' && !isPhanXuongDest ? firstDestId : '');
    setXuatNccId(
      row.loai === 'xuat' && (firstDestKind === 'ncc' || String(row.dich_loai || '') === 'ncc')
        ? String(firstDestKind === 'ncc' ? firstDestId : row.dich_id || '')
        : ''
    );
    setPtdmKeys([]);
    setOrderProductsOpen(false);
    setNguoiLap(row.nguoi_lap || '');
    setNguoiGiao(row.nguoi_giao || '');
    setDiaDiem(row.dia_diem || 'Phú Thọ');
    setLyDo(row.ly_do || '');
    setGhiChu(row.ghi_chu || '');
    setLoaiSanXuat(
      row.phan_xuong
      || (isPhanXuongDest ? firstDestId || String(row.dich_id || '') : '')
      || ''
    );
    setDotSo(normalizeDotSo(row.dot_so || ''));
    setTonCuoiRef(null);
    // Phiếu cũ: nguồn chung ở header (nguon_loai/nguon_id), đích-may nằm trong hack nguon_dong_*.
    const legacySrcLoai = row.nguon_loai === 'may' ? 'may' : 'kho';
    const legacySrcId = String(row.nguon_id || '');
    setLines(
      detail.length
        ? detail.map(item => {
          const lineMay = String(item.dich_dong_loai || '') === 'may'
            || (!item.dich_dong_loai && item.nguon_dong_loai === 'may');
          const destId = lineMay
            ? String(item.dich_dong_id || item.nguon_dong_id || '')
            : row.loai === 'nhap'
              ? String(item.kho_dong_id || item.kho_dong_ten || '')
              : String(item.kho_dong_id || item.kho_dong_ten || (String(item.dich_dong_loai || '') === 'kho' ? item.dich_dong_id : '') || '');
          const hasSrc = String(item.src_loai || '') === 'kho' || String(item.src_loai || '') === 'may';
          const tonDauRaw = Number(String(item.ton_dau_ca ?? ''));
          return {
            ...emptyLine(),
            sourceLoai: lineMay ? 'may' : 'kho',
            khoLoai: lineMay ? 'may' : 'kho',
            khoId: destId,
            srcLoai: hasSrc ? (String(item.src_loai) as 'kho' | 'may') : legacySrcLoai,
            srcId: hasSrc ? String(item.src_id || '') : legacySrcId,
            ngayDong: String(item.ngay_dong || ''),
            caDong: String(item.ca_dong || ''),
            tonDau: Number.isFinite(tonDauRaw) ? tonDauRaw : null,
            // Dòng đã có tồn đầu thì giữ, không cho auto ghi đè khi sửa.
            tonDauDirty: Number.isFinite(tonDauRaw),
            tenSanXuat: String(item.ten_nvl_sx || ''),
            lineNote: String(item.ghi_chu_dong || item.lineNote || ''),
            materialId: String(item.material_id || ''),
            maHang: String(item.ma_hang || ''),
            tenHang: String(item.ten_hang || ''),
            donVi: String(item.don_vi || ''),
            soLuong: fmtQtyLoad(item.so_luong),
            donGia: fmtMoneyLoad(item.don_gia),
            warehouseClass: String(item.phan_loai_nvl || '') === 'nvl_chinh' || String(item.phan_loai_nvl || '') === 'nvl_phu'
              ? String(item.phan_loai_nvl) as 'nvl_chinh' | 'nvl_phu'
              : 'chua_phan_loai',
            slCt: fmtQtyLoad(item.so_luong_ct),
            nhomVthh: String(item.nhom_vthh || ''),
            normPerKg: Number(item.norm_kg_per_unit) > 0 ? Number(item.norm_kg_per_unit) : undefined,
            imageUrl: String(item.link_anh_can_thuc_te || ''),
            imagePublicId: String(item.link_anh_can_thuc_te_public_id || ''),
            sourceInboundLineId: String(item.id_dong_nhap_nguon || item.sourceInboundLineId || ''),
            sourceInboundSlipCode: String(item.ma_phieu_nhap_nguon || item.sourceInboundSlipCode || ''),
            savedWithoutLot: !(item.id_dong_nhap_nguon || item.sourceInboundLineId),
            lotTonCon: null,
            loMoi: item.lo_moi === true,
            soTronId: String(item.so_tron_id || ''),
            tonMayNhomKho: String(item.ton_may_nhom_kho || ''),
            chiPhiKemTheo: kemDraftFromStored(item.chi_phi_kem_theo)
          };
        })
        : [emptyLine()]
    );
  }

  /** Nạp Sửa/Xem: hiện số đã ngăn cách trong ô input (rỗng giữ rỗng). */
  function fmtQtyLoad(value: unknown): string {
    if (value === null || value === undefined || String(value).trim() === '') return '';
    const parsed = parseLocalizedNumber(value);
    return Number.isFinite(parsed) ? formatNumber(parsed, 3) : String(value);
  }

  function fmtMoneyLoad(value: unknown): string {
    if (value === null || value === undefined || String(value).trim() === '') return '';
    const parsed = parseLocalizedNumber(value);
    return Number.isFinite(parsed) ? formatMoneyExact(parsed) : String(value);
  }

  const openedEdit = useRef(false);
  useEffect(() => {
    if (openedEdit.current) return;
    openedEdit.current = true;
    const row = takePendingTongHopEdit();
    if (row) loadRecord(row);
    const machineReturnDraft = takePendingTongHopMachineReturn();
    if (!row && machineReturnDraft) {
      const draft: MachineReturnDraft = machineReturnDraft;
      setMode('nhap');
      setNgay(draft.date);
      setCas(draft.shift ? [draft.shift] : []);
      setNguonLoai('may');
      setNguonId(draft.machineId);
      setLoaiNhap('');
      setLoaiSanXuat('');
      setLyDo('');
      setGhiChu('');
      setInfo('Đã điền NVL còn tồn theo Sổ trộn. Chọn loại nhập giữa/cuối đợt, Loại sản xuất, kho nhận và điền số lượng, đơn giá trên phiếu.');
      setLines(draft.lines.map((item, index) => ({
        ...emptyLine(),
        key: `machine-return-${draft.reportId}-${index}`,
        sourceLoai: 'may',
        khoLoai: 'kho',
        khoId: item.suggestedWarehouse,
        srcLoai: 'may',
        srcId: draft.machineId,
        materialId: item.materialId,
        maHang: item.code,
        tenHang: item.name,
        tenSanXuat: item.productionName,
        donVi: item.unit,
        soLuong: '',
        ton: item.available,
        soTronId: draft.reportId
      })));
      setProcessId('');
      setProcessStepId('');
    }
    const pendingMode = takePendingTongHopMode();
    if (!row && !machineReturnDraft && pendingMode) setMode(pendingMode);
    const queuedProcess = takePendingTongHopProcess();
    const pending = machineReturnDraft ? null : queuedProcess || (initialProcessId ? { processId: initialProcessId, stepId: initialStepId } : null);
    if (pending?.processId) {
      setProcessId(pending.processId);
      const recipe = getNvlProcessRecipe(pending.processId);
      const step =
        (pending.stepId && recipe?.steps.find(item => item.id === pending.stepId)) || recipe?.steps[0];
      if (step) {
        setProcessStepId(step.id);
        // Delay one tick so warehouses/machines state may hydrate.
        window.setTimeout(() => applyProcessStep(step), 0);
      }
    }
  }, []);

  const openedView = useRef(false);
  useEffect(() => {
    if (!viewOnly || openedView.current) return;
    openedView.current = true;
    const row = takePendingTongHopView();
    if (row) loadRecord(row);
  }, [viewOnly]);

  /** Nhập lại từ máy: mỗi dòng cộng trả vào lô đã xuất cho máy đó. */
  const returnActive = mode === 'nhap' && !viewOnly && nguonLoai === 'may' && Boolean(nguonId) && isReturnLoaiNhap(loaiNhap);
  /** Dòng của phiếu đã lưu không gắn lô (phiếu cũ, hoặc lô mới đã xác nhận): giữ lô riêng của nó. */
  const keepsOwnLot = (line: Line) => Boolean(editingId && line.savedWithoutLot && !line.sourceInboundLineId);
  const returnLots = useReturnLots(returnActive ? nguonId : '', lines.map(line => ({
    code: keepsOwnLot(line) ? '' : line.maHang,
    productionName: line.tenSanXuat,
    warehouse: line.khoId,
    qty: parseLocalizedNumber(line.soLuong) || 0,
    lotId: line.sourceInboundLineId,
    newLot: Boolean(line.loMoi),
    price: ''
  })), editingId || '', stockRev);
  const returnPrices = returnActive
    ? lines.map((_line, index) => {
      const plan = returnLots.lines[index]?.plan;
      return plan ? planPrice(plan) : null;
    })
    : [];
  const returnPriceKey = JSON.stringify(returnPrices);
  useEffect(() => {
    if (!returnActive) return;
    setLines(current => {
      let changed = false;
      const next = current.map((line, index) => {
        const price = returnPrices[index];
        if (price == null || (line.donGia.trim() && parseNvlPrice(line.donGia) === price)) return line;
        changed = true;
        return { ...line, donGia: formatMoneyExact(price) };
      });
      return changed ? next : current;
    });
  }, [returnActive, returnPriceKey]);

  const nhapKho = warehouses.find(item => item.id === nguonId) || null;

  function lineKind(line: Line): 'nvl' | 'san_pham' {
    if (mode === 'nhap') return !nguonId || nguonLoai === 'ncc' || nguonLoai === 'may' || Boolean(nhapKho?.vatTu) ? 'nvl' : 'san_pham';
    // Xuất: loại hàng theo NGUỒN từng dòng (máy luôn là NVL).
    if (line.srcLoai === 'may') return 'nvl';
    const kho = warehouses.find(item => item.id === line.srcId);
    return !kho || kho.vatTu ? 'nvl' : 'san_pham';
  }

  function lineWeight(line: Line) {
    const qty = parseLocalizedNumber(line.soLuong);
    if (isWarehouseKgUnit(line.donVi) && Number.isFinite(qty) && qty > 0) {
      return Math.round(qty * 1000) / 1000;
    }
    if (line.normPerKg && line.normPerKg > 0 && Number.isFinite(qty) && qty > 0) {
      return Math.round(qty * line.normPerKg * 1000) / 1000;
    }
    return convertWarehouseQuantityToKg({
      quantity: qty,
      unit: line.donVi,
      itemCode: line.maHang,
      warehouseKind: lineKind(line),
      materials,
      products
    });
  }

  function lineAmount(line: Line) {
    const qty = parseLocalizedNumber(line.soLuong);
    const price = parseLocalizedNumber(line.donGia);
    if (!Number.isFinite(qty) || !Number.isFinite(price)) return null;
    return Math.round(qty * price * 1000) / 1000;
  }

  /** Nhập: chi phí kèm phân bổ trên 1 kg = tổng chi phí kèm / tổng trọng lượng. */
  const filledCostLines = lines.filter(line => line.maHang.trim());
  const tongKemAll = roundKem(
    filledCostLines.reduce((sum, line) => sum + sumKemDraft(line.chiPhiKemTheo), 0)
  );
  const tongKgAll = roundKem(filledCostLines.reduce((sum, line) => sum + (lineWeight(line) || 0), 0));
  const kemPerKgAll = tongKgAll > 0 ? tongKemAll / tongKgAll : 0;
  const tongThanhTienNhap = roundKem(
    filledCostLines.reduce((sum, line) => sum + (lineAmount(line) || 0), 0)
  );

  /** Nhập: giá nhập kho của dòng = giá mua + chi phí kèm/1kg. */
  function lineImportPrice(line: Line) {
    const price = parseLocalizedNumber(line.donGia);
    if (!Number.isFinite(price)) return null;
    return price + kemPerKgAll;
  }

  /** Nhập: thành tiền nhập kho của dòng = SL × giá nhập kho. */
  function lineImportAmount(line: Line) {
    const qty = parseLocalizedNumber(line.soLuong);
    const unit = lineImportPrice(line);
    if (!Number.isFinite(qty) || unit === null) return null;
    return Math.round(qty * unit * 1000) / 1000;
  }

  function toPrintLines(group: Line[]): WarehouseSlipPrintData['lines'] {
    return group.map((line, lineIndex) => ({
      code: line.maHang,
      materialId: line.materialId,
      name: line.tenSanXuat,
      unit: line.donVi,
      quantity: parseLocalizedNumber(line.soLuong) || 0,
      unitPrice: parseLocalizedNumber(line.donGia) || 0,
      lineAmount: lineAmount(line) || 0,
      weightKg: lineWeight(line),
      chiPhiKemTheo: kemStoredFromDraft(line.chiPhiKemTheo).map(item => ({
        ten: item.ten,
        donGia: item.don_gia,
        thanhTien: item.thanh_tien
      }))
    }));
  }

  function printCostTotals(group: Line[]) {
    const totalAmount = group.reduce((sum, line) => sum + (lineAmount(line) || 0), 0);
    const totalKem = roundKem(
      group.reduce((sum, line) => sum + sumKemDraft(line.chiPhiKemTheo), 0)
    );
    const totalKg = roundKem(group.reduce((sum, line) => sum + (lineWeight(line) || 0), 0));
    return {
      totalAmount,
      totalKem,
      totalCong: roundKem(totalAmount + totalKem),
      totalKg
    };
  }

  function previewDraft() {
    setError('');
    const usable = lines.filter(line => line.maHang.trim() && parseLocalizedNumber(line.soLuong) > 0);
    if (!usable.length) {
      setError('Nhập ít nhất một dòng có mã và số lượng để xem trước.');
      return;
    }
    if (mode === 'xuat' && !exportDestination().id) {
      setError(
        destKind === 'may-ptdm'
          ? 'Tick phiếu trộn định mức để lấy máy xuất đến.'
          : destKind === 'phan-xuong'
            ? 'Chọn xuất đến phân xưởng trước khi xem trước.'
            : 'Chọn xuất đến trước khi xem trước.'
      );
      return;
    }
    if (mode === 'xuat' && usable.some(line => !line.srcId)) {
      setError('Mỗi dòng cần chọn xuất từ.');
      return;
    }
    if (mode === 'nhap' && usable.some(line => !line.khoId)) {
      setError('Mỗi dòng cần chọn kho NVL trước khi xem trước.');
      return;
    }
    const date = formatTongHopDate(ngay);
    const reason = mode === 'nhap' ? loaiNhap : loaiXuat;
    const shift = formatWarehouseShiftSelection(cas);
    // Một phiếu tổng hợp = một bản in (không tách xuất+nhập, không chia theo kho/máy).
    if (mode === 'nhap') {
      const sourceName = nguonId
        ? (nguonLoai === 'ncc'
          ? (suppliers.find(item => item.id === nguonId)?.label || nguonId)
          : nguonLoai === 'may'
            ? machineChoiceLabel(machines.find(item => item.id === nguonId) || { id: nguonId, label: nguonId })
            : nguonId)
        : '';
      const khoNames = [...new Set(usable.map(line => line.khoId).filter(Boolean))];
      const anyVatTu = khoNames.some(kho => warehouses.find(item => item.id === kho)?.vatTu)
        || nguonLoai === 'ncc'
        || nguonLoai === 'may';
      setPrintSlips([{
        slipCode: editingCode || 'XEM-NH',
        slipType: 'nhap',
        warehouseKind: anyVatTu ? 'nvl' : 'san_pham',
        slipDate: date,
        reason: lyDo || reason,
        note: ghiChu,
        createdBy: nguoiLap,
        deliverer: nguoiGiao || sourceName,
        warehouseLocation: diaDiem,
        shift,
        machine: nguonLoai === 'may' ? nguonId : '',
        warehouseName: khoNames.join(', '),
        useWarehouseNameInTitle: true,
        isTemporary: true,
        ...printCostTotals(usable),
        lines: toPrintLines(usable)
      }]);
      return;
    }
    const dest = exportDestination();
    const srcLabels = [...new Set(usable.map(line => srcLabel(line.srcLoai, line.srcId)).filter(Boolean))];
    const anyNvl = usable.some(line => line.srcLoai === 'may' || srcIsNvl(line.srcLoai, line.srcId))
      || dest.loai === 'may'
      || dest.loai === 'ncc'
      || dest.loai === 'phan_xuong';
    const lineDate = usable[0]?.ngayDong || ngay;
    const lineShift = usable[0]?.caDong || shift;
    setPrintSlips([{
      slipCode: editingCode || 'XEM-XH',
      slipType: 'xuat',
      warehouseKind: anyNvl ? 'nvl' : 'san_pham',
      slipDate: formatTongHopDate(lineDate),
      reason: lyDo || reason,
      note: ghiChu,
      createdBy: nguoiLap,
      deliverer: nguoiGiao,
      warehouseLocation: diaDiem,
      shift: lineShift,
      machine: dest.loai === 'may'
        ? dest.id
        : dest.loai === 'ncc'
          ? (suppliers.find(item => item.id === dest.id)?.label || dest.id)
          : dest.loai === 'phan_xuong'
            ? `Phân xưởng ${dest.id}`
            : '',
      warehouseName: srcLabels.join(', ') || (dest.loai === 'kho' ? dest.id : ''),
      useWarehouseNameInTitle: true,
      isTemporary: true,
      ...printCostTotals(usable),
      lines: toPrintLines(usable)
    }]);
  }
  const shiftOptionRows = getProductionShiftOptions(shiftSettings);
  const shiftOptions = shiftOptionRows.map(item => item.value);
  const tonDefault = resolveDefaultTonDauRef(ngay, cas[0] || '', shiftOptionRows, shiftSettings);
  const nvlWarehouses = warehouses.filter(item => item.vatTu);
  const nhapCoreWarehouses = pickNhapCoreWarehouses(warehouses);
  /** NVL của đúng kho nguồn trên từng dòng xuất. */
  function materialsForSource(srcId: string) {
    const want = normalizeWarehouseName(srcId);
    if (!want) return [];
    const maKho = warehouses.find(item => item.id === srcId)?.maKho || '';
    if (srcIsNvl('kho', srcId)) {
      return materials.filter(item => materialInWarehouse(item, srcId, maKho));
    }
    return products
      .filter(item => normalizeWarehouseName(item.tenKho) === want)
      .map(item => ({
        id: item.code,
        code: item.code,
        name: item.name,
        unit: item.unit,
        totalWeight: item.totalWeight,
        productionName: '',
        tenKho: item.tenKho,
        loaiKho: ''
      }));
  }

  useEffect(() => {
    if (!materials.length && !products.length) return;
    setLines(current => {
      let changed = false;
      const next = current.map(line => {
        const pool = mode === 'xuat'
          ? (line.srcLoai === 'may'
            ? (line.srcId ? materials : [])
            : (line.srcId ? materialsForSource(line.srcId) : []))
          : materials;
        if (!pool.length) return line;
        const bound = bindMaterialInWarehouse(line, pool);
        if (
          bound.materialId === line.materialId &&
          bound.maHang === line.maHang &&
          bound.tenHang === line.tenHang &&
          bound.tenSanXuat === line.tenSanXuat &&
          bound.donVi === line.donVi
        ) return line;
        changed = true;
        return bound;
      });
      return changed ? next : current;
    });
  }, [materials, mode, products, warehouses]);

  useEffect(() => {
    if (mode !== 'xuat' || destKind !== 'may-ptdm') return;
    let alive = true;
    setLoadingNorms(true);
    void Promise.all([
      fetch('/api/bang-tron-vat-tu-dinh-muc?limit=500').then(r => r.json()).catch(() => ({})),
      fetch('/api/lenh-sx').then(r => r.json()).catch(() => ({}))
    ]).then(([normRes, orderRes]) => {
      if (!alive) return;
      const rows = Array.isArray(normRes.records) ? normRes.records : Array.isArray(normRes.norms) ? normRes.norms : [];
      setMixingNorms(rows);
      setProductionOrders(normalizeWarehouseProductionOrders(orderRes));
      setCoverageOrders(normalizeMixingProductionOrders(orderRes));
    }).finally(() => {
      if (alive) setLoadingNorms(false);
    });
    return () => {
      alive = false;
    };
  }, [mode, destKind]);

  useEffect(() => {
    if (!ptdmOpen) return;
    const update = () => {
      const el = ptdmTriggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setPtdmMenu({ top: rect.bottom + 4, left: rect.left, width: rect.width });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [ptdmOpen]);

  function resolveMachineId(raw: string) {
    const value = raw.trim();
    if (!value) return '';
    const key = value.toLocaleLowerCase('vi');
    const hit = machines.find(item => {
      const id = item.id.toLocaleLowerCase('vi');
      const label = item.label.toLocaleLowerCase('vi');
      return id === key || label === key || label.startsWith(`${key} —`) || label.endsWith(`— ${key}`) || label.startsWith(`${id} — ${key}`);
    });
    return hit?.id || value;
  }

  const ptdmOptions = useMemo(() => {
    const orders = new Map(productionOrders.map(order => [normalizeMaterialKey(order.orderCode), order]));
    return mixingNorms.flatMap(record => {
      const normId = String(record.id ?? '').trim();
      const orderCode = String(record.ma_lenh_sx ?? '').trim();
      const ngayNorm = String(record.ngay ?? '').trim().slice(0, 10);
      if (!normId || !ngayNorm) return [];
      const linked = orderCode.split(/[,;|/]+/).map(part => normalizeMaterialKey(part.trim())).filter(Boolean);
      const linkedOrders = linked.map(code => orders.get(code)).filter(Boolean);
      if (linked.length > 0 && linkedOrders.length > 0 && linkedOrders.every(order => doneOrderStatus(String(order?.status || '')))) {
        return [];
      }
      const slipMachine = String(record.may ?? '').trim();
      const orderMachine = linked.map(code => String(orders.get(code)?.machine || '').trim()).find(Boolean) || slipMachine;
      const machineId = resolveMachineId(orderMachine);
      const name = String(record.ten_phieu ?? '').trim() || formatMixingNormSlipName(orderMachine, orderCode);
      return [{ key: lenhSxInstanceKey({ dinh_muc_id: normId, ma_lenh_sx: orderCode, ngay: ngayNorm, ca: String(record.ca ?? '') }), name, machineId, record, ca: String(record.ca ?? '') }];
    });
  }, [mixingNorms, productionOrders, machines]);

  const ptdmOptionsForMachine = useMemo(() => {
    const selectedMachine = xuatDenId.trim().toLocaleLowerCase('vi');
    if (!selectedMachine) return ptdmOptions;
    return ptdmOptions.filter(option =>
      String(option.machineId || '').trim().toLocaleLowerCase('vi') === selectedMachine
    );
  }, [ptdmOptions, xuatDenId]);

  const selectedPtdmOptions = useMemo(
    () => ptdmOptionsForMachine.filter(item => ptdmKeys.includes(item.key)),
    [ptdmOptionsForMachine, ptdmKeys]
  );
  const additionalRequirements = useMemo(() => {
    const proposals = new Map<string, { code: string; name: string; kg: number }>();
    const warnings: string[] = [];
    for (const order of coverageOrders) {
      const norms = selectedPtdmOptions.filter(option => String(option.record.ma_lenh_sx || '')
        .split(/[,;|/]/).some(code => normalizeMaterialKey(code) === normalizeMaterialKey(order.orderCode)));
      if (!norms.length) continue;
      const formulas = norms.flatMap(option => parseNormJson(option.record.chi_tiet)
        .filter(block => block.loai !== 'nvl_phu').map(block => ({ block, quantities: readNormOrderQuantities(block.order_quantities) })));
      const actual = order.productLines.flatMap(line => {
        const quantity = orderQuantity(line);
        return quantity ? [quantity] : [];
      });
      const saved = formulas.flatMap(formula => formula.quantities.filter(row => row.label.startsWith(order.orderCode + ' · ')));
      if (!saved.length) {
        warnings.push(order.orderCode + ': phiếu chưa có số lượng đối soát, cần cập nhật PTĐM.');
        continue;
      }
      for (const change of compareNormCoverage(actual, saved)) {
        if (!change.ambiguous && Math.abs(change.delta) <= 1e-6) continue;
        const formula = formulas.find(item => item.quantities.length === 1 && item.quantities[0].key === change.key);
        const baseline = formula?.quantities[0].quantity || 0;
        const nvl = formula ? parseNormJson(formula.block.nvl) : [];
        if (change.ambiguous || change.delta < 0 || !baseline || !nvl.length || nvl.some(line => !(Number(line.tong_khoi_luong) > 0))) {
          warnings.push(change.label + ': chênh lệch số lượng, cần cập nhật PTĐM hoặc bổ sung định mức.');
          continue;
        }
        for (const line of nvl) {
          const code = String(line.ma_nvl || line.ma_npl || '');
          const name = String(line.ten_nvl_sx || line.ten_nvl || '');
          const key = JSON.stringify([code, name]);
          const kg = (proposals.get(key)?.kg || 0) + Number(line.tong_khoi_luong) * change.delta / baseline;
          proposals.set(key, { code, name, kg });
        }
      }
    }
    return { proposals: [...proposals.values()], warnings };
  }, [coverageOrders, selectedPtdmOptions]);

  const selectedProductionOrders = useMemo(() => {
    const orderCodes = new Set(
      selectedPtdmOptions.flatMap(item => String(item.record.ma_lenh_sx ?? '')
        .split(/[,;|/]+/)
        .map(code => normalizeMaterialKey(code.trim()))
        .filter(Boolean))
    );
    return productionOrders.filter(order => orderCodes.has(normalizeMaterialKey(order.orderCode)));
  }, [selectedPtdmOptions, productionOrders]);
  const selectedOrderProductCount = selectedProductionOrders.reduce((sum, order) => sum + order.lines.length, 0);

  function applyPtdm(keys: string[]) {
    setPtdmKeys(keys);
    const selected = ptdmOptionsForMachine.filter(item => keys.includes(item.key));
    if (!selected.length) {
      setOrderProductsOpen(false);
      setLines([emptyLine()]);
      setInfo('');
      return;
    }
    const machineIds = [...new Set(selected.map(item => item.machineId).filter(Boolean))];
    if (!machineIds.length) {
      setError('Phiếu trộn đã chọn chưa có máy trên lệnh sản xuất.');
      setLines([emptyLine()]);
      return;
    }
    if (machineIds[0]) {
      setXuatDenLoai('may');
      setXuatDenId(machineIds[0]);
    }
    const matchedShifts = new Set<string>();
    for (const item of selected) {
      if (!item.ca) continue;
      const matched = shiftOptions.find(option => shiftNamesMatch(option, item.ca));
      matchedShifts.add(matched || item.ca);
    }
    const firstShift = [...matchedShifts][0];
    if (firstShift) setCas(current => (current.length > 0 ? current : [firstShift]));
    const merged = mergeNormMaterialLines(
      selected.map(item => ({ record: item.record, machine: item.machineId })),
      materials
    );
    if (!merged.length) {
      setInfo('');
      setError('Phiếu trộn định mức đã chọn chưa có dòng NVL hợp lệ.');
      setLines([emptyLine()]);
      return;
    }
    setError('');
    const nextLines = merged.map(line => {
      const identityMatches = materials.filter(item =>
        normNvlIdentityText(item.code) === normNvlIdentityText(line.code) &&
        (!line.productionName || normNvlIdentityText(item.productionName || '') === normNvlIdentityText(line.productionName))
      );
      const uniqueSource = identityMatches.length === 1 ? identityMatches[0] : undefined;
      const srcId = String(uniqueSource?.tenKho || '').trim();
      const sourceWarehouse = warehouses.find(item => normalizeWarehouseName(item.label) === normalizeWarehouseName(srcId));
      const sourceId = sourceWarehouse?.id || '';
      return bindMaterialInWarehouse({
        ...emptyLine(),
        srcLoai: 'kho' as const,
        srcId: sourceId,
        sourceLoai: 'kho' as const,
        khoLoai: 'kho' as const,
        khoId: sourceId,
        materialId: uniqueSource?.id ? String(uniqueSource.id) : line.materialId,
        maHang: line.code,
        tenHang: line.name,
        tenSanXuat: line.productionName,
        donVi: line.unit,
        slCt: String(line.documentQuantity),
        warehouseClass: line.warehouseClass,
        nhomVthh: line.nhomVthh || '',
        auxiliaryGroup: line.auxiliaryGroup || '',
        normPerKg: isWarehouseKgUnit(line.unit) ? 1 : line.normWeightPerUnitKg
      }, sourceId ? materialsForSource(sourceId) : []);
    });
    const unbound = nextLines.filter(line => line.maHang.trim() && !line.materialId.trim()).length;
    setInfo(
      unbound
        ? `Đã điền ${nextLines.length} dòng NVL từ ${selected.length} phiếu trộn định mức. ${unbound} dòng chưa khớp kho; mã và tên được giữ để đối chiếu.`
        : `Đã điền ${nextLines.length} dòng NVL từ ${selected.length} phiếu trộn định mức.`
    );
    setLines(current => {
      const identity = (line: Line) => JSON.stringify([line.maHang.trim(), line.tenSanXuat.trim()]);
      const byIdentity = new Map(nextLines.map(line => [identity(line), line]));
      const preserved = current.filter(line => line.maHang.trim() && line.soLuong.trim());
      const retained = new Set(preserved.map(identity));
      return [...preserved.map(line => {
        const suggestion = byIdentity.get(identity(line));
        return suggestion ? { ...line, slCt: suggestion.slCt } : line;
      }), ...nextLines.filter(line => !retained.has(identity(line)))];
    });
  }

  async function addPurchaseMaterial() {
    const warehouse = lines.find(line => !line.maHang.trim())?.khoId || nhapKhoDefault || lines[0]?.khoId || '';
    if (!warehouse || !newMaterial.code.trim() || !newMaterial.productionName.trim()) {
      setError('Chọn kho nhập và điền mã cùng tên sản xuất.');
      return;
    }
    setAddingMaterial(true);
    setError('');
    try {
      const response = await fetch('/api/xuat-nhap-tong-hop/ma-moi', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newMaterial, ten_kho: warehouse })
      });
      const data = await response.json();
      const [item] = mapKhoNvlRows(data.item ? [data.item] : []);
      if (!response.ok || !item?.id) throw new Error(data.error || 'Không tạo được NVL.');
      setMaterials(current => [...current.filter(row => row.id !== item.id), item]);
      const patch = {
        khoId: warehouse,
        materialId: item.id,
        maHang: item.code,
        tenHang: item.name,
        tenSanXuat: item.productionName,
        donVi: item.unit,
        warehouseClass: warehouseClassFromPhanLoai(item.phanLoai || '')
      };
      setLines(current => {
        const index = current.findIndex(line => !line.maHang.trim());
        if (index < 0) return [...current, { ...emptyLine(), ...patch }];
        return current.map((line, i) => i === index ? { ...line, ...patch } : line);
      });
      setNewMaterial(current => ({ ...current, code: '', name: '', productionName: '' }));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Không tạo được NVL.');
    } finally {
      setAddingMaterial(false);
    }
  }

  async function refreshCatalog() {
    setRefreshingCatalog(true);
    try {
      const res = await fetch('/api/kho-nvl');
      const data = await res.json().catch(() => ({}));
      const rows = Array.isArray(data.materials) ? data.materials : Array.isArray(data.records) ? data.records : [];
      setMaterials(mapKhoNvlRows(rows));
    } finally {
      setRefreshingCatalog(false);
    }
  }

  function machineChoiceLabel(item: Option) {
    const split = item.label.split(' — ');
    if (split.length < 2) return item.label;
    const code = split[0].trim();
    const name = split.slice(1).join(' — ').trim();
    return name ? `${name} (${code})` : item.label;
  }

  // Đợt chỉ ở phiếu xuất NVL cho sản xuất (xuất đến máy); phiếu nhập không có đợt.
  const needsDotHeader = needsDotSo(mode, loaiXuat);
  const skipsInboundLoaiSanXuat = mode === 'nhap' && (
    isGranulationOrShreddingFlow(loaiNhap) ||
    (nguonLoai === 'may' && isGranulationOrShreddingFlow(machines.find(item => item.id === nguonId)?.label || ''))
  );
  const showLoaiSanXuat = needsLoaiSanXuat(mode, loaiNhap, loaiXuat) && !skipsInboundLoaiSanXuat;
  const showShiftHeader = !(mode === 'nhap' && loaiNhap === 'Nhập kho từ Nhà cung cấp');
  const headerFieldCount = 2 + (showLoaiSanXuat && mode !== 'nhap' ? 1 : 0) + (needsDotHeader ? 1 : 0) + (showShiftHeader ? 1 : 0);
  const headerGridClass = ({
    2: 'grid-cols-2',
    3: 'grid-cols-3',
    4: 'grid-cols-4',
    5: 'grid-cols-5'
  } as Record<number, string>)[headerFieldCount] || 'grid-cols-3';
  const isNhapLai = mode === 'nhap' && /nhap lai/i.test(
    loaiNhap.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
  );
  const isNhapPhe = mode === 'nhap' && /phe/i.test(
    loaiNhap.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
  );
  const inboundMachineId = nguonLoai === 'may' ? nguonId : '';
  const xuatDenChoices = destKind === 'ncc'
    ? suppliers.map(item => ({ value: `ncc|${item.id}`, label: item.label }))
    : destKind === 'may' || destKind === 'may-ptdm'
      ? machines.map(item => ({ value: `may|${item.id}`, label: machineChoiceLabel(item) }))
      : [
          ...warehouses.map(item => ({ value: `kho|${item.id}`, label: item.label })),
          ...machines.map(item => ({ value: `may|${item.id}`, label: `Máy · ${machineChoiceLabel(item)}` }))
        ];
  const processOptions = listNvlProcessOptions();
  const activeRecipe = processId ? getNvlProcessRecipe(processId) : null;
  const activeStep =
    activeRecipe && processStepId
      ? activeRecipe.steps.find(item => item.id === processStepId) || null
      : null;
  // Khóa loại phiếu theo bước: xuất → Phiếu xuất, nhập → Phiếu nhập
  useEffect(() => {
    if (viewOnly || !activeStep) return;
    if (activeStep.mode !== 'nhap' && activeStep.mode !== 'xuat') return;
    setMode(activeStep.mode);
  }, [activeStep?.id, activeStep?.mode, viewOnly]);
  const xuatDenValue = destKind === 'ncc'
    ? (xuatNccId ? `ncc|${xuatNccId}` : '')
    : destKind === 'may' || destKind === 'may-ptdm'
      ? (xuatDenId ? `may|${xuatDenId}` : '')
      : (xuatDenId ? `${xuatDenLoai}|${xuatDenId}` : '');

  useEffect(() => {
    const caTon = cas[0] || '';
    if (!isNhapLai || !inboundMachineId || !caTon || !ngay) {
      setTonCuoiRef(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const may = machines.find(item => item.id === inboundMachineId);
      const result = await fetchSoTronTonCuoiCaSlot({
        ngay,
        ca: caTon,
        maMay: inboundMachineId,
        tenMay: may?.label,
        shiftOptions: getProductionShiftOptions(shiftSettings)
      });
      if (cancelled) return;
      let total = 0;
      let has = false;
      for (const value of result.tonByMaterialKey.values()) {
        if (Number.isFinite(value)) {
          total += value;
          has = true;
        }
      }
      setTonCuoiRef(has ? total : null);
    })();
    return () => { cancelled = true; };
  }, [isNhapLai, inboundMachineId, cas, ngay, machines, shiftSettings]);

  function bindXuatLines(next: XuatNvlLine[]) {
    const headerNgay = String(ngay || '').slice(0, 10);
    const headerCa = String(cas[0] || '').trim();
    setLines(next.map(line => {
      const srcLoai = line.srcLoai === 'may' ? 'may' : 'kho';
      return {
        ...emptyLine(),
        ...line,
        srcLoai,
        srcId: String(line.srcId || ''),
        sourceLoai: srcLoai,
        khoLoai: srcLoai,
        khoId: '',
        ngayDong: headerNgay,
        caDong: headerCa
      };
    }));
  }

  // Ngày / ca dòng xuất luôn theo header phiếu.
  useEffect(() => {
    if (mode !== 'xuat') return;
    const headerNgay = String(ngay || '').slice(0, 10);
    const headerCa = String(cas[0] || '').trim();
    setLines(current => {
      if (!current.some(line => line.ngayDong !== headerNgay || line.caDong !== headerCa)) return current;
      return current.map(line => ({ ...line, ngayDong: headerNgay, caDong: headerCa }));
    });
  }, [mode, ngay, cas]);

  function resolveKhoIdByHint(hint?: string) {
    if (!hint) return '';
    const fold = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/\s+/g, ' ')
        .trim();
    const want = fold(hint);
    const pool = [...nhapCoreWarehouses, ...warehouses];
    return pool.find(item => fold(item.label) === want || fold(item.label).includes(want))?.id || '';
  }

  function applyProcessStep(step: NvlProcessStep) {
    if (viewOnly) return;
    setError('');
    setInfo('');
    if (step.mode === 'chuyen') {
      setInfo(
        step.chuyenKhoHint
          ? `Bước chuyển kho: từ ${step.chuyenKhoHint.tu} → ${step.chuyenKhoHint.den}` +
            (step.chuyenKhoHint.ma?.length ? ` (mã ${step.chuyenKhoHint.ma.join(', ')})` : '') +
            '. Mở menu Chuyển kho để ghi phiếu chuyển.'
          : 'Bước này dùng Chuyển kho — mở menu Chuyển kho.'
      );
      return;
    }
    // Bước xuất → Phiếu xuất; bước nhập → Phiếu nhập
    const nextMode: Mode = step.mode === 'xuat' ? 'xuat' : 'nhap';
    setMode(nextMode);
    if (nextMode === 'nhap') {
      setLoaiNhap(step.loaiPhieu || '');
      setLoaiXuat('');
      if (step.nguonLoai) setNguonLoai(step.nguonLoai);
      else setNguonLoai('');
      setNguonId('');
      const hints = step.lines?.length ? step.lines : [{ kho: undefined as string | undefined }];
      const firstHint = step.lines?.[0];
      setNhapKhoDefault(resolveKhoIdByHint(firstHint?.khoDich || firstHint?.kho ||
        suggestedKhoForPheMa(firstHint?.maDich || firstHint?.ma || '') || undefined));
      setLines(
        hints.map(hint => {
          const ma = hint.maDich || hint.ma || '';
          const khoHint = hint.khoDich || hint.kho || suggestedKhoForPheMa(ma) || undefined;
          return {
            ...emptyLine(),
            maHang: ma,
            khoId: resolveKhoIdByHint(khoHint),
            warehouseClass: 'nvl_chinh' as const
          };
        })
      );
    } else {
      setNhapKhoDefault('');
      setLoaiXuat(step.loaiPhieu || 'Xuất theo máy');
      setLoaiNhap('');
      const hints = step.lines?.length ? step.lines : [{}];
      setLines(
        hints.map(hint => ({
          ...emptyLine(),
          ...emptyXuatNvlFields(),
          maHang: hint.ma || '',
          srcLoai: 'kho' as const,
          srcId: resolveKhoIdByHint(hint.kho),
          warehouseClass: 'nvl_chinh' as const
        }))
      );
    }
    if (step.note || step.chuyenKhoHint) {
      setInfo(
        [step.description, step.note, step.chuyenKhoHint ? `Sau đó chuyển: ${step.chuyenKhoHint.tu} → ${step.chuyenKhoHint.den}` : '']
          .filter(Boolean)
          .join(' ')
      );
    } else {
      setInfo(`Đã điền gợi ý bước: ${step.title}. Kiểm tra mã/kho/số lượng rồi Lưu phiếu.`);
    }
  }

  async function suggestKhoFromXuatGoc() {
    if (!nguonId || nguonLoai !== 'may' || mode !== 'nhap') return;
    try {
      // Phiếu nhập không có đợt: lấy phiếu xuất NVL SX gần nhất (từ ngày phiếu trở về trước) của cùng máy + Loại SX.
      const res = await fetch(
        `/api/xuat-nhap-tong-hop?loai=xuat&to=${encodeURIComponent(ngay)}&limit=300`
      );
      const data = await res.json().catch(() => ({}));
      const allRows: TongHopHeader[] = Array.isArray(data.records) ? data.records : Array.isArray(data) ? data : [];
      const rows = allRows
        .filter(row => row.trang_thai !== 'huy' && Boolean(normalizeDotSo(row.dot_so)) && (!loaiSanXuat || !row.phan_xuong || row.phan_xuong === loaiSanXuat))
        .sort((a, b) => String(b.ngay || '').localeCompare(String(a.ngay || '')));
      const mayFold = (s: string) => s.trim().toLowerCase();
      const matched = rows.find(row => {
        const detail = Array.isArray(row.chi_tiet) ? row.chi_tiet : [];
        return detail.some(item => {
          const destMay =
            String(item.dich_dong_loai || '') === 'may' && String(item.dich_dong_id || '') === nguonId;
          const headerMay = String(row.dich_loai || '') === 'may' && String(row.dich_id || '') === nguonId;
          return destMay || headerMay;
        });
      });
      if (!matched) {
        setInfo('Không tìm thấy phiếu xuất của máy này để gợi ý kho nhập.');
        return;
      }
      const detail = Array.isArray(matched.chi_tiet) ? matched.chi_tiet : [];
      const khoByMa = new Map<string, string>();
      for (const item of detail) {
        const ma = String(item.ma_hang || item.maHang || '').trim().toUpperCase();
        const srcKho =
          String(item.src_loai || item.srcLoai || '') === 'kho'
            ? String(item.src_id || item.srcId || item.src_ten || '')
            : String(item.kho_dong || item.kho_dong_ten || '');
        if (ma && srcKho) khoByMa.set(ma, srcKho);
      }
      setLines(current =>
        current.map(line => {
          const ma = line.maHang.trim().toUpperCase();
          const hint = khoByMa.get(ma);
          if (!hint) return line;
          const id = resolveKhoIdByHint(hint) || warehouses.find(w => mayFold(w.label) === mayFold(hint) || mayFold(w.id) === mayFold(hint))?.id;
          return id ? { ...line, khoId: id } : line;
        })
      );
      setInfo(`Đã gợi ý kho nhập theo phiếu xuất ${matched.ma_phieu_chung}.`);
    } catch {
      setInfo('Không tải được phiếu xuất để gợi ý kho.');
    }
  }

  const slipInfoSummary = [
    formatTongHopDate(ngay),
    (mode === 'nhap' ? loaiNhap : loaiXuat) || (mode === 'nhap' ? 'Chưa chọn loại nhập' : 'Chưa chọn loại xuất'),
    cas.length ? formatWarehouseShiftSelection(cas) : '',
    (() => {
      if (mode !== 'nhap' || !nguonId) return '';
      const pool = nguonLoai === 'ncc' ? suppliers : nguonLoai === 'may' ? machines : nhapCoreWarehouses;
      const found = pool.find(item => item.id === nguonId);
      if (!found) return '';
      return nguonLoai === 'may' ? machineChoiceLabel(found) : found.label;
    })(),
    staff.find(item => item.id === nguoiLap)?.label || '',
    diaDiem.trim()
  ].filter(Boolean).join(' · ');

  // Phiếu nhập: Loại sản xuất nằm cùng hàng với Nguồn nhập; phiếu xuất: giữ ở hàng đầu.
  const loaiSxTrenCung = showLoaiSanXuat && mode !== 'nhap';
  const showInboundLineNote = mode === 'nhap' && nguonLoai === 'ncc';
  const inboundGridTemplate = showInboundLineNote
    ? '2rem minmax(8rem,1fr) minmax(6.5rem,0.9fr) minmax(10rem,1.6fr) minmax(13rem,1.4fr) 4.5rem 8rem 4rem 4.5rem 4.75rem 4.75rem 4.5rem 3.25rem 1.75rem'
    : '2rem minmax(8rem,1fr) minmax(6.5rem,0.9fr) minmax(10rem,1.6fr) 4.5rem 8rem 4rem 4.5rem 4.75rem 4.75rem 4.5rem 3.25rem 1.75rem';
  const loaiSanXuatField = (
    <label className="block min-w-0 space-y-0.5">
      <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500" title="Đặc / Sóng / Rỗng / Nẹp — gõ tìm hoặc thêm mới">
        {LOAI_SAN_XUAT_LABEL}
      </span>
      <SearchableSelect
        value={loaiSanXuat}
        onChange={viewOnly ? undefined : value => {
          setError('');
          setLoaiSanXuat(value);
        }}
        options={LOAI_SAN_XUAT_OPTIONS.map(item => ({ id: item, label: item }))}
        getValue={(item: unknown) => String((item as { id: string }).id)}
        getLabel={(item: unknown) => String((item as { label: string }).label)}
        placeholder={`Chọn ${LOAI_SAN_XUAT_LABEL}`}
        inputClassName={fieldClass}
        comboboxMode
        comboboxSearchable
        disabled={viewOnly}
      />
    </label>
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-slate-50">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-2 md:p-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} className="text-xs font-extrabold text-[#ef1b2d]">← Kho</button>
        <h1 className="text-sm font-black uppercase tracking-wide text-zinc-950">Xuất nhập kho NVL</h1>
      </div>

      {!viewOnly ? (
        <section className="rounded-xl border border-[#ef1b2d]/30 bg-red-50/40 p-3 shadow-sm">
          <p className="mb-2 text-xs font-black uppercase tracking-wide text-[#ef1b2d]">Quy trình gợi ý</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Chọn quy trình</span>
              <select
                value={processId}
                onChange={event => {
                  const id = event.target.value;
                  setProcessId(id);
                  const recipe = getNvlProcessRecipe(id);
                  const first = recipe?.steps[0];
                  setProcessStepId(first?.id || '');
                  if (first) applyProcessStep(first);
                }}
                className={fieldClass}
              >
                <option value="">— Tự chọn (không dùng quy trình) —</option>
                {processOptions.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Bước hiện tại</span>
              <select
                value={processStepId}
                disabled={!activeRecipe}
                onChange={event => {
                  const sid = event.target.value;
                  setProcessStepId(sid);
                  const step = activeRecipe?.steps.find(item => item.id === sid);
                  if (step) applyProcessStep(step);
                }}
                className={fieldClass}
              >
                <option value="">Chọn bước</option>
                {(activeRecipe?.steps || []).map(step => (
                  <option key={step.id} value={step.id}>
                    {step.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {activeStep ? (
            <p className="mt-2 truncate text-[11px] font-semibold text-zinc-700" title={activeStep.description}>
              {activeStep.description}
            </p>
          ) : null}
          {(isNhapLai || isNhapPhe) && nguonLoai === 'may' && nguonId ? (
            <button
              type="button"
              onClick={() => void suggestKhoFromXuatGoc()}
              className="mt-2 text-[11px] font-extrabold text-[#ef1b2d] hover:underline"
            >
              Gợi ý kho nhập từ phiếu xuất gần nhất của máy
            </button>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm">
        <p className="mb-2 text-xs font-black uppercase tracking-wide text-zinc-700">Loại phiếu</p>
        <div className="grid grid-cols-2 gap-2">
          {(['nhap', 'xuat'] as const).map(tab => {
            const lockedByStep =
              Boolean(activeStep) && (activeStep?.mode === 'nhap' || activeStep?.mode === 'xuat');
            const stepMode = activeStep?.mode === 'xuat' ? 'xuat' : 'nhap';
            const selected = lockedByStep ? stepMode === tab : mode === tab;
            return (
            <button
              key={tab}
              type="button"
              onClick={viewOnly || lockedByStep ? undefined : () => {
                setMode(tab);
                resetLines();
              }}
              disabled={viewOnly || lockedByStep}
              title={lockedByStep ? 'Loại phiếu theo bước quy trình đã chọn' : undefined}
              className={`flex h-9 items-center justify-center rounded-lg border px-2 text-xs font-extrabold transition ${
                viewOnly || (lockedByStep && !selected)
                  ? 'border-zinc-200 bg-zinc-50 text-zinc-400 cursor-not-allowed'
                  : selected
                    ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
              }`}
            >
              {tab === 'nhap' ? 'Phiếu nhập' : 'Phiếu xuất'}
            </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-sm">
        <div className="flex items-center gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <p className="text-sm font-black text-zinc-950">Thông tin phiếu</p>
            <p className="text-[11px] font-semibold text-zinc-400">{mode === 'nhap' ? 'Nhập kho' : 'Xuất kho'}</p>
            <p className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
              viewOnly ? 'bg-blue-50 text-blue-800' : editingId ? 'bg-amber-50 text-amber-800' : 'bg-zinc-100 text-zinc-600'
            }`}>
              {viewOnly ? `Xem phiếu ${editingCode || editingId}` : editingId ? `Đang sửa phiếu ${editingCode || editingId}` : 'Đang thêm phiếu mới'}
            </p>
            {!viewOnly && editingId ? (
              <button type="button" onClick={resetLines} className="text-[11px] font-extrabold text-[#ef1b2d]">Thêm phiếu mới</button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setHeaderOpen(open => !open)}
            aria-expanded={headerOpen}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-[11px] font-extrabold text-zinc-700"
          >
            {headerOpen ? 'Ẩn' : 'Hiện'}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${headerOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
        {!headerOpen ? (
          <p className="truncate text-[11px] font-semibold text-zinc-500" title={slipInfoSummary}>{slipInfoSummary}</p>
        ) : null}
        {headerOpen ? (
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-zinc-100 pt-2">
          <div
            className={`col-span-2 grid gap-x-2 gap-y-1 ${headerGridClass}`}
          >
            <label className="block min-w-0 space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Ngày phiếu</span>
              <VnCalendarPicker value={ngay} onChange={setNgay} disabled={viewOnly} triggerClassName="w-full" />
            </label>
            <label className="block min-w-0 space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">{mode === 'nhap' ? 'Loại nhập' : 'Loại xuất'}</span>
              {mode === 'nhap' ? (
                <SearchableSelect
                  value={loaiNhap}
                  onChange={value => {
                    setError('');
                    setLoaiNhap(value);
                    if (value === 'Nhập kho từ Nhà cung cấp') setCas([]);
                    // Loại nhập quyết định nguồn: nhập lại / phế / thành phẩm từ máy → Máy; từ NCC → NCC.
                    const nguonMacDinh = defaultNguonLoaiForLoaiNhap(value);
                    if (nguonMacDinh && nguonMacDinh !== nguonLoai) {
                      setNguonLoai(nguonMacDinh);
                      setNguonId('');
                      setTonCuoiRef(null);
                      setLines(current => current.map(line => ({
                        ...line,
                        ton: null,
                        ...(nguonMacDinh === 'ncc' ? {} : { lineNote: '' })
                      })));
                    }
                  }}
                  options={LOAI_NHAP_OPTIONS.map(item => ({ id: item, label: item }))}
                  getValue={(item: unknown) => String((item as { id: string }).id)}
                  getLabel={(item: unknown) => String((item as { label: string }).label)}
                  placeholder="Chọn loại nhập"
                  inputClassName={fieldClass}
                  comboboxMode
                  comboboxSearchable
                  dropdownMaxHeight={420}
                  allowCustomValue
                  disabled={viewOnly}
                />
              ) : (
                <SearchableSelect
                  value={loaiXuat}
                  onChange={value => {
                    setLoaiXuat(value);
                    setXuatDenId('');
                    setXuatNccId('');
                    setPtdmKeys([]);
                    setOrderProductsOpen(false);
                    const kind = xuatDenKind(value);
                    setXuatDenLoai(kind === 'may' || kind === 'may-ptdm' ? 'may' : 'kho');
                    if (kind === 'phan-xuong') {
                      setXuatDenId('');
                      setXuatNccId('');
                      setError('Loại «Xuất theo phân xưởng» đã ngừng dùng — chọn «Xuất theo máy» + Loại sản xuất.');
                    }
                  }}
                  options={LOAI_XUAT_OPTIONS.map(item => ({ id: item, label: item }))}
                  getValue={(item: unknown) => String((item as { id: string }).id)}
                  getLabel={(item: unknown) => String((item as { label: string }).label)}
                  placeholder="Chọn loại xuất"
                  inputClassName={fieldClass}
                  comboboxMode
                  comboboxSearchable
                  dropdownMaxHeight={480}
                  allowCustomValue
                  disabled={viewOnly}
                />
              )}
            </label>
            {loaiSxTrenCung ? loaiSanXuatField : null}
            {needsDotHeader ? (
              <label className="block min-w-0 space-y-0.5">
                <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Đợt</span>
                <select
                  value={normalizeDotSo(dotSo)}
                  onChange={viewOnly ? undefined : event => setDotSo(normalizeDotSo(event.target.value))}
                  disabled={viewOnly}
                  className={fieldClass}
                >
                  <option value="">Đợt</option>
                  {DOT_SAN_XUAT_OPTIONS.map(so => (
                    <option key={so} value={so}>{formatDotSoLabel(so)}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {showShiftHeader ? <label className="block min-w-0 space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Ca</span>
              {shiftOptions.length === 0 ? (
                <p className="text-xs font-semibold text-zinc-400">Chưa có ca trong cài đặt.</p>
              ) : (
                <SearchableMultiSelect
                  values={cas}
                  onChange={viewOnly ? () => undefined : setCas}
                  options={shiftOptions}
                  placeholder={cas.length ? formatWarehouseShiftSelection(cas) : 'Chọn ca…'}
                  disabled={viewOnly}
                  inputClassName={fieldClass}
                  allowCustomValues={false}
                  hideSelectedFromList
                  keepOptionsOrder
                />
              )}
            </label> : null}
          </div>
          {mode === 'nhap' ? (
            <div className="col-span-2 space-y-0.5">
              <div
                className={`grid gap-x-2 gap-y-1 ${
                  nguonLoai === 'may' || nguonLoai === 'ncc'
                    ? showLoaiSanXuat ? 'grid-cols-3' : 'grid-cols-2'
                    : showLoaiSanXuat ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Nguồn nhập</span>
                  <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
                    <select
                      value={nguonLoai}
                      onChange={viewOnly ? undefined : event => {
                        const value = event.target.value;
                        const nextLoai = value === 'kho' || value === 'may' || value === 'ncc' ? value : '';
                        setNguonLoai(nextLoai);
                        setNguonId('');
                        setTonCuoiRef(null);
                         setNhapKhoDefault('');
                         setLines(current => current.map(line => ({
                           ...line,
                           khoId: '',
                          materialId: '',
                          maHang: '',
                          tenHang: '',
                          tenSanXuat: '',
                          ...(nextLoai === 'ncc' ? {} : { lineNote: '' }),
                          donVi: '',
                          ton: null
                        })));
                      }}
                      disabled={viewOnly}
                      className={fieldClass}
                    >
                      <option value="">Chọn nguồn</option>
                      <option value="kho">Kho</option>
                      <option value="may">Máy</option>
                      <option value="ncc">NCC</option>
                    </select>
                    <SearchableSelect
                      value={nguonId}
                       onChange={viewOnly ? undefined : value => {
                         setNguonId(value);
                         if (nguonLoai === 'kho') selectDefaultNhapKho(value);
                       }}
                      options={(nguonLoai === 'ncc' ? suppliers : nguonLoai === 'may' ? machines : nhapCoreWarehouses) as Option[]}
                      getValue={(item: Option) => item.id}
                      getLabel={(item: Option) => nguonLoai === 'may' ? machineChoiceLabel(item) : item.label}
                      placeholder={nguonLoai === 'ncc'
                        ? 'Chọn nhà cung cấp'
                        : nguonLoai === 'may'
                          ? 'Chọn máy nguồn'
                          : nguonLoai === 'kho'
                            ? 'Chọn kho nhập'
                            : 'Chọn nguồn trước'}
                      inputClassName={fieldClass}
                      comboboxMode
                      comboboxSearchable
                      allowEmpty={nguonLoai === 'ncc'}
                      disabled={viewOnly || !nguonLoai}
                    />
                  </div>
                </div>
                {showLoaiSanXuat ? loaiSanXuatField : null}
                {nguonLoai === 'may' || nguonLoai === 'ncc' ? (
                  <label className="block min-w-0 space-y-0.5">
                     <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Kho nhập · mặc định dòng mới</span>
                     <SearchableSelect
                       value={nhapKhoDefault}
                       onChange={viewOnly ? undefined : selectDefaultNhapKho}
                      options={nhapCoreWarehouses}
                      getValue={(item: Option) => item.id}
                      getLabel={(item: Option) => item.label}
                      placeholder="Chọn kho nhập"
                      inputClassName={fieldClass}
                      comboboxMode
                      comboboxSearchable
                      disabled={viewOnly}
                       dropdownMaxHeight={320}
                     />
                     <span className="block text-[10px] text-zinc-500">Đổi kho không sửa các dòng đã có. Dòng thêm sau sẽ lấy kho mới.</span>
                  </label>
                ) : null}
              </div>
              {isNhapLai && tonCuoiRef !== null ? (
                <p className="text-[11px] font-semibold text-zinc-500">
                  Tồn cuối sổ trộn của máy nguồn (tham chiếu): {formatQty(tonCuoiRef)} — điền SL nhập lại theo thực tế.
                </p>
              ) : null}
            </div>
          ) : isXuatTheoPhanXuong(loaiXuat) ? (
            <p className="col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
              Loại «Xuất theo phân xưởng» đã ngừng dùng. Đổi sang «Xuất theo máy» và chọn {LOAI_SAN_XUAT_LABEL}.
            </p>
          ) : (
            <div className="col-span-2 space-y-1.5">
              <label className="block space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Xuất đến</span>
                <SearchableSelect
                  value={xuatDenValue}
                  onChange={viewOnly ? undefined : value => {
                    const splitAt = value.indexOf('|');
                    const kind = splitAt >= 0 ? value.slice(0, splitAt) : '';
                    const id = splitAt >= 0 ? value.slice(splitAt + 1) : value;
                    if (kind === 'ncc') {
                      setXuatNccId(id);
                      return;
                    }
                    if (destKind === 'may-ptdm' && kind === 'may' && id !== xuatDenId && ptdmKeys.length > 0) {
                      // PTĐM đã chọn gắn với máy cũ; đổi máy thì bỏ lựa chọn/dòng lấy từ PTĐM đó.
                      setPtdmKeys([]);
                      setOrderProductsOpen(false);
                      setLines([emptyLine()]);
                      setInfo('');
                      setError('');
                    }
                    setXuatDenLoai(kind === 'may' ? 'may' : 'kho');
                    setXuatDenId(id);
                  }}
                  options={xuatDenChoices}
                  getValue={(item: { value: string }) => item.value}
                  getLabel={(item: { label: string }) => item.label}
                  getSearchText={(item: { label: string }) => item.label}
                  placeholder={
                    destKind === 'may-ptdm'
                      ? 'Máy theo phiếu trộn định mức'
                      : destKind === 'ncc'
                        ? 'Chọn nhà cung cấp'
                        : destKind === 'may'
                          ? 'Chọn máy'
                          : 'Chọn kho hoặc máy'
                  }
                  inputClassName={fieldClass}
                  comboboxMode
                  comboboxSearchable
                  desktopAutoFlip
                  maxResults={200}
                  disabled={viewOnly}
                />
              </label>
              {destKind === 'may-ptdm' ? (
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">
                    Phiếu trộn định mức <span className="font-semibold normal-case tracking-normal text-zinc-400">(chọn máy để lọc danh sách; tick để tự điền NVL)</span>
                  </span>
                  <button
                    type="button"
                    ref={ptdmTriggerRef}
                    onClick={viewOnly ? undefined : () => setPtdmOpen(open => !open)}
                    disabled={viewOnly}
                    className={`${fieldClass} flex items-center justify-between gap-2 text-left ${viewOnly ? 'cursor-not-allowed' : ''}`}
                  >
                    <span className={`truncate ${ptdmKeys.length ? 'text-zinc-800' : 'text-zinc-400'}`}>
                      {ptdmKeys.length ? `Đã chọn (${ptdmKeys.length}) phiếu trộn định mức` : 'Chọn phiếu trộn định mức...'}
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-400 ${ptdmOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {ptdmOpen && ptdmMenu && !viewOnly ? createPortal(
                    <div ref={ptdmPanelRef} className="fixed z-[200] space-y-2 rounded-lg border border-zinc-200 bg-white p-2.5 shadow-lg" style={ptdmMenu}>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                        <input value={ptdmSearch} onChange={viewOnly ? undefined : event => setPtdmSearch(event.target.value)} disabled={viewOnly} className={`${fieldClass} pl-8`} placeholder="Gõ để lọc tên phiếu trộn..." />
                      </div>
                      {loadingNorms ? (
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400"><Loader2 className="h-3.5 w-3.5 animate-spin" />Đang tải phiếu trộn định mức...</p>
                      ) : ptdmOptionsForMachine.filter(item => item.name.toLocaleLowerCase('vi').includes(ptdmSearch.trim().toLocaleLowerCase('vi'))).length === 0 ? (
                        <p className="text-xs font-semibold text-zinc-400">{xuatDenId ? 'Máy đã chọn chưa có lệnh hoặc phiếu trộn định mức khả dụng.' : 'Chưa có phiếu trộn định mức (hoặc các PTĐM đều thuộc lệnh đã hoàn thành).'}</p>
                      ) : (
                        <div className="flex max-h-52 flex-wrap gap-1.5 overflow-y-auto">
                          {ptdmOptionsForMachine.filter(item => item.name.toLocaleLowerCase('vi').includes(ptdmSearch.trim().toLocaleLowerCase('vi'))).map(option => {
                            const checked = ptdmKeys.includes(option.key);
                            return (
                              <label key={option.key} className={`inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${checked ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]' : 'border-zinc-200 bg-white text-zinc-700'}`}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => applyPtdm(checked ? ptdmKeys.filter(key => key !== option.key) : [...ptdmKeys, option.key])}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-zinc-300 text-[#ef1b2d]"
                                />
                                <span className="truncate">{option.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                      <div className="flex justify-end border-t border-zinc-100 pt-2">
                        <button type="button" onClick={() => setPtdmOpen(false)} className="h-7 rounded-lg border border-zinc-200 px-2.5 text-[11px] font-bold text-zinc-600">Xong</button>
                      </div>
                    </div>,
                    document.body
                  ) : null}
                  {ptdmKeys.length > 0 ? (
                    <button
                      type="button"
                      aria-expanded={orderProductsOpen}
                      onClick={() => setOrderProductsOpen(open => !open)}
                      className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-extrabold text-zinc-700 hover:border-zinc-400"
                    >
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${orderProductsOpen ? 'rotate-90' : '-rotate-90'}`} />
                      {orderProductsOpen ? 'Ẩn sản phẩm theo lệnh' : 'Xem sản phẩm theo lệnh'}
                      <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px]">{selectedOrderProductCount}</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
          <label className="block space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Người lập</span>
            <SearchableSelect
              value={nguoiLap}
              onChange={viewOnly ? undefined : setNguoiLap}
              options={staff}
              getValue={(item: { id: string }) => item.id}
              getLabel={(item: { label: string }) => item.label}
              placeholder="Chọn người lập"
              inputClassName={fieldClass}
              comboboxMode
              comboboxSearchable
              disabled={viewOnly}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Địa điểm</span>
            <input value={diaDiem} onChange={viewOnly ? undefined : event => setDiaDiem(event.target.value)} disabled={viewOnly} className={fieldClass} placeholder="VD: Phú Thọ" />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Lý do</span>
            <input value={lyDo} onChange={viewOnly ? undefined : event => setLyDo(event.target.value)} disabled={viewOnly} className={fieldClass} placeholder={mode === 'nhap' ? 'VD: Nhập mua ngoài...' : 'VD: Xuất sản xuất...'} />
          </label>
          <label className="block space-y-0.5">
            <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Ghi chú</span>
            <input value={ghiChu} onChange={viewOnly ? undefined : event => setGhiChu(event.target.value)} disabled={viewOnly} className={fieldClass} placeholder="Số chứng từ gốc kèm theo..." />
          </label>
        </div>
        ) : null}

        {mode === 'xuat' ? (
          <>
            <XuatNvlDetail
              lines={lines}
              sourceWarehouses={(nvlWarehouses.length ? nvlWarehouses : warehouses) as Option[]}
              machines={machines}
              materials={materials}
              materialsForSource={materialsForSource}
              headerNgay={ngay}
              headerCa={cas[0] || ''}
              onChange={bindXuatLines}
              onRefreshCatalog={() => { void refreshCatalog(); }}
              refreshing={refreshingCatalog}
              viewOnly={viewOnly}
              editingId={editingId}
              editingSlipCodes={editingSlipCodes}
              stockRev={stockRev}
              checkMachineStock={loaiXuat !== 'Nhập lại từ máy vào kho'}
            />
          </>
        ) : null}
        {mode === 'nhap' ? <><div className="space-y-2">
          {!viewOnly && nguonLoai === 'ncc' && !isSxRelatedLoaiNhap(loaiNhap) && (
            <details className="rounded-lg border border-zinc-200 p-2">
              <summary className="cursor-pointer text-sm font-bold">Thêm NVL vào danh mục</summary>
              <div className="mt-2 flex flex-wrap gap-2">
                {([['code', 'Mã NVL'], ['productionName', 'Tên sản xuất'], ['unit', 'Đơn vị']] as const)
                  .map(([key, label]) => <input key={key} aria-label={label} placeholder={label} className={fieldClass}
                    value={newMaterial[key]} onChange={event => setNewMaterial(current => ({ ...current, [key]: event.target.value }))} />)}
                <select className={fieldClass} aria-label="Tính chất NVL" value={newMaterial.warehouseClass}
                  onChange={event => setNewMaterial(current => ({ ...current, warehouseClass: event.target.value }))}>
                  <option value="nvl_chinh">Nguyên vật liệu chính</option><option value="nvl_phu">Nguyên vật liệu phụ</option>
                </select>
                <button type="button" disabled={addingMaterial} onClick={() => void addPurchaseMaterial()} className="rounded bg-red-600 px-3 text-sm font-bold text-white">Tạo và chọn NVL</button>
              </div>
            </details>
          )}
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
               <div className="min-w-[92rem]">
               <div className="grid items-center gap-1 bg-[#ef1b2d] px-2 py-1.5 text-[9px] font-black uppercase tracking-wide text-white" style={{ gridTemplateColumns: inboundGridTemplate }}>
                 <span className="text-center">#</span>
                 <span>Kho NVL</span>
                 <span>Mã</span>
                <span>Tên sản xuất</span>
                {showInboundLineNote ? <span>Diễn giải</span> : null}
                <span>SL</span>
                <span>Giá</span>
                <span>Kg</span>
                <span className="text-right">TT</span>
                <span className="text-right">CP khác</span>
                <span className="text-right">Tổng CP</span>
                <span className="text-right">Nhập</span>
                <span className="text-center">CP</span>
                <span />
              </div>
               {lines.map((line, index) => {
                 const khoId = line.khoId;
                // Phiếu nhập chọn từ toàn bộ danh mục; kho dòng là nơi nhận hàng.
                const khoMaterials = materials;
                const sxOptions = khoMaterials.filter(item =>
                  item.code.trim().toLocaleLowerCase('vi') === line.maHang.trim().toLocaleLowerCase('vi')
                  && String(item.productionName || '').trim()
                );
                const sxText = String(line.tenSanXuat || '').trim();
                function applyNhapMaterial(item: MaterialOption) {
                  const next = {
                    ...line,
                    khoId,
                    materialId: String(item.id || '').trim(),
                    maHang: item.code,
                    tenHang: item.name,
                    donVi: String(item.unit || '').trim(),
                    tenSanXuat: String(item.productionName || '').trim(),
                    warehouseClass: warehouseClassFromPhanLoai(String(item.phanLoai || '')),
                    tonDau: null,
                    tonDauDirty: false,
                    sourceInboundLineId: '',
                    sourceInboundSlipCode: '',
                    loMoi: false
                  };
                  patchLine(index, next);
                  void refreshTon(index, next);
                }
                const kemLine = sumKemDraft(line.chiPhiKemTheo);
                const ttLine = lineAmount(line);
                const tongCpLine = ttLine === null && kemLine <= 0
                  ? null
                  : roundKem((ttLine || 0) + kemLine);
                return (
                  <React.Fragment key={line.key}>
                  <div
                     className={`grid items-center gap-1 px-2 py-1 ${returnActive ? '' : 'border-b border-zinc-100 last:border-b-0'}`}
                     style={{ gridTemplateColumns: inboundGridTemplate }}
                  >
                    <div className="text-center text-[11px] font-bold text-zinc-500">{index + 1}</div>
                    <SearchableSelect
                      value={line.khoId}
                      onChange={viewOnly ? undefined : value => patchLine(index, moveNhapLineToKho(line, value))}
                      options={nhapCoreWarehouses}
                      getValue={(item: Option) => item.id}
                      getLabel={(item: Option) => item.label}
                      placeholder="Chọn kho NVL"
                      inputClassName={fieldClass}
                      comboboxMode
                      comboboxSearchable
                      disabled={viewOnly}
                      dropdownMaxHeight={320}
                    />
                    <SearchableSelect
                      value={line.materialId || line.maHang}
                      onChange={value => {
                        const found = khoMaterials.find(item => String(item.id || '').trim() === value);
                        if (found) applyNhapMaterial(found);
                      }}
                      options={khoMaterials}
                      getValue={item => String((item as MaterialOption).id || '').trim()}
                      getLabel={item => String((item as MaterialOption).groupCode || '')}
                      getMissingLabel={() => nvlGroupCodeOf(line.materialId, line.maHang, line.tenSanXuat)}
                      getOptionLabel={item => {
                        const row = item as MaterialOption;
                        const sxName = String(row.productionName || '').trim();
                        const parentCode = String(row.groupCode || '').trim();
                        return [...new Set([parentCode, sxName].filter(Boolean))].join(' · ');
                      }}
                      getSearchText={item => {
                        const row = item as MaterialOption;
                        const parentCode = String(row.groupCode || '').trim();
                        return [parentCode, row.name, row.productionName]
                          .map(value => String(value || '').trim())
                          .filter(Boolean)
                          .join(' ');
                      }}
                      placeholder="Mã"
                      searchPlaceholder="Tìm mã hoặc tên sản xuất; nhiều từ khóa cách nhau bằng dấu phẩy"
                      disabled={viewOnly}
                      inputClassName={fieldClass}
                      comboboxMode
                      comboboxSearchable
                      dropdownMaxHeight={360}
                    />
                    {line.maHang.trim() ? (
                      <SearchableSelect
                        value={sxText ? (line.materialId || sxText) : ''}
                        onChange={value => {
                          const v = String(value || '').trim();
                          const match = khoMaterials.find(option => String(option.id || '').trim() === v)
                            ?? sxOptions.find(option => normNvlIdentityText(option.productionName || '') === normNvlIdentityText(v));
                          if (match) {
                            applyNhapMaterial(match);
                            return;
                          }
                          if (!v) {
                            if (line.materialId.trim()) return;
                            patchLine(index, { tenSanXuat: '' });
                            return;
                          }
                          const sibling = lines.find((other, otherIndex) => otherIndex !== index
                            && other.khoId === khoId
                            && normNvlIdentityText(other.maHang) === normNvlIdentityText(line.maHang)
                            && normNvlIdentityText(other.tenHang) === normNvlIdentityText(line.tenHang)
                            && normNvlIdentityText(other.tenSanXuat) === normNvlIdentityText(v)
                            && String(other.tenSanXuat || '').trim() !== '');
                          if (sibling) {
                            const siblingMatch = khoMaterials.find(option => String(option.id || '').trim() === String(sibling.materialId || '').trim());
                            if (siblingMatch) {
                              applyNhapMaterial(siblingMatch);
                              return;
                            }
                            patchLine(index, {
                              materialId: '',
                              tenHang: sibling.tenHang,
                              donVi: sibling.donVi || line.donVi,
                              warehouseClass: sibling.warehouseClass,
                              tenSanXuat: String(sibling.tenSanXuat || '').trim(),
                              khoId
                            });
                            return;
                          }
                          patchLine(index, { materialId: '', tenSanXuat: v, khoId });
                        }}
                        options={sxOptions}
                        getValue={item => String((item as MaterialOption).id || '').trim()}
                        getLabel={item => String((item as MaterialOption).productionName || '').trim()}
                        placeholder={line.materialId ? 'Tên SX' : 'Gõ/chọn SX'}
                        multiline
                        multilineMinHeight="3.25rem"
                        disabled={viewOnly}
                        inputClassName={`${fieldClass} ${!line.materialId.trim() && line.tenSanXuat.trim() ? 'border-amber-400 bg-amber-50' : ''}`}
                        allowEmpty
                        showAllWhenQueryMatchesSelection
                        revertOnBlurMismatch
                        dropdownMaxHeight={280}
                      />
                    ) : (
                      <div className={`${fieldClass} flex items-center bg-zinc-50 text-zinc-400`}>—</div>
                    )}
                    {showInboundLineNote ? (
                      <textarea
                        rows={3}
                        value={line.lineNote || ''}
                        onChange={viewOnly ? undefined : event => patchLine(index, { lineNote: event.target.value })}
                        disabled={viewOnly}
                        className="min-h-[4.5rem] w-full min-w-0 resize-y rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-semibold leading-5 text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 disabled:bg-zinc-50 disabled:text-zinc-500"
                        placeholder="Nhập diễn giải cho dòng NVL..."
                        aria-label={`Diễn giải dòng ${index + 1}`}
                      />
                    ) : null}
                    <input
                      value={line.soLuong}
                      onChange={viewOnly ? undefined : event => patchLine(index, { soLuong: event.target.value, khoId })}
                      onBlur={viewOnly ? undefined : event => {
                        if (!event.target.value.trim()) return;
                        const parsed = parseLocalizedNumber(event.target.value);
                        if (Number.isFinite(parsed)) patchLine(index, { soLuong: formatNumber(parsed, 3) });
                      }}
                      disabled={viewOnly}
                      inputMode="decimal"
                      className={fieldClass}
                      placeholder={line.ton === null ? '0' : `tồn ${formatQty(line.ton)}`}
                      title={line.ton === null ? 'Số lượng' : `Tồn ${formatQty(line.ton)}`}
                    />
                    <NvlPriceSelect
                      maHang={line.maHang}
                      value={line.donGia}
                      onChange={next => patchLine(index, { donGia: next, khoId })}
                      disabled={viewOnly || (returnActive && returnPrices[index] != null)}
                      inputClassName={fieldClass}
                    />
                    <div className={`${fieldClass} flex items-center justify-end bg-emerald-50/60 font-mono text-[11px] font-bold text-emerald-800`}>
                      {formatWarehouseWeightKg(lineWeight(line))}
                    </div>
                    <div className="truncate text-right font-mono text-[11px] font-bold tabular-nums text-zinc-800">
                      {ttLine === null ? '—' : formatMoney(ttLine, 0)}
                    </div>
                    <div className="truncate text-right font-mono text-[11px] font-bold tabular-nums text-amber-800">
                      {kemLine > 0 ? formatMoney(kemLine, 0) : '—'}
                    </div>
                    <div className="truncate text-right font-mono text-[11px] font-bold tabular-nums text-zinc-900">
                      {tongCpLine === null ? '—' : formatMoney(tongCpLine, 0)}
                    </div>
                    <div className="truncate text-right font-mono text-[11px] font-bold tabular-nums text-sky-800">
                      {lineImportAmount(line) === null ? '—' : formatMoney(lineImportAmount(line) as number, 0)}
                    </div>
                    <button
                      type="button"
                      onClick={() => setChiPhiLineKey(line.key)}
                      className="min-h-8 min-w-10 rounded-md border border-amber-300 bg-amber-50 px-2 text-[12px] font-black text-amber-900 shadow-sm"
                      title={kemLine > 0 ? `Kèm ${formatMoney(kemLine, 0)}` : 'Chi phí'}
                    >
                      {line.chiPhiKemTheo.length ? `CP(${line.chiPhiKemTheo.length})` : 'CP'}
                    </button>
                    <div className="flex items-center justify-center">
                      {!viewOnly ? (
                        <button type="button" onClick={() => setLines(current => current.filter((_, i) => i !== index))} className="text-rose-600" aria-label="Xóa dòng">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {returnActive ? (
                    <div className="flex items-start gap-2 border-b border-zinc-100 pb-2 pl-10 pr-2 text-xs last:border-b-0">
                      <span className="shrink-0 pt-1 font-bold text-zinc-700">Cộng trả vào lô</span>
                      {keepsOwnLot(line) ? (
                        <span className="pt-1 text-zinc-700">Giữ lô riêng đã lập trên phiếu này.</span>
                      ) : (
                        <ReturnLotField
                          label={line.tenSanXuat || `dòng ${index + 1}`}
                          state={returnLots.lines[index]}
                          loading={returnLots.loading}
                          error={returnLots.error}
                          onRetry={returnLots.reload}
                          pick={{ lotId: line.sourceInboundLineId, newLot: Boolean(line.loMoi), price: '' }}
                          onChange={pick => patchLine(index, { sourceInboundLineId: pick.lotId, sourceInboundSlipCode: '', loMoi: pick.newLot })}
                        />
                      )}
                    </div>
                  ) : null}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
          {(() => {
            const active = lines.find(line => line.key === chiPhiLineKey) || null;
            return (
              <ChiPhiLineModal
                open={Boolean(active)}
                title={active ? `${nvlGroupCodeOf(active.materialId, active.maHang, active.tenSanXuat) || 'Dòng'} · ${active.tenSanXuat || 'Chưa chọn mã'}` : ''}
                maHang={active?.maHang || ''}
                items={active?.chiPhiKemTheo || []}
                disabled={viewOnly}
                onClose={() => setChiPhiLineKey(null)}
                onSave={next => {
                  if (!active) return;
                  setLines(current => current.map(line => (line.key === active.key ? { ...line, chiPhiKemTheo: next } : line)));
                }}
              />
            );
          })()}
          <button
            type="button"
            onClick={() => setLines(current => [...current, {
              ...emptyLine(),
               khoId: (nguonLoai === 'kho' && nguonId ? nguonId : '') || nhapKhoDefault
            }])}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#ef1b2d]"
          >
            <Plus className="h-4 w-4" /> Thêm dòng
          </button>
        </div>
        </> : (
          <p className="text-[11px] font-semibold text-zinc-500">
            {destKind === 'ncc'
              ? 'Xuất đến là nhà cung cấp nhận hàng trả. Mỗi dòng chọn Xuất từ là kho hoặc máy. Chọn kho thì danh sách NVL là NVL của kho đó.'
              : destKind === 'may-ptdm'
                ? 'Xuất đến là máy nhận hàng, tự điền từ phiếu trộn định mức đã tick. Mỗi dòng vẫn chọn Xuất từ là kho hoặc máy.'
                : destKind === 'phan-xuong'
                  ? 'Xuất đến phân xưởng (Đặc / Sóng / Rỗng / Nẹp). Không chọn máy. Mỗi dòng chọn Xuất từ là kho hoặc máy.'
                  : destKind === 'may'
                    ? 'Xuất đến là máy nhận hàng. Mỗi dòng chọn Xuất từ là kho hoặc máy.'
                    : 'Xuất đến là nơi nhận (kho hoặc máy). Mỗi dòng chọn Xuất từ là kho hoặc máy. Chọn kho thì danh sách NVL là NVL của kho đó.'}
          </p>
        )}
        {warning ? (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{warning}
          </p>
        ) : null}
        {(() => {
          const filled = lines.filter(line => line.maHang.trim());
          const tongHang = roundKem(filled.reduce((sum, line) => sum + (lineAmount(line) || 0), 0));
          const tongNhapKho = roundKem(filled.reduce((sum, line) => sum + (lineImportAmount(line) || 0), 0));
          return (
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-bold text-zinc-800 sm:grid-cols-3">
              <span>Tổng trọng lượng <strong className="font-mono">{formatQty(tongKgAll)}</strong></span>
              <span>Tổng thành tiền <strong className="font-mono">{formatMoney(tongHang, 0)}</strong></span>
              <span>Tổng chi phí kèm <strong className="font-mono">{formatMoney(tongKemAll, 0)}</strong></span>
              <span>Tổng giá nhập kho <strong className="font-mono">{formatMoney(tongNhapKho, 0)}</strong></span>
            </div>
          );
        })()}
        {error ? <p className="text-sm font-semibold text-rose-600">{error}</p> : null}
        {info ? <p className="text-sm font-semibold text-emerald-700">{info}</p> : null}
      </section>
      </div>

      <div className="z-30 shrink-0 space-y-2 border-t border-zinc-200 bg-white/95 px-2 py-2 shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur">
        <div className="flex flex-wrap gap-2">
          {!viewOnly && (
            <button type="button" onClick={previewDraft} className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#ef1b2d] px-4 text-xs font-extrabold text-[#ef1b2d]">
              <Printer className="h-4 w-4" /> Xem trước
            </button>
          )}
          <button
            type="button"
            disabled={viewOnly ? false : saving}
            onClick={viewOnly ? onBack : () => void onSave()}
            className={`h-9 flex-1 rounded-lg px-4 text-xs font-extrabold text-white sm:flex-none ${
              viewOnly ? 'bg-zinc-400' : 'bg-[#ef1b2d] disabled:opacity-60'
            }`}
          >
            {viewOnly ? 'Đóng' : saving ? 'Đang lưu…' : editingId ? 'Cập nhật' : 'Lưu phiếu'}
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-extrabold text-zinc-700"
          >
            <ChevronLeft className="h-4 w-4" /> Quay lại
          </button>
          <button
            type="button"
            onClick={onHome || onBack}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-extrabold text-zinc-700"
          >
            <Home className="h-4 w-4" /> Trang chủ
          </button>
          <button
            type="button"
            disabled={loadingMaster || refreshingCatalog}
            onClick={() => void loadMasterData(true)}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-extrabold text-zinc-700 disabled:opacity-60"
          >
            {loadingMaster ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Tải lại
          </button>
        </div>
      </div>

      {orderProductsOpen && selectedPtdmOptions.length > 0 ? (
        <div
          className="fixed inset-0 z-[280] bg-black/35"
          role="presentation"
          onMouseDown={event => { if (event.target === event.currentTarget) setOrderProductsOpen(false); }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="xuat-nvl-order-products-title"
            className="absolute inset-y-0 right-0 flex w-[min(680px,96vw)] flex-col bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4">
              <div className="min-w-0">
                <h2 id="xuat-nvl-order-products-title" className="text-base font-black text-zinc-950">Sản phẩm theo lệnh sản xuất</h2>
                <p className="mt-1 text-xs font-medium text-zinc-500">Danh sách lấy từ lệnh SX liên kết với phiếu tỷ lệ trộn định mức.</p>
              </div>
              <button type="button" onClick={() => setOrderProductsOpen(false)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50" aria-label="Đóng danh sách sản phẩm theo lệnh">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {(additionalRequirements.proposals.length > 0 || additionalRequirements.warnings.length > 0) && (
                <section className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
                  <h3 className="font-bold">Gợi ý xuất bổ sung theo PTĐM</h3>
                  {additionalRequirements.proposals.map(row => <p key={JSON.stringify([row.code, row.name])}>
                    {[nvlGroupCodeOf('', row.code, row.name), row.name].filter(Boolean).join(' · ')} · {formatQty(row.kg)} kg
                  </p>)}
                  {additionalRequirements.warnings.map((message, index) => <p key={index}>{message}</p>)}
                </section>
              )}
              {selectedProductionOrders.length ? selectedProductionOrders.map(order => (
                <section key={order.id} className="overflow-hidden rounded-xl border border-zinc-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-50 px-3 py-2.5">
                    <div>
                      <h3 className="text-sm font-black text-zinc-900">Lệnh {order.orderCode}</h3>
                      <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">{order.machine || 'Chưa có máy'}{order.shift ? ` · ${order.shift}` : ''}{order.startDate ? ` · ${order.startDate.split('-').reverse().join('/')}` : ''}</p>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-600 ring-1 ring-zinc-200">{order.lines.length} sản phẩm</span>
                  </div>
                  {order.lines.length ? (
                    <div className="overflow-x-auto">
                      <table className="min-w-[620px] w-full text-xs">
                        <thead>
                          <tr className="bg-zinc-900 text-left text-white">
                            <th className="px-3 py-2">Mã SP</th>
                            <th className="min-w-48 px-3 py-2">Tên sản phẩm theo lệnh</th>
                            <th className="px-3 py-2">ĐVT</th>
                            <th className="px-3 py-2 text-right">SL</th>
                            <th className="px-3 py-2 text-right">KG</th>
                            <th className="px-3 py-2 text-right">M²</th>
                            <th className="px-3 py-2 text-right">M dài</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...order.lines].sort((a, b) => {
                            const get = (line: typeof a) => {
                              const signals = buildMixingNormProductSignals({ productionName: line.productionName, maAmis: line.amisCode || line.code, tenSp: line.name });
                              const group = resolveWorkshopType(signals.px || '');
                              const max = Number.MAX_SAFE_INTEGER;
                              return group === 'dac' ? [0, line.mDaiPerUnit ? (line.m2PerUnit ?? max) / line.mDaiPerUnit : max, signals.doLi ?? max] :
                                group === 'song' ? [1, line.lengthM && line.weightKg != null ? line.weightKg / line.lengthM : signals.kg ?? max, signals.doDaiM ?? max] :
                                group === 'rong' ? [2, signals.doLi ?? max, 0] : [3, 0, 0];
                            };
                            const left = get(a), right = get(b);
                            return left[0] - right[0] || left[1] - right[1] || left[2] - right[2] || a.code.localeCompare(b.code, 'vi', { numeric: true });
                          }).map((line, index) => (
                            <tr key={`${line.code}-${line.amisCode || ''}-${index}`} className="border-t border-zinc-100 align-top">
                              <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-zinc-800">{line.code || line.amisCode || '—'}</td>
                              <td className="px-3 py-2">
                                <div className="font-semibold text-zinc-900">{line.productionName || line.name || '—'}</div>
                                {line.name && line.name !== line.productionName ? <div className="mt-0.5 text-[11px] text-zinc-500">{line.name}</div> : null}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2">{line.unit || '—'}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">{line.quantity == null ? '—' : formatQty(line.quantity)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right">{line.weightKg == null ? '—' : formatQty(line.weightKg)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right">{line.areaM2 == null ? '—' : formatQty(line.areaM2)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right">{line.lengthM == null ? '—' : formatQty(line.lengthM)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="px-3 py-5 text-center text-xs font-semibold text-zinc-500">Lệnh này chưa có dòng sản phẩm.</p>}
                </section>
              )) : (
                <div className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm font-semibold text-zinc-500">
                  Không tìm thấy lệnh sản xuất liên kết hoặc chưa có sản phẩm trong lệnh.
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : null}

      <WarehouseSlipPrintModal open={Boolean(printSlips)} slips={printSlips} onClose={() => setPrintSlips(null)} />
    </div>
  );
}

export { TongHopListPanel } from './list';
export { TongHopViewModal } from './ViewModal';
export { NvlDotMayPanel } from './NvlDotMayPanel';
export { MoPhongNvlPanel } from './MoPhongNvlPanel';
