import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search } from 'lucide-react';

/**
 * Ô lọc dạng nút sổ xuống: bấm ra danh sách để chọn, ô gõ nằm trên cùng của danh sách.
 */
export function FilterCombobox({
  label,
  options,
  value,
  onChange,
  searchPlaceholder = 'Tìm kiếm...',
  includeAll = true,
  compact = false,
  formatOption = (option: string) => option,
  searchable = true,
  alignDropdown = 'left',
  dropdownWidth = 'w-72',
  buttonClassName
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  searchPlaceholder?: string;
  includeAll?: boolean;
  /** Chỉ hiển thị giá trị đang chọn trong ô, không thêm nhãn phía trước. */
  compact?: boolean;
  formatOption?: (option: string) => string;
  searchable?: boolean;
  alignDropdown?: 'left' | 'right';
  dropdownWidth?: string;
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<{ top?: number; bottom?: number; left: number; width: number; maxHeight: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    const place = () => {
      const button = containerRef.current?.querySelector('button');
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const width = Math.max(rect.width, 288);
      const margin = 8;
      const left = alignDropdown === 'right'
        ? Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin))
        : Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(180, Math.min(360, openUp ? spaceAbove : spaceBelow));
      setMenuStyle(
        openUp
          ? { bottom: window.innerHeight - rect.top + 6, left, width, maxHeight }
          : { top: rect.bottom + 6, left, width, maxHeight }
      );
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, alignDropdown, options.length]);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = normalizedQuery
    ? options.filter(option => option.toLowerCase().includes(normalizedQuery))
    : options;

  const menu = open && menuStyle
    ? createPortal(
        <div
          ref={menuRef}
          className={`fixed z-[80] flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white p-2 shadow-lg ${dropdownWidth}`}
          style={{
            top: menuStyle.top,
            bottom: menuStyle.bottom,
            left: menuStyle.left,
            width: menuStyle.width,
            maxHeight: menuStyle.maxHeight
          }}
        >
          {searchable ? (
            <label className="flex h-10 shrink-0 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                autoFocus
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-sm font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
            </label>
          ) : null}

          <div className={`${searchable ? 'mt-2' : ''} min-h-0 flex-1 overflow-y-auto`}>
            {includeAll ? (
              <button
                type="button"
                onClick={() => {
                  onChange('all');
                  setOpen(false);
                }}
                className={`block w-full rounded-lg px-2.5 py-2 text-left text-sm transition hover:bg-red-50 ${
                  value === 'all' ? 'font-black text-[#ef1b2d]' : 'font-semibold text-zinc-700'
                }`}
              >
                Tất cả
              </button>
            ) : null}
            {filteredOptions.map(option => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
                className={`block w-full rounded-lg px-2.5 py-2 text-left text-sm transition hover:bg-red-50 ${
                  value === option ? 'font-black text-[#ef1b2d]' : 'font-semibold text-zinc-700'
                }`}
              >
                {formatOption(option)}
              </button>
            ))}
            {filteredOptions.length === 0 ? (
              <div className="px-2.5 py-2 text-sm font-medium text-zinc-400">Không tìm thấy kết quả</div>
            ) : null}
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className={`flex h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${
          value !== 'all'
            ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]'
            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-950'
        } ${buttonClassName || ''}`.trim()}
      >
        <span className="whitespace-nowrap">
          {value === 'all' ? label : compact ? formatOption(value) : `${label}: ${formatOption(value)}`}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {menu}
    </div>
  );
}
