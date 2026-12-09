import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { formatMoneyVN, formatNumberVN } from '../../utils';
import {
  convertProductQuantity,
  type ProductConversionFactors
} from '../../utils/productUnitConversion';
import {
  daysInMonthCheDo,
  formatDateVN,
  parseDateStr,
  parseMonthStr,
  toMonthStr
} from '../so-che-do-may';
import type { ProductRow } from './types';

export type LedgerMovement = {
  id: string;
  loai: 'nhap' | 'xuat';
  ma_phieu: string;
  ngay_phieu: string;
  don_vi: string;
  so_luong: number;
  so_m_dai: number | null;
  so_m2: number | null;
  trong_luong_kg: number | null;
  don_gia: number | null;
  thanh_tien: number | null;
  ten_kho: string;
  ly_do: string;
  ghi_chu: string;
  may: string;
  ca: string;
  khach_hang: string;
};

type LedgerQty = {
  qty: number;
  qtyDvc: number | null;
  value: number | null;
};

type LedgerBodyRow = {
  key: string;
  kind: 'opening' | 'movement' | 'total';
  ngay: string;
  soChungTu: string;
  dienGiai: string;
  donVi: string;
  donViChinh: string;
  donGia: number | null;
  donGiaDvc: number | null;
  nhap: LedgerQty;
  xuat: LedgerQty;
  ton: LedgerQty;
};

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function currentMonthStr() {
  const now = new Date();
  return toMonthStr(now.getMonth() + 1, now.getFullYear());
}

function MonthYearPicker({
  value,
  onChange
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const parsed = parseMonthStr(value);
  const now = new Date();
  const [viewYear, setViewYear] = useState(parsed?.nam ?? now.getFullYear());
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const p = parseMonthStr(value);
    setViewYear(p?.nam ?? new Date().getFullYear());
    const handler = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, value]);

  const clampYear = (y: number) => Math.min(2999, Math.max(1, Number.isFinite(y) ? Math.floor(y) : 1));

  return (
    <div ref={boxRef} className="relative">
      <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-zinc-500">Tháng</span>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-bold text-zinc-800 hover:border-[#ef1b2d]"
      >
        {parsed ? `Tháng ${parsed.thang} năm ${parsed.nam}` : 'Chọn tháng + năm'}
        <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-50 mt-1 w-64 rounded-xl border border-zinc-200 bg-white p-3 shadow-xl">
          <div className="mb-2 flex items-center gap-1">
            <button
              type="button"
              aria-label="Năm trước"
              onClick={() => setViewYear(y => clampYear(y - 1))}
              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <label className="flex flex-1 items-center justify-center gap-1 text-sm font-bold text-zinc-800">
              Năm
              <input
                type="number"
                min={1}
                max={2999}
                value={viewYear}
                onChange={e => setViewYear(clampYear(Number(e.target.value) || 1))}
                className="w-20 rounded-lg border border-zinc-300 px-2 py-1 text-center text-sm outline-none focus:border-[#ef1b2d]"
              />
            </label>
            <button
              type="button"
              aria-label="Năm sau"
              onClick={() => setViewYear(y => clampYear(y + 1))}
              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, i) => {
              const active = parsed?.nam === viewYear && parsed?.thang === i + 1;
              return (
                <button
                  key={i + 1}
                  type="button"
                  onClick={() => {
                    onChange(toMonthStr(i + 1, viewYear));
                    setOpen(false);
                  }}
                  className={`rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-50 text-zinc-700 hover:bg-red-50 hover:text-[#ef1b2d]'
                  }`}
                >
                  Tháng {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function parseFinite(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Chuẩn hóa ngày phiếu về YYYY-MM-DD khi có thể. */
export function normalizeSlipDate(raw: string): string {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  if (parseDateStr(text)) return text;
  const vn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (vn) {
    const iso = `${vn[3]}-${pad2(Number(vn[2]))}-${pad2(Number(vn[1]))}`;
    return parseDateStr(iso) ? iso : text;
  }
  const ts = Date.parse(text);
  if (!Number.isFinite(ts)) return text;
  const d = new Date(ts);
  const iso = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  return parseDateStr(iso) ? iso : text;
}

function monthBounds(monthStr: string): { from: string; to: string } | null {
  const parsed = parseMonthStr(monthStr);
  if (!parsed) return null;
  const lastDay = daysInMonthCheDo(parsed.thang, parsed.nam);
  return {
    from: `${parsed.nam}-${pad2(parsed.thang)}-01`,
    to: `${parsed.nam}-${pad2(parsed.thang)}-${pad2(lastDay)}`
  };
}

function resolveDvcQty(
  movement: LedgerMovement,
  conversion: ProductConversionFactors | null
): number | null {
  if (movement.so_m_dai !== null && Number.isFinite(movement.so_m_dai)) return movement.so_m_dai;
  if (!conversion) return null;
  return convertProductQuantity(movement.so_luong, movement.don_vi || 'kg', 'm', conversion);
}

function buildDienGiai(movement: LedgerMovement): string {
  if (movement.ly_do) return movement.ly_do;
  const bits = [
    movement.loai === 'nhap' ? 'Nhập kho' : 'Xuất kho',
    movement.khach_hang ? `KH ${movement.khach_hang}` : '',
    movement.may ? `Máy ${movement.may}` : '',
    movement.ca ? `Ca ${movement.ca}` : '',
    movement.ghi_chu
  ].filter(Boolean);
  return bits.join(' · ') || (movement.loai === 'nhap' ? 'Nhập kho' : 'Xuất kho');
}

function emptyQty(): LedgerQty {
  return { qty: 0, qtyDvc: null, value: null };
}

export function buildProductDetailLedgerRows(args: {
  movements: LedgerMovement[];
  monthStr: string;
  openingQty: number;
  openingQtyDvc: number | null;
  openingValue: number | null;
  unit: string;
  mainUnit: string;
  conversion: ProductConversionFactors | null;
}): LedgerBodyRow[] {
  const bounds = monthBounds(args.monthStr);
  if (!bounds) return [];

  const sorted = [...args.movements].sort((a, b) => {
    const da = normalizeSlipDate(a.ngay_phieu);
    const db = normalizeSlipDate(b.ngay_phieu);
    if (da !== db) return da.localeCompare(db);
    return String(a.ma_phieu).localeCompare(String(b.ma_phieu));
  });

  let tonQty = args.openingQty;
  let tonQtyDvc = args.openingQtyDvc;
  let tonValue = args.openingValue;

  for (const movement of sorted) {
    const date = normalizeSlipDate(movement.ngay_phieu);
    if (!date || date >= bounds.from) continue;
    const dvc = resolveDvcQty(movement, args.conversion);
    const value = movement.thanh_tien;
    if (movement.loai === 'nhap') {
      tonQty += movement.so_luong;
      if (dvc !== null) tonQtyDvc = (tonQtyDvc ?? 0) + dvc;
      if (value !== null) tonValue = (tonValue ?? 0) + value;
    } else {
      tonQty -= movement.so_luong;
      if (dvc !== null) tonQtyDvc = (tonQtyDvc ?? 0) - dvc;
      if (value !== null) tonValue = (tonValue ?? 0) - value;
    }
  }

  const rows: LedgerBodyRow[] = [
    {
      key: 'opening',
      kind: 'opening',
      ngay: '',
      soChungTu: '',
      dienGiai: 'Số dư đầu kỳ',
      donVi: args.unit,
      donViChinh: args.mainUnit,
      donGia: null,
      donGiaDvc: null,
      nhap: emptyQty(),
      xuat: emptyQty(),
      ton: { qty: tonQty, qtyDvc: tonQtyDvc, value: tonValue }
    }
  ];

  let sumNhap = emptyQty();
  let sumXuat = emptyQty();

  for (const movement of sorted) {
    const date = normalizeSlipDate(movement.ngay_phieu);
    if (!date || date < bounds.from || date > bounds.to) continue;

    const dvc = resolveDvcQty(movement, args.conversion);
    const value = movement.thanh_tien;
    const nhap = movement.loai === 'nhap'
      ? { qty: movement.so_luong, qtyDvc: dvc, value }
      : emptyQty();
    const xuat = movement.loai === 'xuat'
      ? { qty: movement.so_luong, qtyDvc: dvc, value }
      : emptyQty();

    if (movement.loai === 'nhap') {
      tonQty += movement.so_luong;
      if (dvc !== null) tonQtyDvc = (tonQtyDvc ?? 0) + dvc;
      if (value !== null) tonValue = (tonValue ?? 0) + value;
      sumNhap = {
        qty: sumNhap.qty + movement.so_luong,
        qtyDvc: dvc === null ? sumNhap.qtyDvc : (sumNhap.qtyDvc ?? 0) + dvc,
        value: value === null ? sumNhap.value : (sumNhap.value ?? 0) + value
      };
    } else {
      tonQty -= movement.so_luong;
      if (dvc !== null) tonQtyDvc = (tonQtyDvc ?? 0) - dvc;
      if (value !== null) tonValue = (tonValue ?? 0) - value;
      sumXuat = {
        qty: sumXuat.qty + movement.so_luong,
        qtyDvc: dvc === null ? sumXuat.qtyDvc : (sumXuat.qtyDvc ?? 0) + dvc,
        value: value === null ? sumXuat.value : (sumXuat.value ?? 0) + value
      };
    }

    const donGia = movement.don_gia;
    const donGiaDvc =
      donGia !== null && dvc !== null && dvc !== 0 && movement.so_luong !== 0
        ? (donGia * movement.so_luong) / dvc
        : null;

    rows.push({
      key: `${movement.loai}-${movement.id || movement.ma_phieu}-${date}`,
      kind: 'movement',
      ngay: formatDateVN(date) || date,
      soChungTu: movement.ma_phieu || '—',
      dienGiai: buildDienGiai(movement),
      donVi: movement.don_vi || args.unit,
      donViChinh: args.mainUnit,
      donGia,
      donGiaDvc,
      nhap,
      xuat,
      ton: { qty: tonQty, qtyDvc: tonQtyDvc, value: tonValue }
    });
  }

  rows.push({
    key: 'total',
    kind: 'total',
    ngay: '',
    soChungTu: '',
    dienGiai: 'Tổng cộng',
    donVi: args.unit,
    donViChinh: args.mainUnit,
    donGia: null,
    donGiaDvc: null,
    nhap: sumNhap,
    xuat: sumXuat,
    ton: { qty: tonQty, qtyDvc: tonQtyDvc, value: tonValue }
  });

  return rows;
}

function formatQtyCell(value: number | null | undefined, digits = 3, showZero = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  if (!showZero && value === 0) return '';
  return formatNumberVN(value, digits);
}

function formatMoneyCell(value: number | null | undefined, digits = 0, showZero = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  if (!showZero && value === 0) return '';
  return formatMoneyVN(value, digits);
}

function formatPriceCell(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return '';
  return formatNumberVN(value, 2);
}

function normalizeMovement(entry: Record<string, unknown>, loai: 'nhap' | 'xuat'): LedgerMovement {
  const quantity = Number(entry.so_luong ?? entry.quantity ?? 0);
  return {
    id: String(entry.id ?? ''),
    loai,
    ma_phieu: String(entry.ma_phieu ?? '').trim(),
    ngay_phieu: String(entry.ngay_phieu ?? '').trim(),
    don_vi: String(entry.don_vi ?? '').trim(),
    so_luong: Number.isFinite(quantity) ? quantity : 0,
    so_m_dai: parseFinite(entry.so_m_dai ?? entry.lengthM),
    so_m2: parseFinite(entry.so_m2 ?? entry.areaM2),
    trong_luong_kg: parseFinite(entry.trong_luong_kg ?? entry.weightKg),
    don_gia: parseFinite(entry.don_gia ?? entry.unitPrice),
    thanh_tien: parseFinite(entry.thanh_tien ?? entry.lineAmount),
    ten_kho: String(entry.ten_kho ?? '').trim(),
    ly_do: String(entry.ly_do ?? '').trim(),
    ghi_chu: String(entry.ghi_chu ?? '').trim(),
    may: String(entry.may ?? '').trim(),
    ca: String(entry.ca ?? '').trim(),
    khach_hang: String(entry.khach_hang ?? entry.khachHang ?? '').trim()
  };
}

function QtyTriple({
  qty,
  showZero = false
}: {
  qty: LedgerQty;
  showZero?: boolean;
}) {
  const render = (value: number | null, money = false, digits = 3) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return '';
    return money ? formatMoneyCell(value, 0, showZero) : formatQtyCell(value, digits, showZero);
  };
  return (
    <>
      <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 text-right font-mono tabular-nums">
        {render(qty.qty)}
      </td>
      <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 text-right font-mono tabular-nums">
        {render(qty.qtyDvc)}
      </td>
      <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 text-right font-mono tabular-nums">
        {render(qty.value, true)}
      </td>
    </>
  );
}

export function ProductDetailLedger({
  product,
  regionScope,
  conversion = null,
  openingStockOverride = null
}: {
  product: ProductRow;
  regionScope?: 'mb' | 'mn';
  conversion?: ProductConversionFactors | null;
  /** Tồn đầu tuyệt đối đã biết (vd từ tab Tồn kho). Null = tự lấy. */
  openingStockOverride?: number | null;
}) {
  const [monthStr, setMonthStr] = useState(currentMonthStr);
  const [warehouseFilter, setWarehouseFilter] = useState(
    product.warehouse && product.warehouse !== '-' ? product.warehouse : ''
  );
  const [movements, setMovements] = useState<LedgerMovement[]>([]);
  const [openingQty, setOpeningQty] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setWarehouseFilter(product.warehouse && product.warehouse !== '-' ? product.warehouse : '');
  }, [product.id, product.warehouse]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');

    void (async () => {
      try {
        const scopeQ = regionScope ? `&scope=${regionScope}` : '';
        const [nhapRes, xuatRes] = await Promise.all([
          fetch(`/api/san-pham/${encodeURIComponent(product.id)}/phieu-kho?loai=nhap${scopeQ}`, {
            signal: controller.signal
          }),
          fetch(`/api/san-pham/${encodeURIComponent(product.id)}/phieu-kho?loai=xuat${scopeQ}`, {
            signal: controller.signal
          })
        ]);
        const [nhapData, xuatData] = await Promise.all([
          nhapRes.json().catch(() => ({})),
          xuatRes.json().catch(() => ({}))
        ]);
        if (!nhapRes.ok) throw new Error(nhapData.error || 'Không thể tải phiếu nhập kho.');
        if (!xuatRes.ok) throw new Error(xuatData.error || 'Không thể tải phiếu xuất kho.');

        const nhapList = Array.isArray(nhapData.movements) ? nhapData.movements : [];
        const xuatList = Array.isArray(xuatData.movements) ? xuatData.movements : [];
        const next: LedgerMovement[] = [
          ...nhapList.map((row: Record<string, unknown>) => normalizeMovement(row, 'nhap')),
          ...xuatList.map((row: Record<string, unknown>) => normalizeMovement(row, 'xuat'))
        ];
        setMovements(next);

        if (openingStockOverride !== null && openingStockOverride !== undefined) {
          setOpeningQty(openingStockOverride);
        } else if (regionScope) {
          const raw = String(product.openingStock ?? '').trim();
          const parsed = raw && raw !== '-' ? Number(raw) : 0;
          setOpeningQty(Number.isFinite(parsed) ? parsed : 0);
        } else {
          let opening = 0;
          const codes = [...new Set([product.code, product.amisCode, product.newCode, product.amisOldCode]
            .map(code => String(code ?? '').trim())
            .filter(Boolean))];
          const warehouse =
            product.warehouse && product.warehouse !== '-' ? String(product.warehouse).trim() : '';
          for (const code of codes) {
            const params = new URLSearchParams({ maGoc: code });
            if (warehouse) params.set('tenKho', warehouse);
            const response = await fetch(`/api/kiem-kho/ton-dau-ky?${params.toString()}`, {
              signal: controller.signal
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Không thể tải tồn đầu kỳ.');
            if (data.found === false) continue;
            const qty = Number(data.ton_dau_ky ?? data.tong_so_luong);
            if (!Number.isFinite(qty)) continue;
            opening = qty;
            break;
          }
          if (!codes.length) {
            const raw = String(product.openingStock ?? '').trim();
            const parsed = raw && raw !== '-' ? Number(raw) : 0;
            opening = Number.isFinite(parsed) ? parsed : 0;
          }
          setOpeningQty(opening);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setMovements([]);
        setError(err?.message || 'Không thể tải sổ chi tiết.');
      } finally {
        setIsLoading(false);
      }
    })();

    return () => controller.abort();
  }, [
    openingStockOverride,
    product.amisCode,
    product.amisOldCode,
    product.code,
    product.id,
    product.newCode,
    product.openingStock,
    product.warehouse,
    regionScope
  ]);

  const warehouseOptions = useMemo(() => {
    const names = new Set<string>();
    if (product.warehouse && product.warehouse !== '-') names.add(product.warehouse);
    for (const movement of movements) {
      if (movement.ten_kho) names.add(movement.ten_kho);
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [movements, product.warehouse]);

  const filteredMovements = useMemo(() => {
    if (!warehouseFilter) return movements;
    const target = warehouseFilter.trim().toLocaleLowerCase('vi');
    return movements.filter(row => row.ten_kho.trim().toLocaleLowerCase('vi') === target);
  }, [movements, warehouseFilter]);

  const unit = product.unit && product.unit !== '-' ? product.unit : 'kg';
  const mainUnit = conversion ? 'm' : '';
  const openingQtyDvc =
    conversion && openingQty
      ? convertProductQuantity(openingQty, unit, 'm', conversion)
      : null;

  const rows = useMemo(
    () =>
      buildProductDetailLedgerRows({
        movements: filteredMovements,
        monthStr,
        openingQty,
        openingQtyDvc,
        openingValue: null,
        unit,
        mainUnit,
        conversion
      }),
    [conversion, filteredMovements, mainUnit, monthStr, openingQty, openingQtyDvc, unit]
  );

  const monthLabel = (() => {
    const parsed = parseMonthStr(monthStr);
    return parsed ? `Tháng ${parsed.thang} năm ${parsed.nam}` : monthStr;
  })();

  const itemLabel =
    product.productionName ||
    product.name ||
    product.code ||
    '—';

  const khoLabel = warehouseFilter || (warehouseOptions.length === 1 ? warehouseOptions[0] : 'Tất cả kho');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-black uppercase tracking-wide text-zinc-950">
            Sổ chi tiết vật tư hàng hóa
          </h3>
          <p className="mt-1 text-xs font-semibold text-zinc-600">
            Kho: {khoLabel}, Mặt hàng: {itemLabel}, {monthLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {warehouseOptions.length > 0 ? (
            <label className="block">
              <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-zinc-500">Kho</span>
              <select
                value={warehouseFilter}
                onChange={event => setWarehouseFilter(event.target.value)}
                className="h-9 min-w-[180px] rounded-lg border border-zinc-300 bg-white px-3 text-sm font-bold text-zinc-800 outline-none focus:border-[#ef1b2d]"
              >
                <option value="">Tất cả kho</option>
                {warehouseOptions.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <MonthYearPicker value={monthStr} onChange={setMonthStr} />
        </div>
      </div>

      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}

      <div className="overflow-auto rounded-lg border border-zinc-300 bg-white shadow-sm">
        <table className="min-w-[1280px] w-full border-collapse text-[11px] leading-tight">
          <thead>
            <tr className="bg-zinc-100 text-center font-black uppercase tracking-wide text-zinc-700">
              <th rowSpan={2} className="border border-zinc-300 px-2 py-2">
                Ngày chứng từ
              </th>
              <th rowSpan={2} className="border border-zinc-300 px-2 py-2">
                Số chứng từ
              </th>
              <th rowSpan={2} className="border border-zinc-300 px-2 py-2">
                Diễn giải
              </th>
              <th rowSpan={2} className="border border-zinc-300 px-2 py-2">
                ĐVT
              </th>
              <th rowSpan={2} className="border border-zinc-300 px-2 py-2">
                ĐVT chính (ĐVC)
              </th>
              <th rowSpan={2} className="border border-zinc-300 px-2 py-2">
                Đơn giá
              </th>
              <th rowSpan={2} className="border border-zinc-300 px-2 py-2">
                Đơn giá theo ĐVC
              </th>
              <th colSpan={3} className="border border-zinc-300 px-2 py-2">
                Nhập
              </th>
              <th colSpan={3} className="border border-zinc-300 px-2 py-2">
                Xuất
              </th>
              <th colSpan={3} className="border border-zinc-300 px-2 py-2">
                Tồn
              </th>
            </tr>
            <tr className="bg-zinc-100 text-center font-bold text-zinc-600">
              {Array.from({ length: 3 }).map((_, group) => (
                <React.Fragment key={group}>
                  <th className="border border-zinc-300 px-1.5 py-1.5 font-semibold">Số lượng</th>
                  <th className="border border-zinc-300 px-1.5 py-1.5 font-semibold">Số lượng theo ĐVC</th>
                  <th className="border border-zinc-300 px-1.5 py-1.5 font-semibold">Giá trị</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={16} className="border border-zinc-300 px-4 py-10 text-center text-sm font-semibold text-zinc-500">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang tải sổ chi tiết…
                  </span>
                </td>
              </tr>
            ) : (
              rows.map(row => {
                const isSummary = row.kind === 'opening' || row.kind === 'total';
                return (
                  <tr
                    key={row.key}
                    className={isSummary ? 'bg-zinc-100 font-bold text-zinc-900' : 'bg-white text-zinc-800'}
                  >
                    <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 text-center">
                      {row.ngay}
                    </td>
                    <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 font-mono font-semibold">
                      {row.soChungTu}
                    </td>
                    <td className="border border-zinc-300 px-1.5 py-1 text-left">
                      {row.dienGiai}
                    </td>
                    <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 text-center">
                      {row.kind === 'movement' || row.kind === 'opening' || row.kind === 'total'
                        ? row.donVi
                        : ''}
                    </td>
                    <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 text-center">
                      {row.donViChinh}
                    </td>
                    <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 text-right font-mono tabular-nums">
                      {formatPriceCell(row.donGia)}
                    </td>
                    <td className="whitespace-nowrap border border-zinc-300 px-1.5 py-1 text-right font-mono tabular-nums">
                      {formatPriceCell(row.donGiaDvc)}
                    </td>
                    <QtyTriple qty={row.nhap} showZero={row.kind === 'total'} />
                    <QtyTriple qty={row.xuat} showZero={row.kind === 'total'} />
                    <QtyTriple qty={row.ton} showZero />
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
