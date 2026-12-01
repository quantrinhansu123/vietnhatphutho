export type {
  AnnotMode,
  RegionNote,
  RegionAnnotation,
  ElementAnnotation,
  BanGiaoAnnotation,
  AnnotationStore
} from '../ban-giao-shared/annotations';

export {
  newId,
  createRegionNote,
  syncRegionLegacyNote,
  normalizeRegionNote,
  normalizeRegion,
  regionNotes,
  clampRect,
  withUpdatedRegionNotes,
  formatRegionRequirementText
} from '../ban-giao-shared/annotations';

import type { ElementAnnotation, AnnotationStore } from '../ban-giao-shared/annotations';
import {
  createAnnotationPersistence,
  normalizeStore as normalizeStoreShared
} from '../ban-giao-shared/annotations';

export const ANNOT_STORAGE_KEY = 'ban-giao-dh-annotations-v1';

export const ELEMENT_LABELS: Record<string, string> = {
  'ma-don': 'Mã đơn',
  'ngay-tao': 'Ngày tạo',
  'ngay-giao': 'Ngày giao hàng',
  'loai-don': 'Loại đơn',
  mien: 'Miền',
  'trang-thai': 'Trạng thái',
  'nhan-vien': 'Nhân viên',
  'khach-hang': 'Khách hàng',
  'ghi-chu': 'Ghi chú đơn hàng',
  'dong-sp': 'Dòng sản phẩm',
  'ten-sx': 'Tên sản xuất',
  'sl-lenh-sx': 'SL lệnh SX',
  dvt: 'ĐVT',
  'sl-vung': 'SL Bắc / Trung / Nam',
  kg: 'KG · M2 · M dài',
  luu: 'Lưu đơn'
};

/** Ghi chú mặc định theo phần tử (có thể sửa khi chọn phần tử). */
export const DEFAULT_ELEMENT_NOTES: ElementAnnotation[] = [
  {
    id: 'el-ma-don',
    kind: 'element',
    target: 'ma-don',
    title: 'Mã đơn',
    note: 'Mã đơn máy tự tạo (DH001, DH002…). Khi thêm đơn mới, ô này chỉ nhìn, không gõ tay.'
  },
  {
    id: 'el-ngay-tao',
    kind: 'element',
    target: 'ngay-tao',
    title: 'Ngày tạo',
    note: 'Mặc định là hôm nay. Dùng lịch tiếng Việt (ngày/tháng/năm).'
  },
  {
    id: 'el-ngay-giao',
    kind: 'element',
    target: 'ngay-giao',
    title: 'Ngày giao hàng',
    note: 'Điền theo thỏa thuận với khách. Để trống vẫn lưu được, nhưng nên điền để kho và xưởng theo dõi.'
  },
  {
    id: 'el-loai-don',
    kind: 'element',
    target: 'loai-don',
    title: 'Loại đơn',
    note: 'Chọn sau khi đã chọn Miền. Sai cặp miền–loại đơn thì máy không cho lưu.'
  },
  {
    id: 'el-mien',
    kind: 'element',
    target: 'mien',
    title: 'Miền',
    note: 'Chọn Miền trước (Tất cả / Bắc / Nam). Đổi miền sẽ đổi danh sách loại đơn và hàng hóa.'
  },
  {
    id: 'el-trang-thai',
    kind: 'element',
    target: 'trang-thai',
    title: 'Trạng thái',
    note: 'Theo dõi tiến độ đơn (ví dụ Chờ sản xuất).'
  },
  {
    id: 'el-nhan-vien',
    kind: 'element',
    target: 'nhan-vien',
    title: 'Nhân viên',
    note: 'Người Phòng Kinh doanh phụ trách đơn — chọn đúng để bàn giao và tìm lại sau này.'
  },
  {
    id: 'el-khach-hang',
    kind: 'element',
    target: 'khach-hang',
    title: 'Khách hàng',
    note: 'Bắt buộc. Gõ tên để tìm. Không có khách thì không lưu được đơn.'
  },
  {
    id: 'el-ghi-chu',
    kind: 'element',
    target: 'ghi-chu',
    title: 'Ghi chú đơn hàng',
    note: 'Ghi chú chung cả đơn (yêu cầu giao, lưu ý cắt…). Khác với ghi chú từng dòng hàng.'
  },
  {
    id: 'el-dong-sp',
    kind: 'element',
    target: 'dong-sp',
    title: 'Dòng sản phẩm',
    note: 'Bấm «+ Thêm dòng», chọn Mã AMIS. Tên hàng và Màng tự điền. STT có thêm / chép / sắp xếp / xóa.'
  },
  {
    id: 'el-ten-sx',
    kind: 'element',
    target: 'ten-sx',
    title: 'Tên sản xuất',
    note: 'Chọn đúng quy cách. Quyết định mã và quy đổi khi cắt hoặc tạo hàng mới.'
  },
  {
    id: 'el-sl-lenh-sx',
    kind: 'element',
    target: 'sl-lenh-sx',
    title: 'SL lệnh SX',
    note: 'Ô vàng chỉ nhìn: tổng SL đã lập lệnh sản xuất cho dòng này. Không nhập tay.'
  },
  {
    id: 'el-dvt',
    kind: 'element',
    target: 'dvt',
    title: 'ĐVT',
    note: 'Đơn vị tính lấy theo danh mục sản phẩm (Tấm, Cuộn…).'
  },
  {
    id: 'el-sl-vung',
    kind: 'element',
    target: 'sl-vung',
    title: 'SL theo miền',
    note: 'Nhập SL Bắc / Trung / Nam. Ô SL (tổng) tự cộng. Đây là số khách đặt — khác SL lệnh SX.'
  },
  {
    id: 'el-kg',
    kind: 'element',
    target: 'kg',
    title: 'KG · M2 · M dài',
    note: 'KG (nhập) có thể gõ tay theo khách. M2 và M dài máy tự tính. TL 1 SP lấy từ bảng quy đổi.'
  },
  {
    id: 'el-luu',
    kind: 'element',
    target: 'luu',
    title: 'Lưu đơn',
    note: 'Kiểm tra đã chọn Khách hàng và ít nhất một dòng có số lượng đúng, rồi bấm Lưu đơn.'
  }
];

const persistence = createAnnotationPersistence(ANNOT_STORAGE_KEY, DEFAULT_ELEMENT_NOTES);

export const emptyStore = persistence.emptyStore;
export const loadAnnotations = persistence.loadAnnotations;
export const saveAnnotations = persistence.saveAnnotations;

export function normalizeStore(raw: unknown): AnnotationStore {
  return normalizeStoreShared(raw, DEFAULT_ELEMENT_NOTES);
}
