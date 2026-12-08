import React from 'react';
import { formatMeterNumber } from './meterSummary';

/** Một dòng thành phẩm đích (gộp theo SP đơn). */
export interface FinishedProductRow {
  key: string;
  /** Số thứ tự dòng sản phẩm đích trên form. */
  no: number;
  code: string;
  name: string;
  width: string;
  length: string;
  qty: number;
  unit: string;
  m2: number;
  kg: number;
}

/** Một dòng vật tư cắt ra cho đơn đích. */
export interface CutMaterialRow {
  key: string;
  /** Số thứ tự dòng sản phẩm đích trên form. */
  no: number;
  sourceCode: string;
  /** Số tấm nguồn đem cắt. */
  sourceSheets: number;
  name: string;
  width: string;
  length: string;
  qty: number;
  unit: string;
  m2: number;
  kg: number;
}

/** Một dòng vật tư thừa sau khi cắt (tách riêng khỏi vật tư cắt). */
export interface LeftoverMaterialRow {
  key: string;
  no: number;
  sourceCode: string;
  kind: 'Phần thừa' | 'Đuôi' | 'Cắt dư';
  name: string;
  width: string;
  length: string;
  qty: number;
  unit: string;
  m2: number;
  kg: number;
}

const fmt = (value: number) => formatMeterNumber(value);
const thClass = 'border-b border-zinc-200 bg-zinc-100 px-2.5 py-2 text-left text-[12px] font-black uppercase tracking-wider text-zinc-600';
const tdClass = 'border-b border-zinc-100 px-2.5 py-2 align-top text-[14px] leading-5 text-zinc-700';
const thMainClass = 'border-b border-zinc-200 bg-zinc-100 px-3 py-2.5 text-left text-[13px] font-black uppercase tracking-wider text-zinc-600';
const tdMainClass = 'border-b border-zinc-100 px-3 py-2.5 align-top text-[15px] leading-6 text-zinc-700';

function Totals({
  qty,
  m2,
  kg,
  colSpan = 5,
  cellClass = tdClass
}: {
  qty: number;
  m2: number;
  kg: number;
  colSpan?: number;
  cellClass?: string;
}) {
  return (
    <tr className="bg-zinc-50 font-black text-zinc-900">
      <td className={cellClass} colSpan={colSpan}>Tổng</td>
      <td className={`${cellClass} tabular-nums`}>{fmt(qty)}</td>
      <td className={`${cellClass} tabular-nums`}>{fmt(m2)}</td>
      <td className={`${cellClass} tabular-nums`}>{fmt(kg)}</td>
    </tr>
  );
}

export function CutMaterialTables({
  finished,
  cut,
  leftover
}: {
  finished: FinishedProductRow[];
  cut: CutMaterialRow[];
  leftover: LeftoverMaterialRow[];
}) {
  if (!finished.length && !cut.length && !leftover.length) return null;
  const sum = (rows: Array<{ qty: number; m2: number; kg: number }>) => ({
    qty: rows.reduce((total, row) => total + row.qty, 0),
    m2: rows.reduce((total, row) => total + row.m2, 0),
    kg: rows.reduce((total, row) => total + row.kg, 0)
  });
  const finishedTotal = sum(finished);
  const cutTotal = sum(cut);
  const leftoverTotal = sum(leftover);
  return (
    <section className="overflow-hidden rounded-xl border border-emerald-200 bg-white shadow-sm" data-cut-material-tables>
      <div className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50 px-3 py-2">
        <span className="rounded-md bg-emerald-600 px-2.5 py-1 text-[13px] font-black uppercase tracking-wider text-white">
          Bảng vật tư cắt
        </span>
        <span className="text-sm font-bold text-emerald-900">Theo từng nguồn · gồm thành phẩm và vật tư thừa</span>
      </div>

      {cut.length === 0 ? (
        <p className="px-3 py-4 text-center text-sm font-bold text-zinc-400">Chưa có vật tư cắt</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr>
                <th className={`${thMainClass} w-10`}>#</th>
                <th className={thMainClass}>Tên vật tư cắt</th>
                <th className={thMainClass}>Khổ</th>
                <th className={thMainClass}>Dài</th>
                <th className={thMainClass}>Từ nguồn</th>
                <th className={thMainClass}>Số lượng</th>
                <th className={thMainClass}>m²</th>
                <th className={thMainClass}>Kg</th>
              </tr>
            </thead>
            <tbody>
              {cut.map(row => (
                <tr key={row.key} className="bg-white">
                  <td className={`${tdMainClass} font-black text-zinc-500`}>{row.no}</td>
                  <td className={`${tdMainClass} font-bold text-zinc-900`}>{row.name}</td>
                  <td className={`${tdMainClass} whitespace-nowrap tabular-nums`}>{row.width || '—'}</td>
                  <td className={`${tdMainClass} whitespace-nowrap tabular-nums`}>{row.length || '—'}</td>
                  <td className={tdMainClass}>
                    <div className="font-bold text-zinc-800">{row.sourceCode || '—'}</div>
                      <div className="text-[13px] font-semibold text-zinc-500">{fmt(row.sourceSheets)} tấm</div>
                  </td>
                  <td className={`${tdMainClass} whitespace-nowrap font-black tabular-nums text-emerald-800`}>
                    {fmt(row.qty)} {row.unit}
                  </td>
                  <td className={`${tdMainClass} whitespace-nowrap tabular-nums`}>{fmt(row.m2)}</td>
                  <td className={`${tdMainClass} whitespace-nowrap tabular-nums`}>{fmt(row.kg)}</td>
                </tr>
              ))}
              <Totals {...cutTotal} cellClass={tdMainClass} />
            </tbody>
          </table>
        </div>
      )}

      <div className="grid gap-3 border-t border-emerald-100 bg-zinc-50/80 p-3 lg:grid-cols-2">
        <div className="overflow-hidden rounded-lg border border-sky-200 bg-white">
          <div className="flex items-center gap-2 border-b border-sky-100 bg-sky-50 px-2.5 py-2">
            <span className="rounded bg-sky-600 px-2 py-0.5 text-[12px] font-black uppercase tracking-wider text-white">
              Thành phẩm
            </span>
            <span className="text-[13px] font-bold text-sky-900">Nhập kho theo đơn đích</span>
          </div>
          {finished.length === 0 ? (
            <p className="px-2.5 py-3 text-center text-[13px] font-bold text-zinc-400">Chưa có thành phẩm</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse">
                <thead>
                  <tr>
                    <th className={`${thClass} w-8`}>#</th>
                    <th className={thClass}>Tên thành phẩm</th>
                    <th className={thClass}>Khổ</th>
                    <th className={thClass}>Dài</th>
                    <th className={thClass}>Mã SP</th>
                    <th className={thClass}>SL</th>
                    <th className={thClass}>m²</th>
                    <th className={thClass}>Kg</th>
                  </tr>
                </thead>
                <tbody>
                  {finished.map(row => (
                    <tr key={row.key} className="bg-white">
                      <td className={`${tdClass} font-black text-zinc-500`}>{row.no}</td>
                      <td className={`${tdClass} font-bold text-zinc-900`}>{row.name}</td>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{row.width || '—'}</td>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{row.length || '—'}</td>
                      <td className={`${tdClass} font-mono text-[13px] font-semibold text-zinc-600`}>
                        {row.code || '—'}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap font-black tabular-nums text-sky-800`}>
                        {fmt(row.qty)} {row.unit}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{fmt(row.m2)}</td>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{fmt(row.kg)}</td>
                    </tr>
                  ))}
                  <Totals {...finishedTotal} />
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-lg border border-amber-200 bg-white">
          <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-2.5 py-2">
            <span className="rounded bg-amber-600 px-2 py-0.5 text-[12px] font-black uppercase tracking-wider text-white">
              Vật tư thừa
            </span>
            <span className="text-[13px] font-bold text-amber-900">Phần thừa / đuôi là phế</span>
          </div>
          {leftover.length === 0 ? (
            <p className="px-2.5 py-3 text-center text-[13px] font-bold text-zinc-400">Không có vật tư thừa</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse">
                <thead>
                  <tr>
                    <th className={`${thClass} w-8`}>#</th>
                    <th className={thClass}>Tên vật tư thừa</th>
                    <th className={thClass}>Khổ</th>
                    <th className={thClass}>Dài</th>
                    <th className={thClass}>Loại / Nguồn</th>
                    <th className={thClass}>SL</th>
                    <th className={thClass}>m²</th>
                    <th className={thClass}>Kg</th>
                  </tr>
                </thead>
                <tbody>
                  {leftover.map(row => (
                    <tr key={row.key} className="bg-white">
                      <td className={`${tdClass} font-black text-zinc-500`}>{row.no}</td>
                      <td className={`${tdClass} font-bold text-zinc-900`}>
                        {row.kind !== 'Cắt dư' ? (
                          <span className="mr-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-black uppercase text-white">Phế</span>
                        ) : null}
                        {row.name}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{row.width || '—'}</td>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{row.length || '—'}</td>
                      <td className={tdClass}>
                        <span className="rounded-full border border-amber-300 bg-amber-100 px-2 text-[12px] font-black leading-5 text-amber-900">
                          {row.kind}
                        </span>
                        <div className="mt-0.5 text-[13px] font-semibold text-zinc-500">{row.sourceCode || '—'}</div>
                      </td>
                      <td className={`${tdClass} whitespace-nowrap font-black tabular-nums text-amber-800`}>
                        {fmt(row.qty)} {row.unit}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{fmt(row.m2)}</td>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{fmt(row.kg)}</td>
                    </tr>
                  ))}
                  <Totals {...leftoverTotal} />
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
