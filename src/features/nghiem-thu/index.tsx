import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, ClipboardList, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from '../../components/layout/constants';
import { useTabAccess } from '../../app/useTabAccess';
import { VnCalendarPicker, formatDateVN, parseDateStr } from '../so-che-do-may';
import { cloudinaryPreviewUrl } from '../_shared/recordHelpers';
import { ChecklistTab } from './ChecklistTab';
import { RoundsSummary, type Round } from './RoundsSummary';
import { ImagePasteField } from './ImagePasteField';
import {
  combineNgayGio,
  emptyNghiemThuForm,
  formatNgayThoiGianVN,
  isValidTimeHm,
  matchesNghiemThuSearch,
  normalizeNghiemThuRecord,
  recordToForm
} from './helpers';
import type { NghiemThuFormState, NghiemThuRecord } from './types';

type Props = {
  onBack: () => void;
  currentUser?: { name?: string; username?: string } | null;
};

export function NghiemThuPanel({ onBack, currentUser }: Props) {
  const { canCreate, canEdit, canDelete } = useTabAccess('nghiem-thu');
  const [selectedRound, setSelectedRound] = useState<Round | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'checklist' | 'issues'>('checklist');
  const [records, setRecords] = useState<NghiemThuRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'list' | 'create' | 'edit' | 'view'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<NghiemThuFormState>(() =>
    emptyNghiemThuForm(String(currentUser?.name || currentUser?.username || ''))
  );

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/nghiem-thu-cong-viec?limit=300');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể tải nghiệm thu.');
      const items = Array.isArray(data.items) ? data.items : [];
      setRecords(items.map(normalizeNghiemThuRecord).filter(Boolean) as NghiemThuRecord[]);
    } catch (loadError: any) {
      setRecords([]);
      setError(loadError?.message || 'Không thể tải nghiệm thu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const filtered = useMemo(
    () => records.filter(record => matchesNghiemThuSearch(record, search)),
    [records, search]
  );

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyNghiemThuForm(String(currentUser?.name || currentUser?.username || '')));
    setError('');
    setMode('create');
  };

  const openRecord = (record: NghiemThuRecord, nextMode: 'view' | 'edit') => {
    setEditingId(record.id);
    setForm(recordToForm(record));
    setError('');
    setMode(nextMode);
  };

  const closeForm = () => {
    setMode('list');
    setEditingId(null);
    setError('');
  };

  const handleSave = async () => {
    if (!parseDateStr(form.ngay) || !isValidTimeHm(form.gio)) {
      setError('Ngày thời gian không hợp lệ (ngày + giờ HH:mm).');
      return;
    }
    if (form.ngay_hoan_thanh && !parseDateStr(form.ngay_hoan_thanh)) {
      setError('Ngày hoàn thành không hợp lệ.');
      return;
    }
    if (!form.mo_ta_van_de.trim()) {
      setError('Vui lòng nhập mô tả vấn đề.');
      return;
    }
    const ngayThoiGian = combineNgayGio(form.ngay, form.gio);
    if (!ngayThoiGian) {
      setError('Không ghép được ngày thời gian.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        ngay_thoi_gian: ngayThoiGian,
        mo_ta_van_de: form.mo_ta_van_de.trim(),
        phuong_an_giai_quyet: form.phuong_an_giai_quyet.trim(),
        ngay_hoan_thanh: form.ngay_hoan_thanh || null,
        anh_minh_hoa: form.anh_minh_hoa,
        nguoi_lap: form.nguoi_lap.trim()
      };
      const isUpdate = Boolean(editingId);
      const res = await fetch(
        isUpdate ? `/api/nghiem-thu-cong-viec/${encodeURIComponent(editingId!)}` : '/api/nghiem-thu-cong-viec',
        {
          method: isUpdate ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể lưu nghiệm thu.');
      await loadRecords();
      closeForm();
    } catch (saveError: any) {
      setError(saveError?.message || 'Không thể lưu nghiệm thu.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: NghiemThuRecord) => {
    if (!canDelete) return;
    if (!window.confirm('Xóa hạng mục nghiệm thu này?')) return;
    setError('');
    try {
      const res = await fetch(`/api/nghiem-thu-cong-viec/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể xóa.');
      if (editingId === record.id) closeForm();
      await loadRecords();
    } catch (deleteError: any) {
      setError(deleteError?.message || 'Không thể xóa.');
    }
  };

  const readOnly = mode === 'view';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <BackButton onClick={activeSubTab === 'issues' && mode !== 'list' ? closeForm : onBack} />
        <img
          src={vietNhatLogoUrl}
          alt={PRINT_COMPANY_NAME}
          className="h-10 w-auto shrink-0 rounded-xl border border-zinc-200 bg-white px-2 py-1 object-contain shadow-sm"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-black text-zinc-900">
            {activeSubTab === 'checklist'
              ? 'Nghiệm thu'
              : mode === 'list'
                ? 'Nghiệm thu'
                : mode === 'create'
                  ? 'Thêm hạng mục nghiệm thu'
                  : mode === 'edit'
                    ? 'Sửa nghiệm thu'
                    : 'Chi tiết nghiệm thu'}
          </h2>
          <p className="text-sm text-zinc-500">
            {activeSubTab === 'checklist'
              ? 'Checklist nghiệm thu hoàn thành triển khai phần mềm QLSX theo Thông báo 131126/TB-VN.'
              : 'Ghi nhận vấn đề, phương án, ngày hoàn thành và ảnh minh họa (Ctrl+V).'}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('checklist')}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition ${
              activeSubTab === 'checklist'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <ClipboardCheck className="h-4 w-4 text-emerald-600" />
            Checklist nghiệm thu
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('issues')}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition ${
              activeSubTab === 'issues'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <ClipboardList className="h-4 w-4 text-sky-600" />
            Nhật ký vấn đề
            <span className="rounded-full bg-zinc-200 px-1.5 py-0.2 text-[11px] font-bold text-zinc-700">
              {records.length}
            </span>
          </button>
        </div>

        {activeSubTab === 'issues' && mode === 'list' && canCreate ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white"
          >
            <Plus className="h-4 w-4" /> Thêm hạng mục
          </button>
        ) : null}
      </div>

      {!selectedRound ? <RoundsSummary canCreate={canCreate} canEdit={canEdit} onOpen={round => { setSelectedRound(round); setActiveSubTab('checklist'); }} /> : <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-white p-4"><button type="button" onClick={() => setSelectedRound(null)} className="rounded-lg border px-3 py-2">← Bảng tổng</button><div><h3 className="text-lg font-bold">{selectedRound.ten_dot}</h3><p className="text-sm text-zinc-500">{selectedRound.nhan_su_phu_trach} · {formatDateVN(selectedRound.ngay_bat_dau)} · {formatDateVN(selectedRound.han_hoan_thanh)}</p></div></div>}

      {activeSubTab === 'checklist' ? (selectedRound ? <ChecklistTab
          key={selectedRound.id}
          roundId={selectedRound.id}
          currentUser={currentUser}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
        /> : null
      ) : (
        <>
          {error ? (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
              {error}
            </p>
          ) : null}

          {mode === 'list' ? (
            <>
              <label className="relative block max-w-xl">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Tìm mô tả, phương án, người lập…"
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-3 text-sm font-semibold outline-none focus:border-sky-400"
                />
              </label>

              <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-zinc-950 text-[11px] uppercase tracking-wider text-white">
                    <tr>
                      <th className="px-3 py-2">Ngày thời gian</th>
                      <th className="px-3 py-2">Mô tả vấn đề</th>
                      <th className="px-3 py-2">Phương án</th>
                      <th className="px-3 py-2">Hoàn thành</th>
                      <th className="px-3 py-2">Ảnh</th>
                      <th className="px-3 py-2">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-10 text-center text-zinc-500">
                          <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                        </td>
                      </tr>
                    ) : filtered.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-10 text-center font-semibold text-zinc-500">
                          Chưa có hạng mục nghiệm thu.
                        </td>
                      </tr>
                    ) : (
                      filtered.map(record => (
                        <tr key={record.id} className="border-t border-zinc-100 align-top hover:bg-zinc-50">
                          <td className="whitespace-nowrap px-3 py-2 font-semibold text-zinc-800">
                            {formatNgayThoiGianVN(record.ngay_thoi_gian)}
                          </td>
                          <td className="max-w-xs px-3 py-2 text-zinc-700">
                            <button type="button" className="text-left font-semibold hover:text-sky-700" onClick={() => openRecord(record, 'view')}>
                              {record.mo_ta_van_de || '-'}
                            </button>
                          </td>
                          <td className="max-w-xs px-3 py-2 text-zinc-600">{record.phuong_an_giai_quyet || '-'}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-zinc-700">
                            {record.ngay_hoan_thanh ? formatDateVN(record.ngay_hoan_thanh) : 'Chưa xong'}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex gap-1">
                              {record.anh_minh_hoa.slice(0, 3).map((image, index) => (
                                <img
                                  key={`${image.url}-${index}`}
                                  src={cloudinaryPreviewUrl(image.url, 80)}
                                  alt=""
                                  className="h-10 w-10 rounded-md object-cover"
                                />
                              ))}
                              {record.anh_minh_hoa.length > 3 ? (
                                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-zinc-100 text-[10px] font-bold">
                                  +{record.anh_minh_hoa.length - 3}
                                </span>
                              ) : null}
                              {!record.anh_minh_hoa.length ? <span className="text-xs text-zinc-400">0</span> : null}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              <button type="button" onClick={() => openRecord(record, 'view')} className="rounded-lg border border-zinc-200 px-2 py-1 text-xs font-bold">
                                Xem
                              </button>
                              {canEdit ? (
                                <button type="button" onClick={() => openRecord(record, 'edit')} className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-xs font-bold text-sky-800">
                                  <Pencil className="h-3 w-3" /> Sửa
                                </button>
                              ) : null}
                              {canDelete ? (
                                <button type="button" onClick={() => void handleDelete(record)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700">
                                  <Trash2 className="h-3 w-3" /> Xóa
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ngày *</span>
                  <VnCalendarPicker
                    value={form.ngay}
                    onChange={ngay => setForm(prev => ({ ...prev, ngay }))}
                    disabled={readOnly}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Giờ *</span>
                  <input
                    value={form.gio}
                    disabled={readOnly}
                    onChange={event => setForm(prev => ({ ...prev, gio: event.target.value }))}
                    placeholder="HH:mm"
                    className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold disabled:bg-zinc-50"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mô tả vấn đề *</span>
                  <textarea
                    rows={3}
                    disabled={readOnly}
                    value={form.mo_ta_van_de}
                    onChange={event => setForm(prev => ({ ...prev, mo_ta_van_de: event.target.value }))}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm disabled:bg-zinc-50"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Phương án giải quyết</span>
                  <textarea
                    rows={3}
                    disabled={readOnly}
                    value={form.phuong_an_giai_quyet}
                    onChange={event => setForm(prev => ({ ...prev, phuong_an_giai_quyet: event.target.value }))}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm disabled:bg-zinc-50"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ngày hoàn thành</span>
                  <div className="flex gap-2">
                    <VnCalendarPicker
                      value={form.ngay_hoan_thanh}
                      onChange={ngay_hoan_thanh => setForm(prev => ({ ...prev, ngay_hoan_thanh }))}
                      disabled={readOnly}
                    />
                    {!readOnly && form.ngay_hoan_thanh ? (
                      <button
                        type="button"
                        onClick={() => setForm(prev => ({ ...prev, ngay_hoan_thanh: '' }))}
                        className="inline-flex h-10 items-center rounded-lg border border-zinc-200 px-2 text-xs font-bold"
                        aria-label="Xóa ngày hoàn thành"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Người lập</span>
                  <input
                    value={form.nguoi_lap}
                    disabled={readOnly}
                    onChange={event => setForm(prev => ({ ...prev, nguoi_lap: event.target.value }))}
                    className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold disabled:bg-zinc-50"
                  />
                </label>
                <div className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ảnh minh họa</span>
                  {readOnly ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {form.anh_minh_hoa.length === 0 ? (
                        <p className="text-sm text-zinc-500">Chưa có ảnh.</p>
                      ) : (
                        form.anh_minh_hoa.map((image, index) => (
                          <a key={`${image.url}-${index}`} href={image.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-xl border">
                            <img src={cloudinaryPreviewUrl(image.url, 360)} alt={`Ảnh ${index + 1}`} className="aspect-[4/3] w-full object-cover" />
                          </a>
                        ))
                      )}
                    </div>
                  ) : (
                    <ImagePasteField
                      images={form.anh_minh_hoa}
                      onChange={anh_minh_hoa => setForm(prev => ({ ...prev, anh_minh_hoa }))}
                      disabled={saving}
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-3">
                <button type="button" onClick={closeForm} className="h-10 rounded-xl border border-zinc-200 px-4 text-sm font-bold">
                  Đóng
                </button>
                {mode === 'view' && canEdit ? (
                  <button type="button" onClick={() => setMode('edit')} className="h-10 rounded-xl bg-sky-600 px-4 text-sm font-extrabold text-white">
                    Sửa
                  </button>
                ) : null}
                {!readOnly ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Lưu
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
