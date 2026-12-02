import { useEffect, useMemo, useState } from 'react';
import { Upload } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';
import { FilterCombobox } from '../../components/shared/table';
import { MaterialsInventoryPanel } from '../kho-nvl';
import { getCatalogCache } from './catalogCache';
import { MienKhoHangPanel } from './MienKhoHangPanel';
import { ThanhPhamStockPanel } from './ThanhPhamStockPanel';
import { TpOpeningStockImportModal } from './TpOpeningStockImportModal';

/**
 * Tạm thời /kho-hang chỉ hiện 2 tab Miền Bắc (san_pham_mb) / Miền Nam (san_pham_mn).
 * Đặt `false` để trả lại màn chọn kho đầy đủ (không xóa kho/dữ liệu nào).
 */
export const KHO_HANG_TAM_THOI_CHI_HAI_MIEN = true;

export type InventoryCatalogKind = 'materials' | 'products';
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

export function normalizeWarehouseName(name: string) {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export function warehouseCatalogKind(name: string): InventoryCatalogKind {
  const normalized = normalizeWarehouseName(name);
  // Kho thành phẩm / cắt lẻ / tái chế / Đặc / Sóng / Rỗng đều chứa THÀNH PHẨM
  // (danh mục nhap_kho + phiếu san_pham), không phải kho vật tư — xem ThanhPhamStockPanel (strictKho=1).
  return normalized.includes('san pham') ||
    normalized.includes('thanh pham') ||
    normalized.includes('hang hoa') ||
    normalized.includes('cat le') ||
    normalized.includes('tai che') ||
    normalized === 'kho dac' ||
    normalized === 'kho song' ||
    normalized === 'kho nep' ||
    normalized === 'kho rong'
    ? 'products'
    : 'materials';
}

const NVL_CORE_WAREHOUSE_KEYS = ['kho nvl', 'kho nvl chinh', 'kho nvl phu', 'kho pc'] as const;

/** Kho NVL, Kho NVL Chính, Kho NVL Phụ, Kho PC — đúng bốn kho vật tư trên /kho-nvl và /kho-hang. */
export function isNvlCoreWarehouse(name: string) {
  return (NVL_CORE_WAREHOUSE_KEYS as readonly string[]).includes(normalizeWarehouseName(name));
}

/** Giữ tên trong Quản lý kho, thứ tự Kho NVL → Chính → Phụ → PC. */
export function pickNvlCoreWarehouses(names: string[]) {
  const byKey = new Map<string, string>();
  for (const name of names) {
    const key = normalizeWarehouseName(name);
    if ((NVL_CORE_WAREHOUSE_KEYS as readonly string[]).includes(key) && !byKey.has(key)) {
      byKey.set(key, name);
    }
  }
  return NVL_CORE_WAREHOUSE_KEYS.map(key => byKey.get(key)).filter((name): name is string => Boolean(name));
}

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

/**
 * Kho NVL là nhóm gồm Kho NVL / Kho NVL Chính / Kho NVL Phụ / Kho PC
 * (unique mã + tên + tên SX + kho nên mỗi dòng là một mã trong một kho).
 * Chọn đúng "Kho NVL" = toàn bộ bảng, liệt kê tách riêng từng kho.
 * Chọn kho NVL cụ thể khác (Chính/Phụ/PC) = chỉ kho đó.
 */

/**
 * Kho hàng: chọn kho rồi xem danh mục NVL/TP giống /kho-nvl và /san-pham
 * (danh sách + thêm/sửa/xóa). Danh sách liệt kê đầy đủ tất cả các kho.
 */
export function InventoryCatalogPanel({ onBack }: { onBack: () => void }) {
  const productsAccess = useTabAccess('products');
  if (KHO_HANG_TAM_THOI_CHI_HAI_MIEN) {
    // Chỉ đổi giao diện: kho/dữ liệu khác vẫn nguyên, màn đầy đủ nằm ở FullInventoryCatalogPanel.
    return productsAccess.canView ? <MienKhoHangPanel /> : null;
  }
  return <FullInventoryCatalogPanel onBack={onBack} />;
}

function FullInventoryCatalogPanel({ onBack }: { onBack: () => void }) {
  const materialsAccess = useTabAccess('materials');
  const productsAccess = useTabAccess('products');
  const [warehouses, setWarehouses] = useState<string[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const currentMonth = useMemo(() => {
    const now = new Date();
    return { thang: now.getMonth() + 1, nam: now.getFullYear() };
  }, []);

  useEffect(() => {
    const loadWarehouses = async () => {
      try {
        const names = await getCatalogCache('warehouses', async () => {
          const response = await fetch('/api/quan-ly-kho');
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || 'Không thể tải danh sách kho.');
          const records: Array<{ ten_kho?: string }> = Array.isArray(data?.records) ? data.records : [];
          return Array.from(new Set(records.map(record => String(record.ten_kho ?? '').trim()).filter(Boolean)));
        });
        setWarehouses(names);
      } catch {
        setWarehouses([]);
      }
    };
    void loadWarehouses();
  }, []);

  const accessibleWarehouses = useMemo(
    () =>
      warehouses.filter(name => {
        const kind = warehouseCatalogKind(name);
        if (kind === 'products') return productsAccess.canView;
        return materialsAccess.canView && isNvlCoreWarehouse(name);
      }),
    [materialsAccess.canView, productsAccess.canView, warehouses]
  );

  // Danh sách đầy đủ tất cả các kho (kể cả từng kho NVL trong nhóm).
  const warehousePickerOptions = useMemo(() => accessibleWarehouses, [accessibleWarehouses]);

  // Đúng "Kho NVL" = toàn bộ nhóm (liệt kê tách riêng từng kho).
  const isNvlGroupHead = normalizeWarehouseName(selectedWarehouse) === 'kho nvl';

  const kind = selectedWarehouse
    ? warehouseCatalogKind(selectedWarehouse)
    : materialsAccess.canView
      ? 'materials' as const
      : 'products' as const;

  useEffect(() => {
    if (!warehousePickerOptions.includes(selectedWarehouse)) {
      // Ưu tiên Kho NVL (đại diện nhóm, hiện toàn bộ bảng kho-nvl tách riêng từng kho).
      const defaultWarehouse =
        warehousePickerOptions.find(name => normalizeWarehouseName(name) === 'kho nvl') ??
        warehousePickerOptions[0] ??
        '';
      setSelectedWarehouse(defaultWarehouse);
    }
  }, [selectedWarehouse, warehousePickerOptions]);

  if (!materialsAccess.canView && !productsAccess.canView) return null;

  const warehousePicker = (
    <FilterCombobox
      label="Kho"
      options={warehousePickerOptions}
      value={selectedWarehouse}
      onChange={setSelectedWarehouse}
      formatOption={value => value}
      includeAll={false}
      searchPlaceholder="Tìm kho..."
    />
  );

  if (!selectedWarehouse) {
    return <div className="flex flex-wrap items-center gap-3">{warehousePicker}</div>;
  }

  if (kind === 'materials') {
    return (
      <MaterialsInventoryPanel
        onBack={onBack}
        warehouseFilter={isNvlGroupHead ? '' : selectedWarehouse}
        includeUnassigned={false}
        topControls={warehousePicker}
      />
    );
  }

  // Mọi kho thành phẩm / sản phẩm / hàng hóa / cắt lẻ / tái chế / Đặc / Sóng / Rỗng / Nẹp
  // → cùng một màn: chọn Từ ngày → Đến ngày + tìm kiếm, SP từ nhap_kho + tồn kỳ từ phiếu NX.
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        {warehousePicker}
        {(productsAccess.canCreate || productsAccess.canEdit) && (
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
        )}
      </div>
      {importMessage ? (
        <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          {importMessage} Bấm “Tải lại” trong bảng bên dưới để xem số mới.
        </div>
      ) : null}
      <ThanhPhamStockPanel warehouseName={selectedWarehouse} topControls={null} />
      <TpOpeningStockImportModal
        open={importOpen}
        warehouseOptions={warehousePickerOptions.filter(name => warehouseCatalogKind(name) === 'products')}
        defaultWarehouse={selectedWarehouse}
        defaultMonth={currentMonth}
        onClose={() => setImportOpen(false)}
        onImported={message => {
          setImportMessage(message);
          setImportOpen(false);
        }}
      />
    </>
  );
}
