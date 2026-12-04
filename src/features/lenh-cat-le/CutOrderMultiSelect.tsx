import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Loader2, Search } from 'lucide-react';
import type { OrderRow } from '../_shared/orderRecordHelpers';
import {
  buildSearchIndex,
  matchSearchIndex,
  parseSearchQuery,
  splitCommaSearchTerms
} from '../../utils/searchNormalize';

const MAX_DISPLAY_RESULTS = 100;
const DROPDOWN_MAX_HEIGHT = 340;

export interface CutOrderMultiSelectProps {
  selectedIds: string[];
  orders: OrderRow[];
  allOrders: OrderRow[];
  onToggleOrder: (orderId: string) => void;
  onSelectOrders: (orderIds: string[]) => void;
  onClearAll: () => void;
  isLoading?: boolean;
  disabled?: boolean;
  errorText?: string;
  totalOrderCount?: number;
  inputClassName?: string;
}

export function CutOrderMultiSelect({
  selectedIds,
  orders,
  allOrders,
  onToggleOrder,
  onSelectOrders,
  onClearAll,
  isLoading = false,
  disabled = false,
  errorText = '',
  totalOrderCount,
  inputClassName = ''
}: CutOrderMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isDisabled = Boolean(disabled || isLoading);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allOrdersById = useMemo(
    () => new Map(allOrders.map(order => [order.id, order])),
    [allOrders]
  );

  const selectedOrders = useMemo(
    () =>
      selectedIds
        .map(id => allOrdersById.get(id))
        .filter((order): order is OrderRow => Boolean(order)),
    [selectedIds, allOrdersById]
  );

  const indexedOrders = useMemo(
    () =>
      orders.map(order => ({
        order,
        index: buildSearchIndex(
          [
            order.orderCode,
            order.customer,
            order.orderType,
            ...order.products.flatMap(product => [
              product.maAmis,
              product.productCode,
              product.productName,
              product.productionName
            ])
          ].join(' ')
        )
      })),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return orders.slice(0, MAX_DISPLAY_RESULTS);

    const parsedTerms = splitCommaSearchTerms(trimmed)
      .slice(0, 16)
      .map(parseSearchQuery)
      .filter(parsed => parsed.tokens.length > 0);
    if (parsedTerms.length === 0) return orders.slice(0, MAX_DISPLAY_RESULTS);

    const strictMatches = indexedOrders
      .filter(({ index }) => parsedTerms.every(term => matchSearchIndex(index, term, 'strict')))
      .map(({ order }) => order);
    if (strictMatches.length > 0) return strictMatches.slice(0, MAX_DISPLAY_RESULTS);

    return indexedOrders
      .filter(({ index }) => parsedTerms.every(term => matchSearchIndex(index, term, 'fuzzy')))
      .map(({ order }) => order)
      .slice(0, MAX_DISPLAY_RESULTS);
  }, [orders, indexedOrders, query]);

  const selectableFilteredIds = useMemo(
    () =>
      filteredOrders
        .filter(order => order.products.length > 0 && !selectedSet.has(order.id))
        .map(order => order.id),
    [filteredOrders, selectedSet]
  );

  const updateMenuPosition = () => {
    const element = anchorRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const margin = 8;
    const width = Math.max(rect.width, Math.min(420, viewportWidth - margin * 2));
    const left = Math.min(Math.max(margin, rect.left), Math.max(margin, viewportWidth - width - margin));
    const spaceBelow = Math.max(0, viewportHeight - rect.bottom - margin);
    const spaceAbove = Math.max(0, rect.top - margin);

    if (spaceBelow < DROPDOWN_MAX_HEIGHT && spaceAbove > spaceBelow) {
      setMenuStyle({
        bottom: viewportHeight - rect.top + 4,
        left,
        width,
        maxHeight: Math.max(160, Math.min(DROPDOWN_MAX_HEIGHT, spaceAbove))
      });
      return;
    }

    setMenuStyle({
      top: rect.bottom + 4,
      left,
      width,
      maxHeight: Math.max(160, Math.min(DROPDOWN_MAX_HEIGHT, spaceBelow || DROPDOWN_MAX_HEIGHT))
    });
  };

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    updateMenuPosition();
    const animId = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(animId);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updateMenuPosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open]);

  const effectiveTotal = totalOrderCount ?? orders.length;
  const buttonTitle =
    selectedOrders.length > 0
      ? selectedOrders
          .map(order => `${order.orderCode} · ${order.customer || 'Chưa có khách hàng'}`)
          .join('\n')
      : 'Chọn nhiều đơn cắt lẻ bằng checkbox để tự điền quy cách, số lượng, trọng lượng và tem.';

  const renderTriggerContent = () => {
    if (isLoading) {
      return <span className="truncate font-medium text-zinc-400">Đang tải đơn cắt lẻ...</span>;
    }
    if (errorText && orders.length === 0 && selectedOrders.length === 0) {
      return <span className="truncate font-medium text-zinc-400">Chưa tải được đơn — bấm Tải lại dữ liệu</span>;
    }
    if (selectedOrders.length === 0) {
      return (
        <span className="truncate font-medium text-zinc-400">
          {effectiveTotal > 0 ? 'Chọn đơn cắt lẻ miền Bắc / miền Nam...' : 'Chưa có đơn cắt lẻ'}
        </span>
      );
    }
    if (selectedOrders.length === 1) {
      const only = selectedOrders[0];
      return (
        <span className="truncate text-zinc-800">
          {only.orderCode} · {only.customer || 'Chưa có khách hàng'}
        </span>
      );
    }
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-xs font-black text-[#ef1b2d]">
          {selectedOrders.length} đơn
        </span>
        <span className="truncate text-zinc-800">
          {selectedOrders.map(order => order.orderCode).join(', ')}
        </span>
      </span>
    );
  };

  return (
    <div ref={anchorRef} className="relative w-full min-w-0">
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => setOpen(current => !current)}
        title={buttonTitle}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`${inputClassName || 'h-10 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10'} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-400`}
      >
        <div className="min-w-0 flex-1">{renderTriggerContent()}</div>
        {isLoading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-400" />
        ) : (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        )}
      </button>

      {open && !isDisabled && menuStyle
        ? createPortal(
            <div
              ref={menuRef}
              className="fixed z-[200] flex flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl"
              style={menuStyle}
            >
              <div className="border-b border-zinc-100 bg-white p-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                    placeholder="Chọn đơn cắt lẻ miền Bắc / miền Nam..."
                    className="h-9 w-full rounded-lg bg-zinc-50 pl-9 pr-3 text-sm font-medium text-zinc-800 outline-none ring-1 ring-transparent placeholder:text-zinc-400 focus:bg-white focus:ring-red-200"
                  />
                </div>
              </div>

              <div className="max-h-64 min-h-0 flex-1 overflow-y-auto py-1">
                {filteredOrders.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs font-semibold text-zinc-500">
                    Không tìm thấy đơn cắt lẻ phù hợp.
                  </div>
                ) : (
                  filteredOrders.map(order => {
                    const checked = selectedSet.has(order.id);
                    const isEmpty = order.products.length === 0;
                    return (
                      <label
                        key={order.id}
                        className={`flex items-center gap-2.5 px-3 py-2 text-sm transition ${
                          checked
                            ? 'cursor-pointer bg-red-50/80'
                            : isEmpty
                              ? 'cursor-not-allowed opacity-50'
                              : 'cursor-pointer hover:bg-zinc-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isEmpty}
                          onChange={() => onToggleOrder(order.id)}
                          className="h-4 w-4 shrink-0 cursor-pointer rounded border-zinc-300 accent-[#ef1b2d] disabled:cursor-not-allowed"
                        />
                        <span
                          className={`min-w-0 flex-1 truncate ${
                            checked ? 'font-bold text-[#ef1b2d]' : 'font-semibold text-zinc-800'
                          }`}
                        >
                          {order.orderCode} · {order.customer || 'Chưa có khách hàng'}
                        </span>
                        <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-500">
                          {order.products.length} dòng
                        </span>
                      </label>
                    );
                  })
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50 px-3 py-2 text-xs">
                <span className="font-bold text-zinc-600">Đã chọn {selectedIds.length} đơn</span>
                <div className="flex items-center gap-1.5">
                  {selectableFilteredIds.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => onSelectOrders(selectableFilteredIds)}
                      className="rounded-md border border-zinc-200 bg-white px-2 py-1 font-bold text-zinc-700 transition hover:bg-zinc-100"
                    >
                      Chọn tất cả ({selectableFilteredIds.length})
                    </button>
                  ) : null}
                  {selectedIds.length > 0 ? (
                    <button
                      type="button"
                      onClick={onClearAll}
                      className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 font-bold text-rose-700 transition hover:bg-rose-100"
                    >
                      Bỏ chọn hết
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-md bg-[#ef1b2d] px-2.5 py-1 font-extrabold text-white transition hover:bg-[#b30d1c]"
                  >
                    Xong
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
