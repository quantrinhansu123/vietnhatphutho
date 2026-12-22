import { NvlGroupCode } from '../../components/NvlGroupCode';
import React, { useEffect, useMemo, useState } from 'react';
import type { ProductionPlanLine } from './index';
import { shiftNamesMatch } from '../../utils/shiftSettings';
import { buildMaterialsByMachineAndOrder } from './soTronMaterials';

type Props = {
  /** Ngày kế hoạch ISO YYYY-MM-DD. */
  date: string;
  lines: ProductionPlanLine[];
  /** Ca đang lọc; rỗng = mọi ca. */
  shifts: string[];
};

const cell = 'border-b border-zinc-200 px-3 py-2 text-left align-top';
const fmtKg = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const fmtDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso;

/** Nguyên vật liệu theo Máy → Lệnh SX, đọc từ sổ trộn (`GET /api/so-tron?ngay=`). */
export function MaterialsView({ date, lines, shifts }: Props) {
  const [payload, setPayload] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!date) { setPayload(null); return; }
    let cancelled = false;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const res = await fetch(`/api/so-tron?ngay=${encodeURIComponent(date)}&limit=300`);
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) { setError((data as { error?: string })?.error || 'Không tải được sổ trộn.'); setPayload(null); }
        else setPayload(data);
      } catch {
        if (!cancelled) { setError('Không tải được sổ trộn.'); setPayload(null); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [date]);

  const orderCodes = useMemo(
    () => [...new Set(lines.filter(line => line.nguon !== 'ke_hoach_cv').map(line => line.code.trim()).filter(Boolean))],
    [lines]
  );
  const groups = useMemo(() => buildMaterialsByMachineAndOrder(
    payload, orderCodes,
    shifts.length ? ca => shifts.some(shift => shiftNamesMatch(ca, shift)) : undefined
  ), [payload, orderCodes, shifts]);

  if (loading) return <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm font-semibold text-zinc-500">Đang tải sổ trộn…</p>;
  if (error) return <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{error}</p>;
  if (!orderCodes.length) return <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm font-semibold text-zinc-500">Chưa có lệnh SX nào được chọn trong kế hoạch.</p>;
  if (!groups.length) return <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm font-semibold text-zinc-500">Ngày {fmtDate(date)} chưa có sổ trộn nào cho các lệnh SX đã chọn.</p>;

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500">Nguồn: sổ trộn ngày {fmtDate(date)} (máy, ca, lệnh SX và số kg NVL thực tế đã ghi). Chỉ hiện các lệnh có trong kế hoạch này.</p>
      {groups.map(group => (
        <section key={group.machineKey} className="overflow-hidden rounded-xl border border-zinc-200">
          <h3 className="bg-zinc-100 px-3 py-2 text-sm font-black text-zinc-900">
            Máy: {group.machineLabel}{group.shifts.length ? ` · Ca: ${group.shifts.join(', ')}` : ''}
          </h3>
          {group.orders.map(order => (
            <div key={order.maLenh} className="border-t border-zinc-200">
              <p className="bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900">Lệnh SX: {order.maLenh}</p>
              {order.materials.length === 0 ? (
                <p className="px-3 py-3 text-xs font-semibold text-zinc-500">Sổ trộn chưa ghi nguyên vật liệu cho lệnh này.</p>
              ) : (
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="bg-white text-xs text-zinc-600"><tr>
                    <th className={cell}>Mã NVL</th><th className={cell}>Tên NVL</th>
                    <th className={`${cell} text-right`}>Sử dụng</th><th className={cell}>ĐVT</th><th className={cell}>Ca</th>
                  </tr></thead>
                  <tbody>
                    {order.materials.map(item => (
                      <tr key={item.key}>
                        <td className={`${cell} font-semibold`}><NvlGroupCode code={item.maNvl} name={item.tenNvl} empty="-" /></td>
                        <td className={cell}>{item.tenNvl || '-'}</td>
                        <td className={`${cell} text-right tabular-nums`}>{fmtKg(item.tong)}</td>
                        <td className={cell}>{item.dvt}</td>
                        <td className={cell}>{item.shifts.join(', ') || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
