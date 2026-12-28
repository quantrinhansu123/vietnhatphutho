import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, GripVertical, RotateCcw, Save, Search, SlidersHorizontal, X } from 'lucide-react';
import { STORAGE_AUTH_KEY, STORAGE_SLIP_COLUMNS_KEY } from '../storageKeys';
import {
  SLIP_COL_GAP,
  SLIP_COL_MAX,
  SLIP_COL_MIN,
  SLIP_ROW_PADDING,
  buildSlipGridLayout,
  clampSlipColumnWidth,
  defaultSlipColumnSettings,
  mergeSlipColumnSettings,
  moveSlipColumn,
  type SlipColumnDef,
  type SlipColumnSetting,
  type SlipGridLayout
} from './model';

/** Cấu hình lưu theo tài khoản + loại phiếu, trên trình duyệt đang dùng. */
function storageKeyOf(gridKey: string) {
  let account = '';
  try {
    const user = JSON.parse(localStorage.getItem(STORAGE_AUTH_KEY) || 'null') as { id?: string; username?: string } | null;
    account = String(user?.username || user?.id || '').trim();
  } catch {
    /* chưa đăng nhập hoặc dữ liệu hỏng: dùng khóa chung */
  }
  return `${STORAGE_SLIP_COLUMNS_KEY}:${account || 'chung'}:${gridKey}`;
}

function readSaved(gridKey: string): unknown[] | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKeyOf(gridKey)) || 'null');
    return Array.isArray(saved) ? saved : null;
  } catch {
    return null;
  }
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return isDesktop;
}

/**
 * Trả về `layout` (null = giữ nguyên lưới gốc: chưa tùy chỉnh hoặc đang ở điện thoại)
 * và nút + bảng tùy chỉnh để đặt trên thanh công cụ của lưới.
 */
export function useSlipColumns(gridKey: string, defs: SlipColumnDef[], actionsWidth = 40) {
  const isDesktop = useIsDesktop();
  const [store, setStore] = useState(() => ({ gridKey, saved: readSaved(gridKey) }));
  const [open, setOpen] = useState(false);
  // Đổi loại phiếu thì đọc ngay cấu hình của loại mới, không vẽ nhầm cấu hình cũ một nhịp.
  const current = store.gridKey === gridKey ? store : { gridKey, saved: readSaved(gridKey) };
  if (current !== store) setStore(current);
  const saved = current.saved;

  const defsKey = JSON.stringify(defs);
  const layout = useMemo<SlipGridLayout | null>(
    () => (saved && isDesktop ? buildSlipGridLayout(defs, mergeSlipColumnSettings(defs, saved), actionsWidth) : null),
    // defs được tạo lại mỗi lần vẽ, so bằng nội dung.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [saved, isDesktop, defsKey, actionsWidth]
  );

  /** Trả về false khi trình duyệt không cho lưu. */
  function save(next: SlipColumnSetting[] | null): boolean {
    try {
      if (next) localStorage.setItem(storageKeyOf(gridKey), JSON.stringify(next));
      else localStorage.removeItem(storageKeyOf(gridKey));
    } catch {
      return false;
    }
    setStore({ gridKey, saved: next });
    setOpen(false);
    return true;
  }

  const customizeButton = (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-extrabold text-zinc-700 transition hover:bg-zinc-100 md:flex"
        title="Chọn cột hiển thị, đổi tên, độ rộng, thứ tự và cố định cột"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        Tùy chỉnh giao diện
      </button>
      {open ? (
        <SlipColumnsDrawer
          defs={defs}
          initial={saved ? mergeSlipColumnSettings(defs, saved) : defaultSlipColumnSettings(defs)}
          onClose={() => setOpen(false)}
          onSave={save}
        />
      ) : null}
    </>
  );

  return { layout, customizeButton };
}

function flattenCells(children: React.ReactNode, out: React.ReactElement[] = []) {
  React.Children.forEach(children, child => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) flattenCells((child.props as { children?: React.ReactNode }).children, out);
    else out.push(child);
  });
  return out;
}

/**
 * Một hàng của lưới (tiêu đề hoặc dòng hàng). Mỗi ô con khai báo `data-col="<khóa cột>"`.
 * Có `layout` thì xếp lại ô theo cấu hình; ô không có `data-col` (vd. cảnh báo cả hàng) nằm cuối.
 */
export function SlipGridRow({
  layout,
  header = false,
  rowBackground = 'var(--color-zinc-50)',
  className,
  style,
  children
}: {
  layout: SlipGridLayout | null;
  header?: boolean;
  /** Màu nền dòng: ô cố định phải có nền đặc để che nội dung cuộn phía dưới. */
  rowBackground?: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  if (!layout) return <div className={className} style={style}>{children}</div>;

  const cells = flattenCells(children);
  const colOf = (cell: React.ReactElement) => (cell.props as { 'data-col'?: string })['data-col'];
  const background = header ? '#ef1b2d' : rowBackground;
  return (
    <div
      className={className}
      style={{
        ...style,
        gridTemplateColumns: layout.template,
        minWidth: layout.minWidth,
        columnGap: SLIP_COL_GAP,
        paddingInline: SLIP_ROW_PADDING
      }}
    >
      {layout.tracks.map(track => {
        const cell = cells.find(item => colOf(item) === track.key);
        const content = cell && header && track.label ? React.cloneElement(cell, undefined, track.label) : cell;
        if (track.left === null) return <div key={track.key} className="min-w-0">{content}</div>;
        return (
          <div
            key={track.key}
            className="sticky z-[5] flex min-w-0 flex-col justify-center self-stretch focus-within:z-[6]"
            style={{ left: track.left, background, boxShadow: `${SLIP_COL_GAP}px 0 0 ${background}` }}
          >
            {content}
          </div>
        );
      })}
      {cells.filter(cell => !colOf(cell)).map((cell, index) => (
        <React.Fragment key={`extra-${index}`}>{cell}</React.Fragment>
      ))}
    </div>
  );
}

function SlipColumnsDrawer({
  defs,
  initial,
  onClose,
  onSave
}: {
  defs: SlipColumnDef[];
  initial: SlipColumnSetting[];
  onClose: () => void;
  onSave: (next: SlipColumnSetting[] | null) => boolean;
}) {
  const [draft, setDraft] = useState(initial);
  const [widthText, setWidthText] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [dragKey, setDragKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const defByKey = new Map(defs.map(def => [def.key, def]));
  const available = draft.filter(row => defByKey.get(row.key)?.available !== false);
  const query = search.trim().toLocaleLowerCase('vi');
  const rows = available.filter(row =>
    !query || `${defByKey.get(row.key)?.label} ${row.label}`.toLocaleLowerCase('vi').includes(query)
  );
  const optional = available.filter(row => !defByKey.get(row.key)?.required);
  const allVisible = optional.every(row => row.visible);

  const patch = (key: string, next: Partial<SlipColumnSetting>) =>
    setDraft(current => current.map(row => (row.key === key ? { ...row, ...next } : row)));
  const step = (key: string, delta: number) => {
    const target = available[available.findIndex(row => row.key === key) + delta];
    if (target) setDraft(current => moveSlipColumn(current, key, target.key));
  };
  const submit = () => {
    const next = draft.map(row => {
      const base = defByKey.get(row.key)!;
      const label = row.label.trim();
      return {
        ...row,
        label: label === base.label ? '' : label,
        width: clampSlipColumnWidth(widthText[row.key] ?? row.width, base.width)
      };
    });
    if (!onSave(next)) setError('Trình duyệt không cho lưu cấu hình trên máy này.');
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] flex justify-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tùy chỉnh giao diện"
        className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <div>
            <h2 className="text-base font-black text-zinc-900">Tùy chỉnh giao diện</h2>
            <p className="text-[11px] font-semibold text-zinc-500">
              Áp dụng cho loại phiếu này, lưu theo tài khoản của bạn trên máy đang dùng.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 py-3">
          <label className="relative block max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Tìm cột"
              aria-label="Tìm cột"
              className="h-9 w-full rounded-lg border border-zinc-200 pl-8 pr-2.5 text-xs font-semibold outline-none focus:border-[#ef1b2d]"
            />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-4">
          <table className="w-full min-w-[620px] text-xs">
            <thead className="sticky top-0 z-10 bg-zinc-100 text-left text-[11px] font-black text-zinc-700">
              <tr>
                <th className="w-20 px-2 py-2">Thứ tự</th>
                <th className="w-12 px-2 py-2 text-center">
                  <input
                    type="checkbox"
                    aria-label="Hiện tất cả cột"
                    checked={allVisible}
                    onChange={event => {
                      const visible = event.target.checked;
                      setDraft(current => current.map(row => (
                        defByKey.get(row.key)?.required || defByKey.get(row.key)?.available === false ? row : { ...row, visible }
                      )));
                    }}
                    className="h-4 w-4 accent-[#ef1b2d]"
                  />
                </th>
                <th className="px-2 py-2">Tên cột dữ liệu</th>
                <th className="px-2 py-2">Tên cột trên giao diện</th>
                <th className="w-24 px-2 py-2 text-right">Độ rộng</th>
                <th className="w-20 px-2 py-2 text-center">Cố định cột</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => {
                const def = defByKey.get(row.key)!;
                const position = available.findIndex(item => item.key === row.key);
                return (
                  <tr
                    key={row.key}
                    onDragOver={event => {
                      if (!dragKey) return;
                      event.preventDefault();
                      if (dragKey !== row.key) setDraft(current => moveSlipColumn(current, dragKey, row.key));
                    }}
                    onDrop={event => event.preventDefault()}
                    className={`border-b border-zinc-100 ${dragKey === row.key ? 'bg-red-50' : ''}`}
                  >
                    <td className="px-2 py-1.5">
                      <div className="flex items-center text-zinc-400">
                        <span
                          draggable
                          onDragStart={event => {
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/plain', row.key);
                            setDragKey(row.key);
                          }}
                          onDragEnd={() => setDragKey('')}
                          className="cursor-grab p-0.5"
                          title="Kéo để đổi thứ tự"
                        >
                          <GripVertical className="h-4 w-4" />
                        </span>
                        <button type="button" disabled={position === 0} onClick={() => step(row.key, -1)} aria-label={`Đưa cột ${def.label} lên`} className="p-0.5 hover:text-zinc-800 disabled:opacity-30">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" disabled={position === available.length - 1} onClick={() => step(row.key, 1)} aria-label={`Đưa cột ${def.label} xuống`} className="p-0.5 hover:text-zinc-800 disabled:opacity-30">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Hiện cột ${def.label}`}
                        checked={row.visible}
                        disabled={def.required}
                        title={def.required ? 'Cột bắt buộc nhập, không ẩn được' : undefined}
                        onChange={event => patch(row.key, { visible: event.target.checked })}
                        className="h-4 w-4 accent-[#ef1b2d] disabled:opacity-50"
                      />
                    </td>
                    <td className="px-2 py-1.5 font-semibold text-zinc-800">
                      {def.label}{def.required ? <span className="text-[#ef1b2d]"> *</span> : null}
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={row.label}
                        onChange={event => patch(row.key, { label: event.target.value })}
                        placeholder={def.label}
                        aria-label={`Tên hiển thị của cột ${def.label}`}
                        maxLength={60}
                        className="h-8 w-full rounded-md border border-zinc-200 px-2 font-semibold outline-none focus:border-[#ef1b2d]"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        inputMode="numeric"
                        value={widthText[row.key] ?? String(row.width)}
                        onChange={event => {
                          const digits = event.target.value.replace(/\D/g, '');
                          setWidthText(current => ({ ...current, [row.key]: digits }));
                        }}
                        onBlur={() => {
                          const width = clampSlipColumnWidth(widthText[row.key] ?? row.width, def.width);
                          patch(row.key, { width });
                          setWidthText(current => ({ ...current, [row.key]: String(width) }));
                        }}
                        aria-label={`Độ rộng cột ${def.label}`}
                        title={`Từ ${SLIP_COL_MIN} đến ${SLIP_COL_MAX}`}
                        className="h-8 w-full rounded-md border border-zinc-200 px-2 text-right font-mono font-semibold outline-none focus:border-[#ef1b2d]"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Cố định cột ${def.label}`}
                        checked={row.pinned}
                        onChange={event => patch(row.key, { pinned: event.target.checked })}
                        className="h-4 w-4 accent-[#ef1b2d]"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 ? <p className="py-6 text-center text-xs font-semibold text-zinc-500">Không có cột phù hợp.</p> : null}
          <p className="py-3 text-[11px] font-semibold text-zinc-500">
            Cột cố định luôn nằm bên trái khi cuộn ngang. Cột có dấu * bắt buộc nhập nên không ẩn được.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 px-4 py-3">
          {error ? <p role="alert" className="w-full text-xs font-bold text-rose-700">{error}</p> : null}
          <button
            type="button"
            onClick={() => {
              if (!onSave(null)) setError('Trình duyệt không cho lưu cấu hình trên máy này.');
            }}
            className="mr-auto flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-extrabold text-zinc-700 hover:bg-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Lấy lại mặc định
          </button>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-zinc-200 px-4 text-xs font-extrabold text-zinc-700 hover:bg-zinc-100">
            Hủy
          </button>
          <button type="button" onClick={submit} className="flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#b30d1c]">
            <Save className="h-3.5 w-3.5" />
            Lưu
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
