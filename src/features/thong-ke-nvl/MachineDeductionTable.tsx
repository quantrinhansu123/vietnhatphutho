import React from 'react';
import { formatQty } from '../../utils';

export type MachineDeductionRow = {
  slipId: string;
  ngay: string;
  /** Số TTM. */
  maPhieu: string;
  receiptCode: string;
  oldCodes: string[];
  reason: string;
  may: string;
  unit: string;
  slNhap: number;
};

type Props = {
  rows: MachineDeductionRow[];
  onOpen: (slipId: string) => void;
  sort: (a: MachineDeductionRow, b: MachineDeductionRow) => number;
};

const formatDate = (iso: string) => iso.split('-').reverse().join('/');

/** Phần trừ tồn máy của các phiếu nhập từ máy: mỗi phiếu một dòng, không phải phiếu xuất kho. */
export function MachineDeductionTable({ rows, onOpen, sort }: Props) {
  const groups = new Map<string, MachineDeductionRow[]>();
  rows.forEach(row => groups.set(row.slipId, [...(groups.get(row.slipId) || []), row]));
  const slips = [...groups.values()].map(items => {
    const quantities = new Map<string, number>();
    items.forEach(row => {
      const unit = row.unit || 'Không rõ ĐVT';
      quantities.set(unit, (quantities.get(unit) || 0) + row.slNhap);
    });
    return { ...items[0], lineCount: items.length, quantities: [...quantities], may: [...new Set(items.map(row => row.may).filter(Boolean))].join(', ') };
  }).sort(sort);
  const cell = 'border-b border-zinc-100 px-2 py-1.5 align-middle';
  return (
    <section aria-label="Trừ tồn máy" className="min-w-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <p className="border-b border-zinc-200 px-3 py-2 text-xs text-zinc-600">Khi nhập lại từ máy về kho, số lượng này được trừ khỏi tồn máy. Không phải phiếu xuất kho và không trừ tồn kho.</p>
      <div className="max-h-[min(70vh,52rem)] overflow-auto">
        <table className="w-max min-w-full border-collapse text-xs text-zinc-900">
          <thead className="sticky top-0 z-20 shadow-[0_1px_0_0_rgb(212_212_216)]">
            <tr>
              {['Ngày', 'Số trừ tồn máy', 'Theo phiếu nhập', 'Lý do', 'Số dòng NVL', 'Máy', 'SL trừ theo ĐVT'].map((label, index) => (
                <th key={label} scope="col" className={`whitespace-nowrap border-b border-zinc-200 bg-zinc-50 px-2.5 py-2 text-[11px] font-bold ${index === 4 || index === 6 ? 'text-right' : 'text-left'}`}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slips.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center font-semibold text-zinc-400">Chưa có phần trừ tồn máy trong kỳ.</td></tr>
            ) : slips.map(row => (
              <tr key={row.slipId} className="bg-white hover:bg-zinc-50">
                <td className={`${cell} whitespace-nowrap`}>{formatDate(row.ngay)}</td>
                <td className={`${cell} whitespace-nowrap font-semibold`}>
                  {row.maPhieu}
                  {row.oldCodes.length > 0 && <div className="text-[11px] font-normal text-zinc-500">Số cũ {row.oldCodes.join(', ')}</div>}
                </td>
                <td className={`${cell} whitespace-nowrap`}>
                  <button type="button" title="Xem các NVL trong phiếu" onClick={() => onOpen(row.slipId)} className="cursor-pointer font-semibold text-[#ef1b2d] hover:underline">{row.receiptCode}</button>
                </td>
                <td className={`${cell} min-w-[180px] max-w-[320px] whitespace-pre-wrap break-words`}>{row.reason || '—'}</td>
                <td className={`${cell} text-right tabular-nums`}>{row.lineCount}</td>
                <td className={`${cell} whitespace-nowrap`}>{row.may || '—'}</td>
                <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>{row.quantities.map(([unit, qty]) => <div key={unit}>{formatQty(qty)} {unit}</div>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
