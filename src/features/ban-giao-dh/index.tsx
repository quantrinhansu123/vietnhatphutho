import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Check, Copy, Crosshair, MousePointer2, Plus, Save, Scan, RotateCcw } from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';
import { BAN_GIAO_DH_STEPS, BanGiaoDhCoach, GuideSpot } from './guide';
import {
  type AnnotMode,
  type AnnotationStore,
  type ElementAnnotation,
  type RegionAnnotation,
  type RegionNote,
  ELEMENT_LABELS,
  clampRect,
  createRegionNote,
  loadAnnotations,
  newId,
  regionNotes,
  saveAnnotations,
  emptyStore,
  withUpdatedRegionNotes
} from './annotations';
import { NoteEditor } from './NoteEditor';
import {
  copyToClipboard,
  formatElementCopyText,
  formatRegionCopyText
} from './codeLocations';

type Props = {
  onBack: () => void;
  onOpenForm?: () => void;
};

const fieldClass =
  'h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-sm font-semibold text-zinc-800 outline-none';
const labelClass = 'mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500';
const lineLabelClass = 'mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500';

/** Giá trị mẫu tĩnh — chỉ minh họa, không lưu đơn. */
const DEMO = {
  orderCode: 'DH001',
  createdAt: '30/11/2026',
  deliveryDate: '05/12/2026',
  orderType: 'Đơn bán',
  region: 'Miền Bắc',
  status: 'Chờ sx',
  staff: 'Nguyễn Văn A',
  customer: 'KH001 · Công ty ABC',
  note: 'Giao buổi sáng · ưu tiên cắt theo khổ 1,22m',
  productCode: 'STD08-…',
  productName: 'Tấm đặc mẫu',
  mang: 'SUN PC',
  productionName: 'TÊN SẢN XUẤT MẪU — 6m',
  unit: 'Tấm',
  slBac: '10',
  slTrung: '0',
  slNam: '5',
  slTotal: '15',
  slLenhSx: '0',
  weight1: '2,5598',
  tongKg: '38,3970',
  m2: '18,30',
  mDai: '90,00',
  lineNote: 'Ghi chú dòng'
};

function DemoField({
  label,
  value,
  className = '',
  multiline = false
}: {
  label: string;
  value: string;
  className?: string;
  multiline?: boolean;
}) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className={labelClass}>{label}</span>
      {multiline ? (
        <div className={`${fieldClass} min-h-9 whitespace-pre-wrap py-1.5 leading-5`}>{value}</div>
      ) : (
        <div className={`${fieldClass} flex items-center`}>{value}</div>
      )}
    </label>
  );
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
  hint
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={hint}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-extrabold transition ${
        active
          ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white shadow-sm'
          : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

/**
 * Bàn giao ĐH: bản tập form + 3 chế độ
 * - Hướng dẫn: bước cố định (coach)
 * - Quét vùng: kéo chọn vùng → ghi chú chung
 * - Chọn phần tử: bấm từng ô → ghi chú riêng
 */
export function BanGiaoDhPanel({ onBack }: Props) {
  const [mode, setMode] = useState<AnnotMode>('guide');
  const [stepIndex, setStepIndex] = useState(0);
  const [store, setStore] = useState<AnnotationStore>(() => loadAnnotations());
  const [activeRegionId, setActiveRegionId] = useState<string | null>(null);
  const [activeRegionNoteId, setActiveRegionNoteId] = useState<string | null>(null);
  const [activeElementTarget, setActiveElementTarget] = useState<string | null>(null);
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const formRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; drawing: boolean } | null>(null);
  const [copyStatus, setCopyStatus] = useState<Record<string, 'idle' | 'success' | 'error'>>({});

  const handleCopyRegion = async (rg: RegionAnnotation, note?: RegionNote | null) => {
    const text = formatRegionCopyText(rg, formRef.current, note);
    const statusKey = note ? `${rg.id}:${note.id}` : rg.id;
    const ok = await copyToClipboard(text);
    setCopyStatus(prev => ({ ...prev, [statusKey]: ok ? 'success' : 'error' }));
    setTimeout(() => {
      setCopyStatus(prev => ({ ...prev, [statusKey]: 'idle' }));
    }, 2000);
  };

  const handleCopyElement = async (el: ElementAnnotation) => {
    const text = formatElementCopyText(el, formRef.current);
    const ok = await copyToClipboard(text);
    setCopyStatus(prev => ({ ...prev, [el.id]: ok ? 'success' : 'error' }));
    setTimeout(() => {
      setCopyStatus(prev => ({ ...prev, [el.id]: 'idle' }));
    }, 2000);
  };

  useEffect(() => {
    saveAnnotations(store);
  }, [store]);

  const step = BAN_GIAO_DH_STEPS[stepIndex];
  const guideByTarget = useMemo(() => {
    const map = new Map<string, (typeof BAN_GIAO_DH_STEPS)[number]>();
    for (const item of BAN_GIAO_DH_STEPS) map.set(item.target, item);
    return map;
  }, []);

  const elementByTarget = useMemo(() => {
    const map = new Map<string, ElementAnnotation>();
    for (const item of store.elements) map.set(item.target, item);
    return map;
  }, [store.elements]);

  const activeRegion = store.regions.find(r => r.id === activeRegionId) ?? null;
  const activeRegionNotes = activeRegion ? regionNotes(activeRegion) : [];
  const activeRegionNote =
    activeRegionNotes.find(note => note.id === activeRegionNoteId) ?? activeRegionNotes[0] ?? null;
  const activeElement = activeElementTarget ? elementByTarget.get(activeElementTarget) ?? null : null;

  const selectGuideTarget = (target: string) => {
    const index = BAN_GIAO_DH_STEPS.findIndex(item => item.target === target);
    if (index >= 0) setStepIndex(index);
  };

  const ensureElement = (target: string): ElementAnnotation => {
    const existing = elementByTarget.get(target);
    if (existing) return existing;
    const created: ElementAnnotation = {
      id: newId('el'),
      kind: 'element',
      target,
      title: ELEMENT_LABELS[target] || target,
      note: ''
    };
    setStore(prev => ({ ...prev, elements: [...prev.elements, created] }));
    return created;
  };

  const updateElement = (target: string, patch: Partial<Pick<ElementAnnotation, 'title' | 'note'>>) => {
    setStore(prev => ({
      ...prev,
      elements: prev.elements.map(el => (el.target === target ? { ...el, ...patch } : el))
    }));
  };

  const updateRegion = (
    id: string,
    patch: Partial<Pick<RegionAnnotation, 'title' | 'note' | 'notes' | 'x' | 'y' | 'w' | 'h'>>
  ) => {
    setStore(prev => ({
      ...prev,
      regions: prev.regions.map(rg => {
        if (rg.id !== id) return rg;
        const next = { ...rg, ...patch };
        if (patch.notes) return withUpdatedRegionNotes(next, patch.notes);
        return next;
      })
    }));
  };

  const updateRegionNote = (regionId: string, noteId: string, patch: Partial<Pick<RegionNote, 'title' | 'note'>>) => {
    setStore(prev => ({
      ...prev,
      regions: prev.regions.map(rg => {
        if (rg.id !== regionId) return rg;
        const notes = regionNotes(rg).map(item => (item.id === noteId ? { ...item, ...patch } : item));
        return withUpdatedRegionNotes(rg, notes);
      })
    }));
  };

  const addRegionNote = (regionId: string) => {
    let createdId = '';
    setStore(prev => ({
      ...prev,
      regions: prev.regions.map(rg => {
        if (rg.id !== regionId) return rg;
        const existing = regionNotes(rg);
        const created = createRegionNote({ title: `Ghi chú ${existing.length + 1}` });
        createdId = created.id;
        return withUpdatedRegionNotes(rg, [...existing, created]);
      })
    }));
    if (createdId) setActiveRegionNoteId(createdId);
  };

  const deleteRegionNote = (regionId: string, noteId: string) => {
    setStore(prev => ({
      ...prev,
      regions: prev.regions.map(rg => {
        if (rg.id !== regionId) return rg;
        const nextNotes = regionNotes(rg).filter(item => item.id !== noteId);
        return withUpdatedRegionNotes(rg, nextNotes);
      })
    }));
    if (activeRegionNoteId === noteId) setActiveRegionNoteId(null);
  };

  const deleteRegion = (id: string) => {
    setStore(prev => ({ ...prev, regions: prev.regions.filter(rg => rg.id !== id) }));
    if (activeRegionId === id) {
      setActiveRegionId(null);
      setActiveRegionNoteId(null);
    }
  };

  const resetNotes = () => {
    if (!window.confirm('Khôi phục ghi chú vùng và phần tử về mặc định?')) return;
    const next = emptyStore();
    setStore(next);
    setActiveRegionId(null);
    setActiveRegionNoteId(null);
    setActiveElementTarget(null);
  };

  const toPct = (clientX: number, clientY: number) => {
    const el = formRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100
    };
  };

  const onRegionPointerDown = (e: React.PointerEvent) => {
    if (mode !== 'region') return;
    if ((e.target as HTMLElement).closest('[data-region-box]')) return;
    e.preventDefault();
    const p = toPct(e.clientX, e.clientY);
    dragRef.current = { startX: p.x, startY: p.y, drawing: true };
    setDraftRect({ x: p.x, y: p.y, w: 0, h: 0 });
    setActiveRegionId(null);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onRegionPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current?.drawing) return;
    const p = toPct(e.clientX, e.clientY);
    const { startX, startY } = dragRef.current;
    const x = Math.min(startX, p.x);
    const y = Math.min(startY, p.y);
    const w = Math.abs(p.x - startX);
    const h = Math.abs(p.y - startY);
    setDraftRect(clampRect(x, y, w, h));
  };

  const onRegionPointerUp = () => {
    if (!dragRef.current?.drawing || !draftRect) {
      dragRef.current = null;
      return;
    }
    dragRef.current = null;
    if (draftRect.w < 2 || draftRect.h < 2) {
      setDraftRect(null);
      return;
    }
    const firstNote = createRegionNote({ title: 'Ghi chú 1', note: '' });
    const created: RegionAnnotation = {
      id: newId('rg'),
      kind: 'region',
      ...draftRect,
      title: `Vùng ${store.regions.length + 1}`,
      note: '',
      notes: [firstNote]
    };
    setStore(prev => ({ ...prev, regions: [...prev.regions, created] }));
    setActiveRegionId(created.id);
    setActiveRegionNoteId(firstNote.id);
    setDraftRect(null);
  };

  const onPickElement = (target: string) => {
    if (mode === 'guide') {
      // Map chi tiết → bước guide nhóm
      const guideTarget =
        target === 'ngay-tao' || target === 'ngay-giao'
          ? 'ngay'
          : target === 'loai-don' || target === 'mien'
            ? 'mien-loai'
            : target === 'trang-thai' || target === 'nhan-vien'
              ? 'trang-thai-nv'
              : target === 'dvt'
                ? 'sl-vung'
                : target;
      selectGuideTarget(guideTarget);
      return;
    }
    if (mode !== 'element') return;
    ensureElement(target);
    setActiveElementTarget(target);
    setActiveRegionId(null);
  };

  const isElementActive = (target: string) => {
    if (mode === 'element') return activeElementTarget === target;
    if (mode === 'guide') {
      const guideTarget =
        target === 'ngay-tao' || target === 'ngay-giao'
          ? 'ngay'
          : target === 'loai-don' || target === 'mien'
            ? 'mien-loai'
            : target === 'trang-thai' || target === 'nhan-vien'
              ? 'trang-thai-nv'
              : target === 'dvt'
                ? 'sl-vung'
                : target;
      return step.target === guideTarget;
    }
    return false;
  };

  const elementNote = (target: string) => elementByTarget.get(target);

  const Spot = ({
    target,
    className = '',
    children
  }: {
    target: string;
    className?: string;
    children: React.ReactNode;
  }) => {
    const active = isElementActive(target);
    const elNote = elementNote(target);
    const guideStep =
      mode === 'guide'
        ? guideByTarget.get(
            target === 'ngay-tao' || target === 'ngay-giao'
              ? 'ngay'
              : target === 'loai-don' || target === 'mien'
                ? 'mien-loai'
                : target === 'trang-thai' || target === 'nhan-vien'
                  ? 'trang-thai-nv'
                  : target === 'dvt'
                    ? 'sl-vung'
                    : target
          )
        : undefined;
    const stepNo = guideStep ? BAN_GIAO_DH_STEPS.indexOf(guideStep) + 1 : undefined;

    return (
      <button
        type="button"
        onClick={() => onPickElement(target)}
        disabled={mode === 'region'}
        className={`w-full rounded-xl text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ef1b2d]/40 disabled:cursor-crosshair ${className}`}
        aria-pressed={active}
        data-guide-target={target}
        data-element-target={target}
      >
        <GuideSpot
          active={active && mode !== 'region'}
          stepNo={mode === 'guide' ? stepNo : undefined}
          title={guideStep?.title}
          body={mode === 'guide' && active ? guideStep?.body : undefined}
          tip={mode === 'guide' && active ? guideStep?.tip : undefined}
          rules={mode === 'guide' && active ? guideStep?.rules : undefined}
          showNote={mode === 'guide' && active}
        >
          <div className="relative">
            {children}
            {mode === 'element' && elNote?.note ? (
              <span
                aria-hidden
                className="pointer-events-none absolute -right-1 -top-1 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-600 px-1 text-[9px] font-black text-white shadow"
                title="Có ghi chú riêng"
              >
                G
              </span>
            ) : null}
          </div>
        </GuideSpot>
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <BackButton onClick={onBack} />
            <h2 className="text-lg font-black text-zinc-900">Bàn giao · Đơn hàng</h2>
          </div>
          <p className="text-sm font-semibold text-zinc-600">
            Quét vùng để ghi chú chung, hoặc chọn từng ô để ghi chú riêng. Bản tập — không tạo / lưu đơn thật.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ModeButton
            active={mode === 'guide'}
            onClick={() => {
              setMode('guide');
              setActiveRegionId(null);
              setActiveElementTarget(null);
            }}
            icon={<MousePointer2 className="h-3.5 w-3.5" />}
            label="Hướng dẫn"
            hint="Xem các bước hướng dẫn có sẵn"
          />
          <ModeButton
            active={mode === 'region'}
            onClick={() => {
              setMode('region');
              setActiveElementTarget(null);
            }}
            icon={<Scan className="h-3.5 w-3.5" />}
            label="Quét vùng"
            hint="Kéo chuột khoanh vùng → thêm nhiều ghi chú trong cùng vùng"
          />
          <ModeButton
            active={mode === 'element'}
            onClick={() => {
              setMode('element');
              setActiveRegionId(null);
            }}
            icon={<Crosshair className="h-3.5 w-3.5" />}
            label="Chọn phần tử"
            hint="Bấm từng ô → ghi chú riêng cho phần tử đó"
          />
          <button
            type="button"
            onClick={resetNotes}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
            title="Khôi phục ghi chú mặc định"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Mặc định
          </button>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-amber-900">
            Chỉ hướng dẫn · không ghi đơn
          </span>
        </div>
      </div>

      {mode === 'region' ? (
        <div className="shrink-0 border-b border-sky-200 bg-sky-50 px-4 py-2 text-[12px] font-semibold text-sky-950">
          Chế độ quét vùng: kéo chuột trên form để khoanh vùng, rồi thêm <span className="font-black">nhiều ghi chú</span> trong
          cùng vùng (mỗi mục sửa / xóa / copy riêng). Bấm vào khung vùng đã có để mở danh sách ghi chú.
        </div>
      ) : null}
      {mode === 'element' ? (
        <div className="shrink-0 border-b border-violet-200 bg-violet-50 px-4 py-2 text-[12px] font-semibold text-violet-950">
          Chế độ chọn phần tử: bấm từng ô trên form để xem / sửa <span className="font-black">ghi chú riêng</span>. Ô đã có
          ghi chú hiện chấm «G».
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-[96vw] gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_20rem] sm:p-4">
          <div className="min-w-0">
            <div
              ref={formRef}
              className={`relative overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm ${
                mode === 'region' ? 'cursor-crosshair select-none' : ''
              }`}
              onPointerDown={mode === 'region' ? onRegionPointerDown : undefined}
              onPointerMove={mode === 'region' ? onRegionPointerMove : undefined}
              onPointerUp={mode === 'region' ? onRegionPointerUp : undefined}
              onPointerCancel={mode === 'region' ? onRegionPointerUp : undefined}
            >
              {/* Overlay vùng */}
              {(mode === 'region' || mode === 'guide') && (
                <div className="pointer-events-none absolute inset-0 z-40">
                  {store.regions.map(rg => {
                    const selected = activeRegionId === rg.id;
                    return (
                      <button
                        key={rg.id}
                        type="button"
                        data-region-box
                        title={rg.title}
                        onClick={e => {
                          e.stopPropagation();
                          if (mode !== 'region') return;
                          setActiveRegionId(rg.id);
                          setActiveRegionNoteId(regionNotes(rg)[0]?.id ?? null);
                        }}
                        className={`absolute rounded-lg border-2 text-left transition ${
                          selected
                            ? 'border-[#ef1b2d] bg-[#ef1b2d]/15 shadow-md'
                            : 'border-sky-500/80 bg-sky-400/10 hover:bg-sky-400/20'
                        } ${mode === 'region' ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
                        style={{
                          left: `${rg.x}%`,
                          top: `${rg.y}%`,
                          width: `${rg.w}%`,
                          height: `${rg.h}%`
                        }}
                      >
                        <span
                          className={`absolute -left-0.5 -top-0.5 max-w-[90%] truncate rounded-br-md px-1.5 py-0.5 text-[10px] font-black text-white ${
                            selected ? 'bg-[#ef1b2d]' : 'bg-sky-600'
                          }`}
                        >
                          {rg.title || 'Vùng'} · {regionNotes(rg).length}
                        </span>
                      </button>
                    );
                  })}
                  {draftRect ? (
                    <div
                      className="absolute rounded-lg border-2 border-dashed border-[#ef1b2d] bg-[#ef1b2d]/10"
                      style={{
                        left: `${draftRect.x}%`,
                        top: `${draftRect.y}%`,
                        width: `${draftRect.w}%`,
                        height: `${draftRect.h}%`
                      }}
                    />
                  ) : null}
                </div>
              )}

              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Thêm đơn hàng mới</h3>
                  <p className="mt-0.5 text-[11px] font-semibold text-rose-600">
                    Lưu ý: bấm Đồng bộ sản phẩm chỉ thêm sản phẩm mới để chọn, không tính lại định mức các sản phẩm đã chọn.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="inline-flex h-9 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-black text-emerald-800">
                    ↻ Đồng bộ SP (mẫu)
                  </span>
                  <span className="inline-flex h-9 items-center rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-500">
                    Đóng
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 px-3 py-2 sm:grid-cols-4 xl:grid-cols-7">
                <Spot target="ma-don">
                  <DemoField label="Mã đơn *" value={DEMO.orderCode} />
                </Spot>

                <Spot target="ngay-tao">
                  <DemoField label="Ngày tạo *" value={DEMO.createdAt} />
                </Spot>

                <Spot target="ngay-giao">
                  <DemoField label="Ngày giao" value={DEMO.deliveryDate} />
                </Spot>

                <Spot target="loai-don">
                  <DemoField label="Loại đơn" value={DEMO.orderType} />
                </Spot>

                <Spot target="mien">
                  <DemoField label="Miền *" value={DEMO.region} />
                </Spot>

                <Spot target="trang-thai">
                  <DemoField label="Trạng thái" value={DEMO.status} />
                </Spot>

                <Spot target="nhan-vien">
                  <DemoField label="Nhân viên" value={DEMO.staff} />
                </Spot>

                <Spot target="khach-hang" className="col-span-2 sm:col-span-2 xl:col-span-3">
                  <DemoField label="Khách hàng *" value={DEMO.customer} />
                </Spot>

                <Spot target="ghi-chu" className="col-span-2 sm:col-span-2 xl:col-span-4">
                  <DemoField label="Ghi chú" value={DEMO.note} multiline />
                </Spot>

                <div className="col-span-2 min-w-0 sm:col-span-4 xl:col-span-7">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-sm font-black text-zinc-900">
                      Sản phẩm <span className="text-rose-600">*</span>
                    </p>
                    <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-extrabold text-emerald-800">
                      <Plus className="h-3.5 w-3.5" /> Thêm dòng
                    </span>
                  </div>

                  <Spot target="dong-sp">
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3">
                      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[7.5rem_minmax(8rem,1fr)_minmax(10rem,1.2fr)_minmax(6rem,0.7fr)_minmax(8rem,1fr)_2.5rem]">
                        <div>
                          <span className={lineLabelClass}>STT</span>
                          <div className="flex h-10 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-1.5">
                            <span className="text-xs font-black text-zinc-700">1</span>
                            <span className="ml-auto inline-flex gap-0.5 text-emerald-700" title="Thêm SP / nhân bản">
                              <Plus className="h-3.5 w-3.5" />
                              <Plus className="h-3.5 w-3.5 text-lime-600" />
                            </span>
                            <ArrowUp className="h-3.5 w-3.5 text-zinc-400" />
                            <ArrowDown className="h-3.5 w-3.5 text-zinc-400" />
                          </div>
                        </div>
                        <div>
                          <span className={lineLabelClass}>Mã AMIS</span>
                          <div className={`${fieldClass} flex items-center bg-white`}>{DEMO.productCode}</div>
                        </div>
                        <div>
                          <span className={lineLabelClass}>Tên SP</span>
                          <div className={`${fieldClass} flex items-center bg-white`}>{DEMO.productName}</div>
                        </div>
                        <div>
                          <span className={lineLabelClass}>Màng</span>
                          <div className={`${fieldClass} flex items-center bg-white`}>{DEMO.mang}</div>
                        </div>
                        <div>
                          <span className={lineLabelClass}>Ghi chú</span>
                          <div className={`${fieldClass} flex items-center bg-white`}>{DEMO.lineNote}</div>
                        </div>
                        <div className="flex items-end justify-center pb-2 text-xs font-black text-rose-500">X</div>
                      </div>
                    </div>
                  </Spot>

                  <div className="mt-2 space-y-2">
                    <Spot target="ten-sx">
                      <div className="rounded-xl border border-zinc-200 bg-white p-3">
                        <span className={lineLabelClass}>Tên sản xuất</span>
                        <div className={`${fieldClass} flex min-h-[3rem] items-center leading-snug`}>
                          {DEMO.productionName}
                        </div>
                      </div>
                    </Spot>

                    <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
                      <Spot target="sl-lenh-sx">
                        <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-2">
                          <span className={lineLabelClass}>SL lệnh SX</span>
                          <div className={`${fieldClass} flex items-center border-amber-200 bg-amber-50`}>
                            {DEMO.slLenhSx}
                          </div>
                        </div>
                      </Spot>

                      <Spot target="dvt">
                        <div className="rounded-xl border border-zinc-200 bg-white p-2">
                          <span className={lineLabelClass}>ĐVT</span>
                          <div className={`${fieldClass} flex items-center`}>{DEMO.unit}</div>
                        </div>
                      </Spot>

                      <Spot target="sl-vung" className="col-span-2 md:col-span-2 xl:col-span-4">
                        <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-zinc-200 bg-white p-2">
                          {[
                            ['SL Bắc', DEMO.slBac],
                            ['SL Trung', DEMO.slTrung],
                            ['SL Nam', DEMO.slNam],
                            ['SL (tổng)', DEMO.slTotal]
                          ].map(([label, value]) => (
                            <div key={label}>
                              <span className={lineLabelClass}>{label}</span>
                              <div className={`${fieldClass} flex items-center`}>{value}</div>
                            </div>
                          ))}
                        </div>
                      </Spot>

                      <Spot target="kg" className="col-span-2 md:col-span-4 xl:col-span-2">
                        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-zinc-200 bg-white p-2 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
                          {[
                            ['TL 1 SP', DEMO.weight1],
                            ['KG (nhập)', DEMO.tongKg],
                            ['M2', DEMO.m2],
                            ['M dài', DEMO.mDai]
                          ].map(([label, value]) => (
                            <div key={label}>
                              <span className={lineLabelClass}>{label}</span>
                              <div className={`${fieldClass} flex items-center`}>{value}</div>
                            </div>
                          ))}
                        </div>
                      </Spot>
                    </div>
                  </div>
                </div>
              </div>

              <Spot target="luu">
                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
                  <span className="inline-flex h-10 items-center rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600">
                    Hủy
                  </span>
                  <span className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white opacity-80">
                    <Save className="h-4 w-4" /> Lưu đơn
                  </span>
                  <span className="text-[11px] font-semibold text-zinc-500">(trên bản tập: không gọi API)</span>
                </div>
              </Spot>
            </div>
          </div>

          {/* Panel ghi chú bên phải */}
          <aside className="space-y-3 lg:sticky lg:top-3 lg:self-start">
            {mode === 'region' ? (
              activeRegion ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-black uppercase tracking-wide text-sky-800">
                        {activeRegion.title || 'Vùng'} · {activeRegionNotes.length} ghi chú
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRegionId(null);
                          setActiveRegionNoteId(null);
                        }}
                        className="rounded-md px-2 py-1 text-[10px] font-bold text-zinc-500 hover:bg-white"
                      >
                        Đóng
                      </button>
                    </div>
                    <label className="mb-2 block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Tên vùng</span>
                      <input
                        value={activeRegion.title}
                        onChange={e => updateRegion(activeRegion.id, { title: e.target.value })}
                        className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold outline-none focus:border-sky-400"
                        placeholder="Vùng 1"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => addRegionNote(activeRegion.id)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg bg-sky-600 px-3 text-[11px] font-extrabold text-white hover:bg-sky-500"
                      >
                        <Plus className="h-3.5 w-3.5" /> Thêm ghi chú
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRegion(activeRegion.id)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[11px] font-extrabold text-rose-700"
                      >
                        Xóa vùng
                      </button>
                    </div>
                  </div>

                  <ul className="space-y-1">
                    {activeRegionNotes.map((item, index) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setActiveRegionNoteId(item.id)}
                          className={`w-full truncate rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold ${
                            activeRegionNote?.id === item.id
                              ? 'bg-[#ef1b2d]/10 text-[#ef1b2d] ring-1 ring-[#ef1b2d]/30'
                              : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                          }`}
                        >
                          {item.title || `Ghi chú ${index + 1}`}
                          {item.note.trim() ? ` · ${item.note.trim().slice(0, 40)}` : ' · (trống)'}
                        </button>
                      </li>
                    ))}
                  </ul>

                  {activeRegionNote ? (
                    <NoteEditor
                      heading={`Ghi chú · ${activeRegion.title || 'vùng'}`}
                      title={activeRegionNote.title}
                      note={activeRegionNote.note}
                      onTitleChange={v => updateRegionNote(activeRegion.id, activeRegionNote.id, { title: v })}
                      onNoteChange={v => updateRegionNote(activeRegion.id, activeRegionNote.id, { note: v })}
                      onClose={() => setActiveRegionNoteId(null)}
                      onDelete={() => deleteRegionNote(activeRegion.id, activeRegionNote.id)}
                      deleteLabel="Xóa ghi chú"
                      onCopy={() => handleCopyRegion(activeRegion, activeRegionNote)}
                      copyStatus={copyStatus[`${activeRegion.id}:${activeRegionNote.id}`] || 'idle'}
                    />
                  ) : (
                    <p className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3 text-[12px] font-semibold text-zinc-600">
                      Chọn một ghi chú phía trên, hoặc bấm Thêm ghi chú.
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50/80 p-3 text-[12px] font-semibold text-sky-900">
                  Kéo chuột khoanh một vùng trên form, hoặc bấm vào vùng đã có để thêm / sửa nhiều ghi chú trong cùng vùng.
                  <p className="mt-2 text-[11px] text-sky-800">Đang có {store.regions.length} vùng.</p>
                </div>
              )
            ) : null}

            {mode === 'element' ? (
              activeElement ? (
                <NoteEditor
                  heading={`Ghi chú riêng · ${ELEMENT_LABELS[activeElement.target] || activeElement.target}`}
                  title={activeElement.title}
                  note={activeElement.note}
                  onTitleChange={v => updateElement(activeElement.target, { title: v })}
                  onNoteChange={v => updateElement(activeElement.target, { note: v })}
                  onClose={() => setActiveElementTarget(null)}
                  onCopy={() => handleCopyElement(activeElement)}
                  copyStatus={copyStatus[activeElement.id] || 'idle'}
                />
              ) : (
                <div className="rounded-xl border border-dashed border-violet-300 bg-violet-50/80 p-3 text-[12px] font-semibold text-violet-950">
                  Bấm một ô trên form để xem / sửa ghi chú riêng của phần tử đó.
                </div>
              )
            ) : null}

            {mode === 'guide' ? (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-[12px] font-semibold text-zinc-700">
                Đang xem hướng dẫn theo bước. Chuyển sang <span className="font-black">Quét vùng</span> hoặc{' '}
                <span className="font-black">Chọn phần tử</span> để thêm / sửa ghi chú.
                {store.regions.length > 0 ? (
                  <ul className="mt-2 space-y-1.5">
                    {store.regions.map(rg => {
                      const notes = regionNotes(rg);
                      return (
                        <li key={rg.id} className="rounded-lg border border-sky-200 bg-white p-2 shadow-2xs">
                          <p className="text-[10px] font-black uppercase tracking-wide text-sky-700">
                            {rg.title} · {notes.length} ghi chú
                          </p>
                          <ul className="mt-1.5 space-y-1.5">
                            {notes.map((item, index) => {
                              const status = copyStatus[`${rg.id}:${item.id}`] || 'idle';
                              return (
                                <li key={item.id} className="rounded-md border border-zinc-100 bg-zinc-50 p-1.5">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <p className="text-[10px] font-bold text-zinc-700">
                                      {item.title || `Ghi chú ${index + 1}`}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyRegion(rg, item)}
                                      title="Sao chép ghi chú này và vị trí vùng code"
                                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold transition ${
                                        status === 'success'
                                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300'
                                          : status === 'error'
                                            ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-300'
                                            : 'border border-zinc-200 bg-white text-zinc-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800'
                                      }`}
                                    >
                                      {status === 'success' ? (
                                        <>
                                          <Check className="h-3 w-3 text-emerald-600" />
                                          <span>Đã chép</span>
                                        </>
                                      ) : status === 'error' ? (
                                        <>
                                          <AlertCircle className="h-3 w-3 text-rose-600" />
                                          <span>Lỗi chép</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="h-3 w-3 text-zinc-500" />
                                          <span>Sao chép</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <p className="mt-1 text-[11px] leading-snug text-zinc-700 whitespace-pre-wrap">
                                    {item.note || '(chưa có ghi chú)'}
                                  </p>
                                </li>
                              );
                            })}
                          </ul>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {(mode === 'region' || mode === 'element') && (
              <div className="rounded-xl border border-zinc-200 bg-white p-3">
                <p className="mb-2 text-[10px] font-black uppercase tracking-wide text-zinc-500">
                  {mode === 'region' ? 'Danh sách vùng' : 'Phần tử có ghi chú'}
                </p>
                {mode === 'region' ? (
                  <ul className="max-h-56 space-y-1 overflow-y-auto">
                    {store.regions.map(rg => {
                      const status = copyStatus[rg.id] || 'idle';
                      const count = regionNotes(rg).length;
                      return (
                        <li key={rg.id} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveRegionId(rg.id);
                              setActiveRegionNoteId(regionNotes(rg)[0]?.id ?? null);
                            }}
                            className={`flex-1 truncate rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold ${
                              activeRegionId === rg.id ? 'bg-[#ef1b2d]/10 text-[#ef1b2d]' : 'hover:bg-zinc-50 text-zinc-700'
                            }`}
                          >
                            {rg.title || 'Vùng'} · {count}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyRegion(rg)}
                            title="Sao chép tất cả ghi chú và vị trí vùng code"
                            className={`rounded-md p-1.5 transition ${
                              status === 'success'
                                ? 'bg-emerald-50 text-emerald-700'
                                : status === 'error'
                                ? 'bg-rose-50 text-rose-700'
                                : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
                            }`}
                          >
                            {status === 'success' ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : status === 'error' ? (
                              <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <ul className="max-h-56 space-y-1 overflow-y-auto">
                    {store.elements
                      .filter(el => el.note.trim())
                      .map(el => {
                        const status = copyStatus[el.id] || 'idle';
                        return (
                          <li key={el.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setActiveElementTarget(el.target)}
                              className={`flex-1 truncate rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold ${
                                activeElementTarget === el.target
                                  ? 'bg-violet-100 text-violet-900'
                                  : 'hover:bg-zinc-50 text-zinc-700'
                              }`}
                            >
                              {el.title || ELEMENT_LABELS[el.target] || el.target}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyElement(el)}
                              title="Sao chép yêu cầu và vị trí vùng code"
                              className={`rounded-md p-1.5 transition ${
                                status === 'success'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : status === 'error'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
                              }`}
                            >
                              {status === 'success' ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : status === 'error' ? (
                                <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </li>
                        );
                      })}
                  </ul>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>

      {mode === 'guide' ? (
        <BanGiaoDhCoach
          stepIndex={stepIndex}
          onPrev={() => setStepIndex(i => Math.max(0, i - 1))}
          onNext={() => setStepIndex(i => Math.min(BAN_GIAO_DH_STEPS.length - 1, i + 1))}
          onJump={setStepIndex}
          onExit={onBack}
        />
      ) : null}
    </div>
  );
}
