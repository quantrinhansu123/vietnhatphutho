import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Plus, X } from 'lucide-react';
import { SOUTH_TEM_COLOR_OPTIONS } from '../_shared/orderHelpers';
import type { OrderProductOption } from '../_shared/orderHelpers';
import { classifyProductPxGroup, extractDoLiDmLiNumber, extractMang, parseProductionNameParts } from '../../utils/productProductionName';
import { inferSpecsFromProductionName } from './southWeight';
import { SOUTH_BULK_WIDTH_OPTIONS } from './bulkSouthProductsConfig';

export { SOUTH_BULK_WIDTH_OPTIONS } from './bulkSouthProductsConfig';

export type SouthBulkProduct = {
  product: OrderProductOption;
  width: string;
  color: string;
};

const PRODUCT_GROUP_LABELS = { dac: 'Đặc', song: 'Sóng', rong: 'Rỗng' } as const;
type ProductGroup = keyof typeof PRODUCT_GROUP_LABELS;
export type SouthBulkUnit = 'Tấm' | 'Cuộn';
type LiFilterPair = {
  id: number;
  doLi: string;
  doLiDm: string;
  unit: string;
  quantity: string;
  colorsSelected: string[];
  colorFilters: Record<string, { mang: string; phe: string }>;
  temColor: string;
  twoEnds: boolean;
};

const newLiFilterPair = (id: number): LiFilterPair => ({
  id, doLi: '', doLiDm: '', unit: '', quantity: '1', colorsSelected: [], colorFilters: {}, temColor: '', twoEnds: false
});

function getProductSpecs(product: OrderProductOption) {
  const parts = parseProductionNameParts(product.productionName, product.group, product.code, product.mien);
  const inferred = inferSpecsFromProductionName(product.productionName, product.group);
  return {
    group: classifyProductPxGroup(product.group),
    doLi: String(product.doLi || parts.doLi || '').trim(),
    doLiDm: extractDoLiDmLiNumber(product.doLiDm) || inferred.doLiDm || extractDoLiDmLiNumber(parts.doLiDm),
    mang: extractMang(product.productionName) || String(product.mang || '').trim(),
    phe: /\b(?:OFF|NS\s*Off)\b/iu.test(product.hangPhe || '')
      || /(?:^|[\s-])OFF(?:$|[\s-])/iu.test(product.productionName)
      ? 'OFF'
      : /\b(?:NP|nguyên\s+phế)\b/iu.test(product.hangPhe || '')
        || /(?:^|[\s-])NP(?:$|[\s-])/iu.test(product.productionName)
        ? 'NP'
        : ''
  };
}

function compareNumericSpec(left: unknown, right: unknown): number {
  const toNumber = (value: unknown) => {
    const match = String(value ?? '').replace(',', '.').match(/-?\d+(?:\.\d+)?/u);
    return match ? Number(match[0]) : null;
  };
  const leftNumber = toNumber(left);
  const rightNumber = toNumber(right);
  if (leftNumber === null && rightNumber === null) return 0;
  if (leftNumber === null) return 1;
  if (rightNumber === null) return -1;
  return leftNumber - rightNumber;
}

export type SouthBulkProductPreview = {
  productionName: string;
  unitWeight: number | null;
  totalWeight: number | null;
};

export function BulkSouthProductsModal({
  products,
  getPreview,
  formatWeight,
  onClose,
  onAdd
}: {
  products: SouthBulkProduct[];
  getPreview: (product: OrderProductOption, quantity: number, temColor: string, twoEnds: boolean, unit: SouthBulkUnit) => SouthBulkProductPreview;
  formatWeight: (value: number | null) => string;
  onClose: () => void;
  onAdd: (items: Array<{ product: OrderProductOption; quantity: number; temColor: string; twoEnds: boolean; unit: SouthBulkUnit }>) => void;
}) {
  const [widths, setWidths] = useState<string[]>([]);
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [colorOrder, setColorOrder] = useState<string[]>([]);
  const [liPairs, setLiPairs] = useState<LiFilterPair[]>([newLiFilterPair(0)]);
  const [nextLiPairId, setNextLiPairId] = useState(1);
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  const colors = useMemo(() => [...new Set(products.map(item => item.color).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [products]);
  const orderedColors = useMemo(() => {
    const existing = colorOrder.filter(color => colors.includes(color));
    return [...existing, ...colors.filter(color => !existing.includes(color))];
  }, [colors, colorOrder]);
  const productSpecs = useMemo(() => new Map(products.map(item => [item.product.id, getProductSpecs(item.product)])), [products]);
  const mangsByColor = useMemo(() => {
    const result = new Map<string, string[]>();
    products.forEach(item => {
      const mang = productSpecs.get(item.product.id)?.mang;
      if (!mang) return;
      const current = result.get(item.color) || [];
      if (!current.includes(mang)) result.set(item.color, [...current, mang].sort((a, b) => a.localeCompare(b, 'vi')));
    });
    return result;
  }, [products, productSpecs]);
  const options = useMemo(() => {
    const filteredProducts = products.filter(item => {
      const group = productSpecs.get(item.product.id)?.group;
      return !groups.length || groups.includes(group as ProductGroup);
    });
    const filteredByGroup = filteredProducts.map(item => productSpecs.get(item.product.id)!).filter(Boolean);
    return {
      groups: [...new Set(products.map(item => productSpecs.get(item.product.id)?.group).filter((item): item is ProductGroup => Boolean(item && item in PRODUCT_GROUP_LABELS)))],
      doLis: [...new Set(filteredByGroup.map(item => item.doLi).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
      doLiDms: [...new Set(filteredByGroup.map(item => item.doLiDm).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
      canChooseRoll: filteredByGroup.some(item => item.group === 'dac' || item.group === 'song')
    };
  }, [products, productSpecs, groups]);
  const selectedLiPairs = liPairs.filter(pair => pair.doLi || pair.doLiDm
    || pair.colorsSelected.length || Object.values(pair.colorFilters).some(filter => filter.mang || filter.phe)
    || pair.temColor || pair.twoEnds);
  const activeLiPairs = selectedLiPairs.length ? selectedLiPairs : liPairs.slice(0, 1);
  const matchesLiPair = (item: SouthBulkProduct, pair: LiFilterPair) => {
    const specs = productSpecs.get(item.product.id);
    const colorFilter = pair.colorFilters[item.color];
    return (!pair.doLi || specs?.doLi === pair.doLi)
      && (!pair.doLiDm || specs?.doLiDm === pair.doLiDm)
      && (!pair.colorsSelected.length || pair.colorsSelected.includes(item.color))
      && (!colorFilter?.mang || colorFilter.mang === specs?.mang)
      && (!colorFilter?.phe || colorFilter.phe === (specs?.phe || 'khong-co'));
  };
  const unitForProduct = (item: SouthBulkProduct, pair?: LiFilterPair): SouthBulkUnit => {
    const group = productSpecs.get(item.product.id)?.group;
    return pair?.unit === 'Cuộn' && (group === 'dac' || group === 'song') ? 'Cuộn' : 'Tấm';
  };
  const defaultQuantityForProduct = (item: SouthBulkProduct) =>
    activeLiPairs.find(pair => matchesLiPair(item, pair))?.quantity || '1';
  const visible = useMemo(
    () => {
      const matching = products.filter(item => {
      const specs = productSpecs.get(item.product.id);
      return widths.includes(item.width)
        && (!groups.length || groups.includes(specs?.group as ProductGroup))
        && activeLiPairs.some(pair => matchesLiPair(item, pair));
      });
      const colorOrder = new Map<string, number>();
      orderedColors.forEach((color, index) => colorOrder.set(color, index));
      return matching.sort((left, right) => {
        const leftPairIndex = activeLiPairs.findIndex(pair => matchesLiPair(left, pair));
        const rightPairIndex = activeLiPairs.findIndex(pair => matchesLiPair(right, pair));
        if (leftPairIndex !== rightPairIndex) return leftPairIndex - rightPairIndex;
        const byWidth = compareNumericSpec(left.width, right.width);
        if (byWidth) return byWidth;
        const byColor = (colorOrder.get(left.color) ?? Number.MAX_SAFE_INTEGER)
          - (colorOrder.get(right.color) ?? Number.MAX_SAFE_INTEGER);
        if (byColor) return byColor;
        return compareNumericSpec(left.product.doDaiM, right.product.doDaiM)
          || left.product.productionName.localeCompare(right.product.productionName, 'vi', { numeric: true });
      });
    },
    [products, productSpecs, widths, groups, orderedColors, activeLiPairs]
  );
  const parsedItems = visible.flatMap(item => {
    const pair = activeLiPairs.find(candidate => matchesLiPair(item, candidate)) || activeLiPairs[0];
    const raw = quantities[item.product.id] ?? pair?.quantity ?? defaultQuantityForProduct(item);
    const quantity = Number(raw);
    const unit = unitForProduct(item, pair);
    const temColor = pair?.temColor || '';
    const twoEnds = Boolean(pair?.twoEnds);
    return Number.isFinite(quantity) && quantity > 0
      ? [{ product: item.product, quantity, temColor, twoEnds, unit, preview: getPreview(item.product, quantity, temColor, twoEnds, unit) }]
      : [];
  });
  const previewsByProductId = new Map(parsedItems.map(item => [item.product.id, item.preview]));

  const toggleWidth = (width: string) => setWidths(previous => previous.includes(width)
    ? previous.filter(item => item !== width)
    : [...previous, width]);
  const toggleGroup = (group: ProductGroup) => setGroups(previous => previous.includes(group)
    ? previous.filter(item => item !== group)
    : [...previous, group]);
  const togglePairColor = (pairId: number, color: string) => setLiPairs(previous => previous.map(pair => pair.id !== pairId ? pair : {
    ...pair,
    colorsSelected: pair.colorsSelected.includes(color)
      ? pair.colorsSelected.filter(item => item !== color)
      : [...pair.colorsSelected, color]
  }));
  const updateColorFilter = (pairId: number, color: string, field: 'mang' | 'phe', value: string) => setLiPairs(previous => previous.map(pair => pair.id !== pairId ? pair : ({
    ...pair,
    colorFilters: {
      ...pair.colorFilters,
      [color]: { mang: pair.colorFilters[color]?.mang || '', phe: pair.colorFilters[color]?.phe || '', [field]: value }
    }
  })));
  const moveColor = (item: string, direction: -1 | 1) => setColorOrder(previous => {
    const order = [...new Set([...previous.filter(color => colors.includes(color)), ...colors])];
    const index = order.indexOf(item);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= order.length) return order;
    const reordered = [...order];
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    return reordered;
  });
  const updateLiPair = (id: number, field: 'doLi' | 'doLiDm' | 'unit' | 'quantity', value: string) => setLiPairs(previous =>
    previous.map(pair => pair.id === id ? { ...pair, [field]: value } : pair)
  );
  const updateLiPairSettings = (id: number, patch: Partial<Pick<LiFilterPair, 'temColor' | 'twoEnds'>>) => setLiPairs(previous =>
    previous.map(pair => pair.id === id ? { ...pair, ...patch } : pair)
  );
  const addLiPair = () => {
    setLiPairs(previous => [...previous, newLiFilterPair(nextLiPairId)]);
    setNextLiPairId(previous => previous + 1);
  };

  const totalQuantity = parsedItems.reduce((sum, item) => sum + item.quantity, 0);
  const totalWeight = parsedItems.length && parsedItems.every(item => item.preview.totalWeight !== null && Number.isFinite(item.preview.totalWeight))
    ? parsedItems.reduce((sum, item) => sum + (item.preview.totalWeight || 0), 0)
    : null;
  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-zinc-950/60" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="south-bulk-products-title" className="flex h-full max-h-full w-full max-w-none flex-col overflow-hidden border-0 bg-white shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-2.5">
          <div>
            <h2 id="south-bulk-products-title" className="text-base font-black text-zinc-900">Thêm nhiều sản phẩm miền Nam</h2>
            <p className="mt-1 text-xs text-zinc-500">Lọc theo nhóm, khổ và thông số; danh sách lấy đúng mã và tên sản xuất trong danh mục miền Nam.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"><X className="h-5 w-5" /></button>
        </header>

        <div className="max-h-[34vh] shrink-0 overflow-y-auto border-b border-zinc-200 bg-zinc-50/80 px-3 py-2 md:max-h-[30vh]">
        <div className="grid items-start gap-x-3 gap-y-2 md:grid-cols-2 xl:grid-cols-12">
          <fieldset className="xl:col-span-3">
            <legend className="mb-1 text-[11px] font-extrabold text-zinc-700">Nhóm sản phẩm</legend>
            <div className="flex flex-wrap gap-1.5">{options.groups.map(group => <button key={group} type="button" onClick={() => toggleGroup(group)} className={`h-8 rounded-lg border px-2.5 text-xs font-bold ${groups.includes(group) ? 'border-rose-600 bg-rose-600 text-white' : 'border-zinc-300 bg-white text-zinc-700'}`}>{PRODUCT_GROUP_LABELS[group]}</button>)}</div>
          </fieldset>
          <fieldset className="xl:col-span-3">
            <legend className="mb-1 text-[11px] font-extrabold text-zinc-700">Khổ rộng</legend>
            <div className="flex flex-wrap gap-1.5">
              {SOUTH_BULK_WIDTH_OPTIONS.map(width => {
                const selected = widths.includes(width);
                return <button key={width} type="button" onClick={() => toggleWidth(width)} className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${selected ? 'border-rose-600 bg-rose-600 text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:border-rose-300'}`}>
                  {selected ? <Check className="h-3 w-3" /> : null}{width} m
                </button>;
              })}
            </div>
          </fieldset>
          <fieldset className="xl:col-span-5">
            <legend className="mb-1 text-[11px] font-extrabold text-zinc-700">Thứ tự hiển thị màu</legend>
            {orderedColors.length > 0 ? <div className="flex items-center gap-1 overflow-x-auto">
              {orderedColors.map((item, index) => <span key={item} className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-zinc-300 bg-white py-0.5 pl-1.5 pr-0.5 text-[10px] font-bold text-zinc-700">
                <span>{index + 1}. {item}</span>
                <button type="button" disabled={index === 0} onClick={() => moveColor(item, -1)} aria-label={`Đưa màu ${item} lên trước`} className="rounded p-0.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
                <button type="button" disabled={index === orderedColors.length - 1} onClick={() => moveColor(item, 1)} aria-label={`Đưa màu ${item} xuống sau`} className="rounded p-0.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
              </span>)}
            </div> : <div className="flex h-8 items-center text-[10px] text-zinc-500">Chưa có màu trong danh sách</div>}
          </fieldset>
          <fieldset className="xl:col-span-12 rounded-xl border border-zinc-300 bg-white p-3">
            <legend className="px-1 text-xs font-extrabold text-zinc-800">Thông số và tùy chọn sản phẩm</legend>
            <section aria-label="Các cặp thông số độ li và đơn vị" className="space-y-1.5">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-1.5">
                <h3 className="text-xs font-extrabold text-zinc-800">Thông số, số lượng và bộ lọc màu</h3>
              </div>
              <div className="space-y-1.5 overflow-x-auto">
                {liPairs.map((pair, index) => <div key={pair.id} className="grid min-w-[1280px] items-end gap-1 rounded-lg border border-zinc-300 bg-zinc-50/70 p-1.5 grid-cols-[24px_96px_112px_82px_52px_repeat(4,140px)_90px_64px_24px_104px]">
                  <span className="pb-1.5 text-[10px] font-extrabold text-zinc-600">#{index + 1}</span>
                  <label className="min-w-0 space-y-0.5 text-[10px] font-extrabold text-zinc-700">Độ li
                    <select value={pair.doLi} onChange={event => updateLiPair(pair.id, 'doLi', event.target.value)} className="h-7 w-full rounded-md border border-zinc-400 bg-white px-1.5 text-[11px] font-semibold outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-200"><option value="">Tất cả</option>{options.doLis.map(item => <option key={item} value={item}>{item}</option>)}</select>
                  </label>
                  <label className="min-w-0 space-y-0.5 text-[10px] font-extrabold text-zinc-700">Độ li ĐM
                    <select value={pair.doLiDm} onChange={event => updateLiPair(pair.id, 'doLiDm', event.target.value)} className="h-7 w-full rounded-md border border-zinc-400 bg-white px-1.5 text-[11px] font-semibold outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-200"><option value="">Tất cả</option>{options.doLiDms.map(item => <option key={item} value={item}>{item}</option>)}</select>
                  </label>
                  <label className="min-w-0 space-y-0.5 text-[10px] font-extrabold text-zinc-700">Đơn vị
                    <select value={options.canChooseRoll ? pair.unit : ''} disabled={!options.canChooseRoll} onChange={event => updateLiPair(pair.id, 'unit', event.target.value)} className="h-7 w-full rounded-md border border-zinc-400 bg-white px-1.5 text-[11px] font-semibold outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-200"><option value="">Tấm</option>{options.canChooseRoll && <option value="Cuộn">Cuộn</option>}</select>
                  </label>
                  <label className="min-w-0 space-y-0.5 text-[10px] font-extrabold text-zinc-700">SL
                    <input type="number" min="1" step="1" value={pair.quantity} onChange={event => updateLiPair(pair.id, 'quantity', event.target.value)} className="h-7 w-full rounded-md border border-zinc-400 bg-white px-1.5 text-[11px] font-semibold outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-200" />
                  </label>
                  {colors.map(color => {
                    const order = orderedColors.indexOf(color);
                    const isSelected = pair.colorsSelected.includes(color);
                    const filter = pair.colorFilters[color] || { mang: '', phe: '' };
                    return <div key={color} className="min-w-0 rounded-md border border-zinc-200 bg-white p-1">
                      <label title={order >= 0 ? `Màu ưu tiên thứ ${order + 1}` : 'Chọn màu'} className="mb-0.5 flex cursor-pointer items-center gap-1 whitespace-nowrap text-[9px] font-bold text-zinc-700">
                        <input type="checkbox" checked={isSelected} onChange={() => togglePairColor(pair.id, color)} aria-label={`Chọn màu ${color} cho cặp ${index + 1}`} className="h-3.5 w-3.5 accent-rose-600" />{color}
                      </label>
                      <div className="grid grid-cols-2 gap-1">
                        <label className="min-w-0 text-[8px] font-semibold text-zinc-500">Màng
                          <select aria-label={`Màng cho màu ${color} ở cặp ${index + 1}`} value={filter.mang} onChange={event => updateColorFilter(pair.id, color, 'mang', event.target.value)} className="h-6 w-full rounded border border-zinc-300 bg-white px-1 text-[9px] font-semibold text-zinc-800"><option value="">Tất cả</option>{(mangsByColor.get(color) || []).map(item => <option key={item} value={item}>{item}</option>)}</select>
                        </label>
                        <label className="min-w-0 text-[8px] font-semibold text-zinc-500">Phế
                          <select aria-label={`Phế cho màu ${color} ở cặp ${index + 1}`} value={filter.phe} onChange={event => updateColorFilter(pair.id, color, 'phe', event.target.value)} className="h-6 w-full rounded border border-zinc-300 bg-white px-1 text-[9px] font-semibold text-zinc-800"><option value="">Tất cả</option><option value="NP">NP</option><option value="OFF">OFF</option><option value="khong-co">Không có</option></select>
                        </label>
                      </div>
                    </div>;
                  })}
                  <label className="min-w-0 space-y-0.5 border-l border-zinc-300 pl-1.5 text-[10px] font-extrabold text-zinc-700">Màu tem
                    <select value={pair.temColor} onChange={event => updateLiPairSettings(pair.id, { temColor: event.target.value })} className="h-7 w-full rounded-md border border-zinc-400 bg-white px-1.5 text-[10px] font-semibold outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-200"><option value="">Màu SP</option>{SOUTH_TEM_COLOR_OPTIONS.map(item => <option key={item} value={item}>{item}</option>)}</select>
                  </label>
                  <label className="flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap border-l border-zinc-300 pl-1.5 text-[10px] font-extrabold text-zinc-700">
                    <input type="checkbox" checked={pair.twoEnds} onChange={event => updateLiPairSettings(pair.id, { twoEnds: event.target.checked })} className="h-3.5 w-3.5 accent-rose-600" /> 2 đầu
                  </label>
                  <div className="flex h-7 items-center justify-end">
                    {liPairs.length > 1 && <button type="button" onClick={() => setLiPairs(previous => previous.filter(item => item.id !== pair.id))} aria-label={`Xóa cặp độ li ${index + 1}`} className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-zinc-300 bg-white text-zinc-500 hover:bg-zinc-100"><X className="h-3.5 w-3.5" /></button>}
                  </div>
                  <button type="button" onClick={addLiPair} className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-rose-300 bg-white px-2 text-[9px] font-extrabold text-rose-700 hover:bg-rose-50"><Plus className="h-3 w-3" />Thêm cặp</button>
                </div>)}
              </div>
            </section>
          </fieldset>
        </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {!widths.length ? (
            <div className="p-10 text-center text-sm font-semibold text-zinc-500">Chọn ít nhất một khổ để xem danh sách phù hợp.</div>
          ) : visible.length === 0 ? (
            <div className="p-10 text-center text-sm font-semibold text-amber-700">Không có sản phẩm miền Nam đúng màu và khổ đã chọn.</div>
          ) : (
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-zinc-900 text-xs font-black uppercase text-white">
                <tr><th className="px-4 py-3">Mã sản phẩm</th><th className="px-4 py-3">Màu</th><th className="px-4 py-3">Tên sản xuất</th><th className="px-4 py-3">ĐVT</th><th className="w-32 px-4 py-3">Số lượng</th><th className="px-4 py-3 text-right">Trọng lượng 1 SP (kg)</th><th className="px-4 py-3 text-right">Tổng KG</th></tr>
              </thead>
              <tbody>
                {visible.map(item => {
                  const pair = activeLiPairs.find(candidate => matchesLiPair(item, candidate)) || activeLiPairs[0];
                  const rawQuantity = quantities[item.product.id] ?? pair?.quantity ?? defaultQuantityForProduct(item);
                  const quantity = Number(rawQuantity);
                  const validQuantity = Number.isFinite(quantity) && quantity > 0;
                  const unit = unitForProduct(item, pair);
                  const preview = previewsByProductId.get(item.product.id)
                    || getPreview(item.product, validQuantity ? quantity : 0, pair?.temColor || '', Boolean(pair?.twoEnds), unit);
                  return <tr key={item.product.id} className="border-b border-zinc-200 odd:bg-white even:bg-zinc-50">
                    <td className="px-4 py-3 font-bold text-zinc-800">{item.product.code}</td>
                    <td className="px-4 py-3">{item.color}</td>
                    <td className="max-w-[28rem] whitespace-normal px-4 py-3 font-semibold text-zinc-800">{preview.productionName || item.product.productionName}</td>
                    <td className="px-4 py-3">{unit}</td>
                    <td className="px-4 py-2"><input type="number" min="1" step="1" value={rawQuantity} onChange={event => setQuantities(previous => ({ ...previous, [item.product.id]: event.target.value }))} className="h-9 w-24 rounded-lg border border-zinc-300 px-2 text-right font-bold" /></td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatWeight(preview.unitWeight)}</td>
                    <td className="px-4 py-3 text-right font-black tabular-nums">{formatWeight(validQuantity ? preview.totalWeight : null)}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-white px-4 py-2">
          <span className="text-xs font-bold text-zinc-600">{visible.length} mã phù hợp · {parsedItems.length} dòng · Tổng SL {formatWeight(totalQuantity)} · Tổng trọng lượng {totalWeight === null ? '—' : formatWeight(totalWeight)} kg</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="h-10 rounded-lg border border-zinc-300 px-4 text-sm font-bold text-zinc-700 hover:bg-zinc-50">Hủy</button>
            <button type="button" disabled={!parsedItems.length} onClick={() => onAdd(parsedItems)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-extrabold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"><Plus className="h-4 w-4" />Thêm {parsedItems.length} sản phẩm</button>
          </div>
        </footer>
      </section>
    </div>
  );
}
