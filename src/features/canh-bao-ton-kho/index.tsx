import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Eye, Loader2, Pencil, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { orderLockedMessage } from '../../utils/orderLenhLock';
import { generateNextOrderCode, getOrderProductLines, normalizeOrders, orderHasProductionOrder, type OrderRow } from '../don-hang';
import { normalizeProducts, type ProductRow } from '../san-pham';
import {
  calculateOrderConversion,
  conversionSupportsUnit,
  allowedOrderUnits,
  ORDER_STATUS_OPTIONS,
  type OrderProductConversion
} from '../_shared/orderHelpers';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import { formatNumber } from '../../utils';

const INVENTORY_ORDER_TYPE = 'Đơn tồn kho tối thiểu';
const fieldClass =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10';

type InventoryAlert = {
  id: number;
  san_pham_id: string;
  ma_amis: string;
  ten_sp: string;
  ten_san_xuat: string;
  don_vi?: string;
  ton_kho: number;
  ton_kho_toi_thieu: number;
  ton_kho_toi_da: number;
  thang: number;
  nam: number;
};

type ApiResponse = {
  items?: InventoryAlert[];
  total?: number;
  source?: string;
  thang: number;
  nam: number;
  error?: string;
};

type InventoryOrderProduct = {
  productId: string;
  productCode: string;
  productName: string;
  productionName: string;
  unit: string;
  quantity: string;
};

type InventoryOrderForm = {
  orderCode: string;
  createdAt: string;
  note: string;
  status: string;
  products: InventoryOrderProduct[];
};

function currentDateInput() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function emptyInventoryOrderProduct(): InventoryOrderProduct {
  return {
    productId: '',
    productCode: '',
    productName: '',
    productionName: '',
    unit: 'Tấm',
    quantity: ''
  };
}

function emptyInventoryOrderForm(): InventoryOrderForm {
  return {
    orderCode: '',
    createdAt: currentDateInput(),
    note: '',
    status: ORDER_STATUS_OPTIONS[0] || 'Chờ sx',
    products: [emptyInventoryOrderProduct()]
  };
}

function getOrderLinesForForm(order: OrderRow): InventoryOrderProduct[] {
  const products = order.products.length > 0
    ? order.products
    : [{
        productId: '',
        productCode: order.productCode,
        productName: order.productName,
        productionName: '',
        unit: order.unit,
        quantity: order.quantity
      }];

  return products.map(product => ({
    productId: product.productId || '',
    productCode: product.productCode || '',
    productName: product.productName || '',
    productionName: product.productionName || '',
    unit: product.unit || 'Tấm',
    quantity: product.quantity || ''
  }));
}

function resolveCatalogProduct(
  products: ProductRow[],
  product: { productId?: string; productCode?: string }
): ProductRow | undefined {
  const pid = (product.productId || '').trim();
  if (pid) {
    const byId = products.find(p => String(p.id).trim() === pid);
    if (byId) return byId;
  }
  const code = (product.productCode || '').trim().toLowerCase();
  if (code) {
    const byCode = products.find(p =>
      (p.amisCode && p.amisCode.trim().toLowerCase() === code) ||
      (p.code && p.code.trim().toLowerCase() === code) ||
      (p.newCode && p.newCode.trim().toLowerCase() === code)
    );
    if (byCode) return byCode;
  }
  return undefined;
}

function resolveInventoryUnit(product: ProductRow | undefined, unit: string) {
  const allowedUnits = allowedOrderUnits(product);
  return allowedUnits.includes(unit) ? unit : allowedUnits[0] || unit || product?.unit || 'Tấm';
}

function calculateAlertNeedQuantity(alert: InventoryAlert): string {
  const minStock = Number(alert.ton_kho_toi_thieu ?? 0);
  const currentStock = Number(alert.ton_kho ?? 0);
  const diff = minStock - currentStock;
  if (!Number.isFinite(diff) || diff <= 0) return '';
  const rounded = Math.round(diff * 10_000) / 10_000;
  return String(rounded);
}

function buildAlertProductLines(
  alerts: InventoryAlert[],
  products: ProductRow[]
): InventoryOrderProduct[] {
  if (!alerts || alerts.length === 0) {
    return [emptyInventoryOrderProduct()];
  }

  const seenKeys = new Set<string>();
  const alertProducts: InventoryOrderProduct[] = [];

  for (const alert of alerts) {
    const alertPid = String(alert.san_pham_id || '').trim();
    if (!alertPid || seenKeys.has(alertPid)) continue;
    seenKeys.add(alertPid);

    const catalogProduct = products.find(p => String(p.id).trim() === alertPid);
    const allowedUnits = allowedOrderUnits(catalogProduct);
    const unit = alert.don_vi || allowedUnits[0] || catalogProduct?.unit || 'Tấm';
    const quantity = calculateAlertNeedQuantity(alert);

    alertProducts.push({
      productId: alertPid,
      productCode: alert.ma_amis || catalogProduct?.amisCode || '',
      productName: alert.ten_sp || catalogProduct?.name || '',
      productionName: alert.ten_san_xuat || catalogProduct?.productionName || alert.ten_sp || '',
      unit,
      quantity
    });
  }

  return alertProducts.length > 0 ? alertProducts : [emptyInventoryOrderProduct()];
}

function getOrderProductConversion(
  product: InventoryOrderProduct,
  products: ProductRow[],
  conversions: OrderProductConversion[]
): {
  conversion: OrderProductConversion | null;
  effectiveUnit: string;
  calculated: Array<[string, number, string]>;
  kg: number | null;
  m2: number | null;
  mdai: number | null;
} {
  const catalogProduct = resolveCatalogProduct(products, product);
  const allowedUnits = allowedOrderUnits(catalogProduct);
  const currentUnit = (product.unit || '').trim();
  const effectiveUnit = catalogProduct
    ? (allowedUnits.includes(currentUnit) ? currentUnit : allowedUnits[0] || currentUnit || 'Tấm')
    : currentUnit || 'Tấm';

  const catId = catalogProduct?.id ? String(catalogProduct.id).trim() : '';
  const prodId = product.productId ? String(product.productId).trim() : '';
  const amisCode = (catalogProduct?.amisCode || product.productCode || '').trim().toLowerCase();
  const spCode = (catalogProduct?.code || '').trim().toLowerCase();

  const productConversionOptions = conversions.filter(item => {
    const itemPid = String(item.sanPhamId || '').trim();
    const itemAmis = (item.maAmis || '').trim().toLowerCase();
    const itemSp = (item.maSp || '').trim().toLowerCase();

    if (catId && itemPid === catId) return true;
    if (prodId && itemPid === prodId) return true;
    if (amisCode && itemAmis === amisCode) return true;
    if (spCode && (itemSp === spCode || itemAmis === spCode)) return true;
    if (amisCode && (itemSp === amisCode || itemAmis === amisCode)) return true;
    return false;
  });

  const matchedConversion = productConversionOptions.find(item => conversionSupportsUnit(item, effectiveUnit))
    || productConversionOptions[0]
    || null;

  const calculated = matchedConversion
    ? calculateOrderConversion(
        String(product.quantity ?? ''),
        effectiveUnit,
        matchedConversion,
        catalogProduct?.group || ''
      )
    : [];

  const kg = calculated.find(([, , u]) => u === 'kg')?.[1] ?? null;
  const m2 = calculated.find(([, , u]) => u === 'm2')?.[1] ?? null;
  const mdai = calculated.find(([, , u]) => u === 'm dài')?.[1] ?? null;

  return {
    conversion: matchedConversion,
    effectiveUnit,
    calculated,
    kg,
    m2,
    mdai
  };
}

export function InventoryAlertPanel({ onBack }: { onBack: () => void }) {
  const [alerts, setAlerts] = useState<InventoryAlert[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [productConversions, setProductConversions] = useState<OrderProductConversion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [message, setMessage] = useState('');
  const [searchText, setSearchText] = useState('');
  const [thang, setThang] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'alerts' | 'orders'>('alerts');
  const [form, setForm] = useState<InventoryOrderForm>(emptyInventoryOrderForm());
  const [viewingAlert, setViewingAlert] = useState<InventoryAlert | null>(null);
  const [viewingOrder, setViewingOrder] = useState<OrderRow | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [alertsRes, ordersRes, productsRes] = await Promise.all([
        fetch('/api/canh-bao-ton-kho'),
        fetch('/api/don-hang'),
        fetch('/api/san-pham?format=table'),
      ]);
      const conversionsRes = await fetch('/api/bang-quy-doi-san-pham?page=1&pageSize=1000');
      const alertsData: ApiResponse = await alertsRes.json();
      const ordersData = await ordersRes.json().catch(() => ({}));
      const productsData = await productsRes.json().catch(() => ({}));
      const conversionsData = await conversionsRes.json().catch(() => ({}));
      if (!alertsRes.ok) throw new Error(alertsData.error || 'Không thể tải dữ liệu cảnh báo tồn kho.');
      const conversions = Array.isArray(conversionsData.items) ? (conversionsData.items as OrderProductConversion[]) : [];
      const conversionTotal = Number(conversionsData.total) || conversions.length;
      for (let page = 2; conversions.length < conversionTotal; page += 1) {
        const res = await fetch(`/api/bang-quy-doi-san-pham?page=${page}&pageSize=1000`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) break;
        conversions.push(...(Array.isArray(data.items) ? (data.items as OrderProductConversion[]) : []));
      }
      setAlerts(alertsData.items || []);
      setThang(alertsData.thang);
      setOrders(ordersRes.ok ? normalizeOrders(ordersData) : []);
      setProducts(productsRes.ok ? normalizeProducts(productsData) : []);
      setProductConversions(conversions);
    } catch (e: any) {
      setError(e.message || 'Không thể tải dữ liệu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const normalizedSearch = searchText.trim().toLocaleLowerCase('vi');
  const minimumStockOrders = useMemo(
    () => orders.filter(order => order.orderType === INVENTORY_ORDER_TYPE),
    [orders]
  );
  const filteredAlerts = useMemo(
    () => alerts.filter(alert =>
      !normalizedSearch ||
      `${alert.ma_amis} ${alert.ten_sp} ${alert.ten_san_xuat}`.toLocaleLowerCase('vi').includes(normalizedSearch)
    ),
    [alerts, normalizedSearch]
  );
  const filteredOrders = useMemo(
    () => minimumStockOrders.filter(order =>
      !normalizedSearch ||
      `${order.orderCode} ${order.note} ${order.productName} ${getOrderProductLines(order).map(product => product.productionName).join(' ')}`
        .toLocaleLowerCase('vi')
        .includes(normalizedSearch)
    ),
    [minimumStockOrders, normalizedSearch]
  );
  const productOptions: ProductRow[] = useMemo(() => {
    const seen = new Set<string>();
    const options: ProductRow[] = [];

    for (const alert of alerts) {
      const pid = String(alert.san_pham_id || '').trim();
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);

      const catalogProduct = products.find(p => String(p.id).trim() === pid);

      options.push({
        id: pid,
        code: catalogProduct?.code || alert.ma_amis || '',
        newCode: catalogProduct?.newCode || alert.ma_amis || '',
        amisCode: alert.ma_amis || catalogProduct?.amisCode || '',
        name: alert.ten_sp || catalogProduct?.name || '',
        productionName: alert.ten_san_xuat || catalogProduct?.productionName || alert.ten_sp || '',
        nature: catalogProduct?.nature || 'Chưa phân loại',
        group: catalogProduct?.group || 'Chưa nhóm',
        unit: catalogProduct?.unit || 'Tấm',
        warehouse: catalogProduct?.warehouse || '',
        totalWeight: catalogProduct?.totalWeight || '',
        wastePercent: catalogProduct?.wastePercent || '',
        rollWidth: catalogProduct?.rollWidth || '',
        rollLength: catalogProduct?.rollLength || '',
        coreWeight: catalogProduct?.coreWeight || '',
        bagWeight: catalogProduct?.bagWeight || '',
        plasticWeight: catalogProduct?.plasticWeight || '',
        openingStock: catalogProduct?.openingStock || '-',
        inbound: catalogProduct?.inbound || '',
        outbound: catalogProduct?.outbound || '',
        stock: String(alert.ton_kho ?? catalogProduct?.stock ?? 0),
        minStock: String(alert.ton_kho_toi_thieu ?? catalogProduct?.minStock ?? 0),
        origin: catalogProduct?.origin || '-',
        description: catalogProduct?.description || '',
        nplItems: catalogProduct?.nplItems || []
      });
    }

    return options;
  }, [alerts, products]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...emptyInventoryOrderForm(),
      orderCode: generateNextOrderCode(orders.map(order => order.orderCode)),
      products: buildAlertProductLines(alerts, products)
    });
    setError('');
    setModalError('');
    setMessage('');
    setIsModalOpen(true);
  };

  const openEdit = (order: OrderRow) => {
    setEditingId(order.id);
    setForm({
      orderCode: order.orderCode === '-' ? '' : order.orderCode,
      createdAt: order.createdAt ? order.createdAt.slice(0, 10) : currentDateInput(),
      note: order.note === '-' ? '' : order.note,
      status: order.status === '-' ? 'Chờ sx' : order.status,
      products: getOrderLinesForForm(order)
    });
    setError('');
    setModalError('');
    setMessage('');
    setIsModalOpen(true);
  };

  const updateProduct = (index: number, patch: Partial<InventoryOrderProduct>) => {
    setForm(prev => ({
      ...prev,
      products: prev.products.map((product, productIndex) =>
        productIndex === index ? { ...product, ...patch } : product
      )
    }));
  };

  const selectProduct = (index: number, productId: string) => {
    const product = productOptions.find(item => item.id === productId)
      || products.find(item => item.id === productId);
    const allowedUnits = allowedOrderUnits(product);
    const alert = alerts.find(a => String(a.san_pham_id || '').trim() === String(productId).trim());
    const defaultQty = alert ? calculateAlertNeedQuantity(alert) : '';
    const currentQty = form.products[index]?.quantity;
    updateProduct(index, {
      productId,
      productCode: product?.amisCode || '',
      productName: product?.name || '',
      productionName: product?.productionName || '',
      unit: allowedUnits[0] || product?.unit || 'Tấm',
      ...(!currentQty && defaultQty ? { quantity: defaultQty } : {})
    });
  };

  const save = async () => {
    const validProducts = form.products.filter(product => product.productId && product.productCode);
    if (!form.orderCode.trim()) return setModalError('Vui lòng nhập mã đơn hàng.');
    if (!form.createdAt.trim()) return setModalError('Vui lòng chọn ngày tạo.');
    if (validProducts.length === 0) return setModalError('Vui lòng chọn ít nhất một sản phẩm.');
    if (validProducts.some(product => !Number.isFinite(Number(product.quantity)) || Number(product.quantity) <= 0)) {
      return setModalError('Số lượng mỗi sản phẩm phải lớn hơn 0.');
    }

    setSaving(true);
    setError('');
    setModalError('');
    try {
      const payload = {
        orderCode: form.orderCode.trim(),
        orderType: INVENTORY_ORDER_TYPE,
        note: form.note.trim(),
        status: form.status,
        createdAt: form.createdAt,
        products: validProducts.map(product => {
          const conversionInfo = getOrderProductConversion(product, products, productConversions);
          return {
            san_pham_id: product.productId,
            ma_sp: product.productCode,
            ten_sp: product.productName,
            ten_san_xuat: product.productionName,
            don_vi: conversionInfo.effectiveUnit,
            so_luong: Number(product.quantity),
            ket_qua_quy_doi: conversionInfo.calculated.map(([, value, unit]) => ({
              don_vi: unit,
              gia_tri: Math.round(value * 1_000_000) / 1_000_000
            }))
          };
        })
      };
      const response = await fetch(
        editingId ? `/api/don-hang/${editingId}` : '/api/don-hang',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Không thể lưu đơn tồn kho tối thiểu.');
      setIsModalOpen(false);
      setMessage(editingId ? 'Đã cập nhật đơn tồn kho tối thiểu.' : 'Đã thêm đơn tồn kho tối thiểu.');
      await load();
    } catch (e: any) {
      setModalError(e.message || 'Không thể lưu đơn tồn kho tối thiểu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-none space-y-4 [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <button type="button" onClick={onBack} className="mb-1 text-xs font-bold text-slate-500 hover:text-slate-900">← Quay lại</button>
            <h1 className="text-lg font-black text-zinc-900 sm:text-xl">Cảnh báo tồn kho tháng {thang}</h1>
          </div>
          {activeTab === 'orders' && <button type="button" onClick={openCreate} className="flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-extrabold text-white">
            <Plus className="h-4 w-4" /> Thêm đơn tồn kho tối thiểu
          </button>}
        </div>
      </section>

      {!isModalOpen && (error || message) && <div className={`rounded-lg px-4 py-3 text-xs font-bold ${error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{error || message}</div>}

      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-card">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="Tìm mã AMIS, tên sản xuất, mã đơn hàng..." className="h-10 min-w-0 flex-1 bg-transparent text-sm font-semibold text-slate-800 outline-none" />
        {searchText && <button type="button" onClick={() => setSearchText('')} className="text-xs font-bold text-slate-500">Xóa</button>}
      </div>

      <div className="grid gap-2 border-b border-slate-200 bg-white p-3 shadow-card sm:grid-cols-2">
        {[
          {
            value: 'alerts' as const,
            label: `Cảnh báo tồn kho tháng ${thang}`,
            description: 'Danh sách sản phẩm đang sắp hết tồn kho'
          },
          {
            value: 'orders' as const,
            label: 'Danh sách đơn tồn kho tối thiểu',
            description: 'Theo dõi và chỉnh sửa các đơn đã tạo'
          }
        ].map(tab => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setActiveTab(tab.value)}
            aria-pressed={activeTab === tab.value}
            className={`rounded-xl border-2 px-3 py-2.5 text-left transition ${
              activeTab === tab.value
                ? 'border-[#ef1b2d] bg-red-50'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <span className="block text-sm font-black text-slate-900">{tab.label}</span>
            <span className="mt-0.5 block text-[11px] font-semibold text-slate-500">{tab.description}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <section className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-8 shadow-card"><Loader2 className="h-5 w-5 animate-spin text-zinc-600" /></section>
      ) : (
        activeTab === 'alerts' ? (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="border-b border-slate-200 px-4 py-3 text-sm font-black text-slate-800">Sản phẩm sắp hết tồn kho</div>
            {filteredAlerts.length === 0 ? <div className="p-8 text-center"><AlertTriangle className="mx-auto h-12 w-12 text-amber-500" /><p className="mt-3 text-sm font-semibold text-zinc-600">Không có sản phẩm nào phù hợp.</p></div> : (
              <div className="overflow-auto"><table className="w-full min-w-[760px] border-collapse text-sm">
                <thead className="bg-slate-50 text-left text-xs font-black uppercase text-slate-600">
                  <tr>
                    <th className="border-b px-4 py-3">Mã AMIS</th>
                    <th className="border-b px-4 py-3">Tên sản phẩm</th>
                    <th className="border-b px-4 py-3">Tên sản xuất</th>
                    <th className="border-b px-4 py-3 text-center">ĐVT</th>
                    <th className="border-b px-4 py-3 text-right">Tồn kho</th>
                    <th className="border-b px-4 py-3 text-right">Tồn kho tối thiểu</th>
                    <th className="border-b px-4 py-3 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAlerts.map(alert => {
                    const catalogProduct = products.find(p => String(p.id).trim() === String(alert.san_pham_id).trim());
                    const unit = alert.don_vi || catalogProduct?.unit || '-';
                    return (
                      <tr key={alert.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="px-4 py-3 font-black text-rose-600">{alert.ma_amis || '-'}</td>
                        <td className="px-4 py-3">{alert.ten_sp || '-'}</td>
                        <td className="px-4 py-3">{alert.ten_san_xuat || '-'}</td>
                        <td className="px-4 py-3 text-center font-semibold text-slate-700">{unit}</td>
                        <td className="px-4 py-3 text-right font-semibold text-rose-600">{formatNumber(alert.ton_kho)}</td>
                        <td className="px-4 py-3 text-right text-slate-600">{formatNumber(alert.ton_kho_toi_thieu)}</td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => setViewingAlert(alert)}
                            className="rounded-md border border-slate-200 p-2 text-zinc-600 hover:bg-zinc-50"
                            title="Xem thông tin quy đổi"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table></div>
            )}
          </section>
        ) : (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="border-b border-slate-200 px-4 py-3 text-sm font-black text-slate-800">Đơn tồn kho tối thiểu</div>
            <div className="overflow-auto"><table className="w-full min-w-[760px] border-collapse text-sm">
              <thead className="bg-slate-50 text-left text-xs font-black uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Mã đơn</th>
                  <th className="border-b px-4 py-3">Ngày tạo</th>
                  <th className="border-b px-4 py-3">Tên sản xuất</th>
                  <th className="border-b px-4 py-3 text-center">ĐVT</th>
                  <th className="border-b px-4 py-3 text-right">Số lượng</th>
                  <th className="border-b px-4 py-3">Trạng thái</th>
                  <th className="border-b px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map(order => {
                  const lines = getOrderProductLines(order);
                  return (
                    <tr key={order.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-4 py-3 font-black text-blue-700">{order.orderCode}</td>
                      <td className="px-4 py-3">{order.createdAt?.slice(0, 10) || '-'}</td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {lines.map((product, index) => (
                            <div key={`${product.productCode}-${index}`}>{product.productionName || product.productName || '-'}</div>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="space-y-1">
                          {lines.map((product, index) => (
                            <div key={`${product.productCode}-unit-${index}`}>{product.unit || '-'}</div>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        <div className="space-y-1">
                          {lines.map((product, index) => (
                            <div key={`${product.productCode}-qty-${index}`}>
                              {product.quantity && product.quantity !== '-' ? formatNumber(Number(product.quantity)) : '-'}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">{order.status || '-'}</td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingOrder(order)}
                            className="rounded-md border border-slate-200 p-2 text-zinc-600 hover:bg-zinc-50"
                            title="Xem thông tin quy đổi"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(order)}
                            disabled={orderHasProductionOrder(order)}
                            className="rounded-md border border-slate-200 p-2 text-blue-700 hover:bg-blue-50 disabled:opacity-40"
                            title={orderHasProductionOrder(order) ? orderLockedMessage(order.lenhCodes) : 'Sửa'}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            {filteredOrders.length === 0 && <div className="p-8 text-center text-sm font-semibold text-slate-500">Chưa có đơn tồn kho tối thiểu.</div>}
          </section>
        )
      )}

      {isModalOpen && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/50 p-3 backdrop-blur-sm">
        <div className="flex h-[90dvh] max-h-[90dvh] w-[90vw] max-w-[90vw] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3"><h2 className="text-base font-black text-slate-900">{editingId ? 'Sửa đơn tồn kho tối thiểu' : 'Thêm đơn tồn kho tối thiểu'}</h2><button type="button" onClick={() => setIsModalOpen(false)} disabled={saving}><X className="h-5 w-5" /></button></div>
          {modalError && <div className="mx-4 mt-3 rounded-lg bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">{modalError}</div>}
          <div className="min-h-0 overflow-auto p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Mã đơn *</span><input value={form.orderCode} onChange={event => setForm(prev => ({ ...prev, orderCode: event.target.value }))} className={fieldClass} /></label>
              <label className="space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Ngày tạo *</span><input type="date" value={form.createdAt} onChange={event => setForm(prev => ({ ...prev, createdAt: event.target.value }))} className={fieldClass} /></label>
              <label className="space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Loại đơn</span><input value={INVENTORY_ORDER_TYPE} readOnly className={`${fieldClass} bg-slate-100`} /></label>
              <label className="space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Trạng thái</span><select value={form.status} onChange={event => setForm(prev => ({ ...prev, status: event.target.value }))} className={fieldClass}>{ORDER_STATUS_OPTIONS.map(status => <option key={status}>{status}</option>)}</select></label>
              <label className="space-y-1.5 sm:col-span-2"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Ghi chú đơn hàng</span><textarea value={form.note} onChange={event => setForm(prev => ({ ...prev, note: event.target.value }))} rows={2} className={fieldClass} /></label>
            </div>

            <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
                <span className="text-xs font-black uppercase tracking-wider text-slate-600">Danh sách sản phẩm</span>
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, products: [...prev.products, emptyInventoryOrderProduct()] }))}
                  className="flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm dòng
                </button>
              </div>
              <div className="min-w-[1200px]">
                <div className="grid grid-cols-[2rem_1.1fr_1.1fr_1.3fr_5rem_6rem_5rem_5rem_5rem_2.5rem] gap-2 border-b border-slate-100 px-3 py-2 text-[10px] font-black uppercase text-slate-500"><span>#</span><span>Mã sản phẩm</span><span>Tên sản phẩm</span><span>Tên sản xuất</span><span>ĐVT</span><span>Số lượng</span><span>KG</span><span>M2</span><span>M dài</span><span /></div>
                {form.products.map((product, index) => {
                  const catalogProduct = resolveCatalogProduct(products, product);
                  const allowedUnits = allowedOrderUnits(catalogProduct);
                  const conversionInfo = getOrderProductConversion(product, products, productConversions);

                  return (
                    <div key={`${index}-${product.productId}`} className="grid grid-cols-[2rem_1.1fr_1.1fr_1.3fr_5rem_6rem_5rem_5rem_5rem_2.5rem] items-center gap-2 border-b border-slate-100 px-3 py-2 last:border-b-0">
                      <span className="text-center text-xs font-bold text-slate-500">{index + 1}</span>
                      <SearchableSelect
                        value={product.productId}
                        onChange={productId => selectProduct(index, productId)}
                        options={productOptions}
                        resolveSelectedItem={(_opts, val) =>
                          productOptions.find(item => item.id === val) || products.find(item => item.id === val) || null
                        }
                        placeholder="Tìm mã AMIS, tên sản phẩm..."
                        getValue={item => (item as ProductRow).id}
                        getLabel={item => (item as ProductRow).amisCode}
                        getOptionLabel={item => {
                          const selected = item as ProductRow;
                          return `${selected.amisCode} - ${selected.productionName || selected.name}`;
                        }}
                        getSearchText={item => {
                          const selected = item as ProductRow;
                          return `${selected.amisCode} ${selected.name} ${selected.productionName}`;
                        }}
                        displaySelectedAsValue={false}
                        inputClassName={fieldClass}
                        maxResults={400}
                      />
                      <input value={product.productName} readOnly className={`${fieldClass} bg-slate-100`} />
                      <input value={product.productionName} readOnly className={`${fieldClass} bg-slate-100`} />
                      {allowedUnits.length > 0 ? (
                        <select
                          value={conversionInfo.effectiveUnit}
                          onChange={event => updateProduct(index, { unit: event.target.value })}
                          className={fieldClass}
                        >
                          {allowedUnits.map(unit => <option key={unit} value={unit}>{unit}</option>)}
                        </select>
                      ) : (
                        <input
                          value={product.unit}
                          onChange={event => updateProduct(index, { unit: event.target.value })}
                          className={fieldClass}
                        />
                      )}
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Nhập SL"
                        value={product.quantity}
                        onChange={event => updateProduct(index, { quantity: event.target.value })}
                        className={fieldClass}
                      />
                      <input
                        value={conversionInfo.kg !== null ? formatNumber(conversionInfo.kg, 3) : ''}
                        readOnly
                        className={`${fieldClass} bg-slate-100 text-right font-medium text-slate-700`}
                        placeholder="-"
                      />
                      <input
                        value={conversionInfo.m2 !== null ? formatNumber(conversionInfo.m2, 3) : ''}
                        readOnly
                        className={`${fieldClass} bg-slate-100 text-right font-medium text-slate-700`}
                        placeholder="-"
                      />
                      <input
                        value={conversionInfo.mdai !== null ? formatNumber(conversionInfo.mdai, 3) : ''}
                        readOnly
                        className={`${fieldClass} bg-slate-100 text-right font-medium text-slate-700`}
                        placeholder="-"
                      />
                      <button
                        type="button"
                        onClick={() => setForm(prev => ({
                          ...prev,
                          products: prev.products.length > 1
                            ? prev.products.filter((_, productIndex) => productIndex !== index)
                            : [emptyInventoryOrderProduct()]
                        }))}
                        className="rounded-md border p-2 text-rose-700"
                        title="Xóa dòng"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3"><button type="button" onClick={() => setIsModalOpen(false)} disabled={saving} className="rounded-lg border px-4 py-2 text-xs font-bold">Hủy</button><button type="button" onClick={() => void save()} disabled={saving} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Lưu</button></div>
        </div>
      </div>}

      {viewingAlert && (() => {
        const catalogProduct = products.find(p => String(p.id).trim() === String(viewingAlert.san_pham_id).trim());
        const unit = viewingAlert.don_vi || catalogProduct?.unit || 'Tấm';
        const conversionInfo = getOrderProductConversion(
          {
            productId: viewingAlert.san_pham_id,
            productCode: viewingAlert.ma_amis,
            productName: viewingAlert.ten_sp,
            productionName: viewingAlert.ten_san_xuat,
            unit,
            quantity: String(viewingAlert.ton_kho)
          },
          products,
          productConversions
        );
        const conv = conversionInfo.conversion;

        return (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/50 p-3 backdrop-blur-sm">
            <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Thông tin quy đổi sản phẩm</h3>
                  <p className="mt-0.5 text-xs font-semibold text-zinc-500">{viewingAlert.ma_amis} · {viewingAlert.ten_san_xuat || viewingAlert.ten_sp}</p>
                </div>
                <button type="button" onClick={() => setViewingAlert(null)} className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="min-h-0 overflow-y-auto p-5 space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Mã AMIS</p>
                    <p className="mt-1 font-bold text-rose-600">{viewingAlert.ma_amis || '-'}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Đơn vị tính</p>
                    <p className="mt-1 font-bold text-zinc-900">{unit}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Tồn kho hiện tại</p>
                    <p className="mt-1 font-bold text-rose-600">{formatNumber(viewingAlert.ton_kho)} {unit}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5 col-span-2 sm:col-span-3">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Tên sản xuất</p>
                    <p className="mt-1 font-bold text-zinc-900">{viewingAlert.ten_san_xuat || '-'}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5 col-span-2 sm:col-span-3">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Tên sản phẩm</p>
                    <p className="mt-1 font-bold text-zinc-900">{viewingAlert.ten_sp || '-'}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Tồn kho tối thiểu</p>
                    <p className="mt-1 font-bold text-slate-700">{formatNumber(viewingAlert.ton_kho_toi_thieu)} {unit}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Tồn kho tối đa</p>
                    <p className="mt-1 font-bold text-slate-700">{formatNumber(viewingAlert.ton_kho_toi_da)} {unit}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Thời gian</p>
                    <p className="mt-1 font-bold text-slate-700">Tháng {viewingAlert.thang}/{viewingAlert.nam}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-emerald-800">
                    Quy đổi tồn kho hiện tại ({formatNumber(viewingAlert.ton_kho)} {unit})
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-lg border border-emerald-200 bg-white p-2.5 shadow-sm">
                      <p className="text-[10px] font-black uppercase text-emerald-600">Trọng lượng</p>
                      <p className="mt-1 text-base font-black text-emerald-900">
                        {conversionInfo.kg !== null ? formatNumber(conversionInfo.kg, 3) : '-'}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-400">kg</p>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-white p-2.5 shadow-sm">
                      <p className="text-[10px] font-black uppercase text-emerald-600">Diện tích</p>
                      <p className="mt-1 text-base font-black text-emerald-900">
                        {conversionInfo.m2 !== null ? formatNumber(conversionInfo.m2, 3) : '-'}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-400">m²</p>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-white p-2.5 shadow-sm">
                      <p className="text-[10px] font-black uppercase text-emerald-600">Chiều dài</p>
                      <p className="mt-1 text-base font-black text-emerald-900">
                        {conversionInfo.mdai !== null ? formatNumber(conversionInfo.mdai, 3) : '-'}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-400">m dài</p>
                    </div>
                  </div>
                </div>

                {conv ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                    <p className="text-xs font-black uppercase tracking-wider text-slate-700">Thông số cấu hình quy đổi của sản phẩm</p>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      {conv.trongLuongKgTam ? <div className="rounded-lg bg-white p-2 border border-slate-200"><span className="text-slate-500 block text-[10px]">Trọng lượng / Tấm:</span><span className="font-bold text-slate-800">{formatNumber(conv.trongLuongKgTam, 3)} kg</span></div> : null}
                      {conv.trongLuongKgCuon ? <div className="rounded-lg bg-white p-2 border border-slate-200"><span className="text-slate-500 block text-[10px]">Trọng lượng / Cuộn:</span><span className="font-bold text-slate-800">{formatNumber(conv.trongLuongKgCuon, 3)} kg</span></div> : null}
                      {conv.trongLuongKgM2 ? <div className="rounded-lg bg-white p-2 border border-slate-200"><span className="text-slate-500 block text-[10px]">Trọng lượng / M²:</span><span className="font-bold text-slate-800">{formatNumber(conv.trongLuongKgM2, 3)} kg</span></div> : null}
                      {conv.trongLuongKgMDai ? <div className="rounded-lg bg-white p-2 border border-slate-200"><span className="text-slate-500 block text-[10px]">Trọng lượng / M dài:</span><span className="font-bold text-slate-800">{formatNumber(conv.trongLuongKgMDai, 3)} kg</span></div> : null}
                      {conv.dienTichM2Tam ? <div className="rounded-lg bg-white p-2 border border-slate-200"><span className="text-slate-500 block text-[10px]">Diện tích / Tấm:</span><span className="font-bold text-slate-800">{formatNumber(conv.dienTichM2Tam, 3)} m²</span></div> : null}
                      {conv.dienTichM2Cuon ? <div className="rounded-lg bg-white p-2 border border-slate-200"><span className="text-slate-500 block text-[10px]">Diện tích / Cuộn:</span><span className="font-bold text-slate-800">{formatNumber(conv.dienTichM2Cuon, 3)} m²</span></div> : null}
                      {conv.chieuDaiMCuon ? <div className="rounded-lg bg-white p-2 border border-slate-200"><span className="text-slate-500 block text-[10px]">Chiều dài / Cuộn:</span><span className="font-bold text-slate-800">{formatNumber(conv.chieuDaiMCuon, 3)} m</span></div> : null}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 font-medium">
                    Sản phẩm này chưa được cấu hình bảng quy đổi sản phẩm.
                  </div>
                )}
              </div>

              <div className="flex justify-end border-t border-slate-200 px-5 py-3">
                <button
                  type="button"
                  onClick={() => setViewingAlert(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {viewingOrder && (() => {
        const lines = getOrderProductLines(viewingOrder);
        const linesWithConversion = lines.map(line => {
          const conversionInfo = getOrderProductConversion(
            {
              productId: line.productId || '',
              productCode: line.productCode || '',
              productName: line.productName || '',
              productionName: line.productionName || '',
              unit: line.unit || '',
              quantity: line.quantity || ''
            },
            products,
            productConversions
          );
          const kgFromResults = line.conversionResults?.find(r => r.unit === 'kg')?.value;
          const m2FromResults = line.conversionResults?.find(r => r.unit === 'm2')?.value;
          const mdaiFromResults = line.conversionResults?.find(r => r.unit === 'm dài')?.value;

          return {
            line,
            conversionInfo,
            kg: kgFromResults ?? conversionInfo.kg,
            m2: m2FromResults ?? conversionInfo.m2,
            mdai: mdaiFromResults ?? conversionInfo.mdai
          };
        });

        const totalQty = linesWithConversion.reduce((sum, item) => sum + (Number(item.line.quantity) || 0), 0);
        const totalKg = linesWithConversion.reduce((sum, item) => sum + (item.kg || 0), 0);
        const totalM2 = linesWithConversion.reduce((sum, item) => sum + (item.m2 || 0), 0);
        const totalMdai = linesWithConversion.reduce((sum, item) => sum + (item.mdai || 0), 0);

        return (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/50 p-3 backdrop-blur-sm">
            <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết đơn hàng & Thông tin quy đổi</h3>
                  <p className="mt-0.5 text-xs font-semibold text-blue-700">{viewingOrder.orderCode}</p>
                </div>
                <button type="button" onClick={() => setViewingOrder(null)} className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="min-h-0 overflow-y-auto p-5 space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Mã đơn</p>
                    <p className="mt-1 font-bold text-blue-700">{viewingOrder.orderCode}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Ngày tạo</p>
                    <p className="mt-1 font-bold text-zinc-900">{viewingOrder.createdAt?.slice(0, 10) || '-'}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Loại đơn</p>
                    <p className="mt-1 font-bold text-zinc-900">{viewingOrder.orderType}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Trạng thái</p>
                    <p className="mt-1 font-bold text-zinc-900">{viewingOrder.status}</p>
                  </div>
                  {viewingOrder.note && viewingOrder.note !== '-' ? (
                    <div className="col-span-2 sm:col-span-4 rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Ghi chú</p>
                      <p className="mt-1 font-medium text-zinc-800">{viewingOrder.note}</p>
                    </div>
                  ) : null}
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700">Danh sách sản phẩm & Thông số quy đổi</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[700px] border-collapse text-xs">
                      <thead className="bg-slate-50 text-left font-black uppercase text-slate-600">
                        <tr>
                          <th className="border-b px-3 py-2.5 text-center">#</th>
                          <th className="border-b px-3 py-2.5">Mã AMIS</th>
                          <th className="border-b px-3 py-2.5">Tên sản xuất</th>
                          <th className="border-b px-3 py-2.5 text-center">ĐVT</th>
                          <th className="border-b px-3 py-2.5 text-right">Số lượng</th>
                          <th className="border-b px-3 py-2.5 text-right text-emerald-700">KG</th>
                          <th className="border-b px-3 py-2.5 text-right text-emerald-700">M²</th>
                          <th className="border-b px-3 py-2.5 text-right text-emerald-700">M dài</th>
                        </tr>
                      </thead>
                      <tbody>
                        {linesWithConversion.map(({ line, kg, m2, mdai }, idx) => (
                          <tr key={`${line.productCode}-${idx}`} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="px-3 py-2.5 text-center font-bold text-slate-400">{idx + 1}</td>
                            <td className="px-3 py-2.5 font-bold text-slate-700">{line.productCode || '-'}</td>
                            <td className="px-3 py-2.5 font-semibold text-slate-900">{line.productionName || line.productName || '-'}</td>
                            <td className="px-3 py-2.5 text-center font-medium text-slate-600">{line.unit || '-'}</td>
                            <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                              {line.quantity && line.quantity !== '-' ? formatNumber(Number(line.quantity)) : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              {kg !== null && kg !== undefined ? formatNumber(kg, 3) : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              {m2 !== null && m2 !== undefined ? formatNumber(m2, 3) : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              {mdai !== null && mdai !== undefined ? formatNumber(mdai, 3) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      {linesWithConversion.length > 1 && (
                        <tfoot className="bg-slate-50 font-black">
                          <tr>
                            <td colSpan={4} className="px-3 py-2.5 text-right uppercase text-slate-600">Tổng cộng:</td>
                            <td className="px-3 py-2.5 text-right text-slate-900">{formatNumber(totalQty)}</td>
                            <td className="px-3 py-2.5 text-right text-emerald-800">{totalKg > 0 ? formatNumber(totalKg, 3) : '-'}</td>
                            <td className="px-3 py-2.5 text-right text-emerald-800">{totalM2 > 0 ? formatNumber(totalM2, 3) : '-'}</td>
                            <td className="px-3 py-2.5 text-right text-emerald-800">{totalMdai > 0 ? formatNumber(totalMdai, 3) : '-'}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
                <button
                  type="button"
                  onClick={() => {
                    const o = viewingOrder;
                    setViewingOrder(null);
                    openEdit(o);
                  }}
                  disabled={orderHasProductionOrder(viewingOrder)}
                  title={orderHasProductionOrder(viewingOrder) ? orderLockedMessage(viewingOrder.lenhCodes) : undefined}
                  className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                >
                  <Pencil className="h-4 w-4" /> Sửa đơn
                </button>
                <button
                  type="button"
                  onClick={() => setViewingOrder(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
