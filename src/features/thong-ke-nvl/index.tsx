import { NvlGroupCode, useNvlGroupCodeOf } from '../../components/NvlGroupCode';
import { isIsoDate } from '../../utils/isoDate';
import { downloadNvlExcel } from '../../utils/nvlExcel';
import { movementOf, scopeBalance, type UsageReport } from './stockModel';
import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, LayoutDashboard, Loader2, Pencil, Search, Trash2, Undo2 } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';
import { showAppToast } from '../../lib/appToast';
import SearchableMultiSelect from '../../components/SearchableMultiSelect';
import { VnCalendarPicker } from '../so-che-do-may';
import { queueTongHopEdit, queueTongHopMachineReturn, type MachineReturnDraft, type TongHopHeader } from '../xuat-nhap-tong-hop/model';
import { sumKemStored } from '../xuat-nhap-tong-hop/chiPhiKemTheo';
import { formatMoney, formatNumber, formatQty } from '../../utils';
import { normalizeWarehouseName } from '../kho-hang';
import { getProductionShiftOptions, normalizeShiftSettings, type ShiftOption } from '../../utils/shiftSettings';
import { MachineStockTab } from './MachineStockTab';
import { machineDeductionCode, mergedSlipCodes, oldDeductionCodes } from './linkedSlipCodes';
import { MachineDeductionTable } from './MachineDeductionTable';
import type { AuthUser } from '../../app/authUser';
import { XacNhanTraKhoTab } from '../tra-lai-kho/XacNhanTraKhoTab';
import { callTraKho } from '../tra-lai-kho/RequestList';
import type { TraKhoRequest } from '../tra-lai-kho/logic';

type PickOption = { id: string; label: string; name?: string };

type SlipLine = Record<string, unknown>;

type WarehousePriceBalance = {
  ma_npl: string;
  ten_nvl_sx: string;
  ten_kho: string;
  don_vi: string;
  ton_cuoi: number;
  gia_ton?: Array<{ don_gia: number; so_luong: number; thanh_tien: number; chua_ro_gia?: boolean; ly_do?: string }>;
};

type SlipRecord = {
  id: string;
  ma_phieu_chung: string;
  ma_phieu_nhap?: string | null;
  ma_phieu_xuat?: string | null;
  ly_do?: string | null;
  loai: string;
  ngay: string;
  kho_dich: string | null;
  nguon_loai: string | null;
  nguon_id: string | null;
  dich_loai: string | null;
  dich_id: string | null;
  loai_nhap: string | null;
  loai_xuat: string | null;
  trang_thai: string | null;
  chi_tiet: SlipLine[];
  dot_san_xuat_id?: string;
  dot_so?: number;
  /** Loại sản xuất (Đặc | Sóng | Rỗng | Nẹp). */
  phan_xuong?: string | null;
};

type ReportRow = {
  key: string;
  slipId: string;
  ngay: string;
  maPhieu: string;
  kind: 'nhap' | 'xuat';
  maHang: string;
  tenHang: string;
  tenSx: string;
  kho: string;
  may: string;
  source: string;
  reason: string;
  dot: string;
  loaiSx: string;
  unit: string;
  kg?: number;
  slNhap: number;
  donGiaNhap: number;
  giaNhapKho: number;
  thanhTienNhap: number;
  thanhTienNhapKho: number;
  slXuat: number;
  donGiaXuat: number;
  thanhTienXuat: number;
};

function todayIso() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function firstDayOfMonthIso() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
}

function formatDateVN(iso: string) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : String(iso || '').slice(0, 10);
}

function num(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function text(value: unknown) {
  return String(value ?? '').trim();
}

/** Chuẩn hóa để khớp máy/kho: không phân biệt hoa thường, dấu, khoảng trắng thừa. */
export function foldPartyKey(value: string) {
  return normalizeWarehouseName(text(value)).replace(/\s+/g, ' ').trim();
}

/** Gom mọi kho/máy liên quan của 1 dòng chi tiết (cả header lẫn dòng, cả nguồn lẫn đích). */
export function collectLineParties(slip: SlipRecord, line: SlipLine): { khos: string[]; mays: string[] } {
  const khos: string[] = [];
  const mays: string[] = [];
  const pushKho = (value: unknown) => {
    const v = text(value);
    if (v && v !== '-') khos.push(v);
  };
  const pushMay = (value: unknown) => {
    const v = text(value);
    if (v && v !== '-') mays.push(v);
  };
  const route = (loai: unknown, id: unknown, ten: unknown) => {
    const kind = foldPartyKey(String(loai ?? ''));
    const idText = text(id);
    const tenText = text(ten);
    if (kind === 'may') {
      if (idText) pushMay(idText);
      if (tenText && tenText !== idText) pushMay(tenText);
    } else if (kind === 'kho' || kind === 'ncc') {
      if (idText) pushKho(idText);
      if (tenText && tenText !== idText) pushKho(tenText);
    } else {
      if (idText) pushKho(idText);
      if (tenText && tenText !== idText) pushKho(tenText);
    }
  };

  pushKho(line.kho_dong_ten);
  pushKho(line.kho_dong_id);
  pushKho(slip.kho_dich);
  if (text(line.may)) pushMay(line.may);
  route(slip.nguon_loai, slip.nguon_id, null);
  route(slip.dich_loai, slip.dich_id, null);
  route(line.src_loai, line.src_id, line.src_ten);
  route(line.nguon_dong_loai, line.nguon_dong_id, line.nguon_dong_ten);
  route(line.dich_dong_loai, line.dich_dong_id, null);
  return { khos, mays };
}

/** Điều kiện đa chọn: trống = tất cả; có chọn thì dòng phải khớp ≥1 máy đã chọn VÀ ≥1 kho đã chọn. */
export function matchPartyFilter(
  parties: { khos: string[]; mays: string[] },
  maySet: Set<string>,
  khoSet: Set<string>
) {
  if (maySet.size > 0) {
    const hit = parties.mays.some(m => maySet.has(foldPartyKey(m)));
    if (!hit) return false;
  }
  if (khoSet.size > 0) {
    const hit = parties.khos.some(k => khoSet.has(foldPartyKey(k)));
    if (!hit) return false;
  }
  return true;
}

export type PartyKind = 'may' | 'kho';

/**
 * Bản đồ giá trị → loại (máy/kho) dựng từ danh mục đã load (ma_may + ten_may + ten_kho).
 * Phiếu lưu máy/kho dưới nhiều biến thể (mã, tên, label gộp, cột legacy) nên tra theo
 * GIÁ TRỊ thay vì theo tên cột — cột nào chứa giá trị của máy đã chọn thì dòng đó liên quan máy.
 */
export function buildPartyAliasKind(
  machineOptions: PickOption[],
  warehouseOptions: PickOption[]
): Map<string, PartyKind> {
  const map = new Map<string, PartyKind>();
  const addMay = (value: string) => {
    const key = foldPartyKey(value);
    if (key) map.set(key, 'may');
  };
  for (const item of machineOptions) {
    addMay(item.id);
    for (const part of item.label.split('—')) addMay(part);
  }
  for (const item of warehouseOptions) {
    const key = foldPartyKey(item.id);
    if (key && !map.has(key)) map.set(key, 'kho');
    const labelKey = foldPartyKey(item.label);
    if (labelKey && !map.has(labelKey)) map.set(labelKey, 'kho');
  }
  return map;
}

/** Các key hàng hóa/số liệu/ngày tháng/ghi chú — không dùng để nhận diện máy/kho. */
const TOKEN_SKIP_KEYS = new Set([
  'ma_hang', 'ten_hang', 'ten_nvl_sx', 'don_vi', 'so_luong', 'don_gia', 'thanh_tien',
  'quy_doi_kg', 'chi_phi_kem_theo', 'phan_loai_nvl', 'so_luong_ct', 'nhom_vthh',
  'norm_kg_per_unit', 'link_anh_can_thuc_te', 'link_anh_can_thuc_te_public_id',
  'ma_phieu_chung', 'ngay', 'loai', 'loai_nhap', 'loai_xuat', 'trang_thai', 'ca',
  'ca_dong', 'ngay_dong', 'dia_diem', 'ly_do', 'ghi_chu', 'nguoi_lap', 'nguoi_giao',
  'ton_dau_ca', 'ton_dau_ca_may', 'ma_phieu_nhap', 'ma_phieu_xuat',
  'ma_phieu_nhap_huy', 'ma_phieu_xuat_huy', 'id', 'created_at', 'updated_at'
]);

/** Gom mọi chuỗi định danh của phiếu + dòng (mã/ten kho-máy-nguồn-đích, bỏ số liệu). */
export function collectLineTokens(slip: SlipRecord, line: SlipLine): string[] {
  const out: string[] = [];
  const push = (value: unknown) => {
    const s = text(value);
    if (s && s !== '-') out.push(s);
  };
  for (const [key, value] of Object.entries(slip)) {
    if (key === 'chi_tiet' || TOKEN_SKIP_KEYS.has(key)) continue;
    push(value);
  }
  for (const [key, value] of Object.entries(line)) {
    if (TOKEN_SKIP_KEYS.has(key)) continue;
    push(value);
  }
  return out;
}

/**
 * Khớp đa chọn theo giá trị (OR): dòng được giữ khi có ≥1 token là máy
 * HOẶC kho đã chọn. Trống cả hai = tất cả. Token không tra được loại
 * (máy/kho đã xóa khỏi danh mục) thì so thô với lựa chọn để không mất dữ liệu cũ.
 */
export function matchTokenFilter(
  tokens: string[],
  maySet: Set<string>,
  khoSet: Set<string>,
  aliasKind: Map<string, PartyKind>
) {
  if (maySet.size === 0 && khoSet.size === 0) return true;
  for (const token of tokens) {
    const key = foldPartyKey(token);
    if (!key) continue;
    const kind = aliasKind.get(key);
    if (kind === 'may') {
      if (maySet.has(key)) return true;
    } else if (kind === 'kho') {
      if (khoSet.has(key)) return true;
    } else if (maySet.has(key) || khoSet.has(key)) {
      return true;
    }
  }
  return false;
}

type MovementSide = 'xuat' | 'nhap' | 'tru-may';
const MOVEMENT_SIDES: MovementSide[] = ['xuat', 'nhap', 'tru-may'];
const MOVEMENT_SIDE_LABEL: Record<MovementSide, string> = { xuat: 'Xuất', nhap: 'Nhập', 'tru-may': 'Trừ tồn máy' };

/** Chứng từ: ngày mới nhất trước, cùng ngày thì số phiếu lớn trước (so theo số, 100 > 99). */
function newestSlipFirst(a: { ngay: string; maPhieu: string }, b: { ngay: string; maPhieu: string }) {
  return b.ngay.localeCompare(a.ngay) || b.maPhieu.localeCompare(a.maPhieu, 'vi', { numeric: true });
}

export function ThongKeNvlPanel({ onBack, onEdit, currentUser }: { onBack: () => void; onEdit: () => void; currentUser: AuthUser }) {
  // Cùng quyền với màn hình Xuất nhập kho NVL, nơi phiếu được lập.
  const { canEdit, canDelete } = useTabAccess('phieu-nhap-xuat-tong-hop');
  const [deletingId, setDeletingId] = useState('');
  const [viewMode, setViewMode] = useState<'overview' | 'movements' | 'balance' | 'machine-stock' | 'returns'>('overview');
  const [returns, setReturns] = useState<{ records: TraKhoRequest[]; loading: boolean; error: string }>({ records: [], loading: true, error: '' });
  const [movementSide, setMovementSide] = useState<MovementSide>('xuat');
  const [shiftOptions, setShiftOptions] = useState<ShiftOption[]>([]);
  const [from, setFrom] = useState(firstDayOfMonthIso());
  const [to, setTo] = useState(todayIso());
  const [machineOptions, setMachineOptions] = useState<PickOption[]>([]);
  const [warehouseOptions, setWarehouseOptions] = useState<PickOption[]>([]);
  const [machines, setMachines] = useState<PickOption[]>([]);
  const [warehouses, setWarehouses] = useState<PickOption[]>([]);
  const [dot, setDot] = useState('');
  const [loaiSx, setLoaiSx] = useState('');
  const [usage, setUsage] = useState<UsageReport[]>([]);
  const [applied, setApplied] = useState({ from, to, machines, warehouses, dot, loaiSx });
  const [records, setRecords] = useState<SlipRecord[]>([]);
  const [detailSlip, setDetailSlip] = useState<SlipRecord | null>(null);
  const [priceStock, setPriceStock] = useState<{ key: string; rows: WarehousePriceBalance[] } | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    void Promise.all([
      fetch('/api/danh-sach-may').then(r => r.json().catch(() => ({}))),
      fetch('/api/quan-ly-kho').then(r => r.json().catch(() => ({}))),
      fetch('/api/cai-dat').then(r => r.json().catch(() => ({})))
    ])
      .then(([mayRes, khoRes, settingsRes]) => {
        if (!alive) return;
        setShiftOptions(getProductionShiftOptions(normalizeShiftSettings(settingsRes)));
        const mayRows = Array.isArray((mayRes as { machines?: unknown }).machines)
          ? ((mayRes as { machines: Record<string, unknown>[] }).machines)
          : [];
        setMachineOptions(
          mayRows
            .map(row => {
              const id = text(row.ma_may);
              const ten = text(row.ten_may);
              return id ? { id, label: ten ? `${id} — ${ten}` : id, name: ten } : null;
            })
            .filter(Boolean) as PickOption[]
        );
        const khoRows = Array.isArray((khoRes as { records?: unknown }).records)
          ? ((khoRes as { records: Record<string, unknown>[] }).records)
          : [];
        setWarehouseOptions(
          khoRows
            .map(row => {
              const ten = text(row.ten_kho);
              return ten ? { id: ten, label: ten } : null;
            })
            .filter(Boolean) as PickOption[]
        );
      })
      .catch(() => {
        if (!alive) return;
        setMachineOptions([]);
        setWarehouseOptions([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function loadReturns() {
    setReturns(current => ({ ...current, loading: true }));
    try {
      const { records: rows } = await callTraKho<{ records: TraKhoRequest[] }>('');
      setReturns({ records: rows, loading: false, error: '' });
    } catch (err) {
      setReturns(current => ({ ...current, loading: false, error: (err as Error).message }));
    }
  }
  // Tải ngay để tab hiện số yêu cầu đang chờ; tải lại mỗi lần mở tab.
  useEffect(() => { void loadReturns(); }, [viewMode === 'returns']);
  const waitingReturns = returns.records.filter(item => item.trang_thai === 'cho_xac_nhan').length;

  // Tải lần đầu; các thay đổi bộ lọc chỉ áp dụng khi nhấn Xem để màn hình và CSV dùng cùng một snapshot.
  useEffect(() => {
    void loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const aliasKind = useMemo(
    () => buildPartyAliasKind(machineOptions, warehouseOptions),
    [machineOptions, warehouseOptions]
  );

  const maySet = useMemo(() => {
    const set = new Set<string>();
    for (const item of applied.machines) {
      set.add(foldPartyKey(item.id));
      set.add(foldPartyKey(item.label));
      for (const part of item.label.split('—')) {
        const key = foldPartyKey(part);
        if (key) set.add(key);
      }
    }
    return set;
  }, [applied.machines]);

  const khoSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of applied.warehouses) {
      set.add(foldPartyKey(item.id));
      set.add(foldPartyKey(item.label));
    }
    return set;
  }, [applied.warehouses]);

  const dotOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const slip of records) {
      const id = text(slip.dot_san_xuat_id);
      if (id) options.set(id, `Đợt ${text(slip.dot_so) || id.slice(0, 8)}`);
      else if (slip.dot_so != null) options.set(`legacy:${slip.dot_so}`, `Đợt ${slip.dot_so} (phiếu cũ, chưa có mã đợt)`);
    }
    return [...options].map(([id, label]) => ({ id, label }));
  }, [records]);

  const filterLabel = useMemo(() => {
    const may = applied.machines.length ? `${applied.machines.length} máy` : 'Tất cả máy';
    const kho = applied.warehouses.length ? `${applied.warehouses.length} kho` : 'Tất cả kho';
    const dotDisplay = !applied.dot
      ? 'Tất cả đợt'
      : dotOptions.find(option => option.id === applied.dot)?.label ||
        (applied.dot.startsWith('legacy:') ? `Đợt ${applied.dot.slice(7)}` : `Đợt ${applied.dot.slice(0, 8)}`);
    return `${may} · ${kho} · ${dotDisplay} · ${applied.loaiSx ? `Loại SX ${applied.loaiSx}` : 'Tất cả loại SX'}`;
  }, [applied, dotOptions]);

  async function loadReport() {
    if (!isIsoDate(from) || !isIsoDate(to)) {
      setError('Chọn từ ngày và đến ngày.');
      return;
    }
    if (from > to) {
      setError('Từ ngày phải trước hoặc bằng đến ngày.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const snapshot = { from, to, machines, warehouses, dot, loaiSx };
      const fetchPages = async <T,>(path: string, params: URLSearchParams, field: string) => {
        const rows: T[] = [];
        const cursors = new Set<string>();
        for (;;) {
          const response = await fetch(path + '?' + params);
          const data = await response.json();
          if (!response.ok || !Array.isArray(data[field]) || !('next_cursor' in data)) {
            throw new Error(data.error || 'Không tải được đầy đủ dữ liệu thống kê NVL.');
          }
          rows.push(...data[field]);
          if (!data.next_cursor) return rows;
          if (cursors.has(data.next_cursor)) throw new Error('Máy chủ lặp trang dữ liệu thống kê.');
          cursors.add(data.next_cursor);
          params.set('cursor', data.next_cursor);
        }
      };
      const fetchKind = (loai: string) => fetchPages<SlipRecord>('/api/xuat-nhap-tong-hop',
        new URLSearchParams({ to, loai, paged: '1', limit: '500' }), 'records');
      const [nhapRecords, xuatRecords, usageRecords] = await Promise.all([
        fetchKind('nhap'), fetchKind('xuat'), fetchPages<UsageReport>('/api/so-tron',
          new URLSearchParams({ den_ngay: to, usage: '1', limit: '500' }), 'reports')
      ]);
      const merged = new Map<string, SlipRecord>();
      for (const slip of [...nhapRecords, ...xuatRecords]) {
        const key = text(slip.id) || `${text(slip.ma_phieu_chung)}|${text(slip.loai)}`;
        if (key && !merged.has(key)) merged.set(key, slip);
      }
      setApplied(snapshot);
      setUsage(usageRecords);
      setRecords([...merged.values()]);
      setPriceStock(null);
      setPriceError('');
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được phiếu xuất nhập NVL.');
      setLoaded(false);
    } finally {
      setLoading(false);
    }
  }

  function openSlip(slipId: string) {
    const slip = records.find(item => text(item.id) === slipId);
    if (slip) setDetailSlip(slip);
  }

  /** Bộ lọc chỉ ẩn dòng trên bảng; sửa / xóa luôn lấy bản ghi đầy đủ của cả phiếu. */
  function editSlip(slipId: string) {
    const slip = records.find(item => text(item.id) === slipId);
    if (!slip) return;
    queueTongHopEdit(slip as unknown as TongHopHeader);
    onEdit();
  }

  async function deleteSlip(slipId: string) {
    const slip = records.find(item => text(item.id) === slipId);
    if (!slip || deletingId) return;
    if (!window.confirm(`Xóa vĩnh viễn cả phiếu ${slip.ma_phieu_chung} (${Array.isArray(slip.chi_tiet) ? slip.chi_tiet.length : 0} dòng NVL, kể cả dòng đang bị bộ lọc ẩn)?\nTồn NVL sẽ được tính lại như chưa có phiếu này. Không hoàn tác được.`)) return;
    setDeletingId(slipId);
    try {
      const response = await fetch(`/api/xuat-nhap-tong-hop/${encodeURIComponent(slipId)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Không xóa được phiếu.');
      showAppToast(`Đã xóa phiếu ${slip.ma_phieu_chung}. Tồn đã được cập nhật.`);
      setRecords(current => current.filter(item => text(item.id) !== slipId));
      setPriceStock(null);
    } catch (err) {
      showAppToast(err instanceof Error ? err.message : 'Không xóa được phiếu.', 'error');
    } finally {
      setDeletingId('');
    }
  }

  const priceStockKey = JSON.stringify([applied.from, applied.to, applied.warehouses.map(item => item.id).sort()]);
  async function loadPriceStock() {
    if (applied.dot || applied.loaiSx) return;
    setPriceLoading(true);
    setPriceError('');
    try {
      const warehouseNames = [...new Set(applied.warehouses.map(item => item.id).filter(Boolean))];
      const queries = warehouseNames.length ? warehouseNames : [''];
      const result = await Promise.all(queries.map(async warehouse => {
        const params = new URLSearchParams({ from: applied.from, to: applied.to });
        if (warehouse) params.set('ten_kho', warehouse);
        const response = await fetch(`/api/ton-kho-nvl?${params}`);
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data.rows) || data.source === 'local') {
          throw new Error(data.error || 'Không tải được tồn kho theo đơn giá.');
        }
        return data.rows as WarehousePriceBalance[];
      }));
      setPriceStock({ key: priceStockKey, rows: result.flat() });
    } catch (err) {
      setPriceStock(null);
      setPriceError(err instanceof Error ? err.message : 'Không tải được tồn kho theo đơn giá.');
    } finally {
      setPriceLoading(false);
    }
  }

  const balances = useMemo(() => {
    const machineAliases = new Map<string, string>();
    for (const option of machineOptions) {
      for (const alias of [option.id, option.label, ...option.label.split('—')]) {
        const key = foldPartyKey(alias);
        if (key) machineAliases.set(key, foldPartyKey(option.id));
      }
    }
    const machineKey = (id: string) => machineAliases.get(foldPartyKey(id)) || foldPartyKey(id);
    const scoped = maySet.size > 0 || khoSet.size > 0;
    const dotFilter = applied.dot;
    const loaiSxFilter = applied.loaiSx;
    const movements = records
      .filter(slip => slip.trang_thai !== 'huy')
      .flatMap(slip =>
        (Array.isArray(slip.chi_tiet) ? slip.chi_tiet : [])
          .map(line => movementOf(slip, line))
          .filter(item =>
            item.code &&
            (!dotFilter || item.dot === dotFilter) &&
            (!loaiSxFilter || item.loaiSx === loaiSxFilter)
          )
      );
    // Lọc đợt: sổ trộn không gắn đợt → chỉ tính tồn theo chứng từ liên kết đợt đó.
    return scopeBalance(
      movements,
      usage,
      applied.from,
      party => {
        if (!party.id) return false;
        const id = foldPartyKey(party.id);
        const kind = party.kind || aliasKind.get(id);
        return (
          (kind === 'may' && (!scoped || maySet.has(id) || maySet.has(machineKey(id)))) ||
          (kind === 'kho' && (!scoped || khoSet.has(id)))
        );
      },
      machineKey,
      applied.to,
      { excludeUsage: Boolean(dotFilter || loaiSxFilter) }
    );
  }, [records, usage, applied.from, applied.to, applied.dot, applied.loaiSx, maySet, khoSet, machineOptions, aliasKind]);

  const rows = useMemo<ReportRow[]>(() => {
    const out: ReportRow[] = [];
    for (const slip of records) {
      if (text(slip.trang_thai) === 'huy') continue;
      const ngay = text(slip.ngay).slice(0, 10);
      if (!ngay || ngay < applied.from || ngay > applied.to) continue;
      const detail = Array.isArray(slip.chi_tiet) ? slip.chi_tiet : [];
      const dotLabel = text(slip.dot_so);
      if (applied.dot && (text(slip.dot_san_xuat_id) || (slip.dot_so == null ? '' : `legacy:${slip.dot_so}`)) !== applied.dot) continue;
      const loaiSxLabel = text(slip.phan_xuong);
      if (applied.loaiSx && loaiSxLabel !== applied.loaiSx) continue;
      const totalKem = detail.reduce((sum, line) => sum + sumKemStored(line.chi_phi_kem_theo), 0);
      const totalKg = detail.reduce((sum, line) => sum + num(line.quy_doi_kg), 0);
      const kemPerKg = totalKg > 0 ? totalKem / totalKg : 0;
      detail.forEach((line, index) => {
        const maHang = text(line.ma_hang);
        if (!maHang) return;
        if (!matchTokenFilter(collectLineTokens(slip, line), maySet, khoSet, aliasKind)) return;
        const movement = movementOf(slip, line);
        const isReturn = movement.from.kind === 'may' && movement.to.kind === 'kho';
        const isNhap = slip.loai === 'nhap' || isReturn;
        const source = isReturn ? (line.so_tron_id ? 'Nhập lại · Sổ trộn' : 'Nhập lại từ máy') : '';
        const unit = movement.unit;
        const qty = num(line.so_luong);
        const price = num(line.don_gia);
        const amount = num(line.thanh_tien) || Math.round(qty * price * 1000) / 1000;
        const tenHang = text(line.ten_hang);
        const tenSx = text(line.ten_nvl_sx) || tenHang;
        const parties = collectLineParties(slip, line);
        const kho = (isReturn ? movement.to.id : '') || text(line.kho_dong_ten) || text(line.kho_dong_id) || (movement.from.kind === 'kho' ? movement.from.id : '') || text(slip.kho_dich);
        const may =
          (isReturn ? movement.from.id : '') || text(line.may) ||
          (text(line.dich_dong_loai) === 'may' ? text(line.dich_dong_id) : '') ||
          (text(slip.dich_loai) === 'may' ? text(slip.dich_id) : '') ||
          (text(line.src_loai) === 'may' ? text(line.src_id) : '') ||
          parties.mays[0] ||
          '';
        if (isNhap) {
          const importPrice = Math.round((price + kemPerKg) * 1000) / 1000;
          const importAmount = Math.round(qty * (price + kemPerKg) * 1000) / 1000;
          out.push({
            key: `${ngay}|${slip.ma_phieu_chung}|nhap|${index}|${maHang}`,
            slipId: text(slip.id),
            ngay,
            maPhieu: text(slip.ma_phieu_chung),
            kind: 'nhap',
            reason: text(slip.ly_do),
            maHang,
            tenHang,
            tenSx,
            kho,
            may,
            source, dot: dotLabel, loaiSx: loaiSxLabel, unit,
            kg: line.quy_doi_kg == null ? undefined : num(line.quy_doi_kg),
            slNhap: qty,
            donGiaNhap: price,
            giaNhapKho: importPrice,
            thanhTienNhap: amount,
            thanhTienNhapKho: importAmount,
            slXuat: 0,
            donGiaXuat: 0,
            thanhTienXuat: 0
          });
        } else {
          out.push({
            key: `${ngay}|${slip.ma_phieu_chung}|xuat|${index}|${maHang}`,
            slipId: text(slip.id),
            ngay,
            maPhieu: text(slip.ma_phieu_chung),
            kind: 'xuat',
            reason: text(slip.ly_do),
            maHang,
            tenHang,
            tenSx,
            kho,
            may,
            source, dot: dotLabel, loaiSx: loaiSxLabel, unit,
            kg: line.quy_doi_kg == null ? undefined : num(line.quy_doi_kg),
            slNhap: 0,
            donGiaNhap: 0,
            giaNhapKho: 0,
            thanhTienNhap: 0,
            thanhTienNhapKho: 0,
            slXuat: qty,
            donGiaXuat: price,
            thanhTienXuat: amount
          });
        }
      });
    }
    out.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'nhap' ? -1 : 1;
      const name = a.tenSx.localeCompare(b.tenSx, 'vi');
      if (name) return name;
      const hang = a.tenHang.localeCompare(b.tenHang, 'vi');
      if (hang) return hang;
      if (a.ngay !== b.ngay) return a.ngay.localeCompare(b.ngay);
      if (a.maPhieu !== b.maPhieu) return a.maPhieu.localeCompare(b.maPhieu);
      return a.maHang.localeCompare(b.maHang, 'vi');
    });
    return out;
  }, [records, applied, maySet, khoSet, aliasKind]);

  const totals = useMemo(() => {
    const totalsByUnit = new Map<string, { nhap: number; xuat: number }>();
    for (const item of rows) {
      const unit = totalsByUnit.get(item.unit) || { nhap: 0, xuat: 0 };
      unit.nhap += item.slNhap;
      unit.xuat += item.slXuat;
      totalsByUnit.set(item.unit, unit);
    }
    return {
      totalsByUnit,
      thanhTienNhap: rows.reduce((sum, item) => sum + item.thanhTienNhap, 0),
      thanhTienNhapKho: rows.reduce((sum, item) => sum + item.thanhTienNhapKho, 0),
      thanhTienXuat: rows.reduce((sum, item) => sum + item.thanhTienXuat, 0)
    };
  }, [rows]);

  const filtersChanged = from !== applied.from || to !== applied.to || dot !== applied.dot || loaiSx !== applied.loaiSx ||
    machines.map(item => item.id).join('|') !== applied.machines.map(item => item.id).join('|') ||
    warehouses.map(item => item.id).join('|') !== applied.warehouses.map(item => item.id).join('|');

  const quantityLabel = (side: 'nhap' | 'xuat') =>
    [...totals.totalsByUnit]
      .filter(([, qty]) => qty[side] !== 0)
      .map(([unit, qty]) => `${formatQty(qty[side])} ${unit || 'đơn vị'}`)
      .join(' · ') || '0';

  function balanceQuantityLabel(field: 'used' | 'closing') {
    if (balances.usageExcluded && field === 'used') return 'Chưa trừ (lọc đợt/loại SX)';
    if (balances.rows.some(row => row[field] === null)) return 'Chưa xác định';
    const byUnit = new Map<string, number>();
    for (const row of balances.rows) {
      byUnit.set(row.unit, (byUnit.get(row.unit) ?? 0) + (row[field] ?? 0));
    }
    return [...byUnit].map(([unit, quantity]) => formatQty(quantity) + ' ' + (unit || 'đơn vị')).join(' · ') || '0';
  }

  const summary = [
    { label: 'Nhập', value: quantityLabel('nhap'), amounts: [
      { label: 'Thành tiền', value: totals.thanhTienNhap },
      { label: 'Theo giá nhập kho', value: totals.thanhTienNhapKho }
    ] },
    { label: 'Xuất', value: quantityLabel('xuat'), amounts: [{ label: 'Thành tiền', value: totals.thanhTienXuat }] },
    { label: 'Sử dụng', value: balanceQuantityLabel('used') },
    { label: 'Tồn cuối', value: balanceQuantityLabel('closing') }
  ];

  const pricedWarehouseRows = priceStock?.key === priceStockKey
    ? priceStock.rows.flatMap(material => {
        const prices = (material.gia_ton || []).filter(price => price.so_luong > 0);
        return prices.map(price => ({ material, price }));
      })
    : [];

  /** Phiếu lưu máy bằng mã hoặc tên; luôn hiện tên máy, không tra được thì giữ giá trị gốc. */
  function machineDisplayName(value: string) {
    const key = foldPartyKey(value);
    const machine = machineOptions.find(item =>
      [item.id, item.label, item.name || ''].some(alias => foldPartyKey(alias) === key));
    return machine?.name || value;
  }

  const nvlGroupCodeOf = useNvlGroupCodeOf();

  function exportSingleSlip() {
    if (!detailSlip) return;
    downloadNvlExcel(`${detailSlip.ma_phieu_chung.replace(/[\\/:*?"<>|]/g, '-')}.xlsx`, [{
      name: 'Chi tiet phieu', title: `CHI TIẾT PHIẾU ${detailSlip.ma_phieu_chung}`,
      context: `${formatDateVN(detailSlip.ngay)} · ${detailSlip.loai === 'nhap' ? 'Phiếu nhập' : 'Phiếu xuất'}`,
      headers: ['Mã NVL', 'Tên NVL sản xuất', 'Kho', 'Máy', 'ĐVT', 'Số lượng', 'Quy đổi kg', 'Đơn giá', 'Thành tiền'],
      rows: detailSlip.chi_tiet.map(line => {
        const movement = movementOf(detailSlip, line);
        const warehouse = (movement.to.kind === 'kho' ? movement.to.id : movement.from.kind === 'kho' ? movement.from.id : '') || text(line.kho_dong_ten) || text(line.kho_dong_id);
        const machine = movement.to.kind === 'may' ? movement.to.id : movement.from.kind === 'may' ? movement.from.id : '';
        return [nvlGroupCodeOf(line.material_id, line.ma_hang, line.ten_nvl_sx), text(line.ten_nvl_sx), warehouse, machineDisplayName(machine), text(line.don_vi), num(line.so_luong),
          line.quy_doi_kg == null ? null : num(line.quy_doi_kg), num(line.don_gia), num(line.thanh_tien)];
      })
    }]);
  }

  const slipById = useMemo(() => new Map(records.map(slip => [text(slip.id), slip])), [records]);
  // Phần trừ tồn máy của phiếu nhập từ máy: cùng dòng NVL với phiếu nhập, mang số TTM, không phải phiếu xuất kho.
  const deductionRows = useMemo(() => rows.flatMap(row => {
    const slip = slipById.get(row.slipId);
    const code = row.source && slip ? machineDeductionCode(slip) : '';
    return code && slip ? [{ ...row, maPhieu: code, receiptCode: text(slip.ma_phieu_chung), oldCodes: oldDeductionCodes(slip) }] : [];
  }), [rows, slipById]);
  const sideRowsOf = (side: MovementSide): ReportRow[] => (side === 'tru-may' ? deductionRows : rows.filter(row => row.kind === side));

  function exportExcel() {
    const deduction = viewMode === 'movements' && movementSide === 'tru-may';
    const kindLabel = (kind: ReportRow['kind']) => (deduction ? 'Trừ tồn máy' : kind === 'nhap' ? 'Nhập' : 'Xuất');
    const selected = (viewMode === 'movements' ? [...sideRowsOf(movementSide)] : [...rows])
      .sort((a, b) => (a.kind === b.kind ? newestSlipFirst(a, b) : a.kind === 'nhap' ? -1 : 1));
    const groups = new Map<string, ReportRow[]>();
    selected.forEach(row => {
      const key = `${row.slipId}|${row.kind}`;
      groups.set(key, [...(groups.get(key) || []), row]);
    });
    const context = `${formatDateVN(applied.from)} – ${formatDateVN(applied.to)} · ${filterLabel}`;
    downloadNvlExcel(`phieu-nhap-xuat-nvl-${applied.from}-${applied.to}.xlsx`, [{
      name: 'Danh sach phieu', title: 'DANH SÁCH PHIẾU NHẬP XUẤT NVL', context,
      headers: ['Ngày', 'Mã phiếu', 'Loại nhập/xuất', 'Kho', 'Máy', 'Loại SX', 'Đợt', 'Số dòng NVL', 'Tổng tiền'],
      rows: [...groups.values()].map(items => {
        const row = items[0];
        return [formatDateVN(row.ngay), row.maPhieu, kindLabel(row.kind),
          [...new Set(items.map(item => item.kho).filter(Boolean))].join(', '), [...new Set(items.map(item => machineDisplayName(item.may)).filter(Boolean))].join(', '),
          row.loaiSx, row.dot, items.length, deduction ? null : items.reduce((sum, item) => sum + (item.kind === 'nhap' ? item.thanhTienNhap : item.thanhTienXuat), 0)];
      })
    }, {
      name: 'Chi tiet NVL', title: 'CHI TIẾT NVL THEO PHIẾU', context,
      headers: ['Ngày', 'Mã phiếu', 'Loại phiếu', 'Mã NVL', 'Tên NVL sản xuất', 'Kho', 'Máy', 'ĐVT', 'Số lượng', 'Quy đổi kg', 'Đơn giá', 'Thành tiền'],
      rows: selected.map(row => [formatDateVN(row.ngay), row.maPhieu, kindLabel(row.kind), nvlGroupCodeOf('', row.maHang, row.tenSx), row.tenSx, row.kho, machineDisplayName(row.may), row.unit,
        row.kind === 'nhap' ? row.slNhap : row.slXuat, row.kg ?? null, deduction ? null : row.kind === 'nhap' ? row.donGiaNhap : row.donGiaXuat, deduction ? null : row.kind === 'nhap' ? row.thanhTienNhap : row.thanhTienXuat])
    }]);
  }

  const stockSection = (
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white" aria-label="Tồn và sử dụng theo chứng từ">
      {balances.duplicateShifts > 0 && <p className="mx-4 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Có sổ trùng máy, ngày, ca.</p>}
      {balances.usageExcluded && (
        <p className="mx-4 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          Tồn theo đợt/loại SX tính từ chứng từ gắn đúng đợt/loại SX đã chọn (phiếu nhập NCC không gắn loại SX nên không tính). Sổ trộn không gắn đợt/loại SX nên cột Sử dụng chưa trừ; Tồn cuối = Tồn đầu + Nhập − Xuất.
        </p>
      )}
      <div className="overflow-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs sm:text-sm">
          <thead className="bg-zinc-50 text-[11px] uppercase tracking-wide text-zinc-600"><tr>
            {['Mã NVL', 'Tên sản xuất', 'ĐVT', 'Tồn đầu', 'Nhập', 'Xuất', 'Sử dụng', 'Tồn cuối'].map((label, index) => <th scope="col" key={label} className={'whitespace-nowrap border-b border-zinc-200 px-3 py-2 font-semibold ' + (index >= 3 ? 'text-right' : 'text-left')}>{label}</th>)}
          </tr></thead>
          <tbody>{balances.rows.length ? balances.rows.map(row => <tr key={JSON.stringify([row.code, row.name, row.unit])} className="border-b border-zinc-100 hover:bg-zinc-50">
            <td className="px-3 py-2 font-bold"><NvlGroupCode code={row.code} name={row.name} /></td><td className="px-3 py-2">{row.name}</td><td className="px-3 py-2">{row.unit || '—'}</td>
            {[row.opening, row.inbound, row.outbound].map((value, index) => <td key={index} className="px-3 py-2 text-right tabular-nums">{formatQty(value)}</td>)}
            <td className="px-3 py-2 text-right tabular-nums">{
              balances.usageExcluded ? 'Chưa trừ (lọc đợt/loại SX)' : row.used === null ? 'Chưa có dữ liệu' : formatQty(row.used)
            }</td>
            <td className="px-3 py-2 text-right font-bold tabular-nums">{row.closing === null ? 'Chưa xác định' : formatQty(row.closing)}</td>
          </tr>) : <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-zinc-500">Chưa có dòng tồn trong phạm vi đã chọn.</td></tr>}</tbody>
        </table>
      </div>
      <div className="border-t border-zinc-200 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">Tồn kho theo đơn giá</h3>
            <p className="text-xs text-zinc-600">Đối chiếu kho vật lý theo lô nhập đến {formatDateVN(applied.to)}; không gồm tồn máy hoặc sử dụng tại máy.</p>
          </div>
          <button type="button" disabled={priceLoading || Boolean(applied.dot || applied.loaiSx)} onClick={() => void loadPriceStock()}
            className="min-h-9 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-bold text-zinc-800 disabled:opacity-50">
            {priceLoading ? 'Đang tải…' : 'Kiểm tra theo đơn giá'}
          </button>
        </div>
        {(applied.dot || applied.loaiSx) && <p className="mt-2 text-xs text-amber-800">Không thể phân bổ tồn theo đơn giá cho từng đợt/loại SX từ dữ liệu lô hiện có.</p>}
        {priceError && <p role="alert" className="mt-2 text-xs font-bold text-rose-700">{priceError}</p>}
        {priceStock?.key === priceStockKey && !applied.dot && !applied.loaiSx && (
          <div className="mt-3 overflow-auto">
            <table className="w-full min-w-[760px] border-collapse text-xs">
              <thead className="bg-zinc-50"><tr>{['Mã NVL', 'Tên sản xuất', 'Kho', 'ĐVT', 'Đơn giá', 'Tồn cuối', 'Thành tiền'].map(label =>
                <th key={label} scope="col" className="border-b border-zinc-200 px-3 py-2 text-left">{label}</th>)}</tr></thead>
              <tbody>{pricedWarehouseRows.length ? pricedWarehouseRows.map(({ material, price }, index) =>
                <tr key={`${material.ma_npl}-${material.ten_nvl_sx}-${material.ten_kho}-${index}`} className="border-b border-zinc-100">
                  <td className="px-3 py-2 font-semibold"><NvlGroupCode code={material.ma_npl} name={material.ten_nvl_sx} /></td>
                  <td className="px-3 py-2">{material.ten_nvl_sx}</td>
                  <td className="px-3 py-2">{material.ten_kho}</td>
                  <td className="px-3 py-2">{material.don_vi}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{price.chua_ro_gia ? (price.ly_do || 'Chưa rõ giá') : formatMoney(price.don_gia, 3)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatQty(price.so_luong)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{price.chua_ro_gia ? 'Chưa tính' : formatMoney(price.thanh_tien, 0)}</td>
                </tr>) : <tr><td colSpan={7} className="px-3 py-6 text-center text-zinc-500">Không có tồn kho theo đơn giá trong kỳ.</td></tr>}</tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <button type="button" onClick={onBack} className="text-xs font-bold text-[#ef1b2d] hover:underline">
            ← Kho
          </button>
          <h2 className="mt-2 text-xl font-black tracking-tight text-zinc-950 sm:text-2xl">Thống kê nguyên vật liệu</h2>
        </div>
      </div>

      <div className="overflow-x-auto border-b border-zinc-200" role="tablist" aria-label="Các phần thống kê NVL">
        <div className="flex min-w-max gap-1">
          {([
            { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
            { id: 'movements', label: 'Chứng từ nhập–xuất' },
            // Tab 'balance' (Tồn & sử dụng) đang ẩn theo yêu cầu; hiện lại: thêm id này vào đây và vào mảng ids bên dưới.
            { id: 'machine-stock', label: 'Kiểm tra theo máy', icon: Search },
            { id: 'returns', label: 'Xác nhận trả kho', icon: Undo2 }
          ] as const).map(tab => {
            const Icon = 'icon' in tab ? tab.icon : null;
            return <button
              key={tab.id}
              type="button"
              role="tab"
              id={`nvl-tab-${tab.id}`}
              aria-controls={`nvl-panel-${tab.id}`}
              aria-selected={viewMode === tab.id}
              onClick={() => setViewMode(tab.id)}
              onKeyDown={event => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const ids = ['overview', 'movements', 'machine-stock', 'returns'] as const;
                const current = ids.indexOf(tab.id);
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? ids.length - 1 :
                  (current + (event.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
                setViewMode(ids[next]);
                document.getElementById(`nvl-tab-${ids[next]}`)?.focus();
              }}
              tabIndex={viewMode === tab.id ? 0 : -1}
              className={`flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-600 ${viewMode === tab.id ? 'border-[#ef1b2d] text-[#b91521]' : 'border-transparent text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950'}`}
            >{Icon ? <Icon className="h-4 w-4" /> : null}{tab.label}{tab.id === 'returns' && waitingReturns ? <span className="rounded-full bg-[#ef1b2d] px-2 py-0.5 text-[11px] font-black text-white">{waitingReturns}</span> : null}</button>;
          })}
        </div>
      </div>

      {viewMode === 'returns' ? <div role="tabpanel" id="nvl-panel-returns" aria-labelledby="nvl-tab-returns">
        <XacNhanTraKhoTab requests={returns.records} loading={returns.loading} error={returns.error} canEdit={canEdit}
          userName={currentUser.name || currentUser.username} onReload={loadReturns} onConfirmed={() => void loadReport()} />
      </div> : viewMode !== 'machine-stock' ? <div role="tabpanel" id={`nvl-panel-${viewMode}`} aria-labelledby={`nvl-tab-${viewMode}`} className="space-y-4">
      <section aria-label="Bộ lọc báo cáo" className="rounded-lg border border-zinc-200 bg-white p-3">
        <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-3 xl:grid-cols-[repeat(4,minmax(0,1fr))_repeat(2,minmax(0,1.25fr))_auto]">
          <label className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Từ ngày</span>
            <VnCalendarPicker value={from} onChange={setFrom} triggerClassName="min-h-10" />
          </label>
          <label className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Đến ngày</span>
            <VnCalendarPicker value={to} onChange={setTo} triggerClassName="min-h-10" />
          </label>
          <label className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Đợt</span>
            <select className="min-h-10 w-full rounded-lg border border-zinc-200 px-2" value={dot} onChange={event => setDot(event.target.value)}>
              <option value="">Tất cả đợt</option>
              {dotOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <label className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Loại sản xuất</span>
            <select className="min-h-10 w-full rounded-lg border border-zinc-200 px-2" value={loaiSx} onChange={event => setLoaiSx(event.target.value)}>
              <option value="">Tất cả loại SX</option>
              <option value="Đặc">Đặc</option>
              <option value="Sóng">Sóng</option>
              <option value="Rỗng">Rỗng</option>
              <option value="Nẹp">Nẹp</option>
            </select>
          </label>
          <div className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Máy</span>
            <SearchableMultiSelect<PickOption>
              values={machines}
              onChange={setMachines}
              options={machineOptions}
              getValue={item => item.id}
              getLabel={item => item.label}
              getSearchText={item => item.label}
              placeholder="Tất cả máy"
              allowCustomValues={false}
              keepOptionsOrder
              maxResults={100}
            />
          </div>
          <div className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Kho</span>
            <SearchableMultiSelect<PickOption>
              values={warehouses}
              onChange={setWarehouses}
              options={warehouseOptions}
              getValue={item => item.id}
              getLabel={item => item.label}
              getSearchText={item => item.label}
              placeholder="Tất cả kho"
              allowCustomValues={false}
              keepOptionsOrder
              maxResults={100}
            />
          </div>
          <div className="col-span-2 flex items-center gap-2 md:col-span-1">
            <button
              type="button"
              onClick={() => void loadReport()}
              disabled={loading}
              className="flex min-h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-sm font-bold text-white hover:bg-[#d71926] disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Xem
            </button>
            <button
              type="button"
              onClick={exportExcel}
              disabled={!loaded || loading}
              className="flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-bold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              <FileDown className="h-3.5 w-3.5" />
              Excel
            </button>
          </div>
        </div>
        {filtersChanged && loaded && <p role="status" className="mt-2 text-xs text-amber-800">Chưa áp dụng · Đang xem {formatDateVN(applied.from)} – {formatDateVN(applied.to)} · {filterLabel}</p>}
      </section>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>
      ) : null}

      {viewMode === 'movements' && (
        <div className="flex gap-1 border-b border-zinc-200" role="tablist" aria-label="Loại chứng từ">
          {MOVEMENT_SIDES.map(side => (
            <button key={side} type="button" role="tab" id={`nvl-movement-tab-${side}`}
              aria-controls={`nvl-movement-panel-${side}`} aria-selected={movementSide === side}
              tabIndex={movementSide === side ? 0 : -1}
              onClick={() => setMovementSide(side)}
              onKeyDown={event => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const last = MOVEMENT_SIDES.length - 1;
                const step = event.key === 'ArrowRight' ? 1 : last;
                const next = event.key === 'Home' ? MOVEMENT_SIDES[0] : event.key === 'End' ? MOVEMENT_SIDES[last]
                  : MOVEMENT_SIDES[(MOVEMENT_SIDES.indexOf(movementSide) + step) % MOVEMENT_SIDES.length];
                setMovementSide(next);
                document.getElementById(`nvl-movement-tab-${next}`)?.focus();
              }}
              className={`min-h-10 border-b-2 px-5 text-sm font-bold ${movementSide === side
                ? 'border-[#ef1b2d] text-[#b91521]' : 'border-transparent text-zinc-600 hover:bg-zinc-50'}`}
            >{MOVEMENT_SIDE_LABEL[side]}</button>
          ))}
        </div>
      )}

      {loaded ? (
        <>
          {viewMode === 'overview' && (
            <dl data-testid="thong-ke-nvl-summary-tren" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {summary.map(({ label, value, amounts }) => (
                <div key={label} className="min-w-0 rounded-lg border border-zinc-200 bg-white p-3">
                  <dt className="text-sm font-medium text-zinc-600">{label}</dt>
                  <dd className="mt-1 break-words text-lg font-semibold tabular-nums text-zinc-950">{value}</dd>
                  {amounts?.map(amount => (
                    <dd key={amount.label} className="mt-1 text-xs tabular-nums text-zinc-600">{amount.label} · {formatMoney(amount.value, 0)}</dd>
                  ))}
                </div>
              ))}
            </dl>
          )}
          {viewMode === 'balance' && stockSection}
          {viewMode === 'movements' && <>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h3 className="text-base font-black text-zinc-900">{movementSide === 'tru-may' ? 'Trừ tồn máy khi nhập lại' : `Chi tiết chứng từ ${movementSide === 'xuat' ? 'xuất' : 'nhập'}`}</h3>
              <span className="text-xs text-zinc-600">{new Set(sideRowsOf(movementSide).map(row => row.slipId)).size} phiếu</span>
            </div>
          <div role="tabpanel" id={`nvl-movement-panel-${movementSide}`} aria-labelledby={`nvl-movement-tab-${movementSide}`} className="min-w-0">
            {movementSide === 'tru-may' ? <MachineDeductionTable rows={deductionRows.map(row => ({ ...row, may: machineDisplayName(row.may) }))} onOpen={openSlip} sort={newestSlipFirst} /> : ([movementSide] as const).map(side => {
              const nhapTable = side === 'nhap';
              const groups = new Map<string, ReportRow[]>();
              rows.filter(row => row.kind === side).forEach(row => {
                const group = groups.get(row.slipId) || [];
                group.push(row);
                groups.set(row.slipId, group);
              });
              const sideRows = [...groups.values()].map(items => {
                const quantities = new Map<string, number>();
                items.forEach(row => quantities.set(row.unit || 'Không rõ ĐVT', (quantities.get(row.unit || 'Không rõ ĐVT') || 0) + (nhapTable ? row.slNhap : row.slXuat)));
                return { ...items[0], lineCount: items.length, quantities: [...quantities],
                  kho: [...new Set(items.map(row => row.kho).filter(Boolean))].join(', '),
                  may: [...new Set(items.map(row => machineDisplayName(row.may)).filter(Boolean))].join(', '),
                  amount: items.reduce((sum, row) => sum + (nhapTable ? row.thanhTienNhap : row.thanhTienXuat), 0) };
              }).sort(newestSlipFirst);
              const showActions = canEdit || canDelete;
              const columnCount = showActions ? 10 : 9;
              return <section key={side} aria-label={`Chứng từ ${nhapTable ? 'nhập' : 'xuất'}`} className="min-w-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">
              <div className="max-h-[min(70vh,52rem)] overflow-auto">
              <table className="w-max min-w-full border-collapse text-xs text-zinc-900">
              <thead className="sticky top-0 z-20 shadow-[0_1px_0_0_rgb(212_212_216)]">
                <tr>
                  {['Ngày', 'Phiếu', 'Lý do', 'Loại phiếu', 'Số dòng NVL', 'Kho', 'Máy'].map(label => (
                    <th key={label} scope="col" className="whitespace-nowrap border-b border-zinc-200 bg-zinc-50 px-2.5 py-2 text-left text-[11px] font-bold">{label}</th>
                  ))}
                  {nhapTable && ['SL nhập theo ĐVT', 'Thành tiền'].map(label => (
                    <th key={label} className="whitespace-nowrap border-b border-zinc-200 bg-zinc-50 px-2 py-1.5 text-right text-[11px] font-bold text-zinc-700">
                      {label}
                    </th>
                  ))}
                  {!nhapTable && ['SL xuất theo ĐVT', 'Thành tiền'].map(label => (
                    <th key={`xuat-${label}`} className="whitespace-nowrap border-b border-zinc-200 bg-zinc-50 px-2 py-1.5 text-right text-[11px] font-bold text-zinc-700">
                      {label}
                    </th>
                  ))}
                  {showActions && <th scope="col" className="sticky right-0 whitespace-nowrap border-b border-l border-zinc-200 bg-zinc-50 px-2.5 py-2 text-center text-[11px] font-bold">Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {sideRows.length === 0 ? (
                  <tr>
                    <td colSpan={columnCount} className="border border-zinc-200 px-3 py-8 text-center font-semibold text-zinc-400">
                      Chưa có chứng từ {nhapTable ? 'nhập' : 'xuất'} trong kỳ.
                    </td>
                  </tr>
                ) : (
                  sideRows.map(row => {
                    const cell = 'border-b border-zinc-100 px-2 py-1.5 align-middle';
                    const numberCell = `${cell} whitespace-nowrap text-right tabular-nums`;
                    const merged = mergedSlipCodes(slipById.get(row.slipId));
                    return (
                      <tr key={row.key} className="bg-white hover:bg-zinc-50">
                        <td className={`${cell} whitespace-nowrap text-center`}>{formatDateVN(row.ngay)}</td>
                        <td className={`${cell} whitespace-nowrap`}>
                          <button
                            type="button"
                            title="Xem các NVL trong phiếu"
                            onClick={() => openSlip(row.slipId)}
                            className="cursor-pointer font-semibold text-[#ef1b2d] hover:underline"
                          >
                            {row.maPhieu}
                          </button>
                          {merged.length > 0 && <div className="text-[11px] text-zinc-500">Gồm số cũ {merged.join(', ')}</div>}
                        </td>
                        <td className={`${cell} min-w-[180px] max-w-[320px] whitespace-pre-wrap break-words`}>{row.reason || '—'}</td>
                        <td className={`${cell} whitespace-nowrap text-center font-semibold ${nhapTable ? 'text-emerald-800' : 'text-rose-800'}`}>
                          {row.source || (nhapTable ? 'Phiếu nhập' : 'Phiếu xuất')}{row.loaiSx ? ' · ' + row.loaiSx : ''}{row.dot ? ' · Đợt ' + row.dot : ''}
                        </td>
                        <td className={`${cell} text-right tabular-nums`}>{row.lineCount}</td>
                        <td className={`${cell} whitespace-nowrap`}>{row.kho || '—'}</td>
                        <td className={`${cell} whitespace-nowrap`}>{row.may || '—'}</td>
                        <td className={numberCell}>{row.quantities.map(([unit, qty]) => <div key={unit}>{formatQty(qty)} {unit}</div>)}</td>
                        <td className={numberCell}>{formatMoney(row.amount, 0)}</td>
                        {showActions && <td className={`${cell} sticky right-0 whitespace-nowrap border-l bg-white`}>
                          <div className="flex justify-center gap-1.5">
                            {canEdit && <button type="button" aria-label={`Sửa phiếu ${row.maPhieu}`} onClick={() => editSlip(row.slipId)} className="inline-flex items-center gap-1 rounded-md border border-zinc-300 px-2 py-1 font-bold text-zinc-700 hover:bg-zinc-50"><Pencil className="h-3.5 w-3.5" />Sửa</button>}
                            {canDelete && <button type="button" aria-label={`Xóa phiếu ${row.maPhieu}`} disabled={Boolean(deletingId)} onClick={() => void deleteSlip(row.slipId)} className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">{deletingId === row.slipId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}Xóa</button>}
                          </div>
                        </td>}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
              </div>
              </section>;
            })}
          </div>
          </>}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-10 text-center">
          {loading && <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-[#ef1b2d]" />}
          <p className="text-sm font-bold text-zinc-700">{loading ? 'Đang tải…' : error ? 'Không thể hiển thị số liệu' : 'Chưa có số liệu'}</p>
        </div>
      )}
      </div> : <div role="tabpanel" id="nvl-panel-machine-stock" aria-labelledby="nvl-tab-machine-stock"><MachineStockTab machines={machineOptions} shifts={shiftOptions} onCreateReturn={(draft: MachineReturnDraft) => { queueTongHopMachineReturn(draft); onEdit(); }} /></div>}
      {detailSlip ? <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/50 p-3" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDetailSlip(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="nvl-slip-detail-title" className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl">
          <header className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
            <div><h3 id="nvl-slip-detail-title" className="text-lg font-black text-zinc-950">Chi tiết phiếu {detailSlip.ma_phieu_chung}</h3>
              <p className="mt-1 text-xs text-zinc-600">{formatDateVN(detailSlip.ngay)} · {detailSlip.loai === 'nhap' ? 'Phiếu nhập' : 'Phiếu xuất'} · {detailSlip.chi_tiet.length} dòng NVL{machineDeductionCode(detailSlip) && detailSlip.chi_tiet.some(line => movementOf(detailSlip, line).from.kind === 'may') ? ` · Trừ tồn máy: ${machineDeductionCode(detailSlip)}` : ''}</p></div>
            <div className="flex gap-2"><button type="button" onClick={exportSingleSlip} className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-bold text-zinc-700 hover:bg-zinc-50">Xuất Excel</button><button type="button" onClick={() => setDetailSlip(null)} className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-bold text-zinc-700 hover:bg-zinc-50">Đóng</button></div>
          </header>
          <div className="overflow-auto">
            <table className="w-full min-w-[680px] text-xs">
              <thead className="sticky top-0 bg-zinc-50 text-left text-zinc-700"><tr>
                {['Mã NVL', 'Tên NVL sản xuất', 'Kho', 'ĐVT', 'Số lượng', 'Đơn giá', 'Thành tiền'].map((label, index) => <th key={label} className={`border-b border-zinc-200 px-3 py-2 ${index > 3 ? 'text-right' : ''}`}>{label}</th>)}
              </tr></thead>
              <tbody>{detailSlip.chi_tiet.map((line, index) => {
                const movement = movementOf(detailSlip, line);
                const warehouse = detailSlip.loai === 'nhap' || (movement.from.kind === 'may' && movement.to.kind === 'kho')
                  ? (movement.to.kind === 'kho' ? movement.to.id : '') || text(line.kho_dong_ten) || text(line.kho_dong_id) || text(detailSlip.kho_dich)
                  : (movement.from.kind === 'kho' ? movement.from.id : '') || text(line.kho_dong_ten) || text(line.kho_dong_id);
                return <tr key={`${text(line.ma_hang)}-${index}`} className="border-b border-zinc-100">
                <td className="px-3 py-2 font-mono font-bold"><NvlGroupCode id={line.material_id} code={line.ma_hang} name={line.ten_nvl_sx} /></td><td className="px-3 py-2">{text(line.ten_nvl_sx) || '—'}</td><td className="px-3 py-2">{warehouse || '—'}</td><td className="px-3 py-2">{text(line.don_vi) || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatQty(num(line.so_luong))}</td><td className="px-3 py-2 text-right tabular-nums">{formatMoney(num(line.don_gia), 0)}</td><td className="px-3 py-2 text-right tabular-nums">{formatMoney(num(line.thanh_tien), 0)}</td>
              </tr>; })}</tbody>
            </table>
          </div>
        </section>
      </div> : null}
    </div>
  );
}
