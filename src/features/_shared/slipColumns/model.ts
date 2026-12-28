/** Tùy chỉnh cột cho lưới dòng hàng trên phiếu nhập / xuất — phần tính thuần, có unit test. */

export type SlipColumnDef = {
  key: string;
  /** Tên cột gốc của phiếu. */
  label: string;
  /** Độ rộng mặc định (px). */
  width: number;
  /** Cột bắt buộc nhập: không cho ẩn. */
  required?: boolean;
  /** false = phiếu hiện tại không có cột này (vd. giá), vẫn giữ cấu hình đã lưu. */
  available?: boolean;
};

export type SlipColumnSetting = {
  key: string;
  /** Tên hiển thị; trống = dùng tên gốc. */
  label: string;
  width: number;
  visible: boolean;
  pinned: boolean;
};

export type SlipColumnTrack = SlipColumnSetting & {
  /** Vị trí dính trái (px) khi cột được cố định. */
  left: number | null;
};

export type SlipGridLayout = {
  tracks: SlipColumnTrack[];
  template: string;
  minWidth: number;
};

export const SLIP_COL_STT = 'stt';
export const SLIP_COL_ACTIONS = 'thao_tac';
export const SLIP_COL_GAP = 8;
export const SLIP_ROW_PADDING = 8;
export const SLIP_COL_MIN = 40;
export const SLIP_COL_MAX = 900;
const STT_WIDTH = 32;

export function clampSlipColumnWidth(value: unknown, fallback: number): number {
  const width = Math.round(Number(value));
  if (!Number.isFinite(width) || width <= 0) return fallback;
  return Math.min(SLIP_COL_MAX, Math.max(SLIP_COL_MIN, width));
}

export function defaultSlipColumnSettings(defs: SlipColumnDef[]): SlipColumnSetting[] {
  return defs.map(def => ({ key: def.key, label: '', width: def.width, visible: true, pinned: false }));
}

/** Ghép cấu hình đã lưu với danh sách cột hiện có: bỏ cột lạ, chèn cột mới cạnh cột đứng trước nó theo mặc định. */
export function mergeSlipColumnSettings(defs: SlipColumnDef[], saved: unknown): SlipColumnSetting[] {
  const byKey = new Map(defs.map(def => [def.key, def]));
  const result: SlipColumnSetting[] = [];
  for (const raw of Array.isArray(saved) ? saved : []) {
    const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<SlipColumnSetting>;
    const def = byKey.get(String(item.key || ''));
    if (!def || result.some(row => row.key === def.key)) continue;
    result.push({
      key: def.key,
      label: typeof item.label === 'string' ? item.label.trim() : '',
      width: clampSlipColumnWidth(item.width, def.width),
      visible: def.required ? true : item.visible !== false,
      pinned: item.pinned === true
    });
  }
  defs.forEach((def, index) => {
    if (result.some(row => row.key === def.key)) return;
    let at = 0;
    for (let i = index - 1; i >= 0; i -= 1) {
      const prev = result.findIndex(row => row.key === defs[i].key);
      if (prev >= 0) {
        at = prev + 1;
        break;
      }
    }
    result.splice(at, 0, { key: def.key, label: '', width: def.width, visible: true, pinned: false });
  });
  return result;
}

/** Đưa cột `from` tới vị trí của cột `to`. */
export function moveSlipColumn(settings: SlipColumnSetting[], from: string, to: string): SlipColumnSetting[] {
  const fromIndex = settings.findIndex(row => row.key === from);
  const toIndex = settings.findIndex(row => row.key === to);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return settings;
  const next = [...settings];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/** Tính lưới hiển thị: STT luôn đầu, cột cố định đứng trước, nút thao tác luôn cuối. */
export function buildSlipGridLayout(
  defs: SlipColumnDef[],
  settings: SlipColumnSetting[],
  actionsWidth: number
): SlipGridLayout {
  const available = new Set(defs.filter(def => def.available !== false).map(def => def.key));
  const shown = settings.filter(row => row.visible && available.has(row.key));
  const pinned = shown.filter(row => row.pinned);
  const free = shown.filter(row => !row.pinned);
  const system = (key: string, width: number, isPinned: boolean): SlipColumnSetting =>
    ({ key, label: '', width, visible: true, pinned: isPinned });
  const ordered = [
    system(SLIP_COL_STT, STT_WIDTH, pinned.length > 0),
    ...pinned,
    ...free,
    system(SLIP_COL_ACTIONS, actionsWidth, false)
  ];
  let left = 0;
  const tracks = ordered.map(row => {
    const track: SlipColumnTrack = { ...row, left: row.pinned ? left : null };
    left += row.width + SLIP_COL_GAP;
    return track;
  });
  return {
    tracks,
    template: tracks
      .map(row => (
        row.pinned || row.key === SLIP_COL_STT || row.key === SLIP_COL_ACTIONS
          ? `${row.width}px`
          : `minmax(${row.width}px, ${row.width}fr)`
      ))
      .join(' '),
    minWidth: left - SLIP_COL_GAP + SLIP_ROW_PADDING * 2
  };
}
