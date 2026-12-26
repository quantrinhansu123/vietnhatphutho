import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Search, Loader2 } from 'lucide-react';

/**
 * Khung bộ lọc dùng chung phía trên bảng: viền bo tròn, các control cùng hàng, nút "Xóa lọc".
 * Mẫu dùng chung được trích xuất từ trang Lệnh sản xuất (src/features/lenh-sx).
 */
export function TableToolbar({
  children,
  hasActiveFilters,
  onResetFilters,
  isLoading,
  loadError,
  actionMessage,
  trailing
}: {
  children: ReactNode;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  isLoading?: boolean;
  loadError?: string;
  actionMessage?: string;
  /** Nút phụ đứng sau nút "Xóa lọc". */
  trailing?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border-2 border-zinc-900/10 bg-white p-3 shadow-sm">
      <div className={`flex flex-wrap items-center gap-3 ${trailing ? '' : 'lg:flex-nowrap'}`}>
        {children}

        {isLoading && (
          <div className="flex h-11 shrink-0 items-center rounded-xl border border-zinc-200 bg-zinc-50 px-4 text-sm font-bold text-zinc-500">
            Đang tải...
          </div>
        )}

        {hasActiveFilters && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="flex h-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 px-4 text-sm font-black text-zinc-600 transition hover:border-[#ef1b2d] hover:text-[#ef1b2d]"
          >
            Xóa lọc
          </button>
        )}

        {trailing}
      </div>

      {loadError && (
        <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
          {loadError}
        </p>
      )}
      {actionMessage && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
          {actionMessage}
        </p>
      )}
    </section>
  );
}

/** Ô tìm kiếm dạng pill dùng chung, đặt đầu tiên trong TableToolbar. */
export function TableSearchInput({
  value,
  onChange,
  placeholder = 'Tìm kiếm...',
  disabled,
  isLoading = false
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
}) {
  return (
    <label className="flex h-11 min-w-[320px] flex-1 items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 transition focus-within:border-[#ef1b2d] focus-within:ring-2 focus-within:ring-[#ef1b2d]/10">
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-[#ef1b2d]" />
      ) : (
        <Search className="h-4 w-4 text-zinc-400" />
      )}
      <input
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none disabled:opacity-60"
      />
    </label>
  );
}

/** Ô lọc khoảng ngày dùng chung ("Từ ngày" / "Đến ngày"). */
export function TableDateFilter({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(() => formatDateVN(value));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => dateParts(value) || todayParts());
  const [yearDraft, setYearDraft] = useState(() => String(dateParts(value)?.year || todayParts().year));
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(formatDateVN(value));
    const selected = dateParts(value);
    if (selected) {
      setView(selected);
      setYearDraft(String(selected.year));
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [open]);

  const selectDate = (day: number) => {
    const iso = `${view.year}-${String(view.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChange(iso);
    setDraft(formatDateVN(iso));
    setView({ ...view, day });
    setOpen(false);
  };

  const firstWeekday = weekdayMondayFirst(view.year, view.month);
  const daysInViewMonth = daysInMonth(view.year, view.month);
  const calendarCells = Array.from({ length: Math.ceil((firstWeekday + daysInViewMonth) / 7) * 7 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day >= 1 && day <= daysInViewMonth ? day : null;
  });

  return (
    <div ref={rootRef} className="relative flex h-11 min-w-0 shrink-0 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700">
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-xs font-bold uppercase text-zinc-400">{label}</span>
        <input
          type="text"
          inputMode="numeric"
          value={draft}
          placeholder="DD/MM/YYYY"
          aria-label={`${label} (DD/MM/YYYY)`}
          onChange={event => {
            const next = event.target.value;
            setDraft(next);
            if (!next.trim()) {
              onChange('');
              return;
            }
            const isoDate = parseDateVN(next);
            if (isoDate) onChange(isoDate);
          }}
          onBlur={() => setDraft(formatDateVN(value))}
          className="w-28 min-w-0 flex-1 bg-transparent text-sm font-semibold text-zinc-900 focus:outline-none"
        />
      </label>
      <button
        type="button"
        onClick={() => {
          if (!open) {
            const nextView = dateParts(value) || todayParts();
            setView(nextView);
            setYearDraft(String(nextView.year));
          }
          setOpen(!open);
        }}
        aria-label={`Mở lịch ${label.toLowerCase()}`}
        aria-expanded={open}
        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#ef1b2d]"
      >
        <CalendarDays className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl" role="dialog" aria-label={`Chọn ${label.toLowerCase()}`}>
          <div className="mb-3 flex items-center gap-2">
            <button type="button" onClick={() => { const nextView = shiftMonth(view, -1); setView(nextView); setYearDraft(String(nextView.year)); }} aria-label="Tháng trước" className="rounded-lg p-1.5 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
            <select aria-label="Chọn tháng" value={view.month} onChange={event => setView({ ...view, month: Number(event.target.value), day: 1 })} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-sm">
              {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Tháng {index + 1}</option>)}
            </select>
            <input aria-label="Chọn năm" type="number" min={1} max={2999} value={yearDraft} onChange={event => {
              const nextYear = event.target.value;
              setYearDraft(nextYear);
              const year = Number(nextYear);
              if (Number.isInteger(year) && year >= 1 && year <= 2999) setView({ ...view, year, day: 1 });
            }} className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-sm" />
            <button type="button" onClick={() => { const nextView = shiftMonth(view, 1); setView(nextView); setYearDraft(String(nextView.year)); }} aria-label="Tháng sau" className="rounded-lg p-1.5 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <div className="mb-1 grid grid-cols-7 text-center text-xs font-bold text-slate-500">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(day => <span key={day} className="py-1">{day}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((day, index) => day ? (
              <button key={index} type="button" onClick={() => selectDate(day)} aria-pressed={dateParts(value)?.day === day && dateParts(value)?.month === view.month && dateParts(value)?.year === view.year} className={`h-8 rounded-lg text-sm hover:bg-rose-50 hover:text-[#ef1b2d] ${dateParts(value)?.day === day && dateParts(value)?.month === view.month && dateParts(value)?.year === view.year ? 'bg-[#ef1b2d] font-bold text-white hover:bg-[#ef1b2d] hover:text-white' : 'text-slate-800'}`}>
                {day}
              </button>
            ) : <span key={index} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function formatDateVN(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function parseDateVN(value: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, dayText, monthText, yearText] = match;
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  if (year < 1 || year > 2999 || month < 1 || month > 12) return null;
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return `${yearText}-${monthText.padStart(2, '0')}-${dayText.padStart(2, '0')}`;
}

function dateParts(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match || !parseDateVN(`${match[3]}/${match[2]}/${match[1]}`)) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function todayParts() {
  const today = new Date();
  return { year: today.getFullYear(), month: today.getMonth() + 1, day: today.getDate() };
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function weekdayMondayFirst(year: number, month: number): number {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, 1);
  return (date.getUTCDay() + 6) % 7;
}

function shiftMonth(value: { year: number; month: number; day: number }, amount: number) {
  const totalMonths = (value.year - 1) * 12 + value.month - 1 + amount;
  const clamped = Math.max(0, Math.min(2999 * 12 - 1, totalMonths));
  const year = Math.floor(clamped / 12) + 1;
  const month = (clamped % 12) + 1;
  return { year, month, day: Math.min(value.day, daysInMonth(year, month)) };
}
