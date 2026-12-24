import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Eye, ListTree, NotebookPen, Plus, Trash2 } from 'lucide-react';
import { CatLePhoneDemo } from './CatLePhoneDemo';

type Flow = 'manual' | 'system';
type Step = { id: string; title: string; note: string };
type Workflows = Record<Flow, Step[]>;

const storageKey = 'cat-le-workflows-v1';
const cutExample = [
  'Hệ thống tự động gợi ý cách cắt và cuộn nguồn.',
  'Ưu tiên các cuộn cũ và cuộn dở.',
  'Người lập lệnh có thể chỉnh phương án và chọn cuộn khác.',
  'Sau khi xác nhận, thực hiện cắt theo lệnh đã duyệt.',
  'Kho xác nhận đã cắt để hệ thống ghi nhận hoàn thành.'
];
const defaults: Workflows = {
  manual: [
    { id: 'manual-1', title: 'Nhận đơn', note: '' },
    { id: 'manual-2', title: 'Cắt luôn', note: 'Ghi ra giấy' },
    { id: 'manual-3', title: 'Nhập lại báo cáo', note: '' }
  ],
  system: [
    { id: 'system-1', title: 'Nhập đơn', note: '' },
    { id: 'system-2', title: 'Xem gợi ý và chọn nguồn', note: '' },
    { id: 'system-3', title: 'Tự động báo cáo', note: '' }
  ]
};

function loadWorkflows(): Workflows {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (saved && [saved.manual, saved.system].every(steps =>
      Array.isArray(steps) && steps.every(step => step && typeof step.id === 'string' &&
        typeof step.title === 'string' && typeof step.note === 'string')
    )) return saved;
  } catch {
    return defaults;
  }
  return defaults;
}

export function CatLeWorkflow() {
  const [workflows, setWorkflows] = useState(loadWorkflows);
  const [saveError, setSaveError] = useState(false);
  const [revision, setRevision] = useState<number | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudMessage, setCloudMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const editCount = useRef(0);
  const notesDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadShared() {
      try {
        const response = await fetch('/api/quy-trinh-cat-le', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (data.workflows && editCount.current === 0) setWorkflows(data.workflows);
        setRevision(data.revision);
        setCloudReady(true);
        if (!data.workflows) setDirty(true);
      } catch {
        if (!controller.signal.aborted) setCloudMessage('Chưa tải được quy trình từ Supabase.');
      }
    }
    void loadShared();
    return () => controller.abort();
  }, []);

  async function saveShared() {
    const savedEditCount = editCount.current;
    setSaving(true);
    setCloudMessage('');
    try {
      const response = await fetch('/api/quy-trinh-cat-le', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workflows, revision })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không lưu được quy trình.');
      setRevision(data.revision);
      if (editCount.current === savedEditCount) setDirty(false);
      setCloudMessage('Đã lưu vào Supabase.');
    } catch (error) {
      setCloudMessage(error instanceof Error ? error.message : 'Không lưu được quy trình.');
    } finally {
      setSaving(false);
    }
  }
  const [activeNote, setActiveNote] = useState<{ flow: Flow; id: string; mode: 'view' | 'edit' | 'illustration' } | null>(null);
  const noteStep = activeNote && workflows[activeNote.flow].find(step => step.id === activeNote.id);
  const [showExample, setShowExample] = useState(false);
  const [showPhone, setShowPhone] = useState(true);
  const noteLines = (noteStep?.note ?? '').split(/\r?\n/)
    .map(line => line.trim().replace(/^(?:\d+[.)]|[-•])\s*/, ''))
    .filter(Boolean);

  function openStep(flow: Flow, id: string, mode: 'view' | 'edit' | 'illustration') {
    setShowExample(false);
    setShowPhone(true);
    setActiveNote({ flow, id, mode });
    notesDialog.current?.showModal();
  }

  function save(flow: Flow, steps: Step[]) {
    editCount.current += 1;
    setDirty(true);
    setCloudMessage('');
    const next = { ...workflows, [flow]: steps };
    setWorkflows(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }

  function edit(flow: Flow, id: string, field: 'title' | 'note', value: string) {
    save(flow, workflows[flow].map(step => step.id === id ? { ...step, [field]: value } : step));
  }

  return (
    <section aria-labelledby="cat-le-workflow" className="w-full rounded-xl border border-zinc-200 bg-white p-3 sm:p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="cat-le-workflow" className="text-3xl font-extrabold text-zinc-900">Quy trình cắt lẻ</h2>
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="text-sm font-semibold text-zinc-700">{cloudMessage || (dirty ? 'Có chỉnh sửa chưa lưu vào Supabase' : '')}</span>
          <button type="button" disabled={!cloudReady || !dirty || saving} onClick={() => void saveShared()}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            {saving ? 'Đang lưu…' : 'Lưu quy trình'}
          </button>
        </div>
      </header>
      <dialog ref={notesDialog} aria-labelledby="cat-le-notes-title" onClose={() => setActiveNote(null)}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-zinc-50 p-0">
        <div className="flex h-full min-h-0 flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-4 sm:px-6">
            <h2 id="cat-le-notes-title" className="text-2xl font-extrabold text-zinc-900">{noteStep?.title || 'Ghi chú bước'}</h2>
            <button type="button" onClick={() => notesDialog.current?.close()}
              className="shrink-0 rounded-lg border border-zinc-300 px-4 py-2 text-base font-bold text-zinc-800 hover:bg-zinc-100">Đóng</button>
          </header>
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-4 sm:p-6">
            {activeNote?.mode === 'illustration' ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <button type="button" aria-pressed={showPhone} onClick={() => setShowPhone(value => !value)}
                  className="mb-4 mr-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 font-bold text-zinc-800 hover:bg-zinc-100">
                  {showPhone ? 'Xem sơ đồ' : 'Xem demo điện thoại'}
                </button>
                {showPhone ? <CatLePhoneDemo /> : <>
                {noteLines.length > 0 && (
                  <button type="button" aria-pressed={showExample} onClick={() => setShowExample(value => !value)}
                    className="mb-4 rounded-lg border border-zinc-300 bg-white px-4 py-2 font-bold text-zinc-800 hover:bg-zinc-100">
                    {showExample ? 'Xem theo ghi chú' : 'Xem ví dụ 5 bước'}
                  </button>
                )}
                {(showExample || noteLines.length === 0) && <p className="mb-4 text-sm font-bold text-zinc-600">Ví dụ chọn cuộn và xác nhận cắt</p>}
                <ol className="mx-auto max-w-4xl">
                  {(showExample || noteLines.length === 0 ? cutExample : noteLines).map((line, index) => (
                    <li key={index}>
                      {index > 0 && <ArrowDown aria-hidden="true" className="mx-auto my-3 h-6 w-6 text-zinc-600" />}
                      <div className="flex items-start gap-4 rounded-xl border-2 border-zinc-300 bg-white p-4 sm:p-6">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-rose-700 text-xl font-extrabold text-white">{index + 1}</span>
                        <p className="min-w-0 break-words text-xl font-bold leading-relaxed text-zinc-900">{line}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                </>}
              </div>
            ) : activeNote?.mode === 'view' ? (
              <div className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-zinc-300 bg-white p-4 text-xl leading-relaxed text-zinc-950 sm:p-6">
                {noteStep?.note || 'Chưa có ghi chú.'}
              </div>
            ) : <textarea autoFocus aria-label="Nội dung ghi chú" placeholder="Nhập ghi chú…" value={noteStep?.note ?? ''}
              onChange={event => { if (activeNote) edit(activeNote.flow, activeNote.id, 'note', event.target.value); }}
              className="min-h-0 w-full flex-1 resize-none rounded-xl border border-zinc-300 bg-white p-4 text-xl leading-relaxed text-zinc-950 focus:border-rose-600 focus:outline-none sm:p-6" />}
            {saveError && <p role="alert" className="text-sm font-bold text-rose-700">Trình duyệt chưa lưu được ghi chú.</p>}
          </div>
        </div>
      </dialog>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {([['manual', 'Quy trình cũ'], ['system', 'Quy trình mới']] as const).map(([flow, label]) => (
      <section key={flow} aria-labelledby={`cat-le-flow-${flow}`} className="min-w-0 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-5">
        <h3 id={`cat-le-flow-${flow}`} className="mb-5 text-center text-3xl font-extrabold text-zinc-900">{label}</h3>
        <ol className="w-full">
          {workflows[flow].map((step, index) => (
            <li key={step.id}>
              {index > 0 && <ArrowDown aria-hidden="true" className="mx-auto my-3 h-6 w-6 text-zinc-700" strokeWidth={2.5} />}
              <div className="rounded-xl border-2 border-zinc-400 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <input aria-label={`Tên bước ${index + 1}`} placeholder="Tên bước" value={step.title}
                    onChange={event => edit(flow, step.id, 'title', event.target.value)}
                    className="min-w-0 basis-full rounded-lg border border-zinc-300 px-4 py-3 text-xl font-extrabold text-zinc-950 focus:border-rose-600 focus:outline-none sm:basis-auto sm:flex-1 sm:text-2xl" />
                  <button type="button" onClick={() => openStep(flow, step.id, 'view')} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 font-bold text-zinc-800 hover:bg-zinc-100">
                    <Eye aria-hidden="true" className="h-4 w-4" /> Xem
                  </button>
                  <button type="button" onClick={() => openStep(flow, step.id, 'edit')} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 font-bold text-zinc-800 hover:bg-zinc-100">
                    <NotebookPen aria-hidden="true" className="h-4 w-4" /> Ghi chú
                  </button>
                  <button type="button" onClick={() => openStep(flow, step.id, 'illustration')} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 font-bold text-rose-800 hover:bg-rose-50">
                    <ListTree aria-hidden="true" className="h-4 w-4" /> Minh họa
                  </button>
                  <button type="button" aria-label={`Xóa bước ${index + 1}`} onClick={() => save(flow, workflows[flow].filter(item => item.id !== step.id))}
                    className="rounded-lg p-2 text-zinc-600 hover:bg-rose-50 hover:text-rose-700">
                    <Trash2 aria-hidden="true" className="h-5 w-5" />
                  </button>
                </div>
                <textarea aria-label={`Ghi chú bước ${index + 1}`} placeholder="Ghi chú" rows={3} value={step.note}
                  onChange={event => edit(flow, step.id, 'note', event.target.value)}
                  className="mt-3 w-full rounded-lg border border-zinc-300 px-4 py-3 text-lg font-semibold leading-relaxed text-zinc-900 focus:border-rose-600 focus:outline-none sm:text-xl" />
              </div>
            </li>
          ))}
        </ol>
        <div className="mx-auto mt-4 flex max-w-xl justify-center">
          <button type="button" onClick={() => save(flow, [...workflows[flow], { id: crypto.randomUUID(), title: '', note: '' }])}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-400 bg-white px-5 py-2.5 text-base font-bold text-zinc-900 hover:border-rose-600">
            <Plus aria-hidden="true" className="h-4 w-4" /> Thêm ô
          </button>
        </div>
      </section>
        ))}
      </div>
      {saveError && <p role="alert" className="mt-3 text-center text-sm font-bold text-rose-700">Trình duyệt chưa lưu được chỉnh sửa.</p>}
    </section>
  );
}
