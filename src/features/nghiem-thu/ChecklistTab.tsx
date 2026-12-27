import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  GitBranch,
  List,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from '../../components/layout/constants';
import { VnCalendarPicker, formatDateVN, parseDateStr } from '../so-che-do-may';
import { ChecklistPrintModal } from './ChecklistPrintModal';
import { FishboneDiagram } from './FishboneDiagram';
import {
  NGHIEM_THU_DEPARTMENTS,
  NGHIEM_THU_NOTICE_INFO,
  checklistItemToForm,
  collectSubBranchNames,
  emptyChecklistForm,
  filterChecklistItems,
  findMissingTemplateItems,
  normalizeChecklistItem,
  summarizeChecklist,
  todayIsoVN
} from './checklistData';
import type {
  NghiemThuChecklistFormState,
  NghiemThuChecklistItem,
  NghiemThuDepartmentCode
} from './types';

type Props = {
  roundId: string;
  currentUser?: { name?: string; username?: string } | null;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

const SHORT_DEPARTMENT_LABELS: Record<NghiemThuDepartmentCode, string> = {
  'kinh-doanh': 'Kinh doanh',
  'quan-doc': 'Quản đốc',
  'qc-thong-ke': 'QC, Thống kê',
  'kho-vat-tu': 'Kho Vật tư',
  'kiem-soat-noi-bo': 'Kiểm soát NB',
  'nhan-su': 'Nhân sự',
  it: 'Bộ phận IT'
};

const ALL_DEPARTMENT_CODES: NghiemThuDepartmentCode[] = NGHIEM_THU_DEPARTMENTS.map(dept => dept.code);

export function ChecklistTab({ roundId, currentUser, canCreate, canEdit, canDelete }: Props) {
  const roundFetch = useCallback((url: string, options?: RequestInit) => fetch(url + '?dot_id=' + encodeURIComponent(roundId), options), [roundId]);
  const currentUserName = String(currentUser?.name || currentUser?.username || '').trim();
  const [items, setItems] = useState<NghiemThuChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [noticeExpanded, setNoticeExpanded] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'fishbone' | 'list'>('fishbone');
  const [selectedDepartments, setSelectedDepartments] = useState<NghiemThuDepartmentCode[]>(() => [
    ...ALL_DEPARTMENT_CODES
  ]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'pending'>('all');
  const [collapsedDepts, setCollapsedDepts] = useState<Set<string>>(() => new Set());
  const [togglingIds, setTogglingIds] = useState<Set<string>>(() => new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<NghiemThuChecklistFormState>(() => emptyChecklistForm());
  const [formError, setFormError] = useState('');
  const [modalFocusField, setModalFocusField] = useState<'phan_phu' | 'tieu_de'>('tieu_de');
  const [printOpen, setPrintOpen] = useState(false);
  const autoSeededRef = useRef(false);
  const phanPhuInputRef = useRef<HTMLInputElement | null>(null);
  const tieuDeInputRef = useRef<HTMLInputElement | null>(null);

  const runSeed = useCallback(async (quiet = false) => {
    setSeeding(true);
    if (!quiet) setError('');
    try {
      const res = await roundFetch('/api/nghiem-thu-checklist/seed', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể nạp checklist mẫu.');
      const nextItems = Array.isArray(data.items)
        ? (data.items.map(normalizeChecklistItem).filter(Boolean) as NghiemThuChecklistItem[])
        : [];
      setItems(nextItems);
    } catch (seedErr: any) {
      if (!quiet) setError(seedErr?.message || 'Không thể nạp checklist mẫu.');
    } finally {
      setSeeding(false);
    }
  }, [roundFetch]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await roundFetch('/api/nghiem-thu-checklist');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể tải checklist nghiệm thu.');
      const normalized = Array.isArray(data.items)
        ? (data.items.map(normalizeChecklistItem).filter(Boolean) as NghiemThuChecklistItem[])
        : [];
      setItems(normalized);
      if (data.source === 'supabase' && normalized.length === 0 && canCreate && !autoSeededRef.current) {
        autoSeededRef.current = true;
        await runSeed(true);
      }
    } catch (loadErr: any) {
      setItems([]);
      setError(loadErr?.message || 'Không thể tải checklist nghiệm thu.');
    } finally {
      setLoading(false);
    }
  }, [canCreate, runSeed, roundFetch]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const summary = useMemo(() => summarizeChecklist(items), [items]);
  const missingTemplateCount = useMemo(
    () => findMissingTemplateItems(items).length,
    [items]
  );

  const selectedDepartmentSet = useMemo(
    () => new Set<NghiemThuDepartmentCode>(selectedDepartments),
    [selectedDepartments]
  );
  const allDepartmentsSelected = selectedDepartments.length === ALL_DEPARTMENT_CODES.length;
  const someDepartmentsSelected =
    selectedDepartments.length > 0 && selectedDepartments.length < ALL_DEPARTMENT_CODES.length;

  const toggleAllDepartments = () => {
    setSelectedDepartments(prev =>
      prev.length === ALL_DEPARTMENT_CODES.length ? [] : [...ALL_DEPARTMENT_CODES]
    );
  };

  const toggleDepartmentSelection = (code: NghiemThuDepartmentCode) => {
    setSelectedDepartments(prev => {
      if (prev.includes(code)) {
        return prev.filter(item => item !== code);
      }
      const nextSet = new Set([...prev, code]);
      return ALL_DEPARTMENT_CODES.filter(deptCode => nextSet.has(deptCode));
    });
  };

  const filteredItems = useMemo(
    () =>
      filterChecklistItems(items, {
        query: search,
        departments: selectedDepartments,
        status: statusFilter
      }),
    [items, search, selectedDepartments, statusFilter]
  );

  const visibleDepartments = useMemo(() => {
    const depts = NGHIEM_THU_DEPARTMENTS.filter(d => selectedDepartmentSet.has(d.code));

    return depts.map(dept => ({
      dept,
      progress: summary.departments.find(d => d.code === dept.code),
      rows: filteredItems.filter(item => item.ma_bo_phan === dept.code)
    }));
  }, [selectedDepartmentSet, filteredItems, summary.departments]);

  const subBranchSuggestions = useMemo(
    () => collectSubBranchNames(items, form.ma_bo_phan),
    [items, form.ma_bo_phan]
  );

  useEffect(() => {
    if (!modalOpen) return;
    const timer = window.setTimeout(() => {
      if (modalFocusField === 'phan_phu') {
        phanPhuInputRef.current?.focus();
      } else {
        tieuDeInputRef.current?.focus();
      }
    }, 30);
    return () => window.clearTimeout(timer);
  }, [modalOpen, modalFocusField]);

  const toggleDepartmentCollapse = (code: string) => {
    setCollapsedDepts(prev => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const openCreateModal = (
    deptCode: NghiemThuDepartmentCode = 'kinh-doanh',
    phanPhu = '',
    focusField: 'phan_phu' | 'tieu_de' = 'tieu_de'
  ) => {
    setEditingId(null);
    setForm(emptyChecklistForm(deptCode, phanPhu));
    setFormError('');
    setModalFocusField(focusField);
    setModalOpen(true);
  };

  const openEditModal = (item: NghiemThuChecklistItem) => {
    setEditingId(item.id);
    setForm(checklistItemToForm(item));
    setFormError('');
    setModalFocusField('tieu_de');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingId(null);
    setFormError('');
  };

  const handleToggleDone = async (item: NghiemThuChecklistItem) => {
    if (!canEdit || togglingIds.has(item.id)) return;
    const nextDone = !item.da_hoan_thanh;
    const nextNgay = nextDone ? item.ngay_hoan_thanh || todayIsoVN() : '';
    const nextNguoi = nextDone ? item.nguoi_hoan_thanh || currentUserName : '';

    const previousItem = item;
    setError('');
    setTogglingIds(prev => new Set(prev).add(item.id));
    setItems(prev =>
      prev.map(row =>
        row.id === item.id
          ? {
              ...row,
              da_hoan_thanh: nextDone,
              ngay_hoan_thanh: nextNgay,
              nguoi_hoan_thanh: nextNguoi
            }
          : row
      )
    );

    try {
      const res = await roundFetch(`/api/nghiem-thu-checklist/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          da_hoan_thanh: nextDone,
          ngay_hoan_thanh: nextDone ? nextNgay : null,
          nguoi_hoan_thanh: nextNguoi
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể cập nhật trạng thái mục checklist.');
      const updated = normalizeChecklistItem(data.item);
      if (updated) {
        setItems(prev => prev.map(row => (row.id === item.id ? updated : row)));
      }
    } catch (toggleErr: any) {
      setItems(prev => prev.map(row => (row.id === item.id ? previousItem : row)));
      setError(toggleErr?.message || 'Không thể cập nhật trạng thái mục checklist.');
    } finally {
      setTogglingIds(prev => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleSaveModal = async () => {
    if (!form.tieu_de.trim()) {
      setFormError('Vui lòng nhập tiêu đề mục kiểm tra.');
      return;
    }
    if (form.han_hoan_thanh && !parseDateStr(form.han_hoan_thanh)) {
      setFormError('Hạn hoàn thành không hợp lệ.');
      return;
    }
    if (form.da_hoan_thanh && form.ngay_hoan_thanh && !parseDateStr(form.ngay_hoan_thanh)) {
      setFormError('Ngày hoàn thành không hợp lệ.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        ma_bo_phan: form.ma_bo_phan,
        phan_phu: form.phan_phu.trim(),
        tieu_de: form.tieu_de.trim(),
        mo_ta: form.mo_ta.trim(),
        da_hoan_thanh: form.da_hoan_thanh,
        ngay_hoan_thanh: form.da_hoan_thanh ? form.ngay_hoan_thanh || todayIsoVN() : null,
        nguoi_hoan_thanh: form.nguoi_hoan_thanh.trim(),
        han_hoan_thanh: form.han_hoan_thanh || null,
        ghi_chu: form.ghi_chu.trim()
      };
      const isUpdate = Boolean(editingId);
      const res = await roundFetch(
        isUpdate
          ? `/api/nghiem-thu-checklist/${encodeURIComponent(editingId!)}`
          : '/api/nghiem-thu-checklist',
        {
          method: isUpdate ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể lưu mục checklist.');
      const savedItem = normalizeChecklistItem(data.item);
      if (savedItem) {
        setItems(prev =>
          isUpdate
            ? prev.map(row => (row.id === savedItem.id ? savedItem : row))
            : [...prev, savedItem]
        );
      } else {
        await loadItems();
      }
      setModalOpen(false);
      setEditingId(null);
    } catch (saveErr: any) {
      setFormError(saveErr?.message || 'Không thể lưu mục checklist.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: NghiemThuChecklistItem) => {
    if (!canDelete) return;
    if (!window.confirm(`Xóa mục "${item.tieu_de}"?`)) return;
    setError('');
    try {
      const res = await roundFetch(`/api/nghiem-thu-checklist/${encodeURIComponent(item.id)}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể xóa mục checklist.');
      setItems(prev => prev.filter(row => row.id !== item.id));
    } catch (delErr: any) {
      setError(delErr?.message || 'Không thể xóa mục checklist.');
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Tổng quan */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
            <span>Tổng tiến độ</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-zinc-900">
              {summary.done}/{summary.total}
            </span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700">
              {summary.percent}%
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${summary.percent}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
            <span>Bộ phận đạt 100%</span>
            <Award className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-zinc-900">
              {summary.completedDepartments}/{summary.totalDepartments}
            </span>
            <span className="text-xs font-semibold text-zinc-500">bộ phận</span>
          </div>
          <p className="mt-2 text-xs font-medium text-zinc-500">
            Đạt 100% chỉ tiêu được xét thưởng tháng 11/2026
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
            <span>Chưa hoàn thành</span>
            <CircleDashed className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-zinc-900">{summary.remaining}</span>
            <span className="text-xs font-semibold text-zinc-500">hạng mục còn lại</span>
          </div>
          <p className="mt-2 text-xs font-medium text-zinc-500">
            Nhấn trực tiếp vào ô tick để xác nhận xong
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
            <span>Hạn hoàn thành</span>
            <CalendarClock className="h-4 w-4 text-[#ef1b2d]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#ef1b2d]">
              {formatDateVN(NGHIEM_THU_NOTICE_INFO.hanHoanThanh)}
            </span>
          </div>
          <p className="mt-2 text-xs font-medium text-zinc-500">
            Theo Thông báo Số {NGHIEM_THU_NOTICE_INFO.soVanBan}
          </p>
        </div>
      </div>

      {/* Banner Thông báo 131126/TB-VN */}
      <div className="overflow-hidden rounded-2xl border border-sky-200 bg-sky-50/70">
        <button
          type="button"
          onClick={() => setNoticeExpanded(prev => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-sky-100/60"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-white p-1">
              <img src={vietNhatLogoUrl} alt={PRINT_COMPANY_NAME} className="h-full w-full object-contain" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900">
                Thông báo Số {NGHIEM_THU_NOTICE_INFO.soVanBan} — {NGHIEM_THU_NOTICE_INFO.tieuDe}
              </div>
              <div className="text-xs text-slate-600">
                Ban hành {formatDateVN(NGHIEM_THU_NOTICE_INFO.ngayBanHanh)} · Hạn hoàn thành {formatDateVN(NGHIEM_THU_NOTICE_INFO.hanHoanThanh)} · Thưởng bộ phận đạt 100% chỉ tiêu
              </div>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-bold text-sky-800">
            {noticeExpanded ? 'Thu gọn' : 'Xem chi tiết'}
            {noticeExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </span>
        </button>

        {noticeExpanded ? (
          <div className="space-y-2 border-t border-sky-200 bg-white px-4 py-3 text-xs text-slate-700">
            <div>
              <span className="font-bold text-slate-900">Căn cứ: </span>
              {NGHIEM_THU_NOTICE_INFO.canCu.join('; ')}.
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="font-bold text-slate-900">1. Chỉ tiêu 7 bộ phận (đến 30/11/2026)</div>
                <ul className="mt-1 space-y-0.5 text-slate-600">
                  {NGHIEM_THU_DEPARTMENTS.map(dept => (
                    <li key={dept.code}>
                      <strong className="text-slate-800">{dept.order}. {dept.name}:</strong> {dept.target}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
                <div className="font-bold text-emerald-900">2. Đánh giá & khen thưởng cuối tháng</div>
                <ul className="mt-1 space-y-1 text-slate-700">
                  <li>• Bộ phận Nhà máy: <strong>{NGHIEM_THU_NOTICE_INFO.thuongBoPhanNhaMay}</strong></li>
                  <li>• Bộ phận IT: <strong>{NGHIEM_THU_NOTICE_INFO.thuongBoPhanIT}</strong></li>
                  <li>• Hình thức chi thưởng: <strong>{NGHIEM_THU_NOTICE_INFO.hinhThucChiThuong}</strong></li>
                </ul>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
          {error}
        </p>
      ) : null}

      {/* Thanh công cụ & lọc */}
      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Tìm phần chính, phần phụ, yêu cầu, người xác nhận…"
              className="h-10 w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-3 text-sm font-semibold outline-none focus:border-sky-400"
            />
          </label>

          <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode('fishbone')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition ${
                viewMode === 'fishbone'
                  ? 'bg-[#ef1b2d] text-white shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              Sơ đồ xương cá
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition ${
                viewMode === 'list'
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Danh sách
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'pending', label: 'Chưa xong' },
                { id: 'done', label: 'Đã hoàn thành' }
              ] as const
            ).map(option => (
              <button
                key={option.id}
                type="button"
                onClick={() => setStatusFilter(option.id)}
                className={`h-8 rounded-lg px-3 text-xs font-bold transition ${
                  statusFilter === option.id
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canCreate && missingTemplateCount > 0 ? (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void runSeed(false)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-extrabold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
              >
                {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Nạp mẫu 131126/TB-VN ({missingTemplateCount})
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 text-xs font-extrabold text-zinc-800 hover:bg-zinc-50"
            >
              <Printer className="h-4 w-4 text-[#ef1b2d]" /> Xem mẫu &amp; In A4
            </button>

            <button
              type="button"
              onClick={() => void loadItems()}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
              title="Tải lại"
              aria-label="Tải lại"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            {canCreate ? (
              <button
                type="button"
                onClick={() => openCreateModal(selectedDepartments[0] || 'kinh-doanh')}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-3.5 text-xs font-extrabold text-white hover:bg-[#d91627]"
              >
                <Plus className="h-4 w-4" /> Thêm mục checklist
              </button>
            ) : null}
          </div>
        </div>

        {/* Tickbox chọn nhiều bộ phận hiển thị trên sơ đồ / danh sách */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={allDepartmentsSelected ? true : someDepartmentsSelected ? 'mixed' : false}
            onClick={toggleAllDepartments}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
              allDepartmentsSelected
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
            }`}
            title={allDepartmentsSelected ? 'Bỏ chọn tất cả bộ phận' : 'Chọn tất cả 7 bộ phận'}
          >
            <span
              aria-hidden="true"
              className={`flex h-3.5 w-3.5 items-center justify-center rounded border transition ${
                allDepartmentsSelected
                  ? 'border-white bg-white text-zinc-900'
                  : someDepartmentsSelected
                    ? 'border-zinc-700 bg-zinc-700 text-white'
                    : 'border-zinc-400 bg-white text-transparent'
              }`}
            >
              {allDepartmentsSelected ? (
                <Check className="h-2.5 w-2.5" strokeWidth={3.5} />
              ) : someDepartmentsSelected ? (
                <span className="h-[2px] w-2 rounded-full bg-white" />
              ) : null}
            </span>
            <span>Tất cả ({summary.done}/{summary.total})</span>
          </button>

          {summary.departments.map(dept => {
            const checked = selectedDepartmentSet.has(dept.code);
            return (
              <button
                key={dept.code}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggleDepartmentSelection(dept.code)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                  checked
                    ? dept.isComplete
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : 'border-[#ef1b2d] bg-rose-50/90 text-zinc-900 hover:bg-rose-100/80'
                    : 'border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-800'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition ${
                    checked
                      ? dept.isComplete
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-[#ef1b2d] bg-[#ef1b2d] text-white'
                      : 'border-zinc-300 bg-white text-transparent'
                  }`}
                >
                  <Check className="h-2.5 w-2.5" strokeWidth={3.5} />
                </span>
                <span>
                  {dept.order}. {SHORT_DEPARTMENT_LABELS[dept.code]}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[11px] ${
                    checked
                      ? dept.isComplete
                        ? 'bg-emerald-200/80 text-emerald-900'
                        : 'bg-[#ef1b2d]/12 text-[#c81424]'
                      : 'bg-zinc-100 text-zinc-500'
                  }`}
                >
                  {dept.done}/{dept.total}
                </span>
              </button>
            );
          })}

          {selectedDepartments.length > 0 && !allDepartmentsSelected ? (
            <button
              type="button"
              onClick={() => setSelectedDepartments([])}
              className="ml-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-500 hover:border-zinc-300 hover:text-zinc-900"
            >
              Bỏ chọn ({selectedDepartments.length})
            </button>
          ) : null}
        </div>
      </div>

      {/* Nội dung chính: Sơ đồ xương cá hoặc Danh sách theo 7 phần chính */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-zinc-200 bg-white py-14 text-zinc-500">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : viewMode === 'fishbone' ? (
        <FishboneDiagram
          items={filteredItems}
          totalItemCount={items.length}
          summary={summary}
          selectedDepartments={selectedDepartments}
          hasActiveFilter={Boolean(search.trim()) || statusFilter !== 'all'}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          togglingIds={togglingIds}
          onSelectAllDepartments={() => setSelectedDepartments([...ALL_DEPARTMENT_CODES])}
          onToggleDone={item => void handleToggleDone(item)}
          onAddSubBranch={deptCode => openCreateModal(deptCode, '', 'phan_phu')}
          onAddRequirement={(deptCode, phanPhu) => openCreateModal(deptCode, phanPhu, 'tieu_de')}
          onEditItem={openEditModal}
          onDeleteItem={item => void handleDelete(item)}
        />
      ) : (
        <div className="space-y-3">
          {selectedDepartments.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-10 text-center">
              <p className="text-sm font-semibold text-zinc-600">
                Chưa chọn bộ phận nào để hiển thị.
              </p>
              <button
                type="button"
                onClick={() => setSelectedDepartments([...ALL_DEPARTMENT_CODES])}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#d91627]"
              >
                Chọn tất cả ({ALL_DEPARTMENT_CODES.length} bộ phận)
              </button>
            </div>
          ) : null}

          {visibleDepartments.map(({ dept, progress, rows }) => {
            const isCollapsed = collapsedDepts.has(dept.code);
            const isDoneAll = Boolean(progress?.isComplete);
            const hasActiveFilter = Boolean(search.trim()) || statusFilter !== 'all';

            if (hasActiveFilter && rows.length === 0) {
              return null;
            }

            return (
              <section
                key={dept.code}
                className={`overflow-hidden rounded-2xl border bg-white transition ${
                  isDoneAll ? 'border-emerald-300' : 'border-zinc-200'
                }`}
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                    isDoneAll ? 'bg-emerald-50/70' : 'bg-zinc-50/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleDepartmentCollapse(dept.code)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-xs font-black text-white">
                      {dept.order}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-black text-zinc-900">{dept.name}</h3>
                        {isDoneAll ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                            <Check className="h-3 w-3" /> Đạt 100%
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-600">
                        <span className="font-semibold text-zinc-700">Chỉ tiêu:</span> {dept.target}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="w-28 sm:w-36">
                      <div className="flex items-center justify-between text-[11px] font-bold text-zinc-600">
                        <span>{progress?.done || 0}/{progress?.total || 0} mục</span>
                        <span>{progress?.percent || 0}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-200">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDoneAll ? 'bg-emerald-600' : 'bg-sky-500'
                          }`}
                          style={{ width: `${progress?.percent || 0}%` }}
                        />
                      </div>
                    </div>

                    {canCreate ? (
                      <button
                        type="button"
                        onClick={() => openCreateModal(dept.code)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-bold text-zinc-700 hover:border-sky-300 hover:text-sky-700"
                      >
                        <Plus className="h-3.5 w-3.5" /> Thêm
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => toggleDepartmentCollapse(dept.code)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900"
                      aria-label={isCollapsed ? `Mở ${dept.name}` : `Thu gọn ${dept.name}`}
                    >
                      {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {!isCollapsed ? (
                  <div className="divide-y divide-zinc-100 border-t border-zinc-100">
                    {rows.length === 0 ? (
                      <div className="px-4 py-5 text-center text-xs font-semibold text-zinc-400">
                        {items.length === 0
                          ? 'Chưa có dữ liệu checklist. Nhấn "Nạp mẫu 131126/TB-VN" hoặc "Thêm mục checklist".'
                          : 'Không có mục nào khớp bộ lọc hiện tại.'}
                      </div>
                    ) : (
                      rows.map(item => {
                        const isBusy = togglingIds.has(item.id);
                        return (
                          <div
                            key={item.id}
                            className={`flex flex-wrap items-start gap-3 px-4 py-3 transition sm:flex-nowrap ${
                              item.da_hoan_thanh ? 'bg-emerald-50/30' : 'hover:bg-zinc-50/70'
                            }`}
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={item.da_hoan_thanh}
                              aria-label={item.da_hoan_thanh ? `Bỏ đánh dấu ${item.tieu_de}` : `Đánh dấu hoàn thành ${item.tieu_de}`}
                              disabled={!canEdit || isBusy}
                              onClick={() => void handleToggleDone(item)}
                              title={!canEdit ? 'Bạn không có quyền sửa mục nghiệm thu' : undefined}
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                                item.da_hoan_thanh
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-zinc-300 bg-white text-transparent hover:border-emerald-500'
                              } disabled:cursor-not-allowed disabled:opacity-60`}
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-current" />
                              ) : (
                                <Check className="h-3.5 w-3.5" strokeWidth={3} />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {item.phan_phu ? (
                                  <span className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-sky-800">
                                    {item.phan_phu}
                                  </span>
                                ) : null}
                                <span
                                  className={`text-sm font-bold ${
                                    item.da_hoan_thanh ? 'text-emerald-900 line-through decoration-emerald-400' : 'text-zinc-900'
                                  }`}
                                >
                                  {item.tieu_de}
                                </span>
                                {item.da_hoan_thanh ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                    Đã xong
                                    {item.ngay_hoan_thanh ? ` · ${formatDateVN(item.ngay_hoan_thanh)}` : ''}
                                    {item.nguoi_hoan_thanh ? ` · ${item.nguoi_hoan_thanh}` : ''}
                                  </span>
                                ) : item.han_hoan_thanh ? (
                                  <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">
                                    Hạn {formatDateVN(item.han_hoan_thanh)}
                                  </span>
                                ) : null}
                              </div>

                              {item.mo_ta ? (
                                <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-600">{item.mo_ta}</p>
                              ) : null}

                              {item.ghi_chu ? (
                                <p className="mt-1 inline-block rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                  Ghi chú: {item.ghi_chu}
                                </p>
                              ) : null}
                            </div>

                            {canEdit || canDelete ? (
                              <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                                {canEdit ? (
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-800 hover:bg-sky-100"
                                  >
                                    <Pencil className="h-3 w-3" /> Sửa
                                  </button>
                                ) : null}
                                {canDelete ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleDelete(item)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3 w-3" /> Xóa
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </section>
            );
          })}

          {selectedDepartments.length > 0 &&
          visibleDepartments.every(({ rows }) => rows.length === 0) &&
          items.length > 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-10 text-center text-sm font-semibold text-zinc-500">
              Không tìm thấy mục checklist nào khớp với bộ lọc hiện tại.
            </div>
          ) : null}
        </div>
      )}

      {/* Modal Thêm / Sửa mục checklist */}
      {modalOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-label={editingId ? 'Sửa mục checklist nghiệm thu' : 'Thêm mục checklist nghiệm thu'}
            >
              <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                  <h3 className="text-base font-black text-zinc-900">
                    {editingId ? 'Sửa mục checklist nghiệm thu' : 'Thêm mục checklist nghiệm thu'}
                  </h3>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                    aria-label="Đóng"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="max-h-[75vh] space-y-3 overflow-y-auto p-4">
                  {formError ? (
                    <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                      {formError}
                    </p>
                  ) : null}

                  <label className="block space-y-1">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Phần chính (Bộ phận) *</span>
                    <select
                      value={form.ma_bo_phan}
                      onChange={event =>
                        setForm(prev => ({
                          ...prev,
                          ma_bo_phan: event.target.value as NghiemThuDepartmentCode
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold outline-none focus:border-sky-400"
                    >
                      {NGHIEM_THU_DEPARTMENTS.map(dept => (
                        <option key={dept.code} value={dept.code}>
                          {dept.order}. {dept.name} — {dept.target}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Phần phụ (Nhánh xương phụ)</span>
                    <input
                      ref={phanPhuInputRef}
                      list="nghiem-thu-phan-phu-options"
                      value={form.phan_phu}
                      onChange={event => setForm(prev => ({ ...prev, phan_phu: event.target.value }))}
                      placeholder="VD: Mã hàng sản phẩm, Lệnh sản xuất, Kế hoạch SX, Tồn kho NVL..."
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold outline-none focus:border-sky-400"
                    />
                    <datalist id="nghiem-thu-phan-phu-options">
                      {subBranchSuggestions.map(name => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                    {subBranchSuggestions.length > 0 ? (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {subBranchSuggestions.slice(0, 6).map(name => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, phan_phu: name }))}
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-bold transition ${
                              form.phan_phu.trim().toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi')
                                ? 'border-sky-600 bg-sky-600 text-white'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-sky-300 hover:text-sky-800'
                            }`}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Yêu cầu (Hạng mục kiểm tra) *</span>
                    <input
                      ref={tieuDeInputRef}
                      value={form.tieu_de}
                      onChange={event => setForm(prev => ({ ...prev, tieu_de: event.target.value }))}
                      placeholder="VD: Hoàn thiện dữ liệu mã hàng..."
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold outline-none focus:border-sky-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mô tả / Tiêu chí kiểm tra</span>
                    <textarea
                      rows={3}
                      value={form.mo_ta}
                      onChange={event => setForm(prev => ({ ...prev, mo_ta: event.target.value }))}
                      placeholder="Chi tiết nội dung cần đối chiếu, màn hình hoặc chứng từ kiểm tra..."
                      className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-sky-400"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={form.da_hoan_thanh}
                      onChange={event => {
                        const checked = event.target.checked;
                        setForm(prev => ({
                          ...prev,
                          da_hoan_thanh: checked,
                          ngay_hoan_thanh: checked ? prev.ngay_hoan_thanh || todayIsoVN() : '',
                          nguoi_hoan_thanh: checked ? prev.nguoi_hoan_thanh || currentUserName : prev.nguoi_hoan_thanh
                        }));
                      }}
                      className="h-4 w-4 rounded border-zinc-300 text-emerald-600"
                    />
                    <span className="text-sm font-bold text-zinc-900">Đã hoàn thành hạng mục này</span>
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Hạn hoàn thành</span>
                      <div className="flex gap-1.5">
                        <div className="min-w-0 flex-1">
                          <VnCalendarPicker
                            value={form.han_hoan_thanh}
                            onChange={han_hoan_thanh => setForm(prev => ({ ...prev, han_hoan_thanh }))}
                            portal
                          />
                        </div>
                        {form.han_hoan_thanh ? (
                          <button
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, han_hoan_thanh: '' }))}
                            className="inline-flex h-10 items-center rounded-lg border border-zinc-200 px-2 text-xs font-bold text-zinc-600"
                            aria-label="Xóa hạn hoàn thành"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ngày hoàn thành</span>
                      <div className="flex gap-1.5">
                        <div className="min-w-0 flex-1">
                          <VnCalendarPicker
                            value={form.ngay_hoan_thanh}
                            onChange={ngay_hoan_thanh => setForm(prev => ({ ...prev, ngay_hoan_thanh }))}
                            disabled={!form.da_hoan_thanh}
                            portal
                            alignRight
                          />
                        </div>
                        {form.da_hoan_thanh && form.ngay_hoan_thanh ? (
                          <button
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, ngay_hoan_thanh: '' }))}
                            className="inline-flex h-10 items-center rounded-lg border border-zinc-200 px-2 text-xs font-bold text-zinc-600"
                            aria-label="Xóa ngày hoàn thành"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Người xác nhận</span>
                    <input
                      value={form.nguoi_hoan_thanh}
                      onChange={event => setForm(prev => ({ ...prev, nguoi_hoan_thanh: event.target.value }))}
                      placeholder="Họ tên người xác nhận hoàn thành"
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold outline-none focus:border-sky-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
                    <textarea
                      rows={2}
                      value={form.ghi_chu}
                      onChange={event => setForm(prev => ({ ...prev, ghi_chu: event.target.value }))}
                      placeholder="Ghi chú nghiệm thu, tồn đọng hoặc xác nhận thêm..."
                      className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-sky-400"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 px-4 py-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={closeModal}
                    className="h-10 rounded-xl border border-zinc-200 px-4 text-sm font-bold text-zinc-700 hover:bg-zinc-50"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveModal()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Lưu
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <ChecklistPrintModal open={printOpen} items={items} onClose={() => setPrintOpen(false)} />
    </div>
  );
}
