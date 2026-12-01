import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Crosshair,
  MousePointer2,
  Plus,
  RotateCcw,
  Scan
} from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';
import { NoteEditor } from './NoteEditor';
import {
  type AnnotMode,
  type AnnotationPersistence,
  type ElementAnnotation,
  type RegionAnnotation,
  type RegionNote,
  clampRect,
  copyToClipboard,
  createRegionNote,
  formatRegionRequirementText,
  newId,
  regionNotes,
  withUpdatedRegionNotes
} from './annotations';

type Props = {
  onBack: () => void;
  title: string;
  description: string;
  realRoute: string;
  persistence: AnnotationPersistence;
  elementLabels: Record<string, string>;
  formatCopyExtra?: (rg: RegionAnnotation, note?: RegionNote | null) => string;
  children: React.ReactNode;
};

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

export function BanGiaoGuideShell({
  onBack,
  title,
  description,
  realRoute,
  persistence,
  elementLabels,
  formatCopyExtra,
  children
}: Props) {
  const [mode, setMode] = useState<AnnotMode>('region');
  const [store, setStore] = useState(() => persistence.loadAnnotations());
  const [activeRegionId, setActiveRegionId] = useState<string | null>(null);
  const [activeRegionNoteId, setActiveRegionNoteId] = useState<string | null>(null);
  const [activeElementTarget, setActiveElementTarget] = useState<string | null>(null);
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; drawing: boolean } | null>(null);
  const [copyStatus, setCopyStatus] = useState<Record<string, 'idle' | 'success' | 'error'>>({});

  useEffect(() => {
    persistence.saveAnnotations(store);
  }, [store, persistence]);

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

  const buildCopyText = (rg: RegionAnnotation, note?: RegionNote | null) => {
    const lines = [
      `## Yêu cầu`,
      formatRegionRequirementText(rg, note),
      '',
      `## Vùng: ${rg.title || 'Vùng'}`,
      `Tọa độ: x=${rg.x.toFixed(1)}%, y=${rg.y.toFixed(1)}%, w=${rg.w.toFixed(1)}%, h=${rg.h.toFixed(1)}%`,
      `Route thật: \`${realRoute}\``,
      ''
    ];
    const extra = formatCopyExtra?.(rg, note);
    if (extra) lines.push(extra);
    return lines.join('\n').trimEnd();
  };

  const handleCopyRegion = async (rg: RegionAnnotation, note?: RegionNote | null) => {
    const statusKey = note ? `${rg.id}:${note.id}` : rg.id;
    const ok = await copyToClipboard(buildCopyText(rg, note));
    setCopyStatus(prev => ({ ...prev, [statusKey]: ok ? 'success' : 'error' }));
    setTimeout(() => setCopyStatus(prev => ({ ...prev, [statusKey]: 'idle' })), 2000);
  };

  const handleCopyElement = async (el: ElementAnnotation) => {
    const text = [
      '## Yêu cầu',
      el.note?.trim() || '(chưa có ghi chú)',
      '',
      `## Phần tử: ${el.title || elementLabels[el.target] || el.target}`,
      `Route thật: \`${realRoute}\``
    ].join('\n');
    const ok = await copyToClipboard(text);
    setCopyStatus(prev => ({ ...prev, [el.id]: ok ? 'success' : 'error' }));
    setTimeout(() => setCopyStatus(prev => ({ ...prev, [el.id]: 'idle' })), 2000);
  };

  const ensureElement = (target: string): ElementAnnotation => {
    const existing = elementByTarget.get(target);
    if (existing) return existing;
    const created: ElementAnnotation = {
      id: newId('el'),
      kind: 'element',
      target,
      title: elementLabels[target] || target,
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
        return patch.notes ? withUpdatedRegionNotes(next, patch.notes) : next;
      })
    }));
  };

  const updateRegionNote = (regionId: string, noteId: string, patch: Partial<Pick<RegionNote, 'title' | 'note'>>) => {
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

  const resetNotes = () => {
    if (!window.confirm('Khôi phục ghi chú vùng và phần tử về mặc định?')) return;
    setStore(persistence.emptyStore());
    setActiveRegionId(null);
    setActiveRegionNoteId(null);
    setActiveElementTarget(null);
  };

  const toPct = (clientX: number, clientY: number) => {
    const el = formRef.current;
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
    if (mode !== 'element') return;
    ensureElement(target);
    setActiveElementTarget(target);
    setActiveRegionId(null);
    setActiveRegionNoteId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <BackButton onClick={onBack} />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-black text-zinc-900">{title}</h2>
          <p className="text-sm text-zinc-500">{description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ModeButton
            active={mode === 'region'}
            onClick={() => {
              setMode('region');
              setActiveElementTarget(null);
            }}
            icon={<Scan className="h-3.5 w-3.5" />}
            label="Quét vùng"
            hint="Kéo chuột khoanh vùng → nhiều ghi chú trong cùng vùng"
          />
          <ModeButton
            active={mode === 'element'}
            onClick={() => {
              setMode('element');
              setActiveRegionId(null);
              setActiveRegionNoteId(null);
            }}
            icon={<MousePointer2 className="h-3.5 w-3.5" />}
            label="Chọn phần tử"
            hint="Bấm từng ô → ghi chú riêng"
          />
          <ModeButton
            active={mode === 'guide'}
            onClick={() => setMode('guide')}
            icon={<Crosshair className="h-3.5 w-3.5" />}
            label="Xem ghi chú"
            hint="Xem nhanh các ghi chú đã lưu"
          />
          <button
            type="button"
            onClick={resetNotes}
            title="Khôi phục ghi chú mặc định"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      {mode === 'region' ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-[12px] font-semibold text-sky-950">
          Kéo chuột khoanh vùng, rồi thêm <span className="font-black">nhiều ghi chú</span> trong cùng vùng (sửa / xóa / copy
          riêng). Route thật: <code className="font-mono">{realRoute}</code>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div
          ref={formRef}
          className={`relative overflow-hidden rounded-2xl border border-zinc-200 bg-white ${
            mode === 'region' ? 'cursor-crosshair select-none' : ''
          }`}
          onPointerDown={mode === 'region' ? onRegionPointerDown : undefined}
          onPointerMove={mode === 'region' ? onRegionPointerMove : undefined}
          onPointerUp={mode === 'region' ? onRegionPointerUp : undefined}
          onPointerCancel={mode === 'region' ? onRegionPointerUp : undefined}
        >
          <div
            className={mode === 'element' ? '[&_[data-annot-target]]:cursor-pointer' : ''}
            onClick={e => {
              if (mode !== 'element') return;
              const target = (e.target as HTMLElement).closest('[data-annot-target]')?.getAttribute('data-annot-target');
              if (target) onPickElement(target);
            }}
          >
            {children}
          </div>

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
                    style={{ left: `${rg.x}%`, top: `${rg.y}%`, width: `${rg.w}%`, height: `${rg.h}%` }}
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
        </div>

        <aside className="space-y-3 lg:sticky lg:top-3 lg:self-start">
          {mode === 'region' ? (
            activeRegion ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3">
                  <p className="mb-2 text-[11px] font-black uppercase tracking-wide text-sky-800">
                    {activeRegion.title || 'Vùng'} · {activeRegionNotes.length} ghi chú
                  </p>
                  <label className="mb-2 block space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Tên vùng</span>
                    <input
                      value={activeRegion.title}
                      onChange={e => updateRegion(activeRegion.id, { title: e.target.value })}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold outline-none"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => addRegionNote(activeRegion.id)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-sky-600 px-3 text-[11px] font-extrabold text-white"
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
                            : 'border border-zinc-200 bg-white text-zinc-700'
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
                ) : null}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50/80 p-3 text-[12px] font-semibold text-sky-900">
                Kéo chuột khoanh vùng hoặc chọn vùng đã có. Đang có {store.regions.length} vùng.
              </div>
            )
          ) : null}

          {mode === 'element' ? (
            activeElement ? (
              <NoteEditor
                heading={`Ghi chú riêng · ${elementLabels[activeElement.target] || activeElement.target}`}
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
                Bấm một ô trên form mẫu (có khung) để ghi chú riêng.
              </div>
            )
          ) : null}

          {mode === 'guide' ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-[12px] font-semibold text-zinc-700">
              {store.regions.length === 0 ? (
                <p>Chưa có vùng / ghi chú. Chuyển sang Quét vùng để thêm.</p>
              ) : (
                <ul className="space-y-1.5">
                  {store.regions.map(rg => (
                    <li key={rg.id} className="rounded-lg border border-sky-200 bg-white p-2">
                      <p className="text-[10px] font-black uppercase tracking-wide text-sky-700">
                        {rg.title} · {regionNotes(rg).length} ghi chú
                      </p>
                      <ul className="mt-1.5 space-y-1.5">
                        {regionNotes(rg).map((item, index) => {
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
                                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                    status === 'success'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : status === 'error'
                                        ? 'bg-rose-50 text-rose-700'
                                        : 'border border-zinc-200 bg-white'
                                  }`}
                                >
                                  {status === 'success' ? <Check className="h-3 w-3" /> : status === 'error' ? <AlertCircle className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                  Sao chép
                                </button>
                              </div>
                              <p className="mt-1 whitespace-pre-wrap text-[11px] text-zinc-700">
                                {item.note || '(chưa có ghi chú)'}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {(mode === 'region' || mode === 'element') && (
            <div className="rounded-xl border border-zinc-200 bg-white p-3">
              <p className="mb-2 text-[10px] font-black uppercase tracking-wide text-zinc-500">
                {mode === 'region' ? 'Danh sách vùng' : 'Phần tử có ghi chú'}
              </p>
              {mode === 'region' ? (
                <ul className="max-h-56 space-y-1 overflow-y-auto">
                  {store.regions.map(rg => (
                    <li key={rg.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRegionId(rg.id);
                          setActiveRegionNoteId(regionNotes(rg)[0]?.id ?? null);
                        }}
                        className={`flex-1 truncate rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold ${
                          activeRegionId === rg.id ? 'bg-[#ef1b2d]/10 text-[#ef1b2d]' : 'hover:bg-zinc-50'
                        }`}
                      >
                        {rg.title || 'Vùng'} · {regionNotes(rg).length}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyRegion(rg)}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100"
                        title="Sao chép tất cả ghi chú"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="max-h-56 space-y-1 overflow-y-auto">
                  {store.elements
                    .filter(el => el.note.trim())
                    .map(el => (
                      <li key={el.id}>
                        <button
                          type="button"
                          onClick={() => setActiveElementTarget(el.target)}
                          className={`w-full truncate rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold ${
                            activeElementTarget === el.target ? 'bg-violet-100 text-violet-900' : 'hover:bg-zinc-50'
                          }`}
                        >
                          {el.title || elementLabels[el.target] || el.target}
                        </button>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
