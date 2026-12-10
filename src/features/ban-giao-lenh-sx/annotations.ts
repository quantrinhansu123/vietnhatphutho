import type { ElementAnnotation } from '../ban-giao-shared/annotations';
import { createAnnotationPersistence } from '../ban-giao-shared/annotations';

export type {
  AnnotMode,
  RegionNote,
  RegionAnnotation,
  ElementAnnotation,
  BanGiaoAnnotation,
  AnnotationStore,
  AnnotationPersistence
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

export const ANNOT_STORAGE_KEY = 'ban-giao-lenh-sx-annotations-v1';

export const ELEMENT_LABELS: Record<string, string> = {
  // 1. Danh sách lệnh SX
  'list-add-btn': 'Nút Thêm mới lệnh SX',
  'list-kpi': 'Thống kê nhanh (KPI) & Phạm vi Nhân Viên',
  'list-toolbar': 'Bộ lọc tìm kiếm / Trạng thái / Máy / Ngày / Sắp xếp',
  'list-date-group': 'Nhóm lệnh theo ngày tạo & bảng 10 cột',
  'list-progress-subtable': 'Bảng con Mã hàng · Tên SX · KH · Đã SX · TT',
  'list-actions': 'Menu Thao tác (...) — Xem · In · Sửa · Xóa',
  'list-delete': 'Xác nhận xóa lệnh SX',

  // 2. Thêm mới lệnh SX
  'create-order-notes': 'Ghi chú chung từ đơn hàng (tự động)',
  'create-ma-lenh': 'Mã lệnh SX (LSX-...)',
  'create-ngay-bd': 'Ngày bắt đầu *',
  'create-autofill-btn': 'Nút Tự điền từ đơn hàng',
  'create-lines': 'Bảng Đơn hàng & mã hàng (13 cột)',
  'create-ca': 'Ca * (chọn nhiều ca cho 1 lệnh)',
  'create-may': 'Máy * (lọc theo ca đã chọn)',
  'create-time-status': 'Giờ bắt đầu · Ngày giờ kết thúc',
  'create-trang-thai': 'Trạng thái lệnh SX',
  'create-ghi-chu': 'Ghi chú lệnh SX',
  'create-submit': 'Lưu / Tạo lệnh SX',

  // 3. Tự điền từ đơn hàng
  'autofill-search': 'Tìm nhanh đơn hàng',
  'autofill-orders': 'Danh sách đơn chưa sản xuất / còn SL',
  'autofill-product-filters': 'Lọc theo đơn · Tìm sản phẩm · Chọn tất cả',
  'autofill-products': 'Chọn từng dòng sản phẩm (giữ riêng san_pham_id)',
  'autofill-apply': 'Nối thêm dòng cũ · Bỏ chọn · Tự điền',

  // 4. Chỉnh sửa lệnh SX
  'edit-order-notes': 'Ghi chú chung từ đơn hàng (khi sửa)',
  'edit-ma-lenh': 'Sửa Mã lệnh SX',
  'edit-ngay-bd': 'Sửa Ngày bắt đầu *',
  'edit-lines': 'Sửa Đơn hàng & dòng sản phẩm',
  'edit-ca': 'Sửa Ca *',
  'edit-may': 'Sửa Máy',
  'edit-time-status': 'Sửa Ngày giờ bắt đầu · Ngày giờ kết thúc',
  'edit-trang-thai': 'Sửa Trạng thái lệnh SX',
  'edit-ghi-chu': 'Sửa Ghi chú lệnh SX',
  'edit-submit': 'Nút Hủy / Cập nhật lệnh SX',

  // 5. Xem chi tiết lệnh SX
  'detail-info': 'Thông tin tổng quan lệnh SX (10 ô · 2 cột)',
  'detail-schedule': 'Lịch làm việc nhân sự (chỉ đọc từ lịch)',
  'detail-order-notes': 'Ghi chú chung từ đơn hàng (chi tiết)',
  'detail-products': 'Bảng sản phẩm & Tên sản xuất',

  // 6. Xem trước & In lệnh SX
  'print-meta': 'Thông tin biểu mẫu (Mã số · Lần BH · Ngày LL · Đặc tả)',
  'print-notes': 'Ghi chú chung đơn hàng & ghi chú lệnh khi in',
  'print-table': 'Bảng 14 cột · Phân bổ SLSX Bắc / Trung / Nam',
  'print-actions': 'Nút Đóng · Lưu · Lưu & In'
};

export const DEFAULT_ELEMENT_NOTES: ElementAnnotation[] = [
  // List
  {
    id: 'el-list-add-btn',
    kind: 'element',
    target: 'list-add-btn',
    title: 'Nút + Thêm mới',
    note: 'Chỉ hiện khi tài khoản có quyền tạo (canCreate). Bấm để mở form Thêm lệnh sản xuất mới.'
  },
  {
    id: 'el-list-kpi',
    kind: 'element',
    target: 'list-kpi',
    title: 'KPI & Quyền Nhân Viên',
    note: 'Nếu tài khoản chức vụ Nhân Viên, danh sách chỉ hiện lệnh có phân công cho chính người đó; Admin/fullAccess thấy toàn bộ.'
  },
  {
    id: 'el-list-toolbar',
    kind: 'element',
    target: 'list-toolbar',
    title: 'Thanh lọc danh sách',
    note: 'Tìm theo mã lệnh, hàng, khách, đơn hàng, máy, nhân sự; lọc trạng thái, đa chọn máy (theo phạm vi máy nếu có), lọc từ ngày – đến ngày.'
  },
  {
    id: 'el-list-date-group',
    kind: 'element',
    target: 'list-date-group',
    title: 'Nhóm theo ngày tạo',
    note: 'Gom nhóm lệnh theo ngày tạo cùng số lượng lệnh và tổng SL trong ngày.'
  },
  {
    id: 'el-list-progress-subtable',
    kind: 'element',
    target: 'list-progress-subtable',
    title: 'Bảng con tiến độ sản phẩm',
    note: 'Tách riêng từng dòng theo mã hàng chuẩn hóa + ĐVT + m dài quy cách; hiện KH · Đã SX · TT (Đã SX / Đang SX / Chưa SX).'
  },
  {
    id: 'el-list-actions',
    kind: 'element',
    target: 'list-actions',
    title: 'Menu Thao tác (...)',
    note: 'Bấm nút 3 chấm (...) ở cuối dòng để mở menu nổi: Xem chi tiết, In lệnh SX, Sửa lệnh SX (cần canEdit) và Xóa lệnh SX (cần canDelete).'
  },
  {
    id: 'el-list-delete',
    kind: 'element',
    target: 'list-delete',
    title: 'Xóa lệnh SX',
    note: 'Hỏi xác nhận trước khi gọi DELETE /api/lenh-sx/:id. Khi xóa sẽ hoàn trả SL đã lập lệnh về đơn hàng nguồn.'
  },

  // Create
  {
    id: 'el-create-order-notes',
    kind: 'element',
    target: 'create-order-notes',
    title: 'Ghi chú chung từ đơn hàng',
    note: 'Tự gom ghi chú chung của các đơn đã chọn theo mẫu «Mã ĐH - ghi chú». Bấm «Chép vào ghi chú chung» hoặc để trống ô Ghi chú để server tự ghép khi lưu.'
  },
  {
    id: 'el-create-ma-lenh',
    kind: 'element',
    target: 'create-ma-lenh',
    title: 'Mã lệnh SX',
    note: 'Chuẩn LSX-... (tối đa ~80 ký tự). Nhiều đơn nối bằng dấu gạch ngang (-); cấm dấu , ; | / vì hệ thống dùng các ký tự đó tách nhiều mã.'
  },
  {
    id: 'el-create-ngay-bd',
    kind: 'element',
    target: 'create-ngay-bd',
    title: 'Ngày bắt đầu *',
    note: 'Dùng lịch tiếng Việt (DD/MM/YYYY). Đổi ngày tự cập nhật Giờ bắt đầu và Ngày giờ kết thúc theo ca đã chọn.'
  },
  {
    id: 'el-create-autofill-btn',
    kind: 'element',
    target: 'create-autofill-btn',
    title: 'Tự điền từ đơn hàng',
    note: 'Mở danh sách đơn hàng chưa sản xuất / còn SL chưa lập lệnh (không lọc theo ngày, chặn Đơn cắt lẻ). Nhanh nhất cho lập lệnh.'
  },
  {
    id: 'el-create-lines',
    kind: 'element',
    target: 'create-lines',
    title: 'Dòng Đơn hàng & mã hàng',
    note: 'Giữ nguyên từng dòng từ don_hang.san_pham (kể cả trùng mã) và san_pham_id. Đổi SL sẽ tự cắt 3 số lẻ tính lại KG / M2 / M dài (truncateTo3Decimals); có thể gõ tay ghi đè.'
  },
  {
    id: 'el-create-ca',
    kind: 'element',
    target: 'create-ca',
    title: 'Ca * (SearchableMultiSelect)',
    note: 'Chiếm trọn 1 hàng phía trên khối 3 cột; gõ/chọn nhiều ca (hiện chip đỏ phía trên ô tìm) để lưu chung 1 bản ghi lenh_sx.'
  },
  {
    id: 'el-create-may',
    kind: 'element',
    target: 'create-may',
    title: 'Máy *',
    note: 'Cột 1 hàng 1 trong khối 3 cột (SearchableSelect). Khóa khi chưa chọn Ca («Chọn ca trước»); khi có Ca chỉ hiện máy còn trống.'
  },
  {
    id: 'el-create-time-status',
    kind: 'element',
    target: 'create-time-status',
    title: 'Giờ bắt đầu & Ngày giờ kết thúc',
    note: 'Cột 2–3 hàng 1 trong lưới 3 cột desktop: Giờ bắt đầu (TimePickerInput HH:mm) và Ngày giờ kết thúc (VnCalendarPicker DD/MM/YYYY + TimePickerInput HH:mm).'
  },
  {
    id: 'el-create-trang-thai',
    kind: 'element',
    target: 'create-trang-thai',
    title: 'Trạng thái lệnh SX',
    note: 'Cột 1 hàng 2 trong lưới 3 cột (SearchableSelect): Chờ sx, Đang sx, Tạm dừng, Hoàn thành, Hủy. Form Lệnh SX không chọn nhân sự.'
  },
  {
    id: 'el-create-ghi-chu',
    kind: 'element',
    target: 'create-ghi-chu',
    title: 'Ghi chú lệnh SX',
    note: 'Textarea đúng 2 dòng nhìn thấy (rows=2, h-10=40px leading-5 py-0 resize-none), cột 2–3 hàng 2 (md:col-span-2) ngang hàng với Trạng thái — không lệch grid 3 cột. Nếu để trống khi lưu, hệ thống tự fallback ghép ghi chú từ đơn hàng.'
  },
  {
    id: 'el-create-submit',
    kind: 'element',
    target: 'create-submit',
    title: 'Tạo lệnh SX',
    note: 'Chỉ gọi POST /api/lenh-sx một lần duy nhất tạo 1 bản ghi lenh_sx dù chọn nhiều ca hay nhiều đơn hàng.'
  },

  // Autofill
  {
    id: 'el-autofill-search',
    kind: 'element',
    target: 'autofill-search',
    title: 'Tìm đơn chưa sản xuất',
    note: 'Tìm theo mã đơn, khách hàng hoặc mã hàng. Khác KHSX ngày: modal này KHÔNG lọc theo Ngày bắt đầu.'
  },
  {
    id: 'el-autofill-orders',
    kind: 'element',
    target: 'autofill-orders',
    title: 'Danh sách đơn đủ điều kiện',
    note: 'Chỉ hiện Đơn bán, Đơn SX, Đơn đặt sản xuất theo quy cách của khách còn SL; mọi Đơn cắt lẻ (Bắc/Nam) đều bị loại và chuyển sang Lệnh cắt lẻ kho.'
  },
  {
    id: 'el-autofill-product-filters',
    kind: 'element',
    target: 'autofill-product-filters',
    title: 'Lọc & Chọn tất cả sản phẩm',
    note: 'Khi đã tick nhiều đơn, có thể lọc riêng 1 đơn, gõ tìm mã/tên sản phẩm và bấm «Chọn tất cả (đang lọc)».'
  },
  {
    id: 'el-autofill-products',
    kind: 'element',
    target: 'autofill-products',
    title: 'Danh sách dòng sản phẩm',
    note: 'Mỗi dòng đơn giữ nguyên key & san_pham_id riêng, hiển thị SL còn lại và «SL Tồn 0» để không gộp nhầm biến thể.'
  },
  {
    id: 'el-autofill-apply',
    kind: 'element',
    target: 'autofill-apply',
    title: 'Áp dụng Tự điền',
    note: 'Nếu form đã có dòng dữ liệu, chọn «Nối thêm vào dòng hiện có» để giữ dòng cũ; không tick sẽ thay mới toàn bộ bảng dòng.'
  },

  // Edit
  {
    id: 'el-edit-order-notes',
    kind: 'element',
    target: 'edit-order-notes',
    title: 'Ghi chú đơn hàng (khi sửa)',
    note: 'Tự tính lại theo danh sách Mã đơn đang có trên lệnh; bấm «Chép vào ghi chú chung» để gộp nhanh vào ô Ghi chú.'
  },
  {
    id: 'el-edit-ma-lenh',
    kind: 'element',
    target: 'edit-ma-lenh',
    title: 'Sửa Mã lệnh',
    note: 'Có thể sửa mã lệnh (server vẫn chuẩn hóa ký tự phân cách thành gạch ngang và kiểm tra trùng mã).'
  },
  {
    id: 'el-edit-ngay-bd',
    kind: 'element',
    target: 'edit-ngay-bd',
    title: 'Sửa Ngày bắt đầu *',
    note: 'Cập nhật lại Ngày giờ BĐ/KT theo ca đang chọn nhưng không làm mất chỉnh sửa dòng hàng.'
  },
  {
    id: 'el-edit-lines',
    kind: 'element',
    target: 'edit-lines',
    title: 'Sửa dòng sản phẩm',
    note: 'Khác Thêm mới: form Sửa không có nút «Tự điền từ đơn hàng», mà chỉnh trực tiếp từng dòng / kéo đổi thứ tự hoặc «+ Thêm dòng».'
  },
  {
    id: 'el-edit-ca',
    kind: 'element',
    target: 'edit-ca',
    title: 'Sửa Ca * (SearchableMultiSelect)',
    note: 'Chiếm trọn 1 hàng phía trên khối 3 cột; cho phép thêm/bớt nhiều ca và lưu dạng chuỗi phân cách bằng dấu phẩy.'
  },
  {
    id: 'el-edit-may',
    kind: 'element',
    target: 'edit-may',
    title: 'Sửa Máy',
    note: 'Cột 1 hàng 1 trong lưới 3 cột (SearchableSelect): cho phép đổi máy trực tiếp trong phạm vi máy được phân quyền.'
  },
  {
    id: 'el-edit-time-status',
    kind: 'element',
    target: 'edit-time-status',
    title: 'Ngày giờ bắt đầu & Ngày giờ kết thúc',
    note: 'Cột 2–3 hàng 1 trong lưới 3 cột: đủ cả Ngày giờ bắt đầu và Ngày giờ kết thúc dùng VnCalendarPicker (DD/MM/YYYY) + TimePickerInput (HH:mm).'
  },
  {
    id: 'el-edit-trang-thai',
    kind: 'element',
    target: 'edit-trang-thai',
    title: 'Sửa Trạng thái lệnh SX',
    note: 'Cột 1 hàng 2 trong lưới 3 cột (SearchableSelect): Chờ sx, Đang sx, Tạm dừng, Hoàn thành, Hủy (cộng thêm trạng thái hiện có nếu khác).'
  },
  {
    id: 'el-edit-ghi-chu',
    kind: 'element',
    target: 'edit-ghi-chu',
    title: 'Sửa Ghi chú lệnh SX',
    note: 'Textarea đúng 2 dòng nhìn thấy (rows=2, h-10=40px leading-5 py-0 resize-none), cột 2–3 hàng 2 (md:col-span-2) ngang hàng với Trạng thái. Cập nhật ghi chú lệnh SX — không tự sửa lịch nhân sự.'
  },
  {
    id: 'el-edit-submit',
    kind: 'element',
    target: 'edit-submit',
    title: 'Cập nhật lệnh SX',
    note: 'Gửi PATCH /api/lenh-sx/:id cập nhật lệnh và đồng bộ lại số lượng đã lập lệnh trên các đơn hàng liên quan.'
  },

  // Detail
  {
    id: 'el-detail-info',
    kind: 'element',
    target: 'detail-info',
    title: 'Thẻ thông tin lệnh SX (2 cột)',
    note: 'Hiển thị 10 thẻ (sm:grid-cols-2): Mã lệnh, Tên lệnh, Trạng thái, Khách hàng, Đơn hàng, Ca, Bắt đầu (DD/MM/YYYY), Kết thúc (DD/MM/YYYY), Máy và Ghi chú.'
  },
  {
    id: 'el-detail-schedule',
    kind: 'element',
    target: 'detail-schedule',
    title: 'Lịch làm việc nhân sự (chỉ đọc)',
    note: 'Dữ liệu nhân sự đọc từ `/api/phan-cong-nhan-su` (xếp tại tab **Sắp xếp lịch làm việc** trong `/ke-hoach-san-xuat` theo Ngày · Ca · Máy, hoặc tự đồng bộ khi lưu Kế hoạch SX), không sửa trực tiếp ở đây.'
  },
  {
    id: 'el-detail-order-notes',
    kind: 'element',
    target: 'detail-order-notes',
    title: 'Ghi chú chung từ đơn hàng',
    note: 'Khối màu vàng đặt ngay trên bảng Sản phẩm để người xem đối chiếu yêu cầu từng đơn (`Mã ĐH - ghi chú`).'
  },
  {
    id: 'el-detail-products',
    kind: 'element',
    target: 'detail-products',
    title: 'Bảng Sản phẩm chi tiết',
    note: 'Dùng đúng `ten_ghep` / `ten_san_xuat` đã snapshot trên lệnh SX, giữ nguyên mã SP thực tế theo `san_pham_id`.'
  },

  // Print preview
  {
    id: 'el-print-meta',
    kind: 'element',
    target: 'print-meta',
    title: 'Thông tin biểu mẫu in',
    note: 'Lưới 4 cột (Mã số, Lần ban hành, Ngày liên lạc) + Đặc tả (Ví dụ Số 1: 22 / 7 / 2026 / ĐẶC1); chỉ người có canEdit mới sửa được.'
  },
  {
    id: 'el-print-notes',
    kind: 'element',
    target: 'print-notes',
    title: 'Ghi chú trên bản xem trước/in',
    note: 'Hiển thị cả Ghi chú chung từ đơn hàng và Ghi chú lệnh SX phía trên bảng nếu có nội dung.'
  },
  {
    id: 'el-print-table',
    kind: 'element',
    target: 'print-table',
    title: 'Bảng 14 cột · Phân bổ SLSX Bắc / Trung / Nam',
    note: 'Đủ 14 cột (STT, Mã ĐH, Tên SX, Ghi chú, ĐVT, Tồn kho, Tổng SX, SLSX Bắc/Trung/Nam, TL/cuộn, TL/Tấm, Tổng TL, Thực tế SX). Tổng Bắc+Trung+Nam > Tổng SX sẽ tô đỏ cảnh báo và khóa Lưu.'
  },
  {
    id: 'el-print-actions',
    kind: 'element',
    target: 'print-actions',
    title: 'Lưu & In lệnh SX',
    note: '«Lưu» ghi vào `ke_hoach_sx` / `print-preview`; «Lưu & In» lưu xong tự mở hộp thoại in A4 (`ProductionOrderPrintSheet`).'
  }
];

export const banGiaoLenhSxPersistence = createAnnotationPersistence(
  ANNOT_STORAGE_KEY,
  DEFAULT_ELEMENT_NOTES
);

export const emptyStore = banGiaoLenhSxPersistence.emptyStore;
export const normalizeStore = banGiaoLenhSxPersistence.normalizeStore;
export const loadAnnotations = banGiaoLenhSxPersistence.loadAnnotations;
export const saveAnnotations = banGiaoLenhSxPersistence.saveAnnotations;
