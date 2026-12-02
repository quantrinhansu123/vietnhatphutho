import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  MousePointer2,
  Plus,
  RotateCcw,
  Scan
} from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';
import { NoteEditor } from '../ban-giao-shared/NoteEditor';
import { copyToClipboard } from '../ban-giao-shared/annotations';
import {
  type AnnotMode,
  type ElementAnnotation,
  type RegionAnnotation,
  type RegionNote,
  clampRect,
  createRegionNote,
  emptyStore,
  loadAnnotations,
  newId,
  regionNotes,
  saveAnnotations,
  withUpdatedRegionNotes,
  ELEMENT_LABELS
} from './annotations';
import { formatElementCopyText, formatRegionCopyText } from './codeLocations';
import { BAN_GIAO_LENH_SX_STEPS_BY_VIEW, BanGiaoLenhSxCoach } from './guide';
import {
  DEMO_ORDERS,
  INITIAL_DEMO_PRODUCTION_ORDERS,
  INITIAL_PRINT_PREVIEW_META,
  LENH_SX_GUIDE_VIEWS,
  type DemoPrintPreviewMeta,
  type DemoPrintPreviewRow,
  type DemoProductionOrderRow,
  type LenhSxGuideView,
  applyDemoAutofillLines,
  buildOrderNotesForEntryLines,
  createEmptyDemoLine,
  createEntryLineFromProduct,
  createPrintPreviewRowsFromOrder
} from './views';
import {
  LenhSxAutofillView,
  LenhSxDetailView,
  LenhSxListView,
  LenhSxPrintPreviewView,
  type OrderFormState,
  ProductionOrderFormCanvas,
  type SpotContext
} from './LenhSxViews';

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

function buildInitialCreateForm(): OrderFormState {
  return {
    code: '',
    startDate: '2026-12-01',
    startTime: '06:00',
    endDate: '2026-12-01',
    endTime: '18:00',
    shifts: ['12C1'],
    machine: 'MAY01 · Máy Đặc 1',
    status: 'Chờ sx',
    note: '',
    lines: [createEntryLineFromProduct(DEMO_ORDERS[0].products[0], 'c0')]
  };
}

function buildEditFormFromOrder(order: DemoProductionOrderRow): OrderFormState {
  return {
    id: order.id,
    code: order.code,
    startDate: order.startDate,
    startTime: order.startTime,
    endDate: order.endDate,
    endTime: order.endTime,
    shifts: order.shift
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
    machine: order.machine,
    status: order.status,
    note: order.note,
    lines: order.lines.length > 0 ? order.lines.map(l => ({ ...l })) : [createEmptyDemoLine('edit-1')]
  };
}

export function BanGiaoLenhSxPanel({
  onBack,
  onOpenReal
}: {
  onBack: () => void;
  onOpenReal?: () => void;
}) {
  const [mode, setMode] = useState<AnnotMode>('guide');
  const [activeView, setActiveView] = useState<LenhSxGuideView>('list');
  const [stepIndexByView, setStepIndexByView] = useState<Record<LenhSxGuideView, number>>({
    list: 0,
    create: 0,
    autofill: 0,
    edit: 0,
    detail: 0,
    'print-preview': 0
  });

  const [store, setStore] = useState(() => loadAnnotations());
  const [activeRegionId, setActiveRegionId] = useState<string | null>(null);
  const [activeRegionNoteId, setActiveRegionNoteId] = useState<string | null>(null);
  const [activeElementTarget, setActiveElementTarget] = useState<string | null>(null);
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [copyStatus, setCopyStatus] = useState<Record<string, 'idle' | 'success' | 'error'>>({});

  // Demo interactive workflow state (never calls real API)
  const [demoOrders, setDemoOrders] = useState<DemoProductionOrderRow[]>(INITIAL_DEMO_PRODUCTION_ORDERS);
  const [hasModifiedDemoOrders, setHasModifiedDemoOrders] = useState(false);
  const [listFeedback, setListFeedback] = useState('');
  const [createFeedback, setCreateFeedback] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(INITIAL_DEMO_PRODUCTION_ORDERS[0].id);

  const [createForm, setCreateForm] = useState<OrderFormState>(() => buildInitialCreateForm());
  const [editForm, setEditForm] = useState<OrderFormState>(() =>
    buildEditFormFromOrder(INITIAL_DEMO_PRODUCTION_ORDERS[0])
  );
  const [printMeta, setPrintMeta] = useState<DemoPrintPreviewMeta>(INITIAL_PRINT_PREVIEW_META);
  const [printRows, setPrintRows] = useState<DemoPrintPreviewRow[]>(() =>
    createPrintPreviewRowsFromOrder(INITIAL_DEMO_PRODUCTION_ORDERS[0])
  );

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; drawing: boolean } | null>(null);

  useEffect(() => {
    saveAnnotations(store);
  }, [store]);

  const elementByTarget = useMemo(() => {
    const map = new Map<string, ElementAnnotation>();
    for (const item of store.elements) map.set(item.target, item);
    return map;
  }, [store.elements]);

  const activeOrder = useMemo(
    () => demoOrders.find(item => item.id === selectedOrderId) ?? demoOrders[0] ?? INITIAL_DEMO_PRODUCTION_ORDERS[0],
    [demoOrders, selectedOrderId]
  );

  const viewMeta = useMemo(
    () => LENH_SX_GUIDE_VIEWS.find(v => v.id === activeView) ?? LENH_SX_GUIDE_VIEWS[0],
    [activeView]
  );
  const stepsInView = BAN_GIAO_LENH_SX_STEPS_BY_VIEW[activeView] ?? [];
  const currentStepIndex = Math.max(0, Math.min(stepsInView.length - 1, stepIndexByView[activeView] ?? 0));
  const activeStep = stepsInView[currentStepIndex] ?? null;

  const regionsInCurrentView = useMemo(
    () => store.regions.filter(rg => (rg.view || 'create') === activeView),
    [store.regions, activeView]
  );

  const regionCountByView = useMemo(() => {
    const counts = new Map<string, number>();
    for (const rg of store.regions) {
      const v = rg.view || 'create';
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return counts;
  }, [store.regions]);

  const activeRegion = store.regions.find(r => r.id === activeRegionId) ?? null;
  const activeRegionNotes = activeRegion ? regionNotes(activeRegion) : [];
  const activeRegionNote =
    activeRegionNotes.find(n => n.id === activeRegionNoteId) ?? activeRegionNotes[0] ?? null;
  const activeElement = activeElementTarget ? elementByTarget.get(activeElementTarget) ?? null : null;

  const switchView = (nextView: LenhSxGuideView) => {
    setActiveView(nextView);
    setDraftRect(null);
    if (activeRegion && (activeRegion.view || 'create') !== nextView) {
      setActiveRegionId(null);
      setActiveRegionNoteId(null);
    }
    setActiveElementTarget(null);
  };

  const setCurrentViewStep = (nextIndex: number) => {
    const bounded = Math.max(0, Math.min(Math.max(0, stepsInView.length - 1), nextIndex));
    setStepIndexByView(prev => ({ ...prev, [activeView]: bounded }));
  };

  const selectStepByTarget = (target: string) => {
    const idx = stepsInView.findIndex(item => item.target === target);
    if (idx >= 0) setCurrentViewStep(idx);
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

  const selectElementTarget = (target: string) => {
    ensureElement(target);
    setActiveElementTarget(target);
    setActiveRegionId(null);
    setActiveRegionNoteId(null);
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
        return patch.notes ? withUpdatedRegionNotes(next, patch.notes) : next;
      })
    }));
  };

  const updateRegionNote = (
    regionId: string,
    noteId: string,
    patch: Partial<Pick<RegionNote, 'title' | 'note'>>
  ) => {
    setStore(prev => ({
      ...prev,
      regions: prev.regions.map(rg => {
        if (rg.id !== regionId) return rg;
        return withUpdatedRegionNotes(
          rg,
          regionNotes(rg).map(item => (item.id === noteId ? { ...item, ...patch } : item))
        );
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
        return withUpdatedRegionNotes(
          rg,
          regionNotes(rg).filter(item => item.id !== noteId)
        );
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

  const resetAnnotations = () => {
    if (!window.confirm('Khôi phục toàn bộ ghi chú vùng và phần tử về mặc định?')) return;
    setStore(emptyStore());
    setActiveRegionId(null);
    setActiveRegionNoteId(null);
    setActiveElementTarget(null);
  };

  const handleCopyRegion = async (rg: RegionAnnotation, note?: RegionNote | null) => {
    const container = (rg.view || 'create') === activeView ? canvasRef.current : null;
    const text = formatRegionCopyText(rg, container, note);
    const key = note ? `${rg.id}:${note.id}` : rg.id;
    const ok = await copyToClipboard(text);
    setCopyStatus(prev => ({ ...prev, [key]: ok ? 'success' : 'error' }));
    setTimeout(() => setCopyStatus(prev => ({ ...prev, [key]: 'idle' })), 2000);
  };

  const handleCopyElement = async (el: ElementAnnotation) => {
    const text = formatElementCopyText(el);
    const ok = await copyToClipboard(text);
    setCopyStatus(prev => ({ ...prev, [el.id]: ok ? 'success' : 'error' }));
    setTimeout(() => setCopyStatus(prev => ({ ...prev, [el.id]: 'idle' })), 2000);
  };

  const toPct = (clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(rect.width, 1)) * 100,
      y: ((clientY - rect.top) / Math.max(rect.height, 1)) * 100
    };
  };

  const onRegionPointerDown = (e: React.PointerEvent) => {
    if (mode !== 'region') return;
    if ((e.target as HTMLElement).closest('[data-region-box]')) return;
    const p = toPct(e.clientX, e.clientY);
    dragRef.current = { startX: p.x, startY: p.y, drawing: true };
    setDraftRect(clampRect(p.x, p.y, 0.5, 0.5));
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onRegionPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current?.drawing) return;
    const { startX, startY } = dragRef.current;
    const p = toPct(e.clientX, e.clientY);
    setDraftRect(
      clampRect(Math.min(startX, p.x), Math.min(startY, p.y), Math.abs(p.x - startX), Math.abs(p.y - startY))
    );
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
      view: activeView,
      ...draftRect,
      title: `${viewMeta.shortLabel} · Vùng ${regionsInCurrentView.length + 1}`,
      note: '',
      notes: [firstNote]
    };
    setStore(prev => ({ ...prev, regions: [...prev.regions, created] }));
    setActiveRegionId(created.id);
    setActiveRegionNoteId(firstNote.id);
    setDraftRect(null);
  };

  // Interactive demo navigation handlers
  const handleOpenCreateView = () => {
    setCreateFeedback('');
    setListFeedback('');
    setCreateForm(buildInitialCreateForm());
    switchView('create');
  };

  const handleOpenDetailView = (row: DemoProductionOrderRow) => {
    setSelectedOrderId(row.id);
    setListFeedback('');
    switchView('detail');
  };

  const handleOpenEditView = (row: DemoProductionOrderRow) => {
    setSelectedOrderId(row.id);
    setListFeedback('');
    setEditForm(buildEditFormFromOrder(row));
    switchView('edit');
  };

  const handleOpenPrintPreviewView = (row: DemoProductionOrderRow) => {
    setSelectedOrderId(row.id);
    setListFeedback('');
    setPrintRows(createPrintPreviewRowsFromOrder(row));
    switchView('print-preview');
  };

  const handleCreateSubmit = () => {
    const refs = [...new Set(createForm.lines.map(l => l.orderRef.trim()).filter(Boolean))];
    const autoCode = createForm.code.trim() || `LSX-${refs.join('-') || Date.now().toString().slice(-4)}`;
    const autoNote = createForm.note.trim() || buildOrderNotesForEntryLines(createForm.lines, DEMO_ORDERS);
    const createdRow: DemoProductionOrderRow = {
      id: newId('lsx'),
      code: autoCode.replace(/[,;|/]+/g, '-'),
      name: `Lệnh SX ${refs.join(', ') || autoCode}`,
      orderRef: refs.join(', ') || '-',
      customer:
        refs
          .map(code => DEMO_ORDERS.find(o => o.orderCode === code)?.customer)
          .filter(Boolean)
          .join(', ') || 'Khách mẫu',
      shift: createForm.shifts.join(', '),
      machine: createForm.machine,
      startDate: createForm.startDate,
      startTime: createForm.startTime,
      endDate: createForm.endDate,
      endTime: createForm.endTime,
      status: createForm.status,
      staff: 'Chưa phân công',
      note: autoNote,
      createdAt: `${createForm.startDate}T${createForm.startTime}`,
      lines: createForm.lines.map(l => ({ ...l })),
      progress: createForm.lines.map(l => ({
        productCode: l.productCode || 'SP-NEW',
        productionName: l.productionName || l.productName || 'Sản phẩm mới',
        plannedQty: Math.max(0, Number(l.quantity) || 0),
        actualQty: 0,
        status: 'pending'
      }))
    };
    setDemoOrders(prev => [createdRow, ...prev]);
    setSelectedOrderId(createdRow.id);
    setHasModifiedDemoOrders(true);
    setListFeedback(`Đã tạo lệnh mẫu ${createdRow.code} (mô phỏng 1 bản ghi cho ca ${createdRow.shift}).`);
    switchView('list');
  };

  const handleEditSubmit = () => {
    const refs = [...new Set(editForm.lines.map(l => l.orderRef.trim()).filter(Boolean))];
    const targetId = editForm.id || activeOrder.id;
    setDemoOrders(prev =>
      prev.map(row =>
        row.id !== targetId
          ? row
          : {
              ...row,
              code: editForm.code.trim() || row.code,
              orderRef: refs.join(', ') || row.orderRef,
              shift: editForm.shifts.join(', ') || row.shift,
              machine: editForm.machine || row.machine,
              startDate: editForm.startDate,
              startTime: editForm.startTime,
              endDate: editForm.endDate,
              endTime: editForm.endTime,
              status: editForm.status,
              note: editForm.note,
              lines: editForm.lines.map(l => ({ ...l })),
              progress: editForm.lines.map((l, idx) => ({
                productCode: l.productCode || row.progress[idx]?.productCode || 'SP',
                productionName: l.productionName || l.productName || 'Sản phẩm',
                plannedQty: Math.max(0, Number(l.quantity) || 0),
                actualQty: row.progress[idx]?.actualQty ?? 0,
                status: row.progress[idx]?.status ?? 'pending'
              }))
            }
      )
    );
    setHasModifiedDemoOrders(true);
    setListFeedback(`Đã cập nhật lệnh mẫu ${editForm.code || activeOrder.code} (mô phỏng PATCH).`);
    switchView('list');
  };

  const handleDeleteOrder = (id: string) => {
    const target = demoOrders.find(r => r.id === id);
    setDemoOrders(prev => prev.filter(r => r.id !== id));
    setHasModifiedDemoOrders(true);
    setListFeedback(`Đã xóa lệnh mẫu ${target?.code || ''} và hoàn SL về đơn hàng (mô phỏng).`);
  };

  const handleResetDemoData = () => {
    setDemoOrders(INITIAL_DEMO_PRODUCTION_ORDERS);
    setSelectedOrderId(INITIAL_DEMO_PRODUCTION_ORDERS[0].id);
    setHasModifiedDemoOrders(false);
    setListFeedback('Đã khôi phục dữ liệu mẫu mặc định.');
  };

  const spotCtx: SpotContext = {
    mode,
    activeStep,
    stepsInView,
    activeElementTarget,
    elementByTarget,
    onSelectStepTarget: selectStepByTarget,
    onSelectElementTarget: selectElementTarget
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      {/* Header + Mode toolbar */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-xs">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <BackButton onClick={onBack} />
            <h2 className="text-lg font-black text-zinc-900">Bàn giao · Lệnh Sản xuất</h2>
            {onOpenReal ? (
              <button
                type="button"
                onClick={onOpenReal}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[11px] font-extrabold text-zinc-700 hover:bg-zinc-100"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Mở /lenh-san-xuat thật
              </button>
            ) : null}
          </div>
          <p className="text-xs font-semibold text-zinc-600">
            Đầy đủ 6 view luồng Lệnh SX (Danh sách · Thêm mới · Tự điền ĐH · Chỉnh sửa · Chi tiết · In) — bấm nút để chuyển view thật, khoanh vùng hoặc ghi chú từng phần tử.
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
            hint="Xem hướng dẫn từng bước và bấm thử các nút mở view"
          />
          <ModeButton
            active={mode === 'region'}
            onClick={() => {
              setMode('region');
              setActiveElementTarget(null);
            }}
            icon={<Scan className="h-3.5 w-3.5" />}
            label="Quét vùng"
            hint="Kéo chuột khoanh vùng trên view đang mở để thêm nhiều ghi chú"
          />
          <ModeButton
            active={mode === 'element'}
            onClick={() => {
              setMode('element');
              setActiveRegionId(null);
              setActiveRegionNoteId(null);
            }}
            icon={<Crosshair className="h-3.5 w-3.5" />}
            label="Chọn phần tử"
            hint="Bấm vào từng ô / nút để xem hoặc sửa ghi chú riêng"
          />
          <button
            type="button"
            onClick={resetAnnotations}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Mặc định
          </button>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-amber-900">
            Chỉ hướng dẫn · không ghi DB
          </span>
        </div>
      </div>

      {/* Thanh chuyển 6 view cố định (luôn bấm được ở mọi mode) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white p-2 shadow-xs">
        {LENH_SX_GUIDE_VIEWS.map(view => {
          const isCurrent = activeView === view.id;
          const rgCount = regionCountByView.get(view.id) ?? 0;
          return (
            <button
              key={view.id}
              type="button"
              onClick={() => {
                if (view.id === 'edit' && !editForm.id) {
                  setEditForm(buildEditFormFromOrder(activeOrder));
                }
                if (view.id === 'print-preview' && printRows.length === 0) {
                  setPrintRows(createPrintPreviewRowsFromOrder(activeOrder));
                }
                switchView(view.id);
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                isCurrent
                  ? 'border-zinc-950 bg-zinc-950 text-white shadow-xs'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <span>{view.label}</span>
              {rgCount > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                    isCurrent ? 'bg-[#ef1b2d] text-white' : 'bg-sky-100 text-sky-800'
                  }`}
                >
                  {rgCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Banner hướng dẫn theo mode */}
      {mode === 'region' ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-950">
          Chế độ <span className="font-black">Quét vùng ({viewMeta.label})</span>: kéo chuột trên khung form để khoanh vùng mới và thêm{' '}
          <span className="font-black">nhiều ghi chú</span> độc lập. Chuyển sang view khác bằng thanh 6 tab phía trên.
        </div>
      ) : mode === 'element' ? (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-xs font-semibold text-violet-950">
          Chế độ <span className="font-black">Chọn phần tử ({viewMeta.label})</span>: bấm vào bất kỳ ô nhập / nút / bảng nào để xem hoặc sửa{' '}
          <span className="font-black">ghi chú riêng</span>. Phần tử có ghi chú hiện chấm tím «G».
        </div>
      ) : null}

      {/* Grid chính: Canvas bên trái + Sidebar bên phải */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div
          ref={canvasRef}
          onPointerDown={mode === 'region' ? onRegionPointerDown : undefined}
          onPointerMove={mode === 'region' ? onRegionPointerMove : undefined}
          onPointerUp={mode === 'region' ? onRegionPointerUp : undefined}
          onPointerCancel={mode === 'region' ? onRegionPointerUp : undefined}
          className={`relative min-w-0 ${mode === 'region' ? 'cursor-crosshair select-none' : ''}`}
        >
          {/* Overlay vùng cho view hiện tại */}
          {(mode === 'region' || mode === 'guide') && (
            <div className="pointer-events-none absolute inset-0 z-40">
              {regionsInCurrentView.map(rg => {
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
                    style={{
                      left: `${rg.x}%`,
                      top: `${rg.y}%`,
                      width: `${rg.w}%`,
                      height: `${rg.h}%`
                    }}
                    className={`absolute rounded-lg border-2 text-left transition ${
                      selected
                        ? 'border-[#ef1b2d] bg-[#ef1b2d]/15 shadow-md'
                        : 'border-sky-500/80 bg-sky-400/10 hover:bg-sky-400/20'
                    } ${mode === 'region' ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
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

          {activeView === 'list' ? (
            <LenhSxListView
              ctx={spotCtx}
              orders={demoOrders}
              actionFeedback={listFeedback}
              hasModifiedDemoOrders={hasModifiedDemoOrders}
              onResetDemoOrders={handleResetDemoData}
              onOpenCreate={handleOpenCreateView}
              onOpenDetail={handleOpenDetailView}
              onOpenEdit={handleOpenEditView}
              onOpenPrintPreview={handleOpenPrintPreviewView}
              onDeleteOrder={handleDeleteOrder}
            />
          ) : null}

          {activeView === 'create' ? (
            <ProductionOrderFormCanvas
              variant="create"
              ctx={spotCtx}
              form={createForm}
              onChangeForm={setCreateForm}
              feedbackMessage={createFeedback}
              onOpenAutofill={() => switchView('autofill')}
              onCancel={() => switchView('list')}
              onSubmit={handleCreateSubmit}
            />
          ) : null}

          {activeView === 'autofill' ? (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-950">
                Quy tắc Tự điền: không lọc theo Ngày bắt đầu; tự loại mọi Đơn cắt lẻ (DH-CL-09 đi qua{' '}
                <code className="font-mono">/lenh-cat-le</code>), giữ nguyên <code className="font-mono">san_pham_id</code> từng dòng.
              </div>
              <LenhSxAutofillView
                ctx={spotCtx}
                hasExistingLines={createForm.lines.some(
                  l => l.orderRef.trim() || l.productCode.trim() || Number(l.quantity) > 0
                )}
                onBackToCreate={() => switchView('create')}
                onApplyProducts={(chosen, appendMode) => {
                  setCreateForm(prev => ({
                    ...prev,
                    lines: applyDemoAutofillLines(prev.lines, chosen, appendMode)
                  }));
                  setCreateFeedback(
                    `Đã tự điền ${chosen.length} dòng sản phẩm từ đơn hàng (${appendMode ? 'nối thêm' : 'thay mới'}).`
                  );
                  switchView('create');
                }}
              />
            </div>
          ) : null}

          {activeView === 'edit' ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs">
                <div className="space-y-0.5">
                  <span className="font-bold text-zinc-600">
                    Chọn nhanh lệnh mẫu để thực hành Chỉnh sửa:
                  </span>
                  <p className="text-[11px] font-semibold text-sky-900">
                    Khác Thêm mới: không có «Tự điền từ đơn hàng», có đủ Ngày giờ bắt đầu/kết thúc và Máy không khóa theo ca.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {demoOrders.map(row => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => handleOpenEditView(row)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                        (editForm.id || activeOrder.id) === row.id
                          ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      {row.code}
                    </button>
                  ))}
                </div>
              </div>
              <ProductionOrderFormCanvas
                variant="edit"
                ctx={spotCtx}
                form={editForm}
                onChangeForm={setEditForm}
                feedbackMessage=""
                onCancel={() => switchView('list')}
                onSubmit={handleEditSubmit}
              />
            </div>
          ) : null}

          {activeView === 'detail' ? (
            <LenhSxDetailView
              ctx={spotCtx}
              row={activeOrder}
              onClose={() => switchView('list')}
            />
          ) : null}

          {activeView === 'print-preview' ? (
            <LenhSxPrintPreviewView
              ctx={spotCtx}
              row={activeOrder}
              meta={printMeta}
              onChangeMeta={setPrintMeta}
              rows={printRows}
              onChangeRows={setPrintRows}
              onClose={() => switchView('list')}
            />
          ) : null}
        </div>

        {/* Sidebar bên phải */}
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
                      className="rounded-md px-2 py-0.5 text-[10px] font-bold text-zinc-500 hover:bg-white"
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
                  {activeRegionNotes.map((item, idx) => (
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
                        {item.title || `Ghi chú ${idx + 1}`}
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
                ) : null}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50/80 p-3 text-xs font-semibold text-sky-900">
                Kéo chuột khoanh một vùng trên view <span className="font-black">{viewMeta.shortLabel}</span> hoặc chọn vùng đã lưu bên dưới.
              </div>
            )
          ) : null}

          {mode === 'element' ? (
            activeElement ? (
              <NoteEditor
                heading={`Ghi chú phần tử · ${ELEMENT_LABELS[activeElement.target] || activeElement.target}`}
                title={activeElement.title}
                note={activeElement.note}
                onTitleChange={v => updateElement(activeElement.target, { title: v })}
                onNoteChange={v => updateElement(activeElement.target, { note: v })}
                onClose={() => setActiveElementTarget(null)}
                onCopy={() => handleCopyElement(activeElement)}
                copyStatus={copyStatus[activeElement.id] || 'idle'}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-violet-300 bg-violet-50/80 p-3 text-xs font-semibold text-violet-950">
                Bấm một khối hoặc ô trên view đang mở để xem và chỉnh sửa ghi chú riêng.
              </div>
            )
          ) : null}

          {mode === 'guide' ? (
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-xs">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#ef1b2d]">
                  View đang mở
                </p>
                <p className="mt-0.5 text-sm font-black text-zinc-950">{viewMeta.label}</p>
                <p className="mt-1 text-xs font-semibold leading-relaxed text-zinc-600">{viewMeta.description}</p>
                <p className="mt-1.5 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-600">
                  Cách mở thật: {viewMeta.triggerHint}
                </p>
                <p className="mt-1 text-[10px] font-mono text-zinc-400">{viewMeta.realFile}</p>
              </div>

              <div>
                <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  Mục hướng dẫn trong view ({stepsInView.length} bước)
                </p>
                <ul className="max-h-56 space-y-1 overflow-y-auto pr-0.5">
                  {stepsInView.map((s, idx) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => setCurrentViewStep(idx)}
                        className={`w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                          idx === currentStepIndex
                            ? 'bg-[#ef1b2d] text-white'
                            : 'border border-zinc-100 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        {s.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {regionsInCurrentView.length > 0 ? (
                <div className="border-t border-zinc-100 pt-2.5">
                  <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-sky-700">
                    Ghi chú vùng đã lưu ({regionsInCurrentView.length})
                  </p>
                  <ul className="space-y-1.5">
                    {regionsInCurrentView.map(rg => {
                      const notes = regionNotes(rg);
                      return (
                        <li key={rg.id} className="rounded-lg border border-sky-200 bg-sky-50/40 p-2">
                          <p className="text-[10px] font-black uppercase tracking-wide text-sky-800">
                            {rg.title} · {notes.length} ghi chú
                          </p>
                          <ul className="mt-1 space-y-1">
                            {notes.map((item, idx) => {
                              const status = copyStatus[`${rg.id}:${item.id}`] || 'idle';
                              return (
                                <li key={item.id} className="rounded-md border border-zinc-200 bg-white p-1.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="truncate text-[10px] font-bold text-zinc-800">
                                      {item.title || `Ghi chú ${idx + 1}`}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyRegion(rg, item)}
                                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-zinc-600 hover:bg-zinc-100"
                                    >
                                      {status === 'success' ? (
                                        <Check className="h-3 w-3 text-emerald-600" />
                                      ) : status === 'error' ? (
                                        <AlertCircle className="h-3 w-3 text-rose-600" />
                                      ) : (
                                        <Copy className="h-3 w-3" />
                                      )}
                                      Sao chép
                                    </button>
                                  </div>
                                  <p className="mt-0.5 whitespace-pre-wrap text-[11px] text-zinc-600">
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
                </div>
              ) : null}
            </div>
          ) : null}

          {(mode === 'region' || mode === 'element') && (
            <div className="rounded-xl border border-zinc-200 bg-white p-3">
              <p className="mb-2 text-[10px] font-black uppercase tracking-wide text-zinc-500">
                {mode === 'region' ? `Tất cả vùng các view (${store.regions.length})` : 'Danh sách phần tử'}
              </p>
              {mode === 'region' ? (
                store.regions.length === 0 ? (
                  <p className="text-[11px] font-semibold text-zinc-400">Chưa có vùng nào được khoanh.</p>
                ) : (
                  <ul className="max-h-60 space-y-1 overflow-y-auto">
                    {store.regions.map(rg => {
                      const rgView = (rg.view || 'create') as LenhSxGuideView;
                      const count = regionNotes(rg).length;
                      return (
                        <li key={rg.id} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              switchView(rgView);
                              setActiveRegionId(rg.id);
                              setActiveRegionNoteId(regionNotes(rg)[0]?.id ?? null);
                            }}
                            className={`flex-1 truncate rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold ${
                              activeRegionId === rg.id ? 'bg-[#ef1b2d]/10 text-[#ef1b2d]' : 'hover:bg-zinc-50 text-zinc-700'
                            }`}
                          >
                            [{rgView}] {rg.title || 'Vùng'} · {count}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyRegion(rg)}
                            title="Sao chép tất cả ghi chú vùng"
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )
              ) : (
                <ul className="max-h-60 space-y-1 overflow-y-auto">
                  {stepsInView.map(s => {
                    const el = elementByTarget.get(s.target);
                    return (
                      <li key={s.target}>
                        <button
                          type="button"
                          onClick={() => selectElementTarget(s.target)}
                          className={`flex w-full items-center justify-between gap-1.5 truncate rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold ${
                            activeElementTarget === s.target
                              ? 'bg-violet-100 text-violet-900'
                              : 'text-zinc-700 hover:bg-zinc-50'
                          }`}
                        >
                          <span className="truncate">{ELEMENT_LABELS[s.target] || s.title}</span>
                          {el?.note?.trim() ? (
                            <span className="rounded bg-violet-600 px-1 text-[9px] font-black text-white">G</span>
                          ) : null}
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

      {/* Coach bottom bar trong chế độ Hướng dẫn */}
      {mode === 'guide' ? (
        <BanGiaoLenhSxCoach
          viewLabel={viewMeta.label}
          steps={stepsInView}
          stepIndex={currentStepIndex}
          onPrev={() => setCurrentViewStep(currentStepIndex - 1)}
          onNext={() => setCurrentViewStep(currentStepIndex + 1)}
          onJump={setCurrentViewStep}
          onSwitchView={switchView}
          onExit={onBack}
        />
      ) : null}
    </div>
  );
}
