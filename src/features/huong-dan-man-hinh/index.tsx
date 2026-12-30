import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ExternalLink, Loader2, Play, Plus, Save, X } from 'lucide-react';
import { readApiErrorMessage, showAppToast, showSaveFailure } from '../../lib/appToast';
import { soTronAuthHeaders } from '../so-tron/soTronSession';
import { checkExtraRows, getGuideVideo, normalizeGuideUrl, type ExtraGuideRow, type GuideItem, type GuideScreen } from './logic';

type GuideButtonProps = {
  screen: GuideScreen;
  title: string;
  /** Mỗi mục một dòng link (vd từng loại đơn). Bỏ trống = một link + ghi chú cho cả màn hình. */
  rows?: readonly string[];
  /** Hiện link chung của màn hình; mặc định chỉ hiện khi không có `rows`. Có `rows` thì không có ô ghi chú. */
  mainLink?: boolean;
  canEdit: boolean;
  /** Nút thấp cho thanh tab; điện thoại chỉ hiện biểu tượng. */
  compact?: boolean;
};

const inputClass =
  'w-full min-w-0 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:border-[#ef1b2d] focus:outline-none focus:ring-2 focus:ring-[#ef1b2d]/10';

export function GuideButton(props: GuideButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={props.title}
        title={props.title}
        className={`flex shrink-0 items-center justify-center gap-1.5 border border-sky-200 bg-sky-50 text-sky-700 transition hover:bg-sky-100 ${
          props.compact ? 'h-8 rounded-lg px-2.5 text-xs font-bold' : 'h-11 rounded-xl px-4 text-sm font-black'
        }`}
      >
        <BookOpen className="h-4 w-4" />
        <span className={props.compact ? 'hidden sm:inline' : undefined}>Hướng dẫn</span>
      </button>
      {open ? createPortal(<GuideModal {...props} onClose={() => setOpen(false)} />, document.body) : null}
    </>
  );
}

function OpenLink({ url }: { url: string }) {
  const href = normalizeGuideUrl(url);
  if (!href) {
    return (
      <span className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-extrabold text-zinc-400">
        <ExternalLink className="h-4 w-4" />
        Mở
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 text-xs font-extrabold text-sky-700 transition hover:bg-sky-100"
    >
      <ExternalLink className="h-4 w-4" />
      Mở
    </a>
  );
}

function GuideVideoDialog({ video, title, onClose }: {
  video: NonNullable<ReturnType<typeof getGuideVideo>>;
  title: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={dialogRef} onClose={onClose} aria-label={title}
      className="m-auto w-[min(96vw,64rem)] max-w-none overflow-hidden rounded-xl bg-white p-0 shadow-2xl backdrop:bg-black/70">
      <header className="flex items-center justify-between gap-3 px-4 py-2">
        <h3 className="font-bold">{title}</h3>
        <div className="flex shrink-0 items-center gap-2">
          <OpenLink url={video.href} />
          <button type="button" autoFocus onClick={() => dialogRef.current?.close()}
            className="rounded-lg border border-zinc-200 p-2" aria-label="Đóng video">
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>
      {video.kind === 'drive' ? (
        <iframe title={title} src={video.src} allow="autoplay; fullscreen" allowFullScreen
          className="aspect-video max-h-[75dvh] w-full bg-black" />
      ) : (
        <video src={video.src} controls autoPlay playsInline aria-label={title}
          className="aspect-video max-h-[75dvh] w-full bg-black" />
      )}
    </dialog>
  );
}

function GuideModal({ screen, title, rows, mainLink = !rows, canEdit, onClose }: GuideButtonProps & { onClose: () => void }) {
  const [preview, setPreview] = useState<{ video: NonNullable<ReturnType<typeof getGuideVideo>>; title: string } | null>(null);
  const [items, setItems] = useState<Record<string, GuideItem>>({});
  /** Dòng người dùng tự thêm ngoài các mục cố định. */
  const [extras, setExtras] = useState<ExtraGuideRow[]>([]);
  const savedExtraNames = useRef<string[]>([]);
  const nextExtraId = useRef(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState('');
  const keys = [...(mainLink ? [''] : []), ...(rows ?? [])];
  const endpoint = `/api/huong-dan-man-hinh/${screen}`;
  const itemOf = (muc: string): GuideItem => items[muc] ?? { muc, url: '', ghi_chu: '' };
  const readOnly = !canEdit || loadFailed;

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(endpoint, { signal: controller.signal });
        const data = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(data?.items)) throw new Error(readApiErrorMessage(res, data, 'Không tải được hướng dẫn.'));
        const loaded = data.items as GuideItem[];
        setItems(Object.fromEntries(loaded.map(item => [item.muc, item])));
        const added = loaded
          .filter(item => item.muc && !rows?.includes(item.muc))
          .sort((a, b) => a.muc.localeCompare(b.muc, 'vi', { numeric: true }));
        savedExtraNames.current = added.map(item => item.muc);
        setExtras(added.map(item => ({ id: `saved:${item.muc}`, muc: item.muc, url: item.url })));
      } catch (loadError) {
        if (controller.signal.aborted) return;
        // Không cho lưu khi chưa đọc được dữ liệu cũ, tránh ghi đè bằng ô trống.
        setLoadFailed(true);
        setError(loadError instanceof Error ? loadError.message : 'Không tải được hướng dẫn.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    })();
    return () => controller.abort();
  }, [endpoint]);

  const patch = (muc: string, change: Partial<GuideItem>) =>
    setItems(previous => ({ ...previous, [muc]: { ...(previous[muc] ?? { muc, url: '', ghi_chu: '' }), ...change } }));

  const patchExtra = (id: string, change: Partial<ExtraGuideRow>) =>
    setExtras(previous => previous.map(row => (row.id === id ? { ...row, ...change } : row)));
  const addExtra = () => setExtras(previous => [...previous, { id: `new:${nextExtraId.current++}`, muc: '', url: '' }]);

  const save = async () => {
    const checked = checkExtraRows(extras, rows ?? []);
    if ('error' in checked) {
      setError(showSaveFailure(checked.error));
      return;
    }
    const allItems = [...keys.map(itemOf), ...checked.items];
    const invalid = allItems.find(item => normalizeGuideUrl(item.url) === null)?.muc;
    if (invalid !== undefined) {
      setError(showSaveFailure(`Link không hợp lệ${invalid ? ` (${invalid})` : ''}. Hãy dán link bắt đầu bằng https://.`));
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...soTronAuthHeaders() },
        body: JSON.stringify({
          items: allItems,
          removed: savedExtraNames.current.filter(name => !allItems.some(item => item.muc === name))
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.items)) throw new Error(readApiErrorMessage(res, data, 'Không lưu được hướng dẫn.'));
      showAppToast('Đã lưu hướng dẫn.');
      onClose();
    } catch (saveError) {
      setError(showSaveFailure(saveError, 'Không lưu được hướng dẫn.'));
    } finally {
      setIsSaving(false);
    }
  };

  const urlField = (url: string, onChange: (url: string) => void, label: string) => {
    const video = screen === 'don-hang' ? getGuideVideo(url) : null;
    return (
    <div className="flex min-w-0 items-center gap-2">
      <input
        type="url"
        value={url}
        onChange={event => onChange(event.target.value)}
        readOnly={readOnly}
        placeholder={readOnly ? 'Chưa có link' : 'Dán link hướng dẫn...'}
        aria-label={label}
        className={`${inputClass} h-11 read-only:bg-zinc-50`}
      />
      {video && (
        <button type="button" onClick={() => setPreview({ video, title: label })}
          className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2 text-xs font-extrabold text-sky-700 hover:bg-sky-100">
          <Play className="h-4 w-4" />
          Xem
        </button>
      )}
      <OpenLink url={url} />
    </div>
    );
  };
  const urlInput = (muc: string, label: string) => urlField(itemOf(muc).url, url => patch(muc, { url }), label);

  const extraRows = (
    <>
      {extras.map(row => (
        <div key={row.id} className="grid gap-2 sm:grid-cols-[15rem_minmax(0,1fr)] sm:items-center">
          {readOnly ? (
            <div className="flex min-h-11 items-center rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-bold text-zinc-800">
              {row.muc}
            </div>
          ) : (
            <div className="relative">
              <input
                value={row.muc}
                onChange={event => patchExtra(row.id, { muc: event.target.value })}
                maxLength={200}
                autoFocus={row.id.startsWith('new:')}
                placeholder="Tên hướng dẫn..."
                aria-label="Tên hướng dẫn"
                className={`${inputClass} h-11 pr-10`}
              />
              <button
                type="button"
                onClick={() => setExtras(previous => previous.filter(item => item.id !== row.id))}
                aria-label={`Xóa dòng ${row.muc || 'mới'}`}
                title="Xóa dòng"
                className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {urlField(row.url, url => patchExtra(row.id, { url }), `Link hướng dẫn ${row.muc || 'mới'}`)}
        </div>
      ))}
      {readOnly ? null : (
        <button
          type="button"
          onClick={addExtra}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-sky-300 text-sm font-extrabold text-sky-700 transition hover:bg-sky-50"
        >
          <Plus className="h-4 w-4" />
          Thêm hướng dẫn
        </button>
      )}
    </>
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-5 py-3.5">
          <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <p className="py-8 text-center text-sm font-bold text-zinc-400">
              <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
              Đang tải hướng dẫn...
            </p>
          ) : (
            <div className="space-y-3">
              {mainLink ? (
                <div className="space-y-4 pb-1">
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Link</span>
                    {urlInput('', 'Link hướng dẫn')}
                  </div>
                  {rows ? null : (
                    <label className="block space-y-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
                      <textarea
                        value={itemOf('').ghi_chu}
                        onChange={event => patch('', { ghi_chu: event.target.value })}
                        readOnly={readOnly}
                        rows={5}
                        placeholder={readOnly ? 'Chưa có ghi chú' : 'Nhập ghi chú...'}
                        className={`${inputClass} py-2.5 read-only:bg-zinc-50`}
                      />
                    </label>
                  )}
                </div>
              ) : null}
              {rows?.map(muc => (
                <div key={muc} className="grid gap-2 sm:grid-cols-[15rem_minmax(0,1fr)] sm:items-center">
                  <div className="flex min-h-11 items-center rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-bold text-zinc-800">
                    {muc}
                  </div>
                  {urlInput(muc, `Link hướng dẫn ${muc}`)}
                </div>
              ))}
              {extraRows}
            </div>
          )}
          {error ? (
            <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
          >
            Đóng
          </button>
          {canEdit ? (
            <button
              type="button"
              onClick={() => void save()}
              disabled={isLoading || isSaving || loadFailed}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {isSaving ? 'Đang lưu...' : 'Lưu'}
            </button>
          ) : null}
        </div>
      </section>
      {preview && <GuideVideoDialog {...preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
