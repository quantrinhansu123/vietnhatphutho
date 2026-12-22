import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Loader2, Search } from 'lucide-react';
import { orderFieldClass } from '../../features/_shared/orderHelpers';
import {
  buildSearchIndex,
  foldSearchText,
  matchSearchIndex,
  parseSearchQuery,
  splitCommaSearchTerms,
  type SearchIndex,
  type SearchMatchMode,
  type SearchQuery
} from '../../utils/searchNormalize';

function normalizeSearchText(value: string) {
  return foldSearchText(value);
}

/** Giới hạn token khi search bằng dấu phẩy — tránh loop vô ích khi dán chuỗi dài. */
const MAX_COMMA_SEARCH_TOKENS = 16;
/** Debounce lọc khi danh sách lớn (ô AMIS đơn hàng). Input vẫn cập nhật tức thì. */
const LARGE_OPTIONS_DEBOUNCE_MS = 120;
const LARGE_OPTIONS_THRESHOLD = 300;
type OptionSearchIndexRow = { item: unknown; haystack: SearchIndex };
type OptionSearchIndexCacheEntry = {
  getSearchText?: (item: unknown) => string;
  getLabel: (item: unknown) => string;
  getValue: (item: unknown) => string;
  index: OptionSearchIndexRow[];
};
const optionSearchIndexCache = new WeakMap<unknown[], OptionSearchIndexCacheEntry[]>();

function getSharedOptionSearchIndex(
  options: unknown[],
  getLabel: (item: unknown) => string,
  getValue: (item: unknown) => string,
  getSearchText?: (item: unknown) => string
): OptionSearchIndexRow[] {
  const entries = optionSearchIndexCache.get(options) || [];
  const cached = entries.find(entry => entry.getLabel === getLabel && entry.getValue === getValue && entry.getSearchText === getSearchText);
  if (cached) return cached.index;

  const index = options.map(item => ({
    item,
    haystack: buildSearchIndex(getSearchText ? getSearchText(item) : `${getLabel(item)} ${getValue(item)}`)
  }));
  entries.push({ getLabel, getValue, getSearchText, index });
  if (entries.length > 4) entries.shift();
  optionSearchIndexCache.set(options, entries);
  return index;
}

export type CommaSearchMode = 'and' | 'or';

/**
 * Tách query theo dấu phẩy → nhiều từ khóa (dấu phẩy giữa hai chữ số là số thập phân: `2,5li` là 1 từ khóa).
 * Ví dụ: `Hưng Yên, Phế` → 2 từ khóa. Mỗi từ khóa được chuẩn hóa/so khớp bởi `utils/searchNormalize`
 * (bỏ dấu, thập phân `,`/`.`, đơn vị li/ly/mm/cm/m, thứ tự số-đơn vị…). AND: từ khóa dài xếp trước.
 */
function parseCommaAndSearchTokens(query: string, mode: CommaSearchMode = 'and'): SearchQuery[] {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const terms = splitCommaSearchTerms(raw).slice(0, MAX_COMMA_SEARCH_TOKENS);
  if (mode === 'and' && terms.length > 1) terms.sort((a, b) => b.length - a.length);
  return terms.map(parseSearchQuery).filter(parsed => parsed.tokens.length > 0);
}

function matchesAllSearchTokens(haystack: SearchIndex, tokens: SearchQuery[], matchMode: SearchMatchMode): boolean {
  for (let i = 0; i < tokens.length; i += 1) {
    if (!matchSearchIndex(haystack, tokens[i], matchMode)) return false;
  }
  return true;
}

function matchesAnySearchTokens(haystack: SearchIndex, tokens: SearchQuery[], matchMode: SearchMatchMode): boolean {
  for (let i = 0; i < tokens.length; i += 1) {
    if (matchSearchIndex(haystack, tokens[i], matchMode)) return true;
  }
  return false;
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  emptyInputText,
  isLoading,
  disabled,
  getLabel,
  getMissingLabel,
  getValue,
  inputClassName,
  selectedTextClassName,
  maxResults = 50,
  allowEmpty = true,
  allowCustomValue = false,
  onSelectOption,
  resolveSelectedItem,
  getOptionLabel,
  renderOptionLabel,
  getSearchText,
  displaySelectedAsValue = false,
  desktopAutoFlip = false,
  dropdownMaxHeight = 208,
  openUpward = false,
  comboboxMode = false,
  comboboxSearchable = true,
  matchDropdownWidth = false,
  dropdownMinWidth = 340,
  searchPlaceholder,
  selectedOptionClassName,
  skipUnchangedBlurCommit = false,
  multiline = false,
  multilineMinHeight = '4.25rem',
  title,
  showAllWhenQueryMatchesSelection = false,
  revertOnBlurMismatch = false,
  /** Dấu phẩy: `and` = mọi từ khóa (mặc định), `or` = khớp ≥1 (vd nhiều mã AMIS). */
  commaSearchMode = 'and' as CommaSearchMode,
  /** Chuẩn hóa chữ đang gõ (vd tiền → 12.000.000). */
  formatTypedQuery,
  /** Nhãn nút Thêm «…»; mặc định đúng chữ đang gõ. */
  formatCustomAddLabel
}: {
  value: string;
  onChange: (value: string) => void;
  options: unknown[];
  placeholder: string;
  /** Nội dung tùy chọn khi ô chưa có giá trị hoặc danh sách đang rỗng. */
  emptyInputText?: string;
  isLoading?: boolean;
  disabled?: boolean;
  getLabel: (item: unknown) => string;
  /** Nhãn khi giá trị đang giữ không có trong options (mặc định hiện chính giá trị). */
  getMissingLabel?: (value: string) => string;
  getValue: (item: unknown) => string;
  inputClassName?: string;
  /** Class cho nhãn đã chọn (combobox). Mặc định truncate 1 dòng; truyền line-clamp-2 để hiện 2 dòng. */
  selectedTextClassName?: string;
  maxResults?: number;
  allowEmpty?: boolean;
  /** Cho phép giữ giá trị người dùng tự nhập dù không có trong danh sách gợi ý. */
  allowCustomValue?: boolean;
  onSelectOption?: (item: unknown | null) => void;
  resolveSelectedItem?: (options: unknown[], value: string) => unknown | null;
  getOptionLabel?: (item: unknown) => string;
  renderOptionLabel?: (item: unknown) => React.ReactNode;
  getSearchText?: (item: unknown) => string;
  displaySelectedAsValue?: boolean;
  /** Trên desktop, tự mở menu lên trên nếu phía dưới không đủ chỗ. */
  desktopAutoFlip?: boolean;
  /** Chiều cao ưu tiên của danh sách mở (px), vẫn tự giới hạn theo vùng nhìn thấy. */
  dropdownMaxHeight?: number;
  openUpward?: boolean;
  /** Hiển thị dạng combobox: nút có mũi tên, menu mở ra có ô tìm kiếm riêng. */
  comboboxMode?: boolean;
  /** Cho phép hiển thị ô tìm kiếm bên trong menu combobox. */
  comboboxSearchable?: boolean;
  matchDropdownWidth?: boolean;
  /** Chiều rộng tối thiểu của menu (px), tự giới hạn theo màn hình. */
  dropdownMinWidth?: number;
  /** Placeholder riêng cho ô tìm kiếm trong menu combobox. */
  searchPlaceholder?: string;
  /** Class riêng cho option đang được chọn trong dropdown (mặc định: nền đỏ/chữ đỏ). */
  selectedOptionClassName?: string;
  /** Rời ô mà giá trị không đổi thì không gọi onChange (tránh nạp lại thông số mặc định khi chỉ click vào ô). */
  skipUnchangedBlurCommit?: boolean;
  /** Ô tên dài: ít nhất hai dòng, tự tăng chiều cao để hiện đủ nội dung. */
  multiline?: boolean;
  /** Chiều cao tối thiểu của ô `multiline`. */
  multilineMinHeight?: string;
  /** Tooltip khi rê chuột vào ô (vd hiện đủ tên dài bị cắt). */
  title?: string;
  /**
   * Khi ô đang hiện đúng giá trị đã chọn, dropdown liệt kê đủ option
   * (vd tên sản xuất cùng mã AMIS). Chỉ lọc sau khi người dùng sửa chữ tìm.
   */
  showAllWhenQueryMatchesSelection?: boolean;
  /**
   * Blur mà chữ gõ không khớp option nào: đang gắn option thì hoàn lại lựa chọn cũ
   * (tránh gõ tìm rồi click ra ngoài làm nhảy thành tên mới ngoài ý muốn).
   * Enter / bấm Thêm / click option vẫn chốt bình thường.
   */
  revertOnBlurMismatch?: boolean;
  commaSearchMode?: CommaSearchMode;
  formatTypedQuery?: (raw: string) => string;
  formatCustomAddLabel?: (raw: string) => string;
}) {
  const fieldClass = inputClassName || orderFieldClass;
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const multilineInputRef = useRef<HTMLTextAreaElement>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);
  const selectedItem = useMemo(() => {
    if (!value) return null;
    if (resolveSelectedItem) {
      return resolveSelectedItem(options, value);
    }
    return options.find(item => getValue(item) === value) ?? null;
  }, [options, value, getValue, resolveSelectedItem]);
  const selectedLabel = selectedItem
    ? displaySelectedAsValue
      ? getValue(selectedItem)
      : getLabel(selectedItem)
    : value && getMissingLabel
      ? getMissingLabel(value)
      : value;

  /** Cùng nhãn (vd cùng mã NVL) thì không lấy dòng đầu. Giữ dòng đang chọn nếu nhãn khớp. */
  function matchExactLabel(normalized: string) {
    const matches = options.filter(item => getLabel(item).toLowerCase() === normalized);
    if (matches.length === 1) return matches[0];
    if (matches.length > 1 && selectedItem && getLabel(selectedItem).toLowerCase() === normalized) {
      return selectedItem;
    }
    return null;
  }

  const [query, setQuery] = useState(selectedLabel);
  const [open, setOpen] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState(selectedLabel);
  const useDebouncedFilter = options.length >= LARGE_OPTIONS_THRESHOLD;

  useLayoutEffect(() => {
    if (!multiline) return;
    const fitText = () => {
      const input = multilineInputRef.current;
      if (!input) return;
      input.style.height = 'auto';
      input.style.height = `${input.scrollHeight + 2}px`;
    };
    fitText();
    window.addEventListener('resize', fitText);
    return () => window.removeEventListener('resize', fitText);
  }, [query, multiline]);

  useEffect(() => {
    if (!open) {
      setQuery(selectedLabel);
      setDebouncedQuery(selectedLabel);
    }
  }, [selectedLabel, open]);

  useEffect(() => {
    if (!useDebouncedFilter) {
      setDebouncedQuery(query);
      return;
    }
    const timer = window.setTimeout(() => setDebouncedQuery(query), LARGE_OPTIONS_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, useDebouncedFilter]);

  /** Index search đã normalize sẵn — tránh normalize lại từng option mỗi lần gõ. */
  const optionSearchIndex = useMemo(() => {
    return getSharedOptionSearchIndex(options, getLabel, getValue, getSearchText);
  }, [options, getSearchText, getLabel, getValue]);

  const filterQuery = useDebouncedFilter ? debouncedQuery : query;

  const filteredOptions = useMemo(() => {
    if (!open) return [];
    // Combobox không có ô tìm: luôn hiện đủ danh sách.
    // Nếu lọc theo `query` (= giá trị đang chọn) thì đổi ca sẽ mất option khác
    // (vd đang HC1 → "hc2" không chứa "hc1" → không chọn được HC2).
    if (comboboxMode && !comboboxSearchable) {
      return options.slice(0, maxResults);
    }
    const tokens = parseCommaAndSearchTokens(filterQuery, commaSearchMode);
    const selectedNormalized = normalizeSearchText(String(selectedLabel || '').trim());
    const queryNormalized = normalizeSearchText(filterQuery.trim());
    if (
      showAllWhenQueryMatchesSelection &&
      queryNormalized &&
      queryNormalized === selectedNormalized &&
      tokens.length <= 1
    ) {
      return options.slice(0, maxResults);
    }
    if (tokens.length === 0) {
      return options.slice(0, maxResults);
    }

    const matchTokens = commaSearchMode === 'or' ? matchesAnySearchTokens : matchesAllSearchTokens;
    const collect = (matchMode: SearchMatchMode) => {
      const found: unknown[] = [];
      for (let i = 0; i < optionSearchIndex.length; i += 1) {
        const row = optionSearchIndex[i];
        if (!matchTokens(row.haystack, tokens, matchMode)) continue;
        found.push(row.item);
        if (found.length >= maxResults) break;
      }
      return found;
    };
    // Chặt trước; chỉ khi không ra kết quả nào mới nới gần đúng (sai 1 ký tự) để không trả nhầm.
    const list = collect('strict');
    if (list.length === 0) return collect('fuzzy');
    return list;
  }, [
    optionSearchIndex,
    options,
    open,
    filterQuery,
    maxResults,
    comboboxMode,
    comboboxSearchable,
    showAllWhenQueryMatchesSelection,
    selectedLabel,
    commaSearchMode
  ]);

  const commitValue = (nextValue: string, item: unknown | null = null) => {
    const trimmed = nextValue.trim();
    onChange(trimmed);
    onSelectOption?.(item);
    if (item) {
      setQuery(getLabel(item));
    } else if (trimmed) {
      const match = options.find(opt => getValue(opt) === trimmed);
      setQuery(match ? getLabel(match) : trimmed);
    } else {
      setQuery('');
    }
    setOpen(false);
  };

  /** Rời ô mà giá trị không đổi (vd chỉ click vào ô rồi click ra) thì không gọi onChange — tránh nạp lại thông số mặc định. */
  const commitFromBlur = (nextValue: string, item: unknown | null = null) => {
    if (skipUnchangedBlurCommit && nextValue.trim() === String(value ?? '').trim()) {
      setQuery(selectedLabel);
      setOpen(false);
      return;
    }
    commitValue(nextValue, item);
  };

  const handleBlur = () => {
    // Commit đồng bộ ngay khi blur: nút Lưu bấm ngay sau khi xóa ô vẫn đọc đúng state mới.
    // Không dùng setTimeout — click chọn option đã chặn blur bằng preventDefault nên không xung đột.
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      if (allowEmpty) {
        commitFromBlur('', null);
      } else {
        setQuery(selectedLabel);
        setOpen(false);
      }
      return;
    }

    const exactValue = options.find(item => getValue(item).toLowerCase() === normalized);
    if (exactValue) {
      commitFromBlur(getValue(exactValue), exactValue);
      return;
    }

    const exactLabel = matchExactLabel(normalized);
    if (exactLabel) {
      commitFromBlur(getValue(exactLabel), exactLabel);
      return;
    }

    if (resolveSelectedItem) {
      const resolved = resolveSelectedItem(options, normalized);
      if (resolved) {
        commitFromBlur(getValue(resolved), resolved);
        return;
      }
    }

    if (revertOnBlurMismatch && selectedItem) {
      setQuery(selectedLabel);
      setOpen(false);
      return;
    }

    if (allowCustomValue) {
      commitFromBlur(query, null);
      return;
    }

    if (filteredOptions.length === 1) {
      commitFromBlur(getValue(filteredOptions[0]), filteredOptions[0]);
      return;
    }

    setQuery(selectedLabel);
    setOpen(false);
  };

  const isDisabled = Boolean(disabled || isLoading);
  const emptyText = isLoading
    ? emptyInputText ?? 'Đang tải...'
    : options.length === 0
      ? emptyInputText ?? 'Không có dữ liệu'
      : placeholder;

  const updateMenuPosition = () => {
    const element = anchorRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    // Trên mobile ô nhập rất hẹp → nới rộng menu để tên dài không bị xuống dòng nhiều
    const viewportWidth = document.documentElement.clientWidth;
    const margin = 8;
    const width = matchDropdownWidth
      ? Math.min(rect.width, viewportWidth - margin * 2)
      : Math.min(Math.max(rect.width, dropdownMinWidth), viewportWidth - margin * 2);
    const left = Math.min(Math.max(margin, rect.left), Math.max(margin, viewportWidth - width - margin));
    const isDesktop = window.matchMedia('(min-width: 1280px)').matches;
    const viewportHeight = document.documentElement.clientHeight;
    const spaceBelow = Math.max(0, viewportHeight - rect.bottom - margin);
    const spaceAbove = Math.max(0, rect.top - margin);
    const preferredHeight = openUpward ? spaceAbove : Math.max(120, dropdownMaxHeight);

    if (openUpward && spaceAbove > 0) {
      setMenuStyle({
        bottom: viewportHeight - rect.top + 4,
        left,
        width,
        maxHeight: Math.min(preferredHeight, spaceAbove)
      });
      return;
    }

    // Combobox / danh sách dài: luôn giới hạn chiều cao theo viewport để scroll được,
    // tránh tràn che mất nội dung phía dưới (vd Xuất đến máy/kho).
    const canFlip = openUpward || (desktopAutoFlip && isDesktop) || comboboxMode;
    if (canFlip && spaceBelow < preferredHeight && spaceAbove > spaceBelow) {
      setMenuStyle({
        bottom: viewportHeight - rect.top + 4,
        left,
        width,
        maxHeight: Math.max(120, Math.min(preferredHeight, spaceAbove))
      });
      return;
    }

    setMenuStyle({
      top: rect.bottom + 4,
      left,
      width,
      maxHeight: Math.max(120, Math.min(preferredHeight, spaceBelow || preferredHeight))
    });
  };

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    updateMenuPosition();
    const handleReposition = () => updateMenuPosition();
    window.addEventListener('resize', handleReposition);
    // Scroll của div bên trong modal không phải lúc nào cũng bắn event lên window.
    // Lắng nghe ở cả document (phase capture) giúp menu luôn bám theo ô nhập.
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, query, filteredOptions.length, desktopAutoFlip, openUpward, matchDropdownWidth, dropdownMinWidth, comboboxMode]);

  useEffect(() => {
    if (!open || !comboboxMode) return;
    const focusTimer = comboboxSearchable
      ? window.setTimeout(() => searchInputRef.current?.focus(), 0)
      : null;
    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      const trimmed = query.trim();
      if (allowCustomValue && trimmed) {
        const exactValue = options.find(item => getValue(item).toLowerCase() === trimmed.toLowerCase());
        if (exactValue) {
          commitValue(getValue(exactValue), exactValue);
          return;
        }
        const exactLabel = matchExactLabel(trimmed.toLowerCase());
        if (exactLabel) {
          commitValue(getValue(exactLabel), exactLabel);
          return;
        }
        commitValue(trimmed, null);
        return;
      }
      setQuery(selectedLabel);
      setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', closeOnOutsideClick);
    };
  }, [
    open,
    comboboxMode,
    comboboxSearchable,
    selectedLabel,
    allowCustomValue,
    query,
    options,
    getValue,
    getLabel
  ]);

  const dropdownPanelClass =
    'fixed z-[200] max-h-52 overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-lg';

  const queryTrimmed = query.trim();
  const hasExactQueryMatch = useMemo(() => {
    if (!queryTrimmed) return false;
    const normalized = queryTrimmed.toLowerCase();
    return options.some(
      item =>
        getValue(item).toLowerCase() === normalized || getLabel(item).toLowerCase() === normalized
    );
  }, [options, queryTrimmed, getValue, getLabel]);

  const commitTypedOrMatchedValue = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const exactValue = options.find(item => getValue(item).toLowerCase() === trimmed.toLowerCase());
    if (exactValue) {
      commitValue(getValue(exactValue), exactValue);
      return;
    }
    const exactLabel = matchExactLabel(trimmed.toLowerCase());
    if (exactLabel) {
      commitValue(getValue(exactLabel), exactLabel);
      return;
    }
    if (allowCustomValue) {
      commitValue(trimmed, null);
      return;
    }
    if (filteredOptions.length === 1) {
      commitValue(getValue(filteredOptions[0]), filteredOptions[0]);
    }
  };

  const renderCustomAddOption = () => {
    if (!allowCustomValue || !queryTrimmed || hasExactQueryMatch) return null;
    const addLabel = formatCustomAddLabel ? formatCustomAddLabel(queryTrimmed) : queryTrimmed;
    const commitText = formatTypedQuery ? formatTypedQuery(queryTrimmed) : queryTrimmed;
    return (
      <button
        type="button"
        onMouseDown={event => event.preventDefault()}
        onClick={() => commitValue(commitText.trim() || queryTrimmed, null)}
        className="block w-full px-3 py-2.5 text-left text-sm font-extrabold text-[#ef1b2d] transition hover:bg-red-50"
      >
        Thêm «{addLabel}»
      </button>
    );
  };

  function applyTypedQuery(raw: string) {
    return formatTypedQuery ? formatTypedQuery(raw) : raw;
  }

  const renderDropdown = () => {
    if (!open || isDisabled || !menuStyle) return null;

    if (comboboxMode) {
      return createPortal(
        <div
          ref={menuRef}
          className="fixed z-[200] flex flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg"
          style={{ ...menuStyle, zIndex: 9999 }}
        >
          {comboboxSearchable ? (
            <div className="border-b border-zinc-100 bg-white p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={event => setQuery(applyTypedQuery(event.target.value))}
                  onKeyDown={event => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    commitTypedOrMatchedValue();
                  }}
                  inputMode={formatTypedQuery ? 'decimal' : undefined}
                  placeholder={searchPlaceholder || placeholder}
                  className="h-10 w-full rounded-lg bg-zinc-50 pl-9 pr-3 text-sm font-medium text-zinc-800 outline-none ring-1 ring-transparent placeholder:text-zinc-400 focus:bg-white focus:ring-red-200"
                />
              </div>
            </div>
          ) : null}
          <div className="min-h-0 flex-1 overflow-y-auto py-1 pb-2">
            {allowEmpty && !query.trim() ? (
              <button
                type="button"
                onClick={() => commitValue('', null)}
                className={`block w-full px-3 py-2.5 text-left text-sm transition hover:bg-red-50 ${
                  value ? 'font-semibold text-zinc-500' : 'bg-red-50 font-black text-[#ef1b2d]'
                }`}
              >
                {placeholder}
              </button>
            ) : null}
            {renderCustomAddOption()}
            {filteredOptions.length > 0 ? (
              filteredOptions.map((item, index) => {
                const optionValue = getValue(item);
                const optionLabel = (getOptionLabel ?? getLabel)(item);
                return (
                  <button
                    key={`${optionValue}-${index}`}
                    type="button"
                    onClick={() => commitValue(optionValue, item)}
                    className={`block w-full px-3 py-2.5 text-left text-sm transition hover:bg-red-50 ${
                      optionValue === value
                        ? 'bg-red-50 font-black text-[#ef1b2d]'
                        : 'font-semibold text-zinc-800'
                    }`}
                  >
                    {renderOptionLabel ? renderOptionLabel(item) : optionLabel}
                  </button>
                );
              })
            ) : allowCustomValue && queryTrimmed ? null : (
              <div className="px-4 py-8 text-center text-sm font-medium text-zinc-400">
                {isLoading ? 'Đang tải...' : 'Không tìm thấy kết quả phù hợp'}
              </div>
            )}
          </div>
        </div>,
        document.body
      );
    }

    if (filteredOptions.length > 0 || (allowCustomValue && queryTrimmed && !hasExactQueryMatch)) {
      return createPortal(
        <div ref={menuRef} className={dropdownPanelClass} style={menuStyle}>
          {allowEmpty && !query.trim() && (
            <button
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={() => commitValue('', null)}
              className="block w-full px-3 py-2 text-left text-xs font-semibold text-zinc-500 transition hover:bg-zinc-50"
            >
              {placeholder}
            </button>
          )}
          {renderCustomAddOption()}
          {filteredOptions.map((item, index) => {
            const optionValue = getValue(item);
            const optionLabel = (getOptionLabel ?? getLabel)(item);
            return (
              <button
                key={`${optionValue}-${index}`}
                type="button"
                onMouseDown={event => event.preventDefault()}
                onClick={() => commitValue(optionValue, item)}
                className={`block w-full px-3 py-2 text-left text-sm transition hover:bg-red-50 ${
                  optionValue === value
                    ? (selectedOptionClassName ?? 'bg-red-50 font-black text-[#ef1b2d]')
                    : 'font-semibold text-zinc-800'
                }`}
              >
                {renderOptionLabel ? renderOptionLabel(item) : optionLabel}
              </button>
            );
          })}
        </div>,
        document.body
      );
    }

    if (query.trim()) {
      return createPortal(
        <div ref={menuRef} className={dropdownPanelClass} style={menuStyle} onMouseDown={event => event.preventDefault()}>
          <div className="px-3 py-2 text-xs font-semibold text-zinc-500">Không tìm thấy kết quả</div>
        </div>,
        document.body
      );
    }

    return null;
  };

  return (
    <div ref={anchorRef} className="relative min-w-0 w-full">
      {comboboxMode ? (
        <button
          type="button"
          disabled={isDisabled}
          onClick={() => {
            if (isDisabled) return;
            setQuery('');
            setOpen(current => !current);
          }}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={`${fieldClass} flex ${selectedTextClassName ? 'items-start' : 'items-center'} justify-between gap-3 text-left disabled:cursor-not-allowed disabled:opacity-60`}
        >
          <span className={`min-w-0 flex-1 ${selectedTextClassName || 'truncate'} ${selectedItem || value ? 'text-zinc-800' : 'text-zinc-400'}`}>
            {isLoading ? 'Đang tải...' : selectedLabel || placeholder}
          </span>
          {isLoading ? (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-zinc-400" />
          ) : (
            <ChevronDown
              className={`mt-0.5 h-4 w-4 shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          )}
        </button>
      ) : multiline ? (
        <textarea
          ref={multilineInputRef}
          rows={2}
          value={query}
          onChange={event => {
            setQuery(event.target.value.replace(/[\r\n]+/g, ' '));
            setOpen(true);
          }}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            commitTypedOrMatchedValue();
          }}
          onFocus={() => { if (!isDisabled) setOpen(true); }}
          onBlur={handleBlur}
          disabled={isDisabled}
          placeholder={emptyText}
          title={title}
          className={fieldClass}
          style={{ height: 'auto', minHeight: multilineMinHeight, paddingTop: 8, paddingBottom: 8, resize: 'none', overflow: 'hidden', overflowWrap: 'anywhere', display: 'block' }}
        />
      ) : (
        <input
          value={query}
          onChange={event => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            commitTypedOrMatchedValue();
          }}
          onFocus={() => {
            if (!isDisabled) setOpen(true);
          }}
          onBlur={handleBlur}
          disabled={isDisabled}
          placeholder={emptyText}
          title={title}
          className={fieldClass}
        />
      )}
      {renderDropdown()}
    </div>
  );
}

export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder,
  isLoading,
  disabled,
  getLabel,
  getValue
}: {
  value: string;
  onChange: (value: string) => void;
  options: unknown[];
  placeholder: string;
  isLoading?: boolean;
  disabled?: boolean;
  getLabel: (item: unknown) => string;
  getValue: (item: unknown) => string;
}) {
  return (
    <SearchableSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={placeholder}
      isLoading={isLoading}
      disabled={disabled}
      getLabel={getLabel}
      getValue={getValue}
    />
  );
}

