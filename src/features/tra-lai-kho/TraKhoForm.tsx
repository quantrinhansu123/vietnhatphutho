import React, { useState } from 'react';
import { Loader2, Undo2 } from 'lucide-react';
import { NvlGroupCode } from '../../components/NvlGroupCode';
import { showAppToast } from '../../lib/appToast';
import { parseSlipNumber } from '../so-tron/parseSlipNumber';
import { callTraKho, formatDateVN, formatKg } from './RequestList';
import { LOAI_NHAP_LAI, type TraKhoSourceLine } from './logic';

export type TraKhoSource = { so_tron: { id: string; ngay: string; ca: string } | null; lines: TraKhoSourceLine[]; phan_xuong: string };
type Draft = Record<string, { checked: boolean; qty: string; kho: string }>;

export const field = 'h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 text-sm font-semibold text-zinc-800';

/** Chọn số lượng, kho nhận rồi gửi yêu cầu trả kho. `chiMa`: chỉ hiện các NVL đã tích sẵn ở Sổ trộn, điền đủ số còn lại, không hỏi thời điểm trả và loại sản xuất. */
export function TraKhoForm({ machine, source, userName, canEdit, chiMa, onSent }: {
  key?: React.Key;
  machine: string;
  source: TraKhoSource;
  userName: string;
  canEdit: boolean;
  chiMa?: string[];
  onSent: () => void;
}) {
  const lines = chiMa ? source.lines.filter(line => chiMa.includes(line.ma_nvl)) : source.lines;
  const [draft, setDraft] = useState<Draft>(() => Object.fromEntries((chiMa ? lines : [])
    .filter(line => line.con_lai > 0 && line.kho.length)
    .map(line => [line.ma_nvl, { checked: true, qty: formatKg(line.con_lai), kho: line.kho[0].kho }])));
  const [loaiNhap, setLoaiNhap] = useState('');
  const [phanXuong, setPhanXuong] = useState(source.phan_xuong);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const rowOf = (line: TraKhoSourceLine) => draft[line.ma_nvl] || { checked: false, qty: '', kho: line.kho[0]?.kho || '' };
  const setRow = (line: TraKhoSourceLine, patch: Partial<Draft[string]>) =>
    setDraft(current => ({ ...current, [line.ma_nvl]: { ...rowOf(line), ...current[line.ma_nvl], ...patch } }));
  const picked = lines.filter(line => rowOf(line).checked);
  const overLimit = (line: TraKhoSourceLine) => parseSlipNumber(rowOf(line).qty) > line.con_lai + 1e-9;

  async function submit() {
    if (!source.so_tron || busy) return;
    if (!chiMa && !loaiNhap) return setError('Chọn trả lại giữa đợt hoặc cuối đợt.');
    if (!chiMa && !phanXuong) return setError('Chọn loại sản xuất.');
    const invalid = picked.find(line => parseSlipNumber(rowOf(line).qty) <= 0 || overLimit(line));
    if (invalid) return setError(`${invalid.ten_nvl_sx}: số lượng trả phải lớn hơn 0 và không quá ${formatKg(invalid.con_lai)} ${invalid.don_vi}.`);
    setBusy(true);
    setError('');
    try {
      await callTraKho('', {
        ma_may: machine,
        so_tron_id: source.so_tron.id,
        ...(chiMa ? {} : { loai_nhap: loaiNhap, phan_xuong: phanXuong }),
        ghi_chu: note,
        nguoi_yeu_cau: userName,
        lines: picked.map(line => ({ ma_nvl: line.ma_nvl, kho: rowOf(line).kho, so_luong: parseSlipNumber(rowOf(line).qty) }))
      });
      showAppToast('Đã gửi yêu cầu trả lại kho. Tồn máy sẽ trừ khi kho xác nhận.');
      onSent();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {chiMa ? null : <section className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-zinc-700">Thời điểm trả
          <select className={field} value={loaiNhap} onChange={event => setLoaiNhap(event.target.value)}>
            <option value="">Chọn giữa đợt / cuối đợt</option>
            {LOAI_NHAP_LAI.map(value => <option key={value} value={value}>{value.endsWith('giữa đợt') ? 'Giữa đợt' : 'Cuối đợt'}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs font-medium text-zinc-700">Loại sản xuất
          <select className={field} value={phanXuong} onChange={event => setPhanXuong(event.target.value)}>
            <option value="">Chọn loại sản xuất</option>
            {['Đặc', 'Sóng', 'Rỗng', 'Nẹp'].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      </section>}
      {error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{error}</p> : null}
      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
        <p className="border-b border-zinc-200 px-3 py-2 text-xs text-zinc-700">
          Tồn tại máy theo Sổ trộn mới nhất: <b>{formatDateVN(source.so_tron?.ngay || '')} · {source.so_tron?.ca}</b>
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="bg-zinc-50 text-left text-xs text-zinc-700">
              <th className="w-10 px-3 py-2"><span className="sr-only">Chọn</span></th>
              <th className="px-3 py-2">Mã NVL</th><th className="px-3 py-2">Tên sản xuất</th>
              <th className="px-3 py-2 text-right">Còn tại máy</th><th className="px-3 py-2">Trả về kho</th>
              <th className="px-3 py-2 text-right">Số lượng trả</th><th className="px-3 py-2">ĐVT</th>
            </tr></thead>
            <tbody>
              {lines.map(line => {
                const row = rowOf(line);
                const blocked = !line.kho.length ? 'Chưa rõ kho đã xuất' : line.con_lai <= 0 ? 'Đã trả hết' : '';
                const invalid = row.checked && overLimit(line);
                return (
                  <tr key={line.ma_nvl} className={`border-t border-zinc-100 ${row.checked ? 'bg-red-50/40' : ''}`}>
                    <td className="px-3 py-2"><input type="checkbox" aria-label={`Chọn ${line.ten_nvl_sx}`} className="h-5 w-5 accent-[#ef1b2d]" disabled={Boolean(blocked) || !canEdit} checked={row.checked}
                      onChange={event => setRow(line, { checked: event.target.checked })} /></td>
                    <td className="px-3 py-2 font-mono font-bold"><NvlGroupCode id={line.material_id} code={line.ma_nvl} name={line.ten_nvl_sx} /></td>
                    <td className="px-3 py-2">{line.ten_nvl_sx}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{formatKg(line.con_lai)}
                      {line.dang_cho > 0 ? <span className="block text-[11px] font-semibold text-amber-700">đang chờ kho {formatKg(line.dang_cho)}</span> : null}</td>
                    <td className="px-3 py-2 font-semibold">{blocked && !line.kho.length ? <span className="text-amber-700">{blocked}</span>
                      : line.kho.length > 1 ? <select aria-label={`Kho nhận ${line.ten_nvl_sx}`} className="h-9 rounded-md border border-zinc-300 bg-white px-2" value={row.kho} onChange={event => setRow(line, { kho: event.target.value })}>
                        {line.kho.map(item => <option key={item.kho}>{item.kho}</option>)}
                      </select> : line.kho[0].kho}</td>
                    <td className="px-3 py-2 text-right">{blocked ? '—' : <input inputMode="decimal" aria-label={`Số lượng trả ${line.ten_nvl_sx}`} aria-invalid={invalid} disabled={!canEdit} value={row.qty}
                      onChange={event => setRow(line, { qty: event.target.value, checked: true })}
                      className={`h-9 w-32 rounded-md border px-2 text-right font-bold tabular-nums ${invalid ? 'border-rose-500 bg-rose-50' : 'border-zinc-300'}`} />}</td>
                    <td className="px-3 py-2">{line.don_vi}</td>
                  </tr>
                );
              })}
              {!lines.length ? <tr><td colSpan={7} className="px-3 py-8 text-center text-zinc-600">Sổ trộn này không còn NVL tồn tại máy.</td></tr> : null}
            </tbody>
          </table>
        </div>
        {canEdit ? <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 p-3">
          <input value={note} onChange={event => setNote(event.target.value)} placeholder="Ghi chú cho kho" aria-label="Ghi chú cho kho" className={`${field} min-w-0 flex-1 basis-60`} />
          <button type="button" onClick={() => void submit()} disabled={busy || !picked.length} className="flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-sm font-extrabold text-white disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}Yêu cầu trả lại kho{picked.length ? ` (${picked.length})` : ''}
          </button>
        </div> : null}
      </section>
    </div>
  );
}
