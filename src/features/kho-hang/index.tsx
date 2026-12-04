import { useEffect, useMemo, useState } from 'react';
import { Upload } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';
import { MaterialsInventoryPanel } from '../kho-nvl';
import { getCatalogCache, invalidateCatalogCache } from './catalogCache';
import { MienKhoHangPanel } from './MienKhoHangPanel';
import { ThanhPhamStockPanel } from './ThanhPhamStockPanel';
import { TpOpeningStockImportModal } from './TpOpeningStockImportModal';
import {
  NVL_CORE_WAREHOUSE_KEYS,
  buildKhoHangTabGroups,
  isKhoHangViewValid,
  isNvlCoreWarehouse,
  isNvlWarehouseName,
  normalizeWarehouseName,
  pickNvlCoreWarehouses,
  sortKhoHangProductWarehouses,
  warehouseCatalogKind,
  type InventoryCatalogKind,
  type KhoHangView
} from './warehouseTabs';

/**
 * `/kho-hang` đã tích hợp đầy đủ:
 * - Theo miền: Miền Bắc (`san_pham_mb`) / Miền Nam (`san_pham_mn`)
 * - Kho NVL: Kho NVL / Kho NVL chính / Kho NVL phụ / Kho PC
 * - Kho thành phẩm & kho khác: Kho Đặc / Kho Rỗng / Kho Sóng / Kho Nẹp / ...
 */
export const KHO_HANG_TAM_THOI_CHI_HAI_MIEN = false;

export type { InventoryCatalogKind, KhoHangView };
export {
  NVL_CORE_WAREHOUSE_KEYS,
  normalizeWarehouseName,
  isNvlWarehouseName,
  warehouseCatalogKind,
  isNvlCoreWarehouse,
  pickNvlCoreWarehouses,
  sortKhoHangProductWarehouses,
  buildKhoHangTabGroups,
  isKhoHangViewValid
};
export {
  invalidateCatalogCache,
  peekCatalogCache,
  hasFreshCatalogCache,
  getCatalogCache
} from './catalogCache';
export type { CatalogCacheKey } from './catalogCache';

export type InventoryBalanceRow = {
  ma: string;
  ten: string;
  don_vi: string;
  ten_kho: string;
  ton_dau_ky: number;
  nhap_trong_ky: number;
  xuat_trong_ky: number;
  ton_cuoi_ky: number;
};

export function isDefaultWarehouse(name: string, kind: InventoryCatalogKind) {
  const normalized = normalizeWarehouseName(name);
  return kind === 'products'
    ? normalized === 'kho san pham' || normalized === 'kho thanh pham'
    : normalized === 'kho nvl' || normalized === 'kho nguyen vat lieu';
}

/** Khớp tên kho khi lọc danh mục: alias kho mặc định (SP↔thành phẩm, NVL↔nguyên vật liệu) + chưa gán kho. */
export function matchesWarehouseFilter(
  warehouse: string,
  warehouseFilter: string,
  options: { includeUnassigned?: boolean; skipFilter?: boolean } = {}
) {
  if (!warehouseFilter || options.skipFilter) return true;
  const value = String(warehouse ?? '').trim();
  const filter = String(warehouseFilter ?? '').trim();
  const isUnassigned = !value || value === '-';
  if (value === filter) return true;
  if (normalizeWarehouseName(value) === normalizeWarehouseName(filter)) return true;
  if (options.includeUnassigned && isUnassigned) return true;
  if (options.includeUnassigned) {
    const kind = warehouseCatalogKind(filter);
    if (isDefaultWarehouse(filter, kind) && isDefaultWarehouse(value, kind)) return true;
  }
  return false;
}

const pillClass = (active: boolean) =>
  `rounded-lg border px-3 py-1.5 text-xs font-black uppercase tracking-wide transition ${
    active
      ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white shadow-sm'
      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
  }`;

/**
 * Kho hàng: chuyển đổi nhanh giữa Miền Bắc / Miền Nam, Kho NVL (Kho NVL / Chính / Phụ / PC)
 * và các kho thành phẩm / kho khác (Kho Đặc, Kho Rỗng, Kho Sóng, Kho Nẹp, ...).
 */
export function InventoryCatalogPanel({ onBack }: { onBack: () => void }) {
  const materialsAccess = useTabAccess('materials');
  const productsAccess = useTabAccess('products');
  const [warehouses, setWarehouses] = useState<string[]>([]);
  const [warehousesLoading, setWarehousesLoading] = useState(true);
  const [warehousesError, setWarehousesError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [importMessage, setImportMessage] = useState('');

  const currentMonth = useMemo(() => {
    const now = new Date();
    return { thang: now.getMonth() + 1, nam: now.getFullYear() };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadWarehouses = async () => {
      setWarehousesLoading(true);
      setWarehousesError('');
      try {
        const names = await getCatalogCache(
          'warehouses',
          async () => {
            const response = await fetch('/api/quan-ly-kho');
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Không thể tải danh sách kho.');
            const records: Array<{ ten_kho?: string }> = Array.isArray(data?.records) ? data.records : [];
            return Array.from(new Set(records.map(record => String(record.ten_kho ?? '').trim()).filter(Boolean)));
          },
          { force: reloadTick > 0 }
        );
        if (!cancelled) setWarehouses(names);
      } catch (err) {
        if (!cancelled) {
          setWarehouses([]);
          setWarehousesError(err instanceof Error ? err.message : 'Không thể tải danh sách kho.');
        }
      } finally {
        if (!cancelled) setWarehousesLoading(false);
      }
    };
    void loadWarehouses();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const tabGroups = useMemo(
    () =>
      buildKhoHangTabGroups({
        warehouses,
        canViewProducts: productsAccess.canView,
        canViewMaterials: materialsAccess.canView
      }),
    [warehouses, productsAccess.canView, materialsAccess.canView]
  );

  const [activeView, setActiveView] = useState<KhoHangView | null>(() => tabGroups.defaultView);

  useEffect(() => {
    if (!isKhoHangViewValid(activeView, tabGroups)) {
      setActiveView(tabGroups.defaultView);
    }
  }, [activeView, tabGroups]);

  if (!materialsAccess.canView && !productsAccess.canView) return null;

  const selectView = (next: KhoHangView) => {
    setImportMessage('');
    setActiveView(next);
  };

  const retryLoadWarehouses = () => {
    invalidateCatalogCache('warehouses');
    setReloadTick(n => n + 1);
  };

  const importButton =
    productsAccess.canCreate || productsAccess.canEdit ? (
      <button
        type="button"
        onClick={() => {
          setImportMessage('');
          setImportOpen(true);
        }}
        className="flex h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
      >
        <Upload className="h-4 w-4" /> Import tồn đầu TP
      </button>
    ) : null;

  return (
    <div className="space-y-4">
      <div className="space-y-2.5 rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
        {tabGroups.mienTabs.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-[140px] text-[11px] font-black uppercase tracking-wider text-zinc-400">
              Theo miền
            </span>
            {tabGroups.mienTabs.map(tab => {
              const active = activeView?.kind === 'mien' && activeView.region === tab.region;
              return (
                <button
                  key={`mien:${tab.region}`}
                  type="button"
                  onClick={() => selectView({ kind: 'mien', region: tab.region })}
                  className={pillClass(active)}
                >
                  {tab.label}
                </button>
              );
            })}
            {warehousesLoading ? (
              <span className="ml-auto text-xs font-semibold text-zinc-400">Đang tải danh sách kho…</span>
            ) : null}
          </div>
        ) : warehousesLoading ? (
          <div className="text-xs font-semibold text-zinc-400">Đang tải danh sách kho…</div>
        ) : null}

        {tabGroups.nvlWarehouses.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2.5">
            <span className="min-w-[140px] text-[11px] font-black uppercase tracking-wider text-zinc-400">
              Kho NVL
            </span>
            {tabGroups.nvlWarehouses.map(name => {
              const active = activeView?.kind === 'materials' && activeView.warehouseName === name;
              return (
                <button
                  key={`nvl:${name}`}
                  type="button"
                  onClick={() => selectView({ kind: 'materials', warehouseName: name })}
                  className={pillClass(active)}
                >
                  {name}
                </button>
              );
            })}
          </div>
        ) : null}

        {tabGroups.productWarehouses.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2.5">
            <span className="min-w-[140px] text-[11px] font-black uppercase tracking-wider text-zinc-400">
              Kho TP &amp; kho khác
            </span>
            {tabGroups.productWarehouses.map(name => {
              const active = activeView?.kind === 'products' && activeView.warehouseName === name;
              return (
                <button
                  key={`prod:${name}`}
                  type="button"
                  onClick={() => selectView({ kind: 'products', warehouseName: name })}
                  className={pillClass(active)}
                >
                  {name}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {warehousesError ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          <span>{warehousesError}</span>
          <button
            type="button"
            onClick={retryLoadWarehouses}
            className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {activeView?.kind === 'mien' ? (
        <MienKhoHangPanel
          region={activeView.region}
          onRegionChange={region => selectView({ kind: 'mien', region })}
          hideRegionTabs
        />
      ) : activeView?.kind === 'materials' ? (
        <MaterialsInventoryPanel
          onBack={onBack}
          warehouseFilter={
            normalizeWarehouseName(activeView.warehouseName) === 'kho nvl' ? '' : activeView.warehouseName
          }
          includeUnassigned={false}
          topControls={null}
          hideToolButtons
        />
      ) : activeView?.kind === 'products' ? (
        <>
          {importMessage ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              {importMessage} Bấm “Tải lại” trong bảng bên dưới để xem số mới.
            </div>
          ) : null}
          <ThanhPhamStockPanel warehouseName={activeView.warehouseName} topControls={importButton} />
          <TpOpeningStockImportModal
            open={importOpen}
            warehouseOptions={tabGroups.productWarehouses}
            defaultWarehouse={activeView.warehouseName}
            defaultMonth={currentMonth}
            onClose={() => setImportOpen(false)}
            onImported={message => {
              setImportMessage(message);
              setImportOpen(false);
            }}
          />
        </>
      ) : null}
    </div>
  );
}
