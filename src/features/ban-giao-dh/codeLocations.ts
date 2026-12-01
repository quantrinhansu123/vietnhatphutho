import {
  type ElementAnnotation,
  type RegionAnnotation,
  type RegionNote,
  ELEMENT_LABELS,
  formatRegionRequirementText
} from './annotations';
// Vite: nhúng nguyên file form thật để copy đúng đoạn code theo dòng.
import donHangSource from '../don-hang/index.tsx?raw';

export type TargetCodeLocation = {
  target: string;
  label: string;
  donHangPath: string;
  /** VD: L2912-L2925 hoặc L2821, L3640-L3667 */
  donHangLines: string;
  banGiaoPath: string;
  banGiaoLines: string;
};

export const TARGET_CODE_LOCATIONS: Record<string, TargetCodeLocation> = {
  'ma-don': {
    target: 'ma-don',
    label: 'Mã đơn',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L2912-L2925',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot ma-don'
  },
  'ngay-tao': {
    target: 'ngay-tao',
    label: 'Ngày tạo',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L2926-L2937',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot ngay-tao'
  },
  'ngay-giao': {
    target: 'ngay-giao',
    label: 'Ngày giao hàng',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L2938-L2949',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot ngay-giao'
  },
  'loai-don': {
    target: 'loai-don',
    label: 'Loại đơn',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L2950-L2966',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot loai-don'
  },
  mien: {
    target: 'mien',
    label: 'Miền',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L2967-L2983',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot mien'
  },
  'trang-thai': {
    target: 'trang-thai',
    label: 'Trạng thái',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L2984-L2999',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot trang-thai'
  },
  'nhan-vien': {
    target: 'nhan-vien',
    label: 'Nhân viên',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3000-L3020',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot nhan-vien'
  },
  'khach-hang': {
    target: 'khach-hang',
    label: 'Khách hàng',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3021-L3048',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot khach-hang'
  },
  'ghi-chu': {
    target: 'ghi-chu',
    label: 'Ghi chú đơn hàng',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3050-L3062',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot ghi-chu'
  },
  'dong-sp': {
    target: 'dong-sp',
    label: 'Dòng sản phẩm',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3057-L3200',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot dong-sp'
  },
  'ten-sx': {
    target: 'ten-sx',
    label: 'Tên sản xuất',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3727-L3746',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot ten-sx'
  },
  'sl-lenh-sx': {
    target: 'sl-lenh-sx',
    label: 'SL lệnh SX',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3640-L3667',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot sl-lenh-sx'
  },
  dvt: {
    target: 'dvt',
    label: 'ĐVT',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3625-L3639',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot dvt'
  },
  'sl-vung': {
    target: 'sl-vung',
    label: 'SL theo miền',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3589-L3638',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot sl-vung'
  },
  kg: {
    target: 'kg',
    label: 'KG · M2 · M dài',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3668-L3724',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot kg'
  },
  luu: {
    target: 'luu',
    label: 'Lưu đơn',
    donHangPath: 'src/features/don-hang/index.tsx',
    donHangLines: 'L3750-L3775',
    banGiaoPath: 'src/features/ban-giao-dh/index.tsx',
    banGiaoLines: 'Spot luu'
  }
};

const DON_HANG_LINES = String(donHangSource).split(/\r?\n/);

/** Parse "L2912-L2925" / "L2821, L3640-L3667" → các khoảng [from, to] 1-based inclusive. */
function parseLineRanges(spec: string): Array<{ from: number; to: number }> {
  const ranges: Array<{ from: number; to: number }> = [];
  const parts = spec.split(',').map(s => s.trim()).filter(Boolean);
  for (const part of parts) {
    const m = part.match(/^L?(\d+)(?:\s*[-–]\s*L?(\d+))?$/i);
    if (!m) continue;
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
    ranges.push({ from: Math.min(from, to), to: Math.max(from, to) });
  }
  return ranges;
}

function sliceSourceLines(from: number, to: number): string {
  return DON_HANG_LINES.slice(Math.max(0, from - 1), Math.min(DON_HANG_LINES.length, to)).join('\n');
}

export function extractDonHangCode(donHangLines: string): string {
  const ranges = parseLineRanges(donHangLines);
  if (ranges.length === 0) return '';
  return ranges.map(({ from, to }) => sliceSourceLines(from, to)).filter(Boolean).join('\n\n');
}

/** Gộp mọi khoảng dòng của các target → { from, to } tổng (cùng file don-hang). */
function unionLineRange(targets: string[]): { from: number; to: number } | null {
  let from = Number.POSITIVE_INFINITY;
  let to = 0;
  for (const t of targets) {
    const info = TARGET_CODE_LOCATIONS[t];
    if (!info) continue;
    for (const r of parseLineRanges(info.donHangLines)) {
      from = Math.min(from, r.from);
      to = Math.max(to, r.to);
    }
  }
  if (!Number.isFinite(from) || to < from) return null;
  return { from, to };
}

const DON_HANG_PATH = 'src/features/don-hang/index.tsx';
const BAN_GIAO_PATH = 'src/features/ban-giao-dh/index.tsx';
const DON_HANG_MANIFEST = 'docs/ai-tables/don_hang.md';

/** Fence Cursor-friendly: ```2912:3055:src/features/don-hang/index.tsx */
function cursorFence(from: number, to: number, path: string, body: string): string {
  return `\`\`\`${from}:${to}:${path}\n${body}\n\`\`\``;
}

function jumpRef(path: string, from: number, to?: number): string {
  return to && to !== from ? `${path}:${from}-${to}` : `${path}:${from}`;
}

/**
 * Tìm các phần tử giao diện nằm trong vùng quét (x, y, w, h dạng %).
 */
export function getIntersectingTargets(
  rg: { x: number; y: number; w: number; h: number },
  container: HTMLElement | null
): string[] {
  if (!container) return [];
  const containerRect = container.getBoundingClientRect();
  if (containerRect.width <= 0 || containerRect.height <= 0) return [];

  const rgLeft = (rg.x / 100) * containerRect.width;
  const rgTop = (rg.y / 100) * containerRect.height;
  const rgRight = ((rg.x + rg.w) / 100) * containerRect.width;
  const rgBottom = ((rg.y + rg.h) / 100) * containerRect.height;

  const targetElements = container.querySelectorAll<HTMLElement>('[data-element-target]');
  const hits: { target: string; area: number; top: number; left: number }[] = [];

  targetElements.forEach(el => {
    const target = el.getAttribute('data-element-target');
    if (!target) return;
    const elRect = el.getBoundingClientRect();
    const elLeft = elRect.left - containerRect.left;
    const elTop = elRect.top - containerRect.top;
    const elRight = elRect.right - containerRect.left;
    const elBottom = elRect.bottom - containerRect.top;

    const ixLeft = Math.max(rgLeft, elLeft);
    const ixTop = Math.max(rgTop, elTop);
    const ixRight = Math.min(rgRight, elRight);
    const ixBottom = Math.min(rgBottom, elBottom);

    if (ixRight > ixLeft && ixBottom > ixTop) {
      const area = (ixRight - ixLeft) * (ixBottom - ixTop);
      const elArea = Math.max(1, (elRight - elLeft) * (elBottom - elTop));
      if (area / elArea >= 0.18 || area > 40) {
        hits.push({ target, area, top: elTop, left: elLeft });
      }
    }
  });

  hits.sort((a, b) => a.top - b.top || a.left - b.left || b.area - a.area);
  const seen = new Set<string>();
  const uniqueTargets: string[] = [];
  for (const h of hits) {
    if (!seen.has(h.target)) {
      seen.add(h.target);
      uniqueTargets.push(h.target);
    }
  }
  return uniqueTargets;
}

/**
 * Nội dung clipboard ưu tiên AI nhảy file/dòng nhanh:
 * - khối «Đọc nhanh» ngay đầu (path + dòng gộp)
 * - từng phần tử: path:start-end
 * - 1 fence Cursor `start:end:path` cho cả vùng
 */
export function formatRegionCopyText(
  rg: RegionAnnotation,
  container: HTMLElement | null,
  selectedNote?: RegionNote | null
): string {
  const targets = getIntersectingTargets(rg, container);
  const lines: string[] = [];

  lines.push(`## Yêu cầu`);
  lines.push(formatRegionRequirementText(rg, selectedNote));
  lines.push('');

  if (targets.length === 0) {
    lines.push('## Đọc nhanh (AI)');
    lines.push(`- Manifest: \`${DON_HANG_MANIFEST}\``);
    lines.push(`- Form thật: \`${DON_HANG_PATH}\` (mở modal Thêm đơn hàng)`);
    lines.push(`- Bản tập: \`${BAN_GIAO_PATH}\``);
    lines.push('- Vùng không khớp phần tử — khoanh lại sát các ô trên form.');
    return lines.join('\n');
  }

  const union = unionLineRange(targets);
  const labels = targets.map(t => TARGET_CODE_LOCATIONS[t]?.label || ELEMENT_LABELS[t] || t);

  lines.push(`## Đọc nhanh (AI) — mở đúng chỗ`);
  lines.push(`1. Manifest bảng: \`${DON_HANG_MANIFEST}\``);
  lines.push(`2. File sửa UI form: \`${DON_HANG_PATH}\``);
  if (union) {
    lines.push(`3. **Đoạn gộp cả vùng**: dòng **${union.from} → ${union.to}**`);
    lines.push(`   - Jump: \`${jumpRef(DON_HANG_PATH, union.from, union.to)}\``);
    lines.push(`   - Cursor cite: \`${union.from}:${union.to}:${DON_HANG_PATH}\``);
  }
  lines.push(`4. Route form thật: \`/don-hang\` · Bản tập: \`/ban-giao-dh\` (\`${BAN_GIAO_PATH}\`)`);
  lines.push('');
  lines.push(`## Vùng: ${rg.title || 'Vùng'}`);
  lines.push(
    `Tọa độ quét: x=${rg.x.toFixed(1)}%, y=${rg.y.toFixed(1)}%, w=${rg.w.toFixed(1)}%, h=${rg.h.toFixed(1)}%`
  );
  lines.push(`Phần tử (${targets.length}): ${labels.join(', ')}`);
  lines.push('');
  lines.push('## Vị trí code từng phần tử (path:dòng)');
  for (const t of targets) {
    const info = TARGET_CODE_LOCATIONS[t];
    const label = info?.label || ELEMENT_LABELS[t] || t;
    if (!info) {
      lines.push(`- ${label} (\`${t}\`): chưa map dòng`);
      continue;
    }
    const ranges = parseLineRanges(info.donHangLines);
    if (ranges.length === 0) {
      lines.push(`- ${label}: \`${info.donHangPath}\` (${info.donHangLines})`);
      continue;
    }
    const refs = ranges.map(r => `\`${jumpRef(info.donHangPath, r.from, r.to)}\``).join(', ');
    lines.push(`- **${label}** (\`${t}\`): ${refs}`);
  }

  lines.push('');
  lines.push('## Code form thật — mở đúng đoạn này');
  if (union) {
    lines.push(`> AI: đọc \`${DON_HANG_PATH}\` từ dòng ${union.from} đến ${union.to} (khối header form Thêm đơn hàng).`);
    const body = sliceSourceLines(union.from, union.to);
    lines.push(cursorFence(union.from, union.to, DON_HANG_PATH, body || '(trống)'));
  } else {
    lines.push('(không extract được dòng)');
  }

  return lines.join('\n').trimEnd();
}

export function formatElementCopyText(el: ElementAnnotation, _container?: HTMLElement | null): string {
  const info = TARGET_CODE_LOCATIONS[el.target];
  const label = info?.label || ELEMENT_LABELS[el.target] || el.target;
  const lines: string[] = [];

  lines.push(`## Yêu cầu`);
  lines.push(el.note?.trim() || '(chưa có ghi chú)');
  lines.push('');
  lines.push(`## Đọc nhanh (AI) — mở đúng chỗ`);
  lines.push(`1. Manifest: \`${DON_HANG_MANIFEST}\``);
  lines.push(`2. File: \`${DON_HANG_PATH}\``);
  lines.push(`3. Phần tử: **${el.title || label}** (\`${el.target}\`)`);

  if (info) {
    const ranges = parseLineRanges(info.donHangLines);
    if (ranges.length) {
      const first = ranges[0];
      const last = ranges[ranges.length - 1];
      lines.push(`4. Jump: \`${jumpRef(info.donHangPath, first.from, last.to)}\``);
      lines.push(`5. Cursor cite: \`${first.from}:${last.to}:${info.donHangPath}\``);
    } else {
      lines.push(`4. Dòng: ${info.donHangLines}`);
    }
    lines.push(`6. Route: \`/don-hang\` · Bản tập: \`/ban-giao-dh\``);
    lines.push('');
    lines.push('## Code form thật');
    for (const r of ranges) {
      const body = sliceSourceLines(r.from, r.to);
      if (!body.trim()) continue;
      lines.push(cursorFence(r.from, r.to, info.donHangPath, body));
      lines.push('');
    }
  } else {
    lines.push('4. Vị trí code: Chưa xác định');
  }

  return lines.join('\n').trimEnd();
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback */
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}
