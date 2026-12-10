import React, { useEffect, useState } from 'react';
import { VnCalendarPicker, formatDateVN } from '../so-che-do-may';
import { isValidIsoDate, todayIsoVN } from './checklistData';

export type Round = { id: string; ngay: string; ten_dot: string; nhan_su_phu_trach: string; ngay_bat_dau: string; han_hoan_thanh: string };
const blank = (): Round => ({ id: '', ngay: todayIsoVN(), ten_dot: '', nhan_su_phu_trach: '', ngay_bat_dau: todayIsoVN(), han_hoan_thanh: '' });
const inputClass = 'h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm';

export function RoundsSummary({ canCreate, canEdit, onOpen }: { canCreate: boolean; canEdit: boolean; onOpen: (round: Round) => void }) {
  const [items, setItems] = useState<Round[]>([]);
  const [form, setForm] = useState<Round | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/nghiem-thu-dot');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setItems(data.items || []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được bảng tổng.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async () => {
    if (!form || saving || (form.id ? !canEdit : !canCreate)) return;
    if (!form.ten_dot.trim() || !form.nhan_su_phu_trach.trim()) return setError('Vui lòng nhập tên đợt và nhân sự phụ trách.');
    if (![form.ngay, form.ngay_bat_dau, form.han_hoan_thanh].every(isValidIsoDate)) return setError('Vui lòng chọn đầy đủ ngày hợp lệ.');
    if (form.han_hoan_thanh < form.ngay_bat_dau) return setError('Hạn hoàn thành phải từ ngày bắt đầu trở đi.');
    setSaving(true); setError('');
    try {
      const response = await fetch(`/api/nghiem-thu-dot${form.id ? `/${form.id}` : ''}`, {
        method: form.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setForm(null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được đợt.'); }
    finally { setSaving(false); }
  };
  return <section className="w-full min-w-0 space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="text-lg font-black text-zinc-900">Bảng tổng đợt nghiệm thu</h3><p className="text-sm text-zinc-500">Theo dõi người phụ trách và thời hạn từng đợt.</p></div>
      <div className="flex gap-2"><button type="button" disabled={loading || saving} onClick={() => void load()} className="rounded-lg border px-3 py-2 text-sm">Tải lại</button>
      {canCreate && <button type="button" disabled={saving} onClick={() => { setForm(blank()); setError(''); }} className="rounded-lg bg-[#ef1b2d] px-4 py-2 text-sm font-bold text-white">+ Thêm đợt</button>}</div>
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {form && <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
      <h4 className="font-bold">{form.id ? 'Sửa đợt nghiệm thu' : 'Thêm đợt nghiệm thu'}</h4>
      <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(['ten_dot', 'nhan_su_phu_trach'] as const).map((key, index) => <label key={key} className="space-y-1 text-sm font-semibold"><span>{index === 0 ? 'Tên đợt' : 'Nhân sự phụ trách'} *</span><input className={inputClass} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} /></label>)}
        {(['ngay', 'ngay_bat_dau', 'han_hoan_thanh'] as const).map((key, index) => <div key={key} className="space-y-1 text-sm font-semibold"><span>{['Ngày', 'Ngày bắt đầu', 'Hạn hoàn thành'][index]} *</span><VnCalendarPicker value={form[key]} onChange={value => setForm({ ...form, [key]: value })} portal /></div>)}
      </fieldset>
      <div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => { setForm(null); setError(''); }} className="rounded-lg border bg-white px-4 py-2">Hủy</button><button type="button" disabled={saving} onClick={() => void save()} className="rounded-lg bg-[#ef1b2d] px-4 py-2 font-bold text-white">{saving ? 'Đang lưu…' : 'Lưu đợt'}</button></div>
    </div>}
    <div className="w-full overflow-x-auto rounded-xl border border-zinc-200"><table className="w-full min-w-[800px] table-fixed text-left text-sm">
      <thead className="bg-zinc-950 text-white"><tr>{['Ngày', 'Tên đợt', 'Nhân sự phụ trách', 'Ngày bắt đầu', 'Hạn hoàn thành', ...(canEdit ? ['Thao tác'] : [])].map(label => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-zinc-200">{loading ? <tr><td colSpan={canEdit ? 6 : 5} className="p-6 text-center">Đang tải…</td></tr> : items.length === 0 ? <tr><td colSpan={canEdit ? 6 : 5} className="p-6 text-center text-zinc-500">Chưa có đợt nghiệm thu.</td></tr> : items.map(item => <tr key={item.id} className="hover:bg-zinc-50">
        <td className="whitespace-nowrap px-4 py-3">{formatDateVN(item.ngay)}</td><td className="px-4 py-3 font-bold"><button type="button" onClick={() => onOpen(item)} className="text-sky-700 underline underline-offset-4">{item.ten_dot} ?</button></td><td className="px-4 py-3">{item.nhan_su_phu_trach}</td><td className="whitespace-nowrap px-4 py-3">{formatDateVN(item.ngay_bat_dau)}</td><td className="whitespace-nowrap px-4 py-3">{formatDateVN(item.han_hoan_thanh)}</td>{canEdit && <td className="px-4 py-3"><button type="button" disabled={saving} onClick={() => { setForm({ ...item }); setError(''); }} className="rounded-lg border px-3 py-1.5 font-semibold">Sửa</button></td>}
      </tr>)}</tbody>
    </table></div>
  </section>;
}
