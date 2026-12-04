import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, Search, Warehouse } from 'lucide-react';
import { formatDateVN, VnCalendarPicker } from '../so-che-do-may';
import { isRetiredCatLeKho, parseMeterInput } from './logic';
import { formatMeterNumber } from './meterSummary';
import { cutTargetSummary, type CutTarget } from '../../utils/cutTarget';
import { cutTargetMismatch, planCutSources, type CutSourcePlanOptions } from './sourcePlan';
import {
  fetchRegionalSourceStockPeriod,
  filterSourceStockRows,
  summarizeSourceStock,
  type SourceStockItem
} from './sourceStock';

function todayLocalISO(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

function firstDayOfMonthLocalISO(): string {
  return `${todayLocalISO().slice(0, 7)}-01`;
}

function fmtNum(value: number | null | undefined): string {
  if (!Number.isFinite(Number(value))) return '—';
  return formatMeterNumber(Number(value));
}

export function SourceStockLookupPanel({
  warehouses,
  refreshNonce,
  mode = 'view',
  onPickStockRow,
  onPickStockRows,
  onCreateDraftFromStock,
  suggestion
}: {
  warehouses: string[];
  refreshNonce: number;
  mode?: 'view' | 'picker';
  onPickStockRow?: (item: SourceStockItem) => void;
  onPickStockRows?: (items: SourceStockItem[], qtyByKey?: Record<string, number>) => void;
  onCreateDraftFromStock?: (item: SourceStockItem) => void;
  /** Thông số tấm đích để tự gợi ý tấm nguồn (chỉ chế độ picker). */
  suggestion?: { target: CutTarget; options?: CutSourcePlanOptions; reservedByCode?: Record<string, number> };
}) {
  const [fromDate, setFromDate] = useState(firstDayOfMonthLocalISO);
  const [toDate, setToDate] = useState(todayLocalISO);
  const [selectedKho, setSelectedKho] = useState('');
  const [query, setQuery] = useState('');
  const [onlyPositive, setOnlyPositive] = useState(false);
  const [items, setItems] = useState<SourceStockItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [manualTick, setManualTick] = useState(0);
  const [visibleCount, setVisibleCount] = useState(200);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());

  const reload = useCallback(() => {
    setManualTick(n => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    void fetchRegionalSourceStockPeriod({
      from: fromDate,
      to: toDate,
      tenKho: selectedKho
    })
      .then(result => {
        if (cancelled) return;
        setItems(result.rows);
        setSelectedKeys(new Set());
      })
      .catch(err => {
        if (cancelled) return;
        setItems([]);
        setError(err instanceof Error ? err.message : 'Không tải được tồn kho sản phẩm nguồn.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fromDate, toDate, selectedKho, refreshNonce, manualTick]);

  const warehouseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const rawName of warehouses) {
      const name = String(rawName || '').trim();
      if (!name || isRetiredCatLeKho(name)) continue;
      map.set(name.toLocaleLowerCase('vi'), name);
    }
    for (const item of items) {
      const name = item.tenKho.trim();
      if (!name) continue;
      map.set(name.toLocaleLowerCase('vi'), name);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [warehouses, items]);

  const filteredItems = useMemo(
    () =>
      filterSourceStockRows(items, {
        query,
        warehouse: selectedKho,
        onlyPositive
      }).filter(item => mode !== 'picker' || !suggestion?.target.originCode.trim() ||
        !cutTargetMismatch(suggestion.target, { key: item.key, row: item.raw, region: item.region }, suggestion.options)),
    [items, query, selectedKho, onlyPositive, mode, suggestion]
  );

  const summary = useMemo(() => summarizeSourceStock(filteredItems), [filteredItems]);
  const targetTotals = useMemo(() => {
    if (!suggestion) return null;
    const target = suggestion.target;
    const unit = target.unit.trim().toLocaleLowerCase('vi');
    const length = parseMeterInput(target.length);
    const width = parseMeterInput(target.width);
    const quantity = Number(target.quantity);
    if (!(quantity > 0)) return { meters: null, area: null };
    const meters = unit === 'm' || unit === 'm dài' ? quantity
      : (unit === 'tấm' || unit === 'cuộn') && length ? quantity * length : null;
    return { meters, area: meters !== null && width ? meters * width : null };
  }, [suggestion]);
  const plan = useMemo(() => {
    if (!suggestion || mode !== 'picker' || loading || error) return null;
    const byCode = suggestion.reservedByCode || {};
    const reserved = new Map<string, number>();
    for (const item of items) {
      const qty = byCode[item.maSp.trim().toLocaleLowerCase('vi')];
      if (qty > 0) reserved.set(item.key, qty);
    }
    return planCutSources(
      suggestion.target,
      items.map(item => ({ key: item.key, row: item.raw, region: item.region })),
      { ...suggestion.options, reserved }
    );
  }, [suggestion, mode, items, loading, error]);
  const applyPlan = () => {
    if (!plan || !onPickStockRows || !plan.allocations.length) return;
    const byKey = new Map(items.map(item => [item.key, item]));
    const picked = plan.allocations.map(a => byKey.get(a.key)).filter((item): item is SourceStockItem => Boolean(item));
    onPickStockRows(picked, Object.fromEntries(plan.allocations.map(a => [a.key, a.sheets])));
  };
  useEffect(() => setVisibleCount(200), [query, selectedKho, onlyPositive, items]);
  const shownItems = filteredItems.slice(0, visibleCount);
  const selectedItems = filteredItems.filter(item => selectedKeys.has(item.key));
  const hasActionCol = Boolean(
    (mode === 'picker' && onPickStockRow && !onPickStockRows) || (mode === 'view' && onCreateDraftFromStock)
  );

  return (
    <div className="space-y-3" data-source-stock-lookup={mode}>
      <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[auto_auto_minmax(12rem,1fr)_minmax(14rem,1.4fr)_auto_auto] xl:items-end">
          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
              Từ ngày
            </span>
            <VnCalendarPicker value={fromDate} onChange={setFromDate} />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
              Đến ngày
            </span>
            <VnCalendarPicker value={toDate} onChange={setToDate} />
          </div>

          <label className="space-y-1">
            <span className="flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-zinc-500">
              <Warehouse className="h-3.5 w-3.5" /> Kho
            </span>
            <select
              aria-label="Lọc kho tồn nguồn"
              value={selectedKho}
              onChange={e => setSelectedKho(e.target.value)}
              className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
            >
              <option value="">Tất cả kho</option>
              {warehouseOptions.map(kho => (
                <option key={kho} value={kho}>
                  {kho}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-zinc-500">
              <Search className="h-3.5 w-3.5" /> Tìm SP nguồn (mã / tên / kho)
            </span>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Mã hàng, mã gốc, tên sản phẩm..."
              className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
            />
          </label>

          <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-bold text-zinc-700">
            <input
              type="checkbox"
              checked={onlyPositive}
              onChange={e => setOnlyPositive(e.target.checked)}
              className="h-4 w-4 accent-[#ef1b2d]"
            />
            <span>Chỉ hiện tồn &gt; 0</span>
          </label>

          <button
            type="button"
            disabled={loading}
            onClick={reload}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-xs font-black text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới tồn
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2.5 text-xs">
          <span className="rounded-md bg-zinc-100 px-2.5 py-1 font-bold text-zinc-700">
            Kỳ: {formatDateVN(fromDate)} – {formatDateVN(toDate)}
          </span>
          <span className="rounded-md bg-zinc-100 px-2.5 py-1 font-bold text-zinc-800">
            {summary.rowCount} dòng khớp
          </span>
          {mode === 'picker' && onPickStockRows && <button type="button" disabled={selectedItems.length === 0} onClick={() => onPickStockRows(selectedItems)} className="rounded-lg bg-[#ef1b2d] px-3 py-2 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-50">Chọn {selectedItems.length} nguồn</button>}
          <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-black text-emerald-900">
            Tổng tồn SL: {fmtNum(summary.totalSl)}
          </span>
          <span className="rounded-md bg-sky-50 px-2.5 py-1 font-black text-sky-900">
            Tổng tồn mét: {fmtNum(summary.totalMeters)} m
            {summary.rowsMissingMeters > 0 ? ` (${summary.rowsMissingMeters} dòng thiếu m/ĐV)` : ''}
          </span>
          <span className="rounded-md bg-zinc-100 px-2.5 py-1 font-bold text-zinc-700">
            Tổng m²: {fmtNum(summary.totalM2)} · Tổng kg: {fmtNum(summary.totalKg)}
          </span>
        </div>
      </div>

      {plan ? (
        <div
          data-cut-source-plan={plan.status}
          className={`rounded-2xl border p-3.5 shadow-sm ${plan.status === 'short' ? 'border-amber-300 bg-amber-50' : plan.allocations.length ? 'border-emerald-200 bg-emerald-50/60' : 'border-zinc-200 bg-white'}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-zinc-600">Gợi ý tấm nguồn tự động</p>
              {suggestion && <p className="mt-0.5 text-xs font-semibold text-zinc-600">SP đích: {suggestion.target.productionName || suggestion.target.originCode} · {cutTargetSummary(suggestion.target)}</p>}
              {targetTotals && <p className="mt-1 text-xs font-bold text-sky-800">Đích cần: {targetTotals.area === null ? 'chưa xác định m²' : `${fmtNum(targetTotals.area)} m²`} · {targetTotals.meters === null ? 'chưa xác định mét dài' : `${fmtNum(targetTotals.meters)} m dài`}</p>}
              <p className="mt-0.5 text-xs font-bold text-zinc-900">{plan.summary}</p>
            </div>
            <button
              type="button"
              disabled={!plan.allocations.length}
              onClick={applyPlan}
              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Dùng phương án gợi ý ({plan.allocations.length} nguồn)
            </button>
          </div>
          {plan.allocations.length ? (
            <ul className="mt-2 space-y-1">
              {plan.allocations.map(a => (
                <li key={a.key} className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-800">
                  <span className="font-mono font-black">{String(a.row.ma_sp)}</span> · {String(a.row.ten_kho || 'Chưa phân kho')}{a.region ? ` · ${a.region}` : ''} · tồn {a.available} — {a.note}
                </li>
              ))}
            </ul>
          ) : null}
          {plan.warnings.map(w => <p key={w} className="mt-1 text-[11px] font-semibold text-amber-900">{w}</p>)}
          {Object.keys(plan.skipped).length ? (
            <p className="mt-1 text-[10px] font-semibold text-zinc-500">
              Đã loại: {Object.entries(plan.skipped).map(([k, n]) => `${n} dòng ${k}`).join(', ')}.
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            {error}
          </span>
          <button
            type="button"
            onClick={reload}
            className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-black text-red-700 hover:bg-red-50"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-2 px-4 py-10 text-xs font-bold text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#ef1b2d]" />
            Đang tải tồn cuối sản phẩm nguồn…
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs font-bold text-zinc-400">
            {error
              ? 'Không có dữ liệu do lỗi tải tồn kho.'
              : 'Không có sản phẩm nguồn phù hợp bộ lọc trong kỳ đã chọn.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                <tr>
                  {mode === 'picker' && onPickStockRows && <th className="px-3 py-2.5"><input type="checkbox" aria-label="Chọn các nguồn đang hiển thị" checked={shownItems.length > 0 && shownItems.every(item => selectedKeys.has(item.key))} onChange={event => setSelectedKeys(prev => { const next = new Set(prev); shownItems.forEach(item => event.target.checked ? next.add(item.key) : next.delete(item.key)); return next; })} /></th>}
                  <th className="px-3 py-2.5">Kho</th>
                  <th className="px-3 py-2.5">Mã SP</th>
                  <th className="px-3 py-2.5">Mã AMIS</th>
                  <th className="px-3 py-2.5">Tên sản phẩm &amp; quy cách</th>
                  <th className="px-3 py-2.5">Hệ số 1 SP</th>
                  <th className="px-3 py-2.5">ĐVT</th>
                  <th className="px-3 py-2.5 text-right">Tồn cuối (SL)</th>
                  <th className="px-3 py-2.5 text-right">Mét / ĐV</th>
                  <th className="px-3 py-2.5 text-right">Tổng mét tồn</th>
                  <th className="px-3 py-2.5 text-right">m² tồn</th>
                  <th className="px-3 py-2.5 text-right">kg tồn</th>
                  {hasActionCol ? <th className="px-3 py-2.5 text-right">Chọn nguồn</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredItems.slice(0, visibleCount).map((item, idx) => (
                  <tr key={`${item.key}::${idx}`} className="hover:bg-zinc-50/70">
                    {mode === 'picker' && onPickStockRows && <td className="px-3 py-2"><input type="checkbox" aria-label={`Chọn nguồn ${item.maSp} ${item.productionName || item.tenSp} ${item.tenKho || item.region || ''}`} checked={selectedKeys.has(item.key)} onChange={event => setSelectedKeys(prev => { const next = new Set(prev); if (event.target.checked) next.add(item.key); else next.delete(item.key); return next; })} /></td>}
                    <td className="px-3 py-2 font-bold text-zinc-800">{item.tenKho || '—'}<div className="text-[10px] text-zinc-500">{item.region}</div></td>
                    <td className="px-3 py-2">
                      <div className="font-mono font-bold text-zinc-950">{item.maSp || '—'}</div>
                      {item.isVariant ? (
                        <span className="mt-0.5 inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                          Gốc: {item.maSpCu}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 font-mono font-bold text-zinc-950">{item.maAmis || '—'}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-zinc-900">{item.tenSp || '—'}</div>
                      {item.productionName && <div className="text-[11px] text-zinc-600">{item.productionName}</div>}
                      <div className="mt-0.5 text-[11px] font-semibold text-zinc-500">
                        {[item.nhomVthh, item.doLi, item.doDayM, item.doDaiM]
                          .filter(Boolean)
                          .join(' · ') || 'Chưa có thông số quy cách'}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[11px] font-semibold text-zinc-600 tabular-nums">
                      <div>{item.kgPerUnit > 0 ? `${fmtNum(item.kgPerUnit)} kg` : '— kg'}</div>
                      <div>
                        {item.m2PerUnit > 0 ? `${fmtNum(item.m2PerUnit)} m²` : '— m²'} ·{' '}
                        {item.mDaiPerUnit !== null ? `${fmtNum(item.mDaiPerUnit)} m` : '— m'}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-semibold text-zinc-700">{item.donVi}</td>
                    <td
                      className={`px-3 py-2 text-right font-black tabular-nums ${
                        item.tonCuoiSl > 0
                          ? 'text-emerald-800'
                          : item.tonCuoiSl < 0
                            ? 'text-rose-700'
                            : 'text-zinc-400'
                      }`}
                    >
                      {fmtNum(item.tonCuoiSl)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-zinc-700">
                      {item.mDaiPerUnit !== null ? `${fmtNum(item.mDaiPerUnit)} m` : 'Thiếu'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {item.tonCuoiMeters !== null ? (
                        <div className="inline-flex items-center justify-end gap-1">
                          <span className="font-black tabular-nums text-sky-900">
                            {fmtNum(item.tonCuoiMeters)} m
                          </span>
                          <span
                            className={`rounded px-1 py-0.5 text-[9px] font-black ${
                              item.totalMetersSource === 'ledger'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {item.totalMetersSource === 'ledger' ? 'Sổ' : 'SL×m'}
                          </span>
                        </div>
                      ) : (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-900">
                          Thiếu m
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-zinc-700">
                      {fmtNum(item.tonCuoiM2)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-zinc-700">
                      {fmtNum(item.tonCuoiKg)}
                    </td>
                    {hasActionCol ? (
                      <td className="px-3 py-2 text-right">
                        {mode === 'picker' && onPickStockRow && !onPickStockRows ? (
                          <button
                            type="button"
                            onClick={() => onPickStockRow(item)}
                            disabled={!item.tenKho || item.tonCuoiSl <= 0}
                            title={!item.tenKho || item.tonCuoiSl <= 0 ? 'Cần có tồn dương tại kho để chọn nguồn.' : undefined}
                            className="rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-black text-sky-900 hover:bg-sky-100"
                          >
                            Chọn làm nguồn
                          </button>
                        ) : mode === 'view' && onCreateDraftFromStock ? (
                          <button
                            type="button"
                            onClick={() => onCreateDraftFromStock(item)}
                            disabled={!item.tenKho || item.tonCuoiSl <= 0}
                            title={!item.tenKho || item.tonCuoiSl <= 0 ? 'Cần có tồn dương tại kho để tạo lệnh.' : undefined}
                            className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-black text-emerald-900 hover:bg-emerald-100"
                          >
                            Lập lệnh nháp
                          </button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filteredItems.length > visibleCount && <button type="button" onClick={() => setVisibleCount(value => value + 200)} className="w-full border-t border-zinc-200 p-3 text-xs font-bold text-sky-700">Xem thêm ({filteredItems.length - visibleCount} dòng)</button>}
      </section>
    </div>
  );
}
