import React from 'react';
import { AlertCircle, Check, Copy, Trash2, X } from 'lucide-react';

type Props = {
  heading: string;
  title: string;
  note: string;
  onTitleChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onClose: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
  onCopy?: () => void;
  copyStatus?: 'idle' | 'success' | 'error';
};

export function NoteEditor({
  heading,
  title,
  note,
  onTitleChange,
  onNoteChange,
  onClose,
  onDelete,
  deleteLabel = 'Xóa',
  onCopy,
  copyStatus = 'idle'
}: Props) {
  return (
    <div className="rounded-xl border border-[#ef1b2d]/35 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-[11px] font-black uppercase tracking-wide text-[#ef1b2d]">{heading}</p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          aria-label="Đóng"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <label className="mb-2 block space-y-1">
        <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Tiêu đề</span>
        <input
          value={title}
          onChange={e => onTitleChange(e.target.value)}
          className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]/50 focus:ring-2 focus:ring-[#ef1b2d]/15"
          placeholder="Tiêu đề ghi chú"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Ghi chú / yêu cầu</span>
        <textarea
          value={note}
          onChange={e => onNoteChange(e.target.value)}
          rows={4}
          className="w-full resize-y rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-sm font-semibold leading-snug text-zinc-900 outline-none focus:border-[#ef1b2d]/50 focus:ring-2 focus:ring-[#ef1b2d]/15"
          placeholder="VD: Phần này làm gọn lại…"
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {onCopy ? (
          <button
            type="button"
            onClick={onCopy}
            className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-[11px] font-extrabold sm:flex-none ${
              copyStatus === 'success'
                ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                : copyStatus === 'error'
                  ? 'border border-rose-300 bg-rose-50 text-rose-800'
                  : 'bg-[#ef1b2d] text-white hover:bg-[#d61728]'
            }`}
            title="Copy nguyên đoạn code + yêu cầu"
          >
            {copyStatus === 'success' ? (
              <>
                <Check className="h-3.5 w-3.5" /> Đã copy
              </>
            ) : copyStatus === 'error' ? (
              <>
                <AlertCircle className="h-3.5 w-3.5" /> Lỗi copy
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy code + yêu cầu
              </>
            )}
          </button>
        ) : (
          <span />
        )}
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" /> {deleteLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
