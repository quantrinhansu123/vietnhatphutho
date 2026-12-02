import {
  type ElementAnnotation,
  type RegionAnnotation,
  type RegionNote,
  formatRegionRequirementText
} from './annotations';
import { ELEMENT_LABELS } from './annotations';
import { LENH_SX_GUIDE_VIEWS, type LenhSxGuideView } from './views';

export type TargetCodeLocation = {
  target: string;
  label: string;
  view: LenhSxGuideView;
  realPath: string;
  realLines: string;
  banGiaoPath: string;
  banGiaoNote: string;
};

const LENH_SX_LIST_PATH = 'src/features/lenh-sx/index.tsx';
const KHSX_MODALS_PATH = 'src/features/ke-hoach-san-xuat/index.tsx';
const PRINT_PREVIEW_PATH = 'src/features/lenh-sx/PrintPreviewModal.tsx';
const BAN_GIAO_VIEWS_PATH = 'src/features/ban-giao-lenh-sx/LenhSxViews.tsx';
const LENH_SX_MANIFEST = 'docs/ai-tables/lenh_sx.md';

export const TARGET_CODE_LOCATIONS: Record<string, TargetCodeLocation> = {
  // 1. Danh sách lệnh SX
  'list-add-btn': {
    target: 'list-add-btn',
    label: 'Nút Thêm mới lệnh SX',
    view: 'list',
    realPath: LENH_SX_LIST_PATH,
    realLines: 'L518-L527',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'ListView · list-add-btn'
  },
  'list-kpi': {
    target: 'list-kpi',
    label: 'KPI & Phạm vi Nhân Viên',
    view: 'list',
    realPath: LENH_SX_LIST_PATH,
    realLines: 'L416-L485, L532-L551',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'ListView · list-kpi'
  },
  'list-toolbar': {
    target: 'list-toolbar',
    label: 'Thanh lọc danh sách lệnh SX',
    view: 'list',
    realPath: LENH_SX_LIST_PATH,
    realLines: 'L554-L603',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'ListView · list-toolbar'
  },
  'list-date-group': {
    target: 'list-date-group',
    label: 'Nhóm lệnh theo ngày tạo',
    view: 'list',
    realPath: LENH_SX_LIST_PATH,
    realLines: 'L640-L683',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'ListView · list-date-group'
  },
  'list-progress-subtable': {
    target: 'list-progress-subtable',
    label: 'Bảng con tiến độ sản phẩm',
    view: 'list',
    realPath: LENH_SX_LIST_PATH,
    realLines: 'L684-L756',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'ListView · list-progress-subtable'
  },
  'list-actions': {
    target: 'list-actions',
    label: 'Menu Thao tác (Xem / In / Sửa / Xóa)',
    view: 'list',
    realPath: LENH_SX_LIST_PATH,
    realLines: 'L765-L806',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'ListView · list-actions'
  },
  'list-delete': {
    target: 'list-delete',
    label: 'Xóa lệnh SX & Hoàn SL đơn hàng',
    view: 'list',
    realPath: LENH_SX_LIST_PATH,
    realLines: 'L330-L346, L794-L804',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'DeleteConfirmOverlay · list-delete'
  },

  // 2. Thêm mới lệnh SX
  'create-order-notes': {
    target: 'create-order-notes',
    label: 'Ghi chú chung từ đơn hàng (tự động)',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7428-L7457',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-order-notes'
  },
  'create-ma-lenh': {
    target: 'create-ma-lenh',
    label: 'Mã lệnh SX',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7459-L7467',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-ma-lenh'
  },
  'create-ngay-bd': {
    target: 'create-ngay-bd',
    label: 'Ngày bắt đầu *',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7468-L7496',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-ngay-bd'
  },
  'create-autofill-btn': {
    target: 'create-autofill-btn',
    label: 'Nút Tự điền từ đơn hàng',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7529-L7537',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-autofill-btn'
  },
  'create-lines': {
    target: 'create-lines',
    label: 'Bảng Đơn hàng & mã hàng (13 cột)',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7499-L7854',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-lines'
  },
  'create-ca': {
    target: 'create-ca',
    label: 'Ca * (chọn nhiều ca)',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7856-L7885',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-ca'
  },
  'create-may': {
    target: 'create-may',
    label: 'Máy *',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7888-L7905',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-may'
  },
  'create-time-status': {
    target: 'create-time-status',
    label: 'Giờ bắt đầu · Ngày giờ kết thúc',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7907-L7932',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-time-status'
  },
  'create-trang-thai': {
    target: 'create-trang-thai',
    label: 'Trạng thái lệnh SX',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7934-L7946',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-trang-thai'
  },
  'create-ghi-chu': {
    target: 'create-ghi-chu',
    label: 'Ghi chú lệnh SX',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7945-L7954',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-ghi-chu · textarea rows=2 h-10=40px'
  },
  'create-submit': {
    target: 'create-submit',
    label: 'Hủy / Tạo lệnh SX',
    view: 'create',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L7959-L7977',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'CreateView · create-submit'
  },

  // 3. Tự điền từ đơn hàng
  'autofill-search': {
    target: 'autofill-search',
    label: 'Tìm đơn hàng chưa sản xuất',
    view: 'autofill',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8002-L8012',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'AutofillView · autofill-search'
  },
  'autofill-orders': {
    target: 'autofill-orders',
    label: 'Danh sách đơn còn SL',
    view: 'autofill',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8015-L8057',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'AutofillView · autofill-orders'
  },
  'autofill-product-filters': {
    target: 'autofill-product-filters',
    label: 'Lọc đơn & Chọn tất cả sản phẩm',
    view: 'autofill',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8059-L8100',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'AutofillView · autofill-product-filters'
  },
  'autofill-products': {
    target: 'autofill-products',
    label: 'Danh sách sản phẩm theo dòng đơn',
    view: 'autofill',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8102-L8150',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'AutofillView · autofill-products'
  },
  'autofill-apply': {
    target: 'autofill-apply',
    label: 'Nối thêm · Bỏ chọn · Tự điền',
    view: 'autofill',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8154-L8193',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'AutofillView · autofill-apply'
  },

  // 4. Chỉnh sửa lệnh SX
  'edit-order-notes': {
    target: 'edit-order-notes',
    label: 'Ghi chú chung từ đơn hàng (khi sửa)',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9316-L9345',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-order-notes'
  },
  'edit-ma-lenh': {
    target: 'edit-ma-lenh',
    label: 'Sửa Mã lệnh',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9347-L9351',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-ma-lenh'
  },
  'edit-ngay-bd': {
    target: 'edit-ngay-bd',
    label: 'Sửa Ngày bắt đầu *',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9352-L9382',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-ngay-bd'
  },
  'edit-lines': {
    target: 'edit-lines',
    label: 'Sửa bảng Đơn hàng & mã hàng',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9384-L9719',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-lines'
  },
  'edit-ca': {
    target: 'edit-ca',
    label: 'Sửa Ca *',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9721-L9747',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-ca'
  },
  'edit-may': {
    target: 'edit-may',
    label: 'Sửa Máy',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9750-L9758',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-may'
  },
  'edit-time-status': {
    target: 'edit-time-status',
    label: 'Sửa Ngày giờ bắt đầu · Ngày giờ kết thúc',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9760-L9786',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-time-status'
  },
  'edit-trang-thai': {
    target: 'edit-trang-thai',
    label: 'Sửa Trạng thái lệnh SX',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9788-L9800',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-trang-thai'
  },
  'edit-ghi-chu': {
    target: 'edit-ghi-chu',
    label: 'Sửa Ghi chú lệnh SX',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9799-L9808',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-ghi-chu · textarea rows=2 h-10=40px'
  },
  'edit-submit': {
    target: 'edit-submit',
    label: 'Hủy / Cập nhật lệnh SX',
    view: 'edit',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L9813-L9831',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'EditView · edit-submit'
  },

  // 5. Xem chi tiết lệnh SX
  'detail-info': {
    target: 'detail-info',
    label: 'Thông tin tổng hợp lệnh SX',
    view: 'detail',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8694-L8712',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'DetailView · detail-info'
  },
  'detail-schedule': {
    target: 'detail-schedule',
    label: 'Lịch làm việc nhân sự (chỉ đọc)',
    view: 'detail',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8567-L8648, L8713-L8783',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'DetailView · detail-schedule'
  },
  'detail-order-notes': {
    target: 'detail-order-notes',
    label: 'Ghi chú chung từ đơn hàng',
    view: 'detail',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8785-L8794',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'DetailView · detail-order-notes'
  },
  'detail-products': {
    target: 'detail-products',
    label: 'Bảng sản phẩm chi tiết',
    view: 'detail',
    realPath: KHSX_MODALS_PATH,
    realLines: 'L8795-L8825',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'DetailView · detail-products'
  },

  // 6. Xem trước & In lệnh SX
  'print-meta': {
    target: 'print-meta',
    label: 'Thông tin biểu mẫu in',
    view: 'print-preview',
    realPath: PRINT_PREVIEW_PATH,
    realLines: 'L480-L537',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'PrintPreviewView · print-meta'
  },
  'print-notes': {
    target: 'print-notes',
    label: 'Ghi chú đơn hàng & lệnh khi xem trước',
    view: 'print-preview',
    realPath: PRINT_PREVIEW_PATH,
    realLines: 'L604-L620',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'PrintPreviewView · print-notes'
  },
  'print-table': {
    target: 'print-table',
    label: 'Bảng sản phẩm & phân bổ SLSX Bắc/Trung/Nam',
    view: 'print-preview',
    realPath: PRINT_PREVIEW_PATH,
    realLines: 'L621-L829',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'PrintPreviewView · print-table'
  },
  'print-actions': {
    target: 'print-actions',
    label: 'Đóng · Lưu · Lưu & In',
    view: 'print-preview',
    realPath: PRINT_PREVIEW_PATH,
    realLines: 'L843-L880',
    banGiaoPath: BAN_GIAO_VIEWS_PATH,
    banGiaoNote: 'PrintPreviewView · print-actions'
  }
};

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
      if (area / elArea >= 0.15 || area > 32) {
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

function getViewMeta(view?: string) {
  return LENH_SX_GUIDE_VIEWS.find(item => item.id === view) ?? LENH_SX_GUIDE_VIEWS[1];
}

export function formatRegionCopyText(
  rg: RegionAnnotation,
  container: HTMLElement | null,
  selectedNote?: RegionNote | null
): string {
  const viewId = rg.view || 'create';
  const viewMeta = getViewMeta(viewId);
  const targets = getIntersectingTargets(rg, container);
  const lines: string[] = [];

  lines.push('## Yêu cầu');
  lines.push(formatRegionRequirementText(rg, selectedNote));
  lines.push('');
  lines.push('## Đọc nhanh (AI)');
  lines.push(`- Manifest: \`${LENH_SX_MANIFEST}\``);
  lines.push(`- View đang bàn giao: **${viewMeta.label}** (\`${viewMeta.id}\`)`);
  lines.push(`- File thật chính: \`${viewMeta.realFile}\``);
  lines.push(`- Route thật: \`/lenh-san-xuat\` · Bản tập: \`/ban-giao-lenh-sx\``);
  lines.push('');
  lines.push(`## Vùng: ${rg.title || 'Vùng'}`);
  lines.push(
    `Tọa độ quét: x=${rg.x.toFixed(1)}%, y=${rg.y.toFixed(1)}%, w=${rg.w.toFixed(1)}%, h=${rg.h.toFixed(1)}%`
  );

  if (targets.length > 0) {
    lines.push('');
    lines.push('## Vị trí code từng phần tử trong vùng');
    for (const target of targets) {
      const info = TARGET_CODE_LOCATIONS[target];
      const label = info?.label || ELEMENT_LABELS[target] || target;
      if (!info) {
        lines.push(`- ${label} (\`${target}\`)`);
        continue;
      }
      lines.push(`- **${label}** (\`${target}\`): \`${info.realPath}\` (${info.realLines})`);
    }
  }

  return lines.join('\n').trimEnd();
}

export function formatElementCopyText(el: ElementAnnotation): string {
  const info = TARGET_CODE_LOCATIONS[el.target];
  const label = info?.label || ELEMENT_LABELS[el.target] || el.target;
  const viewMeta = info ? getViewMeta(info.view) : getViewMeta('create');
  const lines: string[] = [];

  lines.push('## Yêu cầu');
  lines.push(el.note?.trim() || '(chưa có ghi chú)');
  lines.push('');
  lines.push('## Đọc nhanh (AI)');
  lines.push(`1. Manifest: \`${LENH_SX_MANIFEST}\``);
  lines.push(`2. View: **${viewMeta.label}** (\`${viewMeta.id}\`)`);
  lines.push(`3. Phần tử: **${el.title || label}** (\`${el.target}\`)`);
  if (info) {
    lines.push(`4. File UI thật: \`${info.realPath}\` (${info.realLines})`);
    lines.push(`5. Bản tập tương ứng: \`${info.banGiaoPath}\` (${info.banGiaoNote})`);
  }
  lines.push('6. Route thật: `/lenh-san-xuat` · Bản tập: `/ban-giao-lenh-sx`');

  return lines.join('\n').trimEnd();
}
