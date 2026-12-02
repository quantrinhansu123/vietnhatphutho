import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Clock, X } from 'lucide-react';

type Props = {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
};

const COMMON_PRESETS = ['06:00', '08:00', '12:00', '14:00', '18:00', '20:00', '22:00'];
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export function TimePickerInput({
  value = '',
  onChange,
  placeholder = 'HH:mm',
  ariaLabel,
  disabled = false,
  className
}: Props) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  // Parse existing HH:mm
  const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  const parsedHour = match ? match[1] : '';
  const parsedMinute = match ? match[2] : '';

  const [selectedH, setSelectedH] = useState(parsedHour || '08');
  const [selectedM, setSelectedM] = useState(parsedMinute || '00');

  useEffect(() => {
    if (match) {
      setSelectedH(match[1]);
      setSelectedM(match[2]);
    }
  }, [value]);

  // Click outside & Escape key
  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (boxRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Calculate position
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = boxRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = 270;
      const menuHeight = menuRef.current?.offsetHeight || 310;
      const spaceBelow = window.innerHeight - rect.bottom;
      const up = spaceBelow < menuHeight + 8 && rect.top > menuHeight + 8;
      const top = up ? Math.max(8, rect.top - menuHeight - 4) : rect.bottom + 4;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      setMenuStyle({
        position: 'fixed',
        top,
        left,
        width,
        zIndex: 100
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  const handlePickPreset = (preset: string) => {
    const [h, m] = preset.split(':');
    setSelectedH(h);
    setSelectedM(m);
    onChange(preset);
    setOpen(false);
  };

  const handlePickHour = (h: string) => {
    setSelectedH(h);
    const m = selectedM || '00';
    onChange(`${h}:${m}`);
  };

  const handlePickMinute = (m: string) => {
    setSelectedM(m);
    const h = selectedH || '08';
    onChange(`${h}:${m}`);
  };

  const handleSetNow = () => {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const roundedMin = Math.round(now.getMinutes() / 5) * 5;
    const m = String(roundedMin % 60).padStart(2, '0');
    setSelectedH(h);
    setSelectedM(m);
    onChange(`${h}:${m}`);
    setOpen(false);
  };

  const handleClear = () => {
    onChange('');
    setOpen(false);
  };

  const inputClass = className
    ? `${className} pr-8`
    : 'h-10 w-full rounded-lg border border-zinc-200 pl-2.5 pr-8 text-sm focus:border-sky-500 focus:outline-none disabled:bg-zinc-50';

  return (
    <div ref={boxRef} className="relative flex w-full items-center">
      <input
        type="text"
        inputMode="numeric"
        placeholder={placeholder}
        maxLength={5}
        aria-label={ariaLabel}
        disabled={disabled}
        value={value}
        onChange={e => onChange(e.target.value)}
        className={inputClass}
      />
      <button
        type="button"
        title="Chọn giờ"
        aria-label={`Mở bộ chọn giờ cho ${ariaLabel || 'trường giờ'}`}
        disabled={disabled}
        onClick={() => !disabled && setOpen(!open)}
        className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-sky-600 focus:outline-none disabled:opacity-40"
      >
        <Clock className="h-4 w-4" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className="rounded-xl border border-zinc-200 bg-white p-3 shadow-2xl"
            role="dialog"
            aria-label="Bộ chọn giờ"
          >
            {/* Header */}
            <div className="mb-2 flex items-center justify-between border-b border-zinc-100 pb-2">
              <div className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-sky-600" />
                <span className="text-xs font-bold text-zinc-700">Chọn giờ</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-sky-50 px-1.5 py-0.5 font-mono text-xs font-bold text-sky-700">
                  {selectedH}:{selectedM}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
                  aria-label="Đóng"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Presets */}
            <div className="mb-2.5">
              <div className="mb-1 text-[11px] font-semibold text-zinc-500">Giờ ca phổ biến</div>
              <div className="flex flex-wrap gap-1">
                {COMMON_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handlePickPreset(preset)}
                    className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                      value === preset
                        ? 'bg-sky-600 font-bold text-white'
                        : 'border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Hours Grid */}
            <div className="mb-2.5">
              <div className="mb-1 text-[11px] font-semibold text-zinc-500">Giờ (00 - 23)</div>
              <div className="grid grid-cols-6 gap-1">
                {HOURS.map(h => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => handlePickHour(h)}
                    className={`rounded py-1 text-center font-mono text-xs transition-colors ${
                      selectedH === h
                        ? 'bg-sky-600 font-bold text-white shadow-sm'
                        : 'text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>

            {/* Minutes Grid */}
            <div className="mb-3">
              <div className="mb-1 text-[11px] font-semibold text-zinc-500">Phút (bước 5 phút)</div>
              <div className="grid grid-cols-6 gap-1">
                {MINUTES.map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handlePickMinute(m)}
                    className={`rounded py-1 text-center font-mono text-xs transition-colors ${
                      selectedM === m
                        ? 'bg-sky-600 font-bold text-white shadow-sm'
                        : 'text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between border-t border-zinc-100 pt-2 text-xs">
              <button
                type="button"
                onClick={handleClear}
                className="rounded px-2 py-1 font-medium text-rose-600 hover:bg-rose-50"
              >
                Xóa
              </button>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleSetNow}
                  className="rounded border border-zinc-200 bg-white px-2 py-1 font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Hiện tại
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded bg-sky-600 px-3 py-1 font-bold text-white hover:bg-sky-700"
                >
                  Xong
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
