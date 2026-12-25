import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Trash2,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from '../../components/layout/constants';
import { formatDateVN } from '../so-che-do-may';
import { NGHIEM_THU_NOTICE_INFO, buildFishboneDiagramData } from './checklistData';
import type {
  FishboneMainBone,
  FishboneSubBranch,
  NghiemThuChecklistItem,
  NghiemThuChecklistSummary,
  NghiemThuDepartmentCode
} from './types';

type BonePalette = {
  boneHex: string;
  headerBg: string;
  headerBorder: string;
  badgeBg: string;
  subBorder: string;
  subBg: string;
  subTag: string;
  progressBg: string;
};

const COMPLETE_PALETTE: BonePalette = {
  boneHex: '#059669',
  headerBg: 'bg-emerald-50/90',
  headerBorder: 'border-emerald-300',
  badgeBg: 'bg-emerald-600 text-white',
  subBorder: 'border-emerald-200',
  subBg: 'bg-emerald-50/50',
  subTag: 'bg-emerald-100 text-emerald-800',
  progressBg: 'bg-emerald-600'
};

const DEPARTMENT_PALETTES: Record<NghiemThuDepartmentCode, BonePalette> = {
  'kinh-doanh': {
    boneHex: '#e11d48',
    headerBg: 'bg-rose-50/90',
    headerBorder: 'border-rose-300',
    badgeBg: 'bg-rose-600 text-white',
    subBorder: 'border-rose-200',
    subBg: 'bg-rose-50/40',
    subTag: 'bg-rose-100 text-rose-800',
    progressBg: 'bg-rose-600'
  },
  'quan-doc': {
    boneHex: '#0284c7',
    headerBg: 'bg-sky-50/90',
    headerBorder: 'border-sky-300',
    badgeBg: 'bg-sky-600 text-white',
    subBorder: 'border-sky-200',
    subBg: 'bg-sky-50/40',
    subTag: 'bg-sky-100 text-sky-800',
    progressBg: 'bg-sky-600'
  },
  'qc-thong-ke': {
    boneHex: '#4f46e5',
    headerBg: 'bg-indigo-50/90',
    headerBorder: 'border-indigo-300',
    badgeBg: 'bg-indigo-600 text-white',
    subBorder: 'border-indigo-200',
    subBg: 'bg-indigo-50/40',
    subTag: 'bg-indigo-100 text-indigo-800',
    progressBg: 'bg-indigo-600'
  },
  'kho-vat-tu': {
    boneHex: '#d97706',
    headerBg: 'bg-amber-50/90',
    headerBorder: 'border-amber-300',
    badgeBg: 'bg-amber-600 text-white',
    subBorder: 'border-amber-200',
    subBg: 'bg-amber-50/40',
    subTag: 'bg-amber-100 text-amber-900',
    progressBg: 'bg-amber-600'
  },
  'kiem-soat-noi-bo': {
    boneHex: '#0d9488',
    headerBg: 'bg-teal-50/90',
    headerBorder: 'border-teal-300',
    badgeBg: 'bg-teal-600 text-white',
    subBorder: 'border-teal-200',
    subBg: 'bg-teal-50/40',
    subTag: 'bg-teal-100 text-teal-800',
    progressBg: 'bg-teal-600'
  },
  'nhan-su': {
    boneHex: '#7c3aed',
    headerBg: 'bg-violet-50/90',
    headerBorder: 'border-violet-300',
    badgeBg: 'bg-violet-600 text-white',
    subBorder: 'border-violet-200',
    subBg: 'bg-violet-50/40',
    subTag: 'bg-violet-100 text-violet-800',
    progressBg: 'bg-violet-600'
  },
  it: {
    boneHex: '#0891b2',
    headerBg: 'bg-cyan-50/90',
    headerBorder: 'border-cyan-300',
    badgeBg: 'bg-cyan-700 text-white',
    subBorder: 'border-cyan-200',
    subBg: 'bg-cyan-50/40',
    subTag: 'bg-cyan-100 text-cyan-900',
    progressBg: 'bg-cyan-700'
  }
};

type Props = {
  items: NghiemThuChecklistItem[];
  totalItemCount: number;
  summary: NghiemThuChecklistSummary;
  selectedDepartments: NghiemThuDepartmentCode[];
  hasActiveFilter: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  togglingIds: Set<string>;
  onSelectAllDepartments: () => void;
  onToggleDone: (item: NghiemThuChecklistItem) => void;
  onAddSubBranch: (deptCode: NghiemThuDepartmentCode) => void;
  onAddRequirement: (deptCode: NghiemThuDepartmentCode, phanPhu: string) => void;
  onEditItem: (item: NghiemThuChecklistItem) => void;
  onDeleteItem: (item: NghiemThuChecklistItem) => void;
};

const ZOOM_STEPS = [80, 90, 100, 110] as const;

export function FishboneDiagram({
  items,
  totalItemCount,
  summary,
  selectedDepartments,
  hasActiveFilter,
  canCreate,
  canEdit,
  canDelete,
  togglingIds,
  onSelectAllDepartments,
  onToggleDone,
  onAddSubBranch,
  onAddRequirement,
  onEditItem,
  onDeleteItem
}: Props) {
  const [compact, setCompact] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(2); // 100%
  const [fullscreen, setFullscreen] = useState(false);
  const [collapsedSubs, setCollapsedSubs] = useState<Set<string>>(() => new Set());
  const [detailDeptCode, setDetailDeptCode] = useState<NghiemThuDepartmentCode | null>(null);
  const [detailStatus, setDetailStatus] = useState<'all' | 'done' | 'pending'>('all');
  const openDetail = (code: NghiemThuDepartmentCode, status: 'all' | 'done' | 'pending' = 'all') => {
    setDetailStatus(status);
    setDetailDeptCode(code);
  };

  const zoom = ZOOM_STEPS[zoomIndex];

  const diagram = useMemo(
    () =>
      buildFishboneDiagramData(items, {
        selectedDepartments,
        hideEmptyBones: hasActiveFilter
      }),
    [items, selectedDepartments, hasActiveFilter]
  );

  const detailBone = useMemo(
    () => (detailDeptCode ? diagram.bones.find(bone => bone.dept.code === detailDeptCode) || null : null),
    [detailDeptCode, diagram.bones]
  );

  useEffect(() => {
    if (!detailDeptCode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDetailDeptCode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailDeptCode]);

  const toggleSubCollapse = (subUid: string) => {
    setCollapsedSubs(prev => {
      const next = new Set(prev);
      if (next.has(subUid)) next.delete(subUid);
      else next.add(subUid);
      return next;
    });
  };

  const renderMainBone = (bone: FishboneMainBone) => {
    const palette = bone.isComplete ? COMPLETE_PALETTE : DEPARTMENT_PALETTES[bone.dept.code];
    const isTop = bone.side === 'top';
    const cardWidth = compact ? 'w-[250px]' : 'w-[288px]';
    const namedSubCount = bone.subBranches.filter(sub => !sub.isDefault).length;
    const subCountLabel =
      bone.subBranches.length === 0
        ? '0 phần phụ'
        : namedSubCount > 0
          ? `${bone.subBranches.length} phần phụ`
          : `${bone.subBranches.length} nhóm`;

    const headerCard = (
      <div
        className={`relative flex flex-col justify-between rounded-xl border-2 px-3 py-2.5 shadow-sm transition hover:shadow-md ${
          compact ? 'min-h-[112px]' : 'min-h-[146px]'
        } ${palette.headerBg} ${palette.headerBorder}`}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-black shadow-xs ${palette.badgeBg}`}
              >
                {bone.dept.order}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                    Phần chính
                  </span>
                  {bone.isComplete ? (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} /> 100%
                    </span>
                  ) : null}
                </div>
                <h4 className="text-sm font-black leading-snug text-zinc-900">{bone.dept.name}</h4>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <div className="text-right">
                <div className="text-xs font-black text-zinc-800">
                  {bone.done}/{bone.total}
                </div>
                <div className="text-[10px] font-bold text-zinc-500">{bone.percent}%</div>
              </div>
              <button
                type="button"
                onClick={() => openDetail(bone.dept.code)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-300/90 bg-white text-zinc-700 shadow-2xs transition hover:border-zinc-900 hover:bg-zinc-900 hover:text-white"
                title={`Xem danh sách phần phụ & yêu cầu của ${bone.dept.name}`}
                aria-label={`Xem chi tiết ${bone.dept.name}`}
              >
                <Eye className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!compact ? (
            <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-zinc-600">
              {bone.dept.target}
            </p>
          ) : null}
        </div>

        <div className="mt-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/80 ring-1 ring-inset ring-black/5">
            <div
              className={`h-full rounded-full transition-all duration-300 ${palette.progressBg}`}
              style={{ width: `${bone.percent}%` }}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => openDetail(bone.dept.code)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-600 transition hover:text-zinc-950"
            >
              <span>{subCountLabel}</span>
              <span className="text-zinc-400">·</span>
              <span>{bone.total} yêu cầu</span>
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => openDetail(bone.dept.code, 'done')}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                title={`Xem các yêu cầu đã hoàn thành của ${bone.dept.name}`}
              >
                <Check className="h-3 w-3" strokeWidth={3} /> Đã hoàn thành ({bone.done})
              </button>
              <button
                type="button"
                onClick={() => openDetail(bone.dept.code, 'pending')}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-800 transition hover:bg-amber-100"
                title={`Xem các yêu cầu còn tồn đọng của ${bone.dept.name}`}
              >
                Tồn đọng ({bone.total - bone.done})
              </button>
            </div>
            {canCreate ? (
              <button
                type="button"
                onClick={() => onAddSubBranch(bone.dept.code)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-300/80 bg-white px-2 py-0.5 text-[11px] font-extrabold text-zinc-700 shadow-2xs transition hover:border-zinc-900 hover:text-zinc-950"
                title={`Thêm phần phụ & yêu cầu cho ${bone.dept.name}`}
              >
                <Plus className="h-3 w-3" /> Phần phụ
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );

    /* Đoạn xương chéo nghiêng 45° (╲ cho xương trên, ╱ cho xương dưới) cắm chính tâm Xương sống */
    const angledSpineConnector = (
      <div className="relative z-20 h-11 w-full shrink-0" aria-hidden="true">
        <svg
          width="48"
          height="44"
          viewBox="0 0 48 44"
          className="pointer-events-none absolute top-0 overflow-visible"
          style={{ right: '6px' }}
        >
          {isTop ? (
            <>
              <path
                d="M 8 0 L 8 6 L 40 54"
                fill="none"
                stroke={palette.boneHex}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx="40"
                cy="54"
                r="5.5"
                fill={palette.boneHex}
                stroke="#ffffff"
                strokeWidth="2"
              />
            </>
          ) : (
            <>
              <path
                d="M 40 -10 L 8 38 L 8 44"
                fill="none"
                stroke={palette.boneHex}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx="40"
                cy="-10"
                r="5.5"
                fill={palette.boneHex}
                stroke="#ffffff"
                strokeWidth="2"
              />
            </>
          )}
        </svg>
      </div>
    );

    return (
      <div key={bone.dept.code} className={`flex shrink-0 flex-col ${cardWidth}`}>
        {isTop ? (
          <>
            {headerCard}
            {angledSpineConnector}
          </>
        ) : (
          <>
            {angledSpineConnector}
            {headerCard}
          </>
        )}
      </div>
    );
  };

  const renderDetailModal = () => {
    if (!detailBone) return null;
    const matchesStatus = (item: NghiemThuChecklistItem) =>
      detailStatus === 'all' || (detailStatus === 'done' ? item.da_hoan_thanh : !item.da_hoan_thanh);
    const visibleSubs = detailBone.subBranches.filter(sub => sub.items.some(matchesStatus));
    const palette = detailBone.isComplete
      ? COMPLETE_PALETTE
      : DEPARTMENT_PALETTES[detailBone.dept.code];

    return createPortal(
      <div
        className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/55 p-3 sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết phần phụ và yêu cầu — ${detailBone.dept.name}`}
        onClick={event => {
          if (event.target === event.currentTarget) {
            setDetailDeptCode(null);
          }
        }}
      >
        <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
          {/* Header Modal Phần chính */}
          <div className={`border-b px-4 py-3.5 ${palette.headerBg} ${palette.headerBorder}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-black shadow-xs ${palette.badgeBg}`}
                >
                  {detailBone.dept.order}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                      Phần chính
                    </span>
                    <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-extrabold text-zinc-700 ring-1 ring-black/5">
                      {detailBone.done}/{detailBone.total} yêu cầu · {detailBone.percent}%
                    </span>
                    {detailBone.isComplete ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                        <Check className="h-3 w-3" strokeWidth={3} /> Đạt 100%
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-0.5 text-base font-black text-zinc-950">
                    {detailBone.dept.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-600">{detailBone.dept.target}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {canCreate ? (
                  <button
                    type="button"
                    onClick={() => onAddSubBranch(detailBone.dept.code)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-3 text-xs font-extrabold text-white hover:bg-[#d91627]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Thêm phần phụ / YC
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setDetailDeptCode(null)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                  aria-label="Đóng"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/80 ring-1 ring-inset ring-black/5">
              <div
                className={`h-full rounded-full transition-all duration-300 ${palette.progressBg}`}
                style={{ width: `${detailBone.percent}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 bg-white px-4 py-2">
            {([
              { id: 'all', label: `Tất cả (${detailBone.total})` },
              { id: 'done', label: `Đã hoàn thành (${detailBone.done})` },
              { id: 'pending', label: `Tồn đọng (${detailBone.total - detailBone.done})` }
            ] as const).map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDetailStatus(opt.id)}
                className={`h-7 rounded-lg px-3 text-xs font-bold transition ${
                  detailStatus === opt.id ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Nội dung danh sách Phần phụ -> Yêu cầu */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-zinc-50/70 p-4">
            {visibleSubs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-10 text-center">
                <p className="text-sm font-semibold text-zinc-500">
                  {totalItemCount === 0
                    ? 'Chưa có phần phụ hoặc yêu cầu nào cho bộ phận này.'
                    : 'Không có yêu cầu nào khớp bộ lọc hiện tại.'}
                </p>
                {canCreate ? (
                  <button
                    type="button"
                    onClick={() => onAddSubBranch(detailBone.dept.code)}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-3.5 text-xs font-extrabold text-white hover:bg-[#d91627]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Thêm phần phụ &amp; yêu cầu
                  </button>
                ) : null}
              </div>
            ) : (
              visibleSubs.map((sub: FishboneSubBranch) => {
                const subUid = `${detailBone.dept.code}::${sub.key}`;
                const isSubCollapsed = collapsedSubs.has(subUid);
                return (
                  <div
                    key={subUid}
                    className={`overflow-hidden rounded-xl border bg-white shadow-xs ${
                      sub.isComplete ? 'border-emerald-300' : palette.subBorder
                    }`}
                  >
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 ${
                        sub.isComplete
                          ? 'border-emerald-200 bg-emerald-50/70'
                          : `${palette.subBorder} ${palette.subBg}`
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSubCollapse(subUid)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        {isSubCollapsed ? (
                          <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" />
                        )}
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                            sub.isComplete ? COMPLETE_PALETTE.subTag : palette.subTag
                          }`}
                        >
                          Phần phụ
                        </span>
                        <span
                          className={`truncate text-sm font-extrabold ${
                            sub.isDefault ? 'italic text-zinc-600' : 'text-zinc-900'
                          }`}
                        >
                          {sub.label}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-extrabold text-zinc-700 ring-1 ring-black/5">
                          {sub.done}/{sub.total} ({sub.percent}%)
                        </span>
                        {canCreate ? (
                          <button
                            type="button"
                            onClick={() =>
                              onAddRequirement(detailBone.dept.code, sub.isDefault ? '' : sub.label)
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-extrabold text-zinc-700 hover:border-sky-400 hover:text-sky-700"
                          >
                            <Plus className="h-3 w-3" /> Yêu cầu
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {!isSubCollapsed ? (
                      <div className="divide-y divide-zinc-100">
                        {sub.items.filter(matchesStatus).map(item => {
                          const isBusy = togglingIds.has(item.id);
                          return (
                            <div
                              key={item.id}
                              className={`flex flex-wrap items-start gap-3 px-3.5 py-3 transition sm:flex-nowrap ${
                                item.da_hoan_thanh ? 'bg-emerald-50/35' : 'hover:bg-zinc-50/80'
                              }`}
                            >
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={item.da_hoan_thanh}
                                aria-label={
                                  item.da_hoan_thanh
                                    ? `Bỏ đánh dấu ${item.tieu_de}`
                                    : `Đánh dấu hoàn thành ${item.tieu_de}`
                                }
                                disabled={!canEdit || isBusy}
                                onClick={() => onToggleDone(item)}
                                title={!canEdit ? 'Bạn không có quyền sửa mục nghiệm thu' : undefined}
                                className={`mt-0.5 flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                                  item.da_hoan_thanh
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-zinc-300 bg-white text-transparent hover:border-emerald-500'
                                } disabled:cursor-not-allowed disabled:opacity-60`}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin text-current" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                                )}
                              </button>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`text-sm font-bold ${
                                      item.da_hoan_thanh
                                        ? 'text-emerald-900 line-through decoration-emerald-400'
                                        : 'text-zinc-900'
                                    }`}
                                  >
                                    {item.tieu_de}
                                  </span>
                                  {item.da_hoan_thanh ? (
                                    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                      Đã xong
                                      {item.ngay_hoan_thanh
                                        ? ` · ${formatDateVN(item.ngay_hoan_thanh)}`
                                        : ''}
                                      {item.nguoi_hoan_thanh ? ` · ${item.nguoi_hoan_thanh}` : ''}
                                    </span>
                                  ) : item.han_hoan_thanh ? (
                                    <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">
                                      Hạn {formatDateVN(item.han_hoan_thanh)}
                                    </span>
                                  ) : null}
                                </div>

                                {item.mo_ta ? (
                                  <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                                    {item.mo_ta}
                                  </p>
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
                                      onClick={() => onEditItem(item)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-800 hover:bg-sky-100"
                                    >
                                      <Pencil className="h-3 w-3" /> Sửa
                                    </button>
                                  ) : null}
                                  {canDelete ? (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteItem(item)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                                    >
                                      <Trash2 className="h-3 w-3" /> Xóa
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-end border-t border-zinc-200 bg-white px-4 py-2.5">
            <button
              type="button"
              onClick={() => setDetailDeptCode(null)}
              className="h-9 rounded-xl border border-zinc-200 px-4 text-xs font-extrabold text-zinc-700 hover:bg-zinc-50"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const containerClass = fullscreen
    ? 'fixed inset-3 z-[45] flex flex-col overflow-hidden rounded-2xl border border-zinc-300 bg-white shadow-2xl'
    : 'overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm';

  const maxRowBones = Math.max(diagram.topBones.length, diagram.bottomBones.length, 1);
  const topCount = diagram.topBones.length;
  const bottomCount = diagram.bottomBones.length;
  const isOddBalanced = topCount > bottomCount && bottomCount > 0;
  const isEvenStaggered = topCount === bottomCount && bottomCount > 0;

  const topRowStyle: React.CSSProperties = {
    minWidth: `${maxRowBones * (compact ? 280 : 322)}px`,
    minHeight: '122px',
    paddingLeft: '16px',
    paddingRight: isEvenStaggered ? `${Math.round(100 / (3 * topCount))}%` : '24px'
  };

  const bottomRowStyle: React.CSSProperties = {
    minHeight: '122px',
    paddingLeft: isOddBalanced
      ? `${(100 / (2 * topCount)).toFixed(2)}%`
      : isEvenStaggered
        ? `${Math.round(100 / (3 * topCount))}%`
        : '16px',
    paddingRight: isOddBalanced
      ? `${(100 / (2 * topCount)).toFixed(2)}%`
      : '24px'
  };

  const diagramPanel = (
    <div className={containerClass}>
      {/* Thanh tiêu đề + chú giải 3 cấp + điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 bg-zinc-50/90 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-800">
            <Layers className="h-4 w-4 text-[#ef1b2d]" />
            Sơ đồ xương cá nghiệm thu
          </span>
          <span className="hidden h-4 w-[1px] bg-zinc-300 sm:inline-block" />
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-zinc-600">
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-[#ef1b2d]" />
              Phần chính ({diagram.bones.length})
            </span>
            <span className="text-zinc-400">→</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-sky-600" />
              Phần phụ
            </span>
            <span className="text-zinc-400">→</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Yêu cầu ({items.length})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setCompact(false)}
              className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                !compact ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Chi tiết
            </button>
            <button
              type="button"
              onClick={() => setCompact(true)}
              className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                compact ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Thu gọn
            </button>
          </div>

          <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white">
            <button
              type="button"
              disabled={zoomIndex === 0}
              onClick={() => setZoomIndex(prev => Math.max(0, prev - 1))}
              className="inline-flex h-7 w-7 items-center justify-center text-zinc-600 hover:text-zinc-950 disabled:opacity-40"
              title="Thu nhỏ"
              aria-label="Thu nhỏ sơ đồ"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-extrabold text-zinc-700">{zoom}%</span>
            <button
              type="button"
              disabled={zoomIndex === ZOOM_STEPS.length - 1}
              onClick={() => setZoomIndex(prev => Math.min(ZOOM_STEPS.length - 1, prev + 1))}
              className="inline-flex h-7 w-7 items-center justify-center text-zinc-600 hover:text-zinc-950 disabled:opacity-40"
              title="Phóng to"
              aria-label="Phóng to sơ đồ"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFullscreen(prev => !prev)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100"
            title={fullscreen ? 'Thu nhỏ khung sơ đồ' : 'Mở toàn màn hình'}
          >
            {fullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" /> Thoát
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" /> Mở rộng
              </>
            )}
          </button>
        </div>
      </div>

      {/* Khung vẽ sơ đồ xương cá */}
      <div
        className={`${fullscreen ? 'flex flex-1 flex-col overflow-auto' : 'overflow-x-auto'} p-5 sm:p-6`}
        style={{
          backgroundColor: '#f8fafc',
          backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
          backgroundSize: '18px 18px'
        }}
      >
        {diagram.bones.length === 0 ? (
          <div className="m-auto max-w-lg rounded-2xl border border-zinc-200 bg-white px-5 py-10 text-center">
            <p className="text-sm font-semibold text-zinc-600">
              {selectedDepartments.length === 0
                ? 'Chưa chọn phần chính nào để hiển thị trên sơ đồ.'
                : 'Không tìm thấy phần chính / yêu cầu nào khớp bộ lọc hiện tại.'}
            </p>
            {selectedDepartments.length === 0 ? (
              <button
                type="button"
                onClick={onSelectAllDepartments}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#d91627]"
              >
                Chọn tất cả ({summary.totalDepartments} bộ phận)
              </button>
            ) : null}
          </div>
        ) : (
          <div
            className="my-auto grid w-max min-w-full grid-cols-[56px_minmax(max-content,1fr)_260px] py-4"
            style={{
              zoom: zoom / 100
            }}
          >
            {/* HÀNG 1: XƯƠNG TRÊN (Phần chính lẻ: 1, 3, 5, 7) */}
            <div aria-hidden="true" />
            <div
              className="flex items-end justify-around gap-6"
              style={topRowStyle}
            >
              {diagram.topBones.map(renderMainBone)}
            </div>
            <div aria-hidden="true" />

            {/* HÀNG 2: ĐUÔI CÁ — XƯƠNG SỐNG CHÍNH — ĐẦU CÁ (căn chính tâm tuyệt đối) */}
            <div className="relative flex h-5 items-center justify-end overflow-visible">
              <svg
                width="54"
                height="92"
                viewBox="0 0 54 92"
                className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 drop-shadow-xs"
                aria-hidden="true"
              >
                <path
                  d="M 4 8 L 50 46 L 4 84 L 19 46 Z"
                  fill="#18181b"
                  stroke="#09090b"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <line
                  x1="18"
                  y1="46"
                  x2="54"
                  y2="46"
                  stroke="#18181b"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="relative z-10 flex h-5 items-center">
              <div className="relative h-2.5 w-full overflow-hidden bg-zinc-900 shadow-sm">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
                  style={{ width: `${summary.percent}%` }}
                />
              </div>
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                className="-ml-1 shrink-0 text-zinc-900"
                aria-hidden="true"
              >
                <polygon points="0,2 18,10 0,18" fill="currentColor" />
              </svg>
            </div>

            <div className="relative flex h-5 items-center overflow-visible">
              <div
                className="absolute left-1 top-1/2 z-20 w-[244px] -translate-y-1/2 rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-lg"
                style={{
                  boxShadow: '0 10px 28px -8px rgba(15, 23, 42, 0.22)'
                }}
              >
                <span
                  aria-hidden="true"
                  className="absolute right-3.5 top-3.5 h-3 w-3 rounded-full border-2 border-zinc-900 bg-[#ef1b2d]"
                />

                <div className="flex items-center gap-2 pr-5">
                  <img
                    src={vietNhatLogoUrl}
                    alt={PRINT_COMPANY_NAME}
                    className="h-8 w-auto shrink-0 rounded-md border border-zinc-200 bg-white p-0.5 object-contain"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#ef1b2d]">
                      Mục tiêu nghiệm thu
                    </div>
                    <div className="truncate text-[11px] font-bold text-zinc-500">
                      TB {NGHIEM_THU_NOTICE_INFO.soVanBan}
                    </div>
                  </div>
                </div>

                <h3 className="mt-2.5 text-base font-black leading-tight text-zinc-950">
                  HOÀN THÀNH QLSX
                </h3>
                <p className="mt-0.5 text-[11px] leading-snug text-zinc-600">
                  Triển khai phần mềm quản trị tại Nhà máy Phú Thọ
                </p>

                <div className="mt-3 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xl font-black text-zinc-950">
                      {summary.done}/{summary.total}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-black text-emerald-800">
                      {summary.percent}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${summary.percent}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-zinc-600">
                    <span>Đạt 100%:</span>
                    <span className="text-zinc-900">
                      {summary.completedDepartments}/{summary.totalDepartments} bộ phận
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] font-bold text-zinc-600">
                    <span>Hạn cuối:</span>
                    <span className="text-[#ef1b2d]">
                      {formatDateVN(NGHIEM_THU_NOTICE_INFO.hanHoanThanh)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* HÀNG 3: XƯƠNG DƯỚI (Phần chính chẵn: 2, 4, 6 — căn cân đối xen kẽ hàng trên) */}
            <div aria-hidden="true" />
            <div
              className="flex items-start justify-around gap-6"
              style={bottomRowStyle}
            >
              {diagram.bottomBones.map(renderMainBone)}
            </div>
            <div aria-hidden="true" />
          </div>
        )}
      </div>

      {renderDetailModal()}
    </div>
  );

  return fullscreen ? createPortal(diagramPanel, document.body) : diagramPanel;
}
