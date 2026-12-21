import { Fragment } from 'react';
import { formatQty, formatMoney } from '../../utils';
import type { ThanhPhamStockRow, ThanhPhamStockMetric } from './ThanhPhamStockPanel';
import { resolveSlipRoute } from './slipRoute';

type Unit = 'Tấm' | 'Cuộn' | 'kg' | 'm dài' | 'm²';
type Movement = NonNullable<ThanhPhamStockRow['movement_details']>[number];
export type StockLedgerColumn = { side: 'nhap' | 'xuat'; label: string; money?: boolean; value: (item: Movement) => number };
export function StockMovementTable({ row, from, to, units, movementQuantity, metricQuantity, detailColumns, onClose }: {
  row: ThanhPhamStockRow; from: string; to: string; units: readonly Unit[];
  movementQuantity: (item: Movement, unit: Unit) => number;
  metricQuantity: (metric: ThanhPhamStockMetric, unit: Unit) => number | undefined;
  detailColumns?: StockLedgerColumn[];
  onClose: () => void;
}) {
  const rows = [...(row.movement_details || [])].sort((a, b) => String(a.ngay_phieu || '').localeCompare(String(b.ngay_phieu || '')) || String(a.ma_phieu || '').localeCompare(String(b.ma_phieu || '')));
  const cell = 'border-b border-r border-slate-200 px-4 py-3 align-middle';
  const balances = units.map(unit => metricQuantity(row.ton_dau, unit) ?? 0);
  const inColumns = detailColumns?.filter(column => column.side === 'nhap');
  const outColumns = detailColumns?.filter(column => column.side === 'xuat');
  const inCount = inColumns ? inColumns.length : units.length;
  const outCount = outColumns ? outColumns.length : units.length;
  const inbound = Array(inCount).fill(0) as number[];
  const outbound = Array(outCount).fill(0) as number[];
  const cells = (values: readonly (number | null | undefined)[], columns?: StockLedgerColumn[]) => values.map((value, index) => <td key={index} className={`${cell} text-right font-mono tabular-nums`}>{value == null ? '' : columns?.[index]?.money ? formatMoney(value, 0) : formatQty(value)}</td>);
  const blanks = (count: number) => cells(Array(count).fill(null));
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-label="Tổng hợp nhập xuất tồn" className="flex max-h-[94vh] w-full max-w-[96vw] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl" onClick={event => event.stopPropagation()}>
      <header className="flex shrink-0 items-start justify-between gap-5 border-b border-slate-200 bg-slate-50/70 px-6 py-5"><div className="min-w-0">
        <h2 className="text-xl font-black">Tổng hợp nhập - xuất - tồn</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2"><span className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-mono text-sm font-black text-sky-800">{row.ma_sp}</span><p className="text-sm font-semibold leading-6 text-slate-700">{row.ten_san_xuat || row.ten_sp}</p></div>
        <p className="mt-1 text-sm text-zinc-600">{row.ten_kho} · {from.split('-').reverse().join('/')} – {to.split('-').reverse().join('/')} · ĐVT: {row.don_vi || '—'}</p>
      </div><button type="button" onClick={onClose} className="shrink-0 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600">Đóng</button></header>
      <div className="min-h-0 overflow-auto"><table className="table-fixed border-separate border-spacing-0 text-[13px]" style={{ width: 790 + (inCount + outCount + units.length) * 140, minWidth: 790 + (inCount + outCount + units.length) * 140 }}>
        <colgroup><col style={{ width: 190 }} /><col style={{ width: 130 }} /><col style={{ width: 330 }} /><col style={{ width: 140 }} />{Array.from({ length: inCount + outCount + units.length }, (_, i) => <col key={i} style={{ width: 140 }} />)}</colgroup>
        <thead className="sticky top-0 z-20 text-center text-xs text-slate-700"><tr>
          {['Mã phiếu', 'Ngày phiếu', 'Diễn giải', 'Đơn giá'].map((label, index) => <th key={label} rowSpan={2} className={`${cell} bg-slate-100 whitespace-nowrap ${index < 2 ? 'sticky z-30' : ''}`} style={index < 2 ? { left: index === 0 ? 0 : 190 } : undefined}>{label}</th>)}
          {['Nhập', 'Xuất', 'Tồn'].map((label, i) => [inCount, outCount, units.length][i] > 0 ? <th key={label} colSpan={[inCount, outCount, units.length][i]} className={`${cell} py-2.5 font-black ${i === 0 ? 'bg-emerald-100 text-emerald-900' : i === 1 ? 'bg-rose-100 text-rose-900' : 'bg-sky-100 text-sky-900'}`}>{label}</th> : null)}
        </tr><tr>{['Nhập', 'Xuất', 'Tồn'].map((label, i) => <Fragment key={label}>{(i === 0 && inColumns ? inColumns.map(column => column.label) : i === 1 && outColumns ? outColumns.map(column => column.label) : units).map((label, index) => <th key={index} className={`${cell} py-2 leading-5 ${i === 0 ? 'bg-emerald-50' : i === 1 ? 'bg-rose-50' : 'bg-sky-50'}`}>{label}</th>)}</Fragment>)}</tr></thead>
        <tbody>
          <tr className="bg-zinc-50 font-bold"><td colSpan={2} className={`${cell} sticky left-0 z-10 bg-zinc-50`}>Tồn đầu kỳ</td><td colSpan={2} className={cell} />{blanks(inCount)}{blanks(outCount)}{cells(balances)}</tr>
          {rows.map((item, index) => {
            const out = String(item.loai_phieu || '').trim().toLowerCase() === 'xuat';
            const quantities = units.map((unit, i) => {
              const quantity = movementQuantity(item, unit);
              balances[i] += out ? -quantity : quantity;
              return quantity;
            });
            const inValues = out ? Array(inCount).fill(null) : inColumns ? inColumns.map(column => column.value(item)) : quantities;
            const outValues = out ? outColumns ? outColumns.map(column => column.value(item)) : quantities : Array(outCount).fill(null);
            inValues.forEach((value, i) => { inbound[i] += value || 0; });
            outValues.forEach((value, i) => { outbound[i] += value || 0; });
            const route = resolveSlipRoute(item);
            return <tr key={`${item.id || index}-${index}`} className={`group ${index % 2 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-sky-50/60`}>
              <td className={`${cell} sticky left-0 z-10 whitespace-nowrap bg-white font-bold text-sky-800 group-hover:bg-sky-50`}>{item.ma_phieu || '—'}</td>
              <td className={`${cell} sticky left-[190px] z-10 whitespace-nowrap bg-white shadow-[2px_0_3px_#0f172a0d] group-hover:bg-sky-50`}>{item.ngay_phieu?.slice(0, 10).split('-').reverse().join('/') || '—'}</td>
              <td className={`${cell} break-words leading-6 text-slate-600`}>{[item.loai_nhap_kho || item.ly_do || (out ? 'Xuất kho' : 'Nhập kho'), route.summary, item.khach_hang].filter(Boolean).join(' · ')}</td>
              <td className={`${cell} text-right font-mono tabular-nums`}>{item.don_gia == null ? '—' : formatMoney(item.don_gia, 2)}</td>
              {cells(inValues, inColumns)}{cells(outValues, outColumns)}{cells(balances)}
            </tr>;
          })}
          <tr className="sticky bottom-0 z-20 bg-slate-100 font-black text-slate-900 shadow-[0_-2px_6px_#0f172a0d]"><td colSpan={2} className={`${cell} sticky left-0 z-30 bg-slate-100`}>Tổng cộng</td><td colSpan={2} className={`${cell} bg-slate-100`} />{cells(inbound, inColumns)}{cells(outbound, outColumns)}{cells(balances)}</tr>
        </tbody>
      </table></div>
    </section>
  </div>;
}
