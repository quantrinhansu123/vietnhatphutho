import { useNvlGroupCodeOf } from '../../components/NvlGroupCode';
import React, { useEffect, useState } from 'react';
import { ChevronDown, ImagePlus, Loader2, Plus, RefreshCw, ScanBarcode, Trash2 } from 'lucide-react';
import ProductQrScanner from '../../components/ProductQrScanner';
import { SlipGridRow, useSlipColumns } from '../_shared/slipColumns';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import WeighingImagePreviewModal, { WeighingImageThumbnail, type WeighingPreviewImage } from '../../components/WeighingImagePreviewModal';
import { insertWarehouseLineByClass } from '../phieu-xuat-nhap-kho';
import type { MaterialOption } from '../san-pham/types';
import { fileToOptimizedImageDataUrl, uploadImage } from '../_shared/recordHelpers';
import { CAMERA_IMAGE_INPUT_PROPS } from '../../utils/cameraCapture';
import { findOverStock, OVER_STOCK_INPUT_CLASS, OVER_STOCK_ROW_CLASS, type OverStock } from '../../utils/nvlOverStock';
import {
  emptyChiPhiKemTheo,
  roundKem,
  sumKemDraft,
  type ChiPhiKemTheoDraft
} from './chiPhiKemTheo';
import { normalizeWarehouseMaterialClass } from '../../utils/warehouseNormMerge';
import { isWarehouseKgUnit } from '../../utils/warehouseWeight';
import { formatMoney, formatMoneyVN, formatNumber, parseLocalizedNumber } from '../../utils';
import { formatNvlPriceTyped } from './NvlPriceSelect';
import { fold } from '../thong-ke-nvl/stockModel';
import { ChiPhiLineModal } from './ChiPhiLineModal';

/** Tạm ẩn khối ảnh số cân NVL — bật `true` khi dùng lại chức năng chụp. */
const SHOW_NVL_ACTUAL_WEIGHT_IMAGE = false;

/** Khóa SL đã lưu khi mở sửa: theo tên sản xuất vì dòng danh mục có thể được gắn lại sau khi mở phiếu. */
function savedKeyOf(line: XuatNvlLine) {
  return [line.srcLoai === 'may' ? 'may' : 'kho', line.srcId.trim(), line.maHang.trim(), line.srcLoai === 'may' ? '' : line.tenSanXuat.trim()].join('\u0001');
}

export type XuatNvlClass = 'nvl_chinh' | 'nvl_phu' | 'chua_phan_loai';

export type { ChiPhiKemTheoDraft as ChiPhiKemTheo };

export type XuatNvlLine = {
  key: string;
  /** Nơi nhận của dòng: kho hoặc máy. Phiếu xuất tổng hợp để đích ở header. */
  khoLoai: 'kho' | 'may';
  khoId: string;
  /** Phiếu xuất: nguồn lấy hàng của dòng, kho hoặc máy. */
  srcLoai: 'kho' | 'may';
  srcId: string;
  warehouseClass: XuatNvlClass;
  materialId: string;
  maHang: string;
  tenHang: string;
  tenSanXuat: string;
  /** Diễn giải riêng từng dòng nhập NVL. */
  lineNote?: string;
  donVi: string;
  nhomVthh: string;
  auxiliaryGroup: string;
  ngayDong: string;
  caDong: string;
  tonDau: number | null;
  tonDauDirty: boolean;
  slCt: string;
  soLuong: string;
  donGia: string;
  /** Lô nhập nguồn khi xuất từ kho — trừ tồn theo giá. */
  chiPhiKemTheo: ChiPhiKemTheoDraft[];
  normPerKg?: number;
  imageUrl: string;
  imagePublicId: string;
  isScanned: boolean;
};

/** Khóa tồn giống server: nguồn + mã; ở kho kèm dòng danh mục vì một mã có thể có nhiều tên sản xuất. */
function stockGroupOf(line: XuatNvlLine) {
  const code = line.maHang.trim();
  const src = line.srcId.trim();
  if (!code || !src) return '';
  return line.srcLoai === 'may' ? `may\u0001${src}\u0001${code}` : `kho\u0001${src}\u0001${code}\u0001${line.materialId.trim()}`;
}

const gridCols =
  'grid-cols-[1.75rem_4.5rem_minmax(8.5rem,1.2fr)_minmax(7.5rem,1fr)_minmax(14rem,2.4fr)_2.75rem_minmax(4.5rem,0.8fr)_minmax(4.25rem,0.8fr)_minmax(5.5rem,0.8fr)_4.5rem]';
const detailMinW = 'min-w-[62rem]';
const headerGrid = `mb-1 grid ${detailMinW} ${gridCols} items-end gap-1.5 rounded-lg bg-[#ef1b2d] px-1.5 py-1.5`;
const lineGrid = `grid ${detailMinW} ${gridCols} items-center gap-1.5 border-b border-zinc-200/80 px-1.5 py-0.5`;
const head = 'min-w-0 text-[9px] font-black uppercase leading-tight tracking-wide text-white';
const field = 'h-7 w-full min-w-0 rounded-md border border-zinc-200 bg-white px-1 text-[11px] font-semibold leading-none text-zinc-800 outline-none focus:border-[#ef1b2d]';
/** Ô tên sản xuất: cao 2 dòng, tên dài tự xuống dòng để hiện đủ. */
const nameField = 'min-h-9 w-full min-w-0 rounded-md border border-zinc-200 bg-white px-1 py-0.5 text-[11px] font-semibold leading-tight text-zinc-800 outline-none focus:border-[#ef1b2d]';

type KhoOption = { id: string; label: string };
type CatalogMaterial = MaterialOption & { tenKho?: string };

function sourceChoiceLabel(item: KhoOption, kind: 'kho' | 'may') {
  if (kind !== 'may') return item.label;
  const split = item.label.split(' — ');
  if (split.length < 2) return item.label;
  const code = split[0].trim();
  const name = split.slice(1).join(' — ').trim();
  return name ? `${name} (${code})` : item.label;
}

function materialRowId(item: MaterialOption) {
  const id = String(item.id || '').trim();
  if (id) return id;
  return [item.code, item.productionName || ''].join('\u0001');
}

function materialDisplayCode(item: MaterialOption) {
  // Chỉ dòng thành phẩm mới không có trường groupCode.
  return String(item.groupCode ?? item.code ?? '').trim();
}

function materialMenuLabel(item: MaterialOption) {
  const sxName = String(item.productionName || '').trim();
  return [materialDisplayCode(item), sxName].filter(Boolean).join(' · ');
}

function materialSearchText(item: MaterialOption) {
  // Vẫn cho phép tìm bằng mã con, nhưng không hiển thị mã con trong lựa chọn xuất.
  return [item.groupCode, item.code, item.name, item.productionName]
    .map(value => String(value || '').trim())
    .filter(Boolean)
    .join(' ');
}

function classLabel(value: string) {
  const kind = normalizeWarehouseMaterialClass(value);
  if (kind === 'nvl_chinh') return 'Nguyên vật liệu chính';
  if (kind === 'nvl_phu') return 'Nguyên vật liệu phụ';
  return 'Chưa phân loại';
}

function newKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function ChiPhiKemTheoPanel({
  items,
  lineAmount,
  onChange,
  disabled
}: {
  items: ChiPhiKemTheoDraft[];
  lineAmount: number;
  onChange: (next: ChiPhiKemTheoDraft[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const kem = sumKemDraft(items);
  const tongDong = roundKem(lineAmount + kem);
return (
    <div className="mb-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5">
      <button
        type="button"
        onClick={disabled ? undefined : () => setOpen(current => !current)}
        disabled={disabled}
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-extrabold ${
          disabled ? 'text-zinc-400 cursor-not-allowed' : 'text-zinc-700'
        }`}
      >
        <ChevronDown className={`h-3.5 w-3.5 transition ${open ? 'rotate-180' : ''}`} />
        Chi phí ({items.length})
        <span className="font-semibold text-zinc-500">Tổng chi phí đi kèm {formatMoney(kem, 0)}</span>
        <span className="font-semibold text-zinc-900">Tổng thành tiền {formatMoney(tongDong, 0)}</span>
      </button>
      {open && !disabled ? (
        <div className="mt-2 space-y-1.5">
          {items.map(item => (
            <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_6.5rem_1.75rem] items-center gap-1.5">
              <input
                value={item.ten}
                placeholder="Tên chi phí"
                onChange={disabled ? undefined : event => {
                  const ten = event.target.value.slice(0, 120);
                  onChange(items.map(row => (row.id === item.id ? { ...row, ten } : row)));
                }}
                disabled={disabled}
                className={field}
              />
              <input
                value={item.thanhTien}
                inputMode="decimal"
                placeholder="Giá tiền"
                onChange={disabled ? undefined : event => {
                  const thanhTien = formatNvlPriceTyped(event.target.value);
                  onChange(items.map(row => (row.id === item.id ? { ...row, thanhTien, donGia: thanhTien } : row)));
                }}
                onBlur={disabled ? undefined : event => {
                  if (!event.target.value.trim()) return;
                  const parsed = parseLocalizedNumber(event.target.value);
                  if (!Number.isFinite(parsed)) return;
                  const money = formatMoneyVN(parsed, 0);
                  onChange(items.map(row => (row.id === item.id ? { ...row, thanhTien: money, donGia: money } : row)));
                }}
                disabled={disabled}
                className={`${field} text-right`}
              />
              {!disabled ? (
                <button
                  type="button"
                  onClick={() => onChange(items.filter(row => row.id !== item.id))}
                  className="justify-self-center text-rose-600"
                  aria-label="Xóa chi phí"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => onChange([...items, { id: newKey(), ten: '', donGia: '', thanhTien: '' }])}
            className="text-xs font-extrabold text-blue-600"
          >
            + Thêm chi phí
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function emptyXuatNvlFields(patch?: Partial<XuatNvlLine>): XuatNvlLine {
  return {
    key: newKey(),
    khoLoai: 'kho',
    khoId: '',
    srcLoai: 'kho',
    srcId: '',
    warehouseClass: 'chua_phan_loai',
    materialId: '',
    maHang: '',
    tenHang: '',
    tenSanXuat: '',
    lineNote: '',
    donVi: '',
    nhomVthh: '',
    auxiliaryGroup: '',
    ngayDong: '',
    caDong: '',
    tonDau: null,
    tonDauDirty: false,
    slCt: '',
    soLuong: '',
    donGia: '',
    chiPhiKemTheo: [],
    normPerKg: undefined,
    imageUrl: '',
    imagePublicId: '',
    isScanned: false,
    ...patch
  };
}

export function XuatNvlDetail({
  lines,
  sourceWarehouses,
  machines,
  materials,
  materialsForSource,
  headerNgay,
  headerCa,
  onChange,
  onRefreshCatalog,
  refreshing,
  viewOnly,
  editingId = null,
  stockRev = 0,
  checkMachineStock = true
}: {
  lines: XuatNvlLine[];
  sourceWarehouses: KhoOption[];
  machines: KhoOption[];
  materials: CatalogMaterial[];
  materialsForSource: (srcId: string) => MaterialOption[];
  /** Ngày / ca phiếu header — tự gắn vào dòng, không hiện cột trên bảng. */
  headerNgay: string;
  headerCa: string;
  onChange: (lines: XuatNvlLine[]) => void;
  onRefreshCatalog: () => void;
  refreshing: boolean;
  viewOnly?: boolean;
  /** Phiếu đang sửa: số đã xuất của chính phiếu được cộng lại vào tồn. */
  editingId?: string | null;
  /** Tăng sau mỗi lần lưu để đọc lại tồn. */
  stockRev?: number;
  /** false = nguồn máy kiểm tra theo Sổ trộn, không theo tồn máy. */
  checkMachineStock?: boolean;
}) {
  const nvlGroupCodeOf = useNvlGroupCodeOf();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [uploadingKey, setUploadingKey] = useState('');
  const [viewing, setViewing] = useState<WeighingPreviewImage | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [stockError, setStockError] = useState('');
  const [chiPhiLineKey, setChiPhiLineKey] = useState<string | null>(null);

  // Tồn theo nguồn từng dòng, để báo đỏ ngay khi gõ kể cả NVL không có lô nhập.
  const [stockByGroup, setStockByGroup] = useState<Record<string, number>>({});
  const [savedQtyByKey, setSavedQtyByKey] = useState<Record<string, number>>({});
  const stockGroupsKey = viewOnly
    ? ''
    : [...new Set(lines.filter(line => checkMachineStock || line.srcLoai !== 'may').map(stockGroupOf).filter(Boolean))].sort().join('\u0002');

  useEffect(() => {
    const saved: Record<string, number> = {};
    if (editingId) {
      for (const line of lines) {
        const key = savedKeyOf(line);
        const qty = parseLocalizedNumber(line.soLuong);
        if (stockGroupOf(line) && Number.isFinite(qty)) saved[key] = (saved[key] || 0) + qty;
      }
    }
    setSavedQtyByKey(saved);
    // Chỉ chụp số đã lưu lúc mở phiếu và sau mỗi lần lưu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, stockRev]);

  useEffect(() => {
    if (!stockGroupsKey) return;
    let cancelled = false;
    const groupsByKho = new Map<string, Array<{ group: string; code: string; id: string }>>();
    const jobs: Array<Promise<Record<string, number>>> = [];
    for (const group of stockGroupsKey.split('\u0002')) {
      const [kind, src, code, id = ''] = group.split('\u0001');
      if (kind === 'kho') {
        groupsByKho.set(src, [...(groupsByKho.get(src) || []), { group, code, id }]);
        continue;
      }
      jobs.push((async () => {
        const params = new URLSearchParams({ ma_hang: code, ma_may: src, catalog: 'nvl' });
        const res = await fetch(`/api/xuat-nhap-tong-hop/ton?${params.toString()}`);
        if (!res.ok) throw new Error('ton');
        return { [group]: Number((await res.json()).ton) || 0 };
      })());
    }
    for (const [src, items] of groupsByKho) {
      jobs.push((async () => {
        const res = await fetch('/api/xuat-nhap-tong-hop/ton-danh-sach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ten_kho: src, codes: [...new Set(items.map(item => item.code))] })
        });
        if (!res.ok) throw new Error('ton');
        const data = await res.json();
        const tons = data.tons || {};
        const byId = data.tons_theo_id as Record<string, number> | null | undefined;
        return Object.fromEntries(
          items.filter(item => tons[item.code] !== undefined)
            .map(item => [item.group, Number(byId?.[item.id] ?? tons[item.code]) || 0])
        );
      })());
    }
    void Promise.allSettled(jobs).then(results => {
      if (cancelled) return;
      const loaded: Record<string, number> = {};
      for (const result of results) if (result.status === 'fulfilled') Object.assign(loaded, result.value);
      setStockByGroup(current => ({ ...current, ...loaded }));
      setStockError(results.some(result => result.status === 'rejected')
        ? 'Không tải được tồn của một số dòng nên chưa thể báo vượt tồn. Hệ thống vẫn kiểm tra khi lưu.'
        : '');
    });
    return () => {
      cancelled = true;
    };
  }, [stockGroupsKey, stockRev]);

  const savedKeyByGroup = new Map(lines.map(line => [stockGroupOf(line), savedKeyOf(line)]));
  const stockOfGroup = (group: string) =>
    (stockByGroup[group] === undefined ? undefined : stockByGroup[group] + (savedQtyByKey[savedKeyByGroup.get(group) || ''] || 0));
  const overStockByKey = viewOnly
    ? new Map<string, OverStock>()
    : findOverStock(
        lines.map(line => ({ key: line.key, group: stockGroupOf(line), qty: parseLocalizedNumber(line.soLuong) })),
        stockOfGroup
      );

  function patchAt(index: number, patch: Partial<XuatNvlLine>) {
    const next = lines.map((line, i) => (i === index ? {
      ...line,
      ...patch,
      ngayDong: String(headerNgay || '').slice(0, 10),
      caDong: String(headerCa || '').trim()
    } : line));
    onChange(next);
  }

  function applyMaterial(index: number, item: MaterialOption) {
    const unit = String(item.unit || '').trim();
    const per = parseLocalizedNumber(item.totalWeight || '');
    patchAt(index, {
      materialId: materialRowId(item),
      maHang: item.code,
      tenHang: item.name,
      tenSanXuat: String(item.productionName || '').trim(),
      donVi: unit,
      auxiliaryGroup: String(item.nhomVatTuPhu || '').trim(),
      normPerKg: isWarehouseKgUnit(unit) ? 1 : Number.isFinite(per) && per > 0 ? per : undefined,
      tonDau: null,
      tonDauDirty: false,
      donGia: ''
    });
  }

  function findMaterial(id: string, pool: MaterialOption[]) {
    return pool.find(item => materialRowId(item) === id);
  }

  function materialKnown(id: string, pool: MaterialOption[]) {
    const key = id.trim();
    return Boolean(key) && pool.some(item => materialRowId(item) === key);
  }

  function productionOptions(pool: MaterialOption[], code: string, currentId: string, currentName: string) {
    const key = code.trim().toLocaleLowerCase('vi');
    const rows = pool.filter(item =>
      item.code.trim().toLocaleLowerCase('vi') === key && String(item.productionName || '').trim()
    );
    if (currentId && rows.some(item => materialRowId(item) === currentId)) return rows;
    const name = currentName.trim();
    if (!name) return rows;
    const sameName = rows.find(item => String(item.productionName || '').trim() === name);
    if (sameName) return rows;
    return [...rows, { id: currentId || name, code, name: '', productionName: name, unit: '' } as MaterialOption];
  }

  function blankLine(patch?: Partial<XuatNvlLine>) {
    return emptyXuatNvlFields({
      ngayDong: String(headerNgay || '').slice(0, 10),
      caDong: String(headerCa || '').trim(),
      ...patch
    });
  }

  function addClass(kind: XuatNvlClass) {
    const draft = blankLine({ warehouseClass: kind });
    onChange(insertWarehouseLineByClass(lines.length ? lines : [], draft));
  }

  function onScan(raw: string) {
    const code = raw.trim();
    if (!code) return;
    const prefix = code.includes('_') ? code.slice(0, code.indexOf('_')).trim() : code;
    const matches = materials.filter(item => {
      const token = item.code.toLocaleLowerCase('vi');
      return token === code.toLocaleLowerCase('vi') || token === prefix.toLocaleLowerCase('vi');
    });
    if (matches.length !== 1) {
      setUploadError(matches.length
        ? `Mã ${prefix} có ${matches.length} dòng trong kho này. Hãy chọn đúng dòng trong danh sách.`
        : `Không thấy mã ${code} trong kho này.`);
      return;
    }
    const found = matches[0];
    const hit = lines.findIndex(line => line.maHang.trim().toLocaleLowerCase('vi') === found.code.trim().toLocaleLowerCase('vi'));
    if (hit >= 0) {
      const current = parseLocalizedNumber(lines[hit].soLuong) || 0;
      patchAt(hit, { soLuong: String(Math.round((current + 1) * 1000) / 1000), isScanned: true });
      return;
    }
    const unit = String(found.unit || '').trim();
    const per = parseLocalizedNumber(found.totalWeight || '');
    onChange([
      ...lines.filter(line => line.maHang.trim()),
      blankLine({
        maHang: found.code,
        tenHang: found.name,
        tenSanXuat: String(found.productionName || '').trim(),
        donVi: unit,
        materialId: String(found.id || '').trim(),
        srcLoai: 'kho',
        srcId: String(found.tenKho || '').trim(),
        auxiliaryGroup: String(found.nhomVatTuPhu || '').trim(),
        soLuong: '1',
        isScanned: true,
        normPerKg: isWarehouseKgUnit(unit) ? 1 : Number.isFinite(per) && per > 0 ? per : undefined
      })
    ]);
  }

  async function uploadPhoto(index: number, file: File) {
    const line = lines[index];
    if (!line) return;
    setUploadingKey(line.key);
    setUploadError('');
    try {
      const dataUrl = await fileToOptimizedImageDataUrl(file);
      const uploaded = await uploadImage(dataUrl, 'phieu_xuat_nhap_kho');
      patchAt(index, { imageUrl: uploaded.imageUrl, imagePublicId: uploaded.imagePublicId });
    } catch (error: unknown) {
      setUploadError(error instanceof Error ? error.message : 'Không tải được ảnh số cân.');
    } finally {
      setUploadingKey('');
    }
  }

  const slipColumns = useSlipColumns('tong_hop_xuat', [
    { key: 'loai', label: 'Loại', width: 72 },
    { key: 'xuat_tu', label: 'Xuất từ', width: 150, required: true },
    { key: 'ma', label: 'Mã nguyên vật liệu', width: 130, required: true },
    { key: 'ten_sx', label: 'Tên sản xuất', width: 240, required: true },
    { key: 'dvt', label: 'ĐVT', width: 50 },
    { key: 'sl', label: 'SL Thực', width: 90, required: true },
    { key: 'kg', label: 'Quy đổi KG', width: 90 },
    { key: 'ton_kho', label: 'Tồn kho', width: 95 }
  ], 72);

  // Hai nút thêm NVL hiện cả trên và dưới bảng để phiếu nhiều dòng không phải cuộn lên.
  const addNvlButtons = viewOnly ? null : (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => addClass('nvl_chinh')}
        className="flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-extrabold text-blue-700"
      >
        <Plus className="h-3.5 w-3.5" />
        Thêm NVL chính
      </button>
      <button
        type="button"
        onClick={() => addClass('nvl_phu')}
        className="flex h-8 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 text-[11px] font-extrabold text-violet-700"
      >
        <Plus className="h-3.5 w-3.5" />
        Thêm NVL phụ
      </button>
    </div>
  );

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-zinc-500">Chi tiết NVL</p>
          <p className="mt-0.5 text-[10px] font-semibold text-zinc-500">Mỗi NVL một dòng, không cần chọn lô.</p>
          {addNvlButtons ? <div className="mt-1.5">{addNvlButtons}</div> : null}
        </div>
        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
          {slipColumns.customizeButton}
        {!viewOnly && (
          <>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex h-8 items-center gap-1 rounded-lg border border-[#ef1b2d] bg-[#ef1b2d] px-2.5 text-[11px] font-extrabold text-white"
            >
              <ScanBarcode className="h-3.5 w-3.5" />
              Quét ĐT
            </button>
            <button
              type="button"
              onClick={onRefreshCatalog}
              disabled={refreshing}
              className="flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-extrabold text-emerald-800 disabled:opacity-60"
              title="Tải lại cột Tổng kg từ kho NVL"
            >
              {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Làm mới Tổng kg
            </button>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm('Xóa hết tất cả các dòng NVL trong phiếu?')) return;
                onChange([blankLine()]);
              }}
              className="flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-extrabold text-zinc-700 hover:border-red-200 hover:bg-red-50 hover:text-[#ef1b2d]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Xóa hết
            </button>
          </>
        )}
        </div>
      </div>

      <div className="scrollbar-hidden overflow-x-auto">
        <SlipGridRow header layout={slipColumns.layout} className={headerGrid}>
          <span data-col="stt" className={`${head} text-center`}>STT</span>
          <span data-col="loai" className={head}>Loại</span>
          <span data-col="xuat_tu" className={head}>Xuất từ</span>
          <span data-col="ma" className={head}>Mã nguyên vật liệu</span>
          <span data-col="ten_sx" className={head}>Tên sản xuất</span>
          <span data-col="dvt" className={head}>ĐVT</span>
          <span data-col="sl" className={head}>SL Thực</span>
          <span data-col="kg" className={head}>Quy đổi KG</span>
          <span data-col="ton_kho" className={head}>Tồn kho</span>
          <span data-col="thao_tac" className={`${head} text-center`}>CP</span>
        </SlipGridRow>
        {lines.map((line, index) => {
          const lineClass = normalizeWarehouseMaterialClass(line.warehouseClass);
          const prevClass = normalizeWarehouseMaterialClass(lines[index - 1]?.warehouseClass);
          // Chỉ hiện nhóm NVL chính / phụ — bỏ banner «Chưa phân loại».
          const showGroup =
            (lineClass === 'nvl_chinh' || lineClass === 'nvl_phu')
            && (index === 0 || lineClass !== prevClass);
          const qty = parseLocalizedNumber(line.soLuong);
          const kg = !Number.isFinite(qty) || qty <= 0
            ? 0
            : isWarehouseKgUnit(line.donVi)
              ? Math.round(qty * 1000) / 1000
              : line.normPerKg && line.normPerKg > 0
                ? Math.round(qty * line.normPerKg * 1000) / 1000
                : 0;
          const sourceKind = line.srcLoai === 'may' ? 'may' : 'kho';
          const sourceMaterials = sourceKind === 'may' ? materials : materialsForSource(line.srcId);
          const sxText = String(line.tenSanXuat || '').trim();
          const knownMaterial = materialKnown(line.materialId, sourceMaterials);
          const codeValue = knownMaterial ? line.materialId : line.maHang;
          const sxValue = sxText ? (knownMaterial ? line.materialId : sxText) : '';
          const needsWarehousePick = Boolean(line.maHang.trim()) && !knownMaterial;
          const requestedQty = parseLocalizedNumber(line.soLuong);
          const availableStock = stockOfGroup(stockGroupOf(line)) ?? null;
          const overLot = !viewOnly && sourceKind === 'kho' && availableStock !== null && Number.isFinite(requestedQty) && requestedQty > availableStock + 1e-9;
          const overSource = overStockByKey.get(line.key);
          const overStock = overLot || Boolean(overSource);
          const overQty = overSource ? overSource.total : requestedQty;
          const overAvailable = overSource ? overSource.stock : availableStock;
          const inputId = `tong-hop-can-${line.key}`;
          return (
            <React.Fragment key={line.key}>
              {showGroup ? (
                <div className={`mb-0.5 mt-1 flex ${detailMinW} items-center rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-1 text-[10px] font-black uppercase tracking-wide text-zinc-700 first:mt-0`}>
                  {classLabel(line.warehouseClass)}
                </div>
              ) : null}
              <SlipGridRow layout={slipColumns.layout} className={`${lineGrid} ${overStock ? OVER_STOCK_ROW_CLASS : ''}`}>
                <div data-col="stt" className="flex items-center justify-center text-xs font-bold text-zinc-500">{index + 1}</div>
                <select data-col="loai"
                  value={sourceKind}
                  disabled={viewOnly}
                  onChange={viewOnly ? undefined : event => {
                    const nextKind = event.target.value === 'may' ? 'may' : 'kho';
                    if (nextKind === sourceKind) return;
                    patchAt(index, {
                      srcLoai: nextKind,
                      srcId: '',
                      materialId: '',
                      maHang: '',
                      tenHang: '',
                      tenSanXuat: '',
                      donVi: '',
                      auxiliaryGroup: '',
                      tonDau: null,
                      tonDauDirty: false,
                      donGia: ''
                    });
                  }}
                  className={field}
                  aria-label="Loại xuất từ"
                >
                  <option value="kho">Kho</option>
                  <option value="may">Máy</option>
                </select>
                <SearchableSelect data-col="xuat_tu"
                  value={line.srcId}
                  onChange={viewOnly ? undefined : value => {
                    if (value === line.srcId) return;
                    patchAt(index, {
                      srcLoai: sourceKind,
                      srcId: value,
                      tonDau: null,
                      tonDauDirty: false,
                      donGia: ''
                    });
                  }}
                  options={sourceKind === 'may' ? machines : sourceWarehouses}
                  getValue={item => (item as KhoOption).id}
                  getLabel={item => sourceChoiceLabel(item as KhoOption, sourceKind)}
                  getSearchText={item => (item as KhoOption).label}
                  placeholder={sourceKind === 'may' ? 'Chọn máy' : 'Chọn kho'}
                  disabled={viewOnly}
                  inputClassName={field}
                  comboboxMode
                  comboboxSearchable
                  openUpward
                />
                <SearchableSelect data-col="ma"
                  value={codeValue}
                  onChange={viewOnly ? undefined : value => {
                    const found = findMaterial(value, sourceMaterials);
                    if (found) applyMaterial(index, found);
                  }}
                  options={sourceMaterials}
                  getValue={item => materialRowId(item as MaterialOption)}
                  getLabel={item => materialDisplayCode(item as MaterialOption)}
                  getMissingLabel={() => nvlGroupCodeOf(line.materialId, line.maHang, line.tenSanXuat)}
                  getOptionLabel={item => materialMenuLabel(item as MaterialOption)}
                  getSearchText={item => materialSearchText(item as MaterialOption)}
                  placeholder={line.srcId ? 'Mã NPL' : 'Chọn xuất từ trước'}
                  inputClassName={`${field} ${needsWarehousePick ? 'border-amber-300 bg-amber-50' : ''}`}
                  comboboxMode
                  comboboxSearchable
                  openUpward
                  disabled={viewOnly || !line.srcId}
                />
                <div data-col="ten_sx">
                  <SearchableSelect
                    value={sxValue}
                    onChange={viewOnly ? undefined : value => {
                      const found = findMaterial(value, sourceMaterials);
                      if (found) applyMaterial(index, found);
                    }}
                    options={productionOptions(sourceMaterials, line.maHang, knownMaterial ? line.materialId : '', sxText)}
                    getValue={item => materialRowId(item as MaterialOption)}
                    getLabel={item => String((item as MaterialOption).productionName || '').trim()}
                    placeholder={line.maHang ? (needsWarehousePick ? 'Chọn tên SX trong kho xuất' : 'Không có dữ liệu') : 'Chọn mã NPL trước'}
                    disabled={!line.maHang.trim() || viewOnly}
                    selectedTextClassName="self-center whitespace-normal break-words"
                    inputClassName={`${nameField} ${needsWarehousePick ? 'border-amber-300 bg-amber-50' : ''}`}
                    comboboxMode
                    comboboxSearchable
                    openUpward
                  />
                </div>
                <div data-col="dvt" className="truncate px-1.5 text-[11px] font-semibold text-zinc-700" title={line.donVi}>{line.donVi || '—'}</div>
                <input data-col="sl" value={line.soLuong} onChange={viewOnly ? undefined : event => patchAt(index, { soLuong: event.target.value })} onBlur={viewOnly ? undefined : event => {
                  if (!event.target.value.trim()) return;
                  const parsed = parseLocalizedNumber(event.target.value);
                  if (Number.isFinite(parsed)) patchAt(index, { soLuong: formatNumber(parsed, 3) });
                }} disabled={viewOnly} aria-invalid={overStock} className={`${field} ${overStock ? OVER_STOCK_INPUT_CLASS : 'border-emerald-200 bg-emerald-50/50'}`} />
                <div data-col="kg" className={`${field} flex items-center bg-emerald-50/60 font-mono font-bold text-emerald-800`}>{formatNumber(kg || 0, 3)}</div>
                <div data-col="ton_kho" className={`${field} flex items-center justify-end bg-sky-50 font-mono text-[11px] font-bold tabular-nums ${needsWarehousePick ? 'text-rose-700' : 'text-sky-800'}`}
                  title={needsWarehousePick ? 'NVL không có trong kho đã chọn' : 'Tồn hiện có trong kho: tổng nhập trừ tổng xuất'}>
                  {needsWarehousePick ? 'Sai kho' : availableStock !== null ? formatNumber(availableStock, 3) : '—'}
                </div>
                <div data-col="thao_tac" className="flex flex-col items-center justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => setChiPhiLineKey(line.key)}
                    className="min-h-7 min-w-9 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[12px] font-black leading-none text-amber-900 shadow-sm"
                    title="Chi phí kèm theo (tổng hợp giá phụ)"
                  >
                    CP{line.chiPhiKemTheo.length ? `(${line.chiPhiKemTheo.length})` : ''}
                  </button>
                  {!viewOnly ? (
                    <button type="button" onClick={() => onChange(lines.filter((_, i) => i !== index).length ? lines.filter((_, i) => i !== index) : [blankLine()])} className="text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                {needsWarehousePick ? <div className="col-span-full px-1 pb-1 text-[10px] font-bold text-rose-700">NVL không có trong kho đã chọn. Đang giữ mã và tên để đối chiếu; chọn kho có NVL này hoặc chọn NVL khác trong kho.</div> : null}
                {overStock ? <div role="alert" className="col-span-full px-1 pb-1 text-[10px] font-black text-rose-700">{[nvlGroupCodeOf(line.materialId, line.maHang, line.tenSanXuat), line.tenSanXuat.trim() || line.tenHang.trim()].filter(Boolean).join(' · ') || 'NVL'}: {overSource && overSource.total > requestedQty + 1e-9 ? 'tổng SL các dòng' : 'SL thực xuất'} {formatNumber(overQty, 3)} vượt tồn khả dụng {formatNumber(overAvailable ?? 0, 3)}. Không thể tạo phiếu.</div> : null}
              </SlipGridRow>
              {SHOW_NVL_ACTUAL_WEIGHT_IMAGE && !line.isScanned ? (
                <div className="mb-2 rounded-lg border border-red-100 bg-red-50/40 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-zinc-600">
                      <ImagePlus className="h-3.5 w-3.5 text-[#ef1b2d]" />
                      Ảnh số cân thực tế
                    </span>
                    {line.imageUrl ? (
                      <button type="button" onClick={() => setViewing({ url: line.imageUrl, title: `Ảnh số cân · ${line.maHang || 'NVL'}` })} className="text-[10px] font-bold text-[#ef1b2d] underline">
                        Xem ảnh
                      </button>
                    ) : null}
                  </div>
                  <input
                    id={inputId}
                    {...CAMERA_IMAGE_INPUT_PROPS}
                    disabled={uploadingKey === line.key || viewOnly}
                    className="hidden"
                    onChange={viewOnly ? undefined : event => {
                      const file = event.target.files?.[0] || null;
                      event.target.value = '';
                      if (file) void uploadPhoto(index, file);
                    }}
                  />
                  <label htmlFor={inputId} className={`mt-1.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-bold ${viewOnly ? 'bg-zinc-50 text-zinc-400 cursor-not-allowed' : 'bg-white text-zinc-700 cursor-pointer'}`}>
                    {uploadingKey === line.key ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                    {uploadingKey === line.key ? 'Đang tải ảnh...' : line.imageUrl ? 'Chụp lại' : 'Chụp ảnh'}
                  </label>
                  {line.imageUrl ? (
                    <WeighingImageThumbnail
                      url={line.imageUrl}
                      alt="Ảnh số cân thực tế"
                      title="Ảnh số cân thực tế"
                      onView={() => setViewing({ url: line.imageUrl, title: `Ảnh số cân · ${line.maHang || 'NVL'}` })}
                      className="mt-1.5 block h-20 w-full overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50"
                    />
                  ) : (
                    <p className="mt-1 text-[10px] font-semibold text-zinc-500">Có thể lưu phiếu khi chưa chụp ảnh.</p>
                  )}
                </div>
              ) : null}
            </React.Fragment>
          );
        })}
      </div>
      {addNvlButtons}
      {uploadError ? <p className="text-xs font-semibold text-rose-600">{uploadError}</p> : null}
      {stockError ? <p className="text-xs font-semibold text-rose-600">{stockError}</p> : null}
      <ProductQrScanner open={scannerOpen} onClose={() => setScannerOpen(false)} onScan={onScan} closeAfterScan={false} requireConfirm={false} />
      <WeighingImagePreviewModal image={viewing} onClose={() => setViewing(null)} />
      {(() => {
        const active = lines.find(line => line.key === chiPhiLineKey) || null;
        return (
          <ChiPhiLineModal
            open={Boolean(active)}
            title={active ? `${nvlGroupCodeOf(active.materialId, active.maHang, active.tenSanXuat) || 'Dòng'} · ${active.tenSanXuat || 'Chưa chọn mã'}` : ''}
            maHang={active?.maHang || ''}
            items={active?.chiPhiKemTheo || []}
            disabled={viewOnly}
            showTheoPhieu
            onClose={() => setChiPhiLineKey(null)}
            onSave={next => {
              if (!active) return;
              onChange(lines.map(line => (line.key === active.key ? { ...line, chiPhiKemTheo: next } : line)));
            }}
          />
        );
      })()}
    </div>
  );
}
