import React from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { type LenhSxGuideView } from './views';

export { GuideSpot } from '../ban-giao-dh/guide';

export type BanGiaoLenhSxStep = {
  id: string;
  view: LenhSxGuideView;
  title: string;
  body: string;
  tip?: string;
  rules?: string[];
  target: string;
  /** Chuyển nhanh sang view đích (ví dụ Thêm mới / Tự điền / Sửa / Chi tiết / In). */
  actionView?: LenhSxGuideView;
  actionLabel?: string;
};

export const BAN_GIAO_LENH_SX_STEPS_BY_VIEW: Record<LenhSxGuideView, BanGiaoLenhSxStep[]> = {
  list: [
    {
      id: 'list-add',
      view: 'list',
      title: '① Nút Thêm mới',
      body: 'Bấm «+ Thêm mới» ở góc trên phải để mở form Thêm lệnh sản xuất mới (AddProductionOrderModal).',
      tip: 'Nút chỉ hiện khi tài khoản có quyền tạo (canCreate) ở tab Lệnh sản xuất.',
      target: 'list-add-btn',
      actionView: 'create',
      actionLabel: 'Mở view Thêm mới →'
    },
    {
      id: 'list-kpi',
      view: 'list',
      title: '② Thống kê nhanh & Phân quyền Nhân Viên',
      body: '3 ô KPI đếm Tổng lệnh SX, số lệnh Đang / chờ SX và Tổng SL theo danh sách đã lọc.',
      rules: [
        'Tài khoản chức vụ Nhân Viên (không có fullAccess) chỉ nhìn thấy lệnh có tên hoặc ID mình trong dữ liệu nhân sự.',
        'Admin / Quản đốc / fullAccess xem toàn bộ lệnh (vẫn lọc máy nếu có phạm vi máy).'
      ],
      target: 'list-kpi'
    },
    {
      id: 'list-toolbar',
      view: 'list',
      title: '③ Thanh lọc tìm kiếm · Trạng thái · Máy · Ngày',
      body: 'Tìm nhanh theo mã lệnh, mã hàng, tên sản xuất, khách, đơn hàng, máy, ghi chú, nhân sự; lọc nhiều máy và khoảng ngày bắt đầu.',
      tip: 'Nếu tài khoản bị giới hạn phạm vi máy, bộ lọc Máy tự chọn sẵn các máy được phân công.',
      target: 'list-toolbar'
    },
    {
      id: 'list-date-group',
      view: 'list',
      title: '④ Bảng nhóm theo Ngày tạo',
      body: 'Các lệnh SX được gom thành từng khung theo Ngày tạo, hiện kèm số lượng lệnh và Tổng SL của ngày đó.',
      target: 'list-date-group'
    },
    {
      id: 'list-progress',
      view: 'list',
      title: '⑤ Bảng con Mã hàng · KH · Đã SX · TT',
      body: 'Mỗi dòng lệnh tách bảng con cho từng dòng sản phẩm (không gộp chuỗi bằng dấu |), đối chiếu với Báo cáo nghiệm thu sản lượng.',
      rules: [
        'Chỉ gộp tiến độ khi cùng Mã hàng chuẩn hóa + ĐVT + M dài quy cách.',
        'Đơn vị Tấm / Cuộn khác nhau hoặc cắt lẻ khác mét luôn tách thành dòng riêng.'
      ],
      target: 'list-progress-subtable'
    },
    {
      id: 'list-actions',
      view: 'list',
      title: '⑥ Menu Thao tác (...) từng lệnh',
      body: 'Mỗi dòng có nút 3 chấm (...) mở menu nổi gồm 4 thao tác: Xem chi tiết, In lệnh SX, Sửa lệnh SX (nếu canEdit) và Xóa lệnh SX (nếu canDelete).',
      target: 'list-actions',
      actionView: 'detail',
      actionLabel: 'Mở view Chi tiết →'
    },
    {
      id: 'list-delete',
      view: 'list',
      title: '⑦ Xóa lệnh SX & Hoàn trả SL đơn hàng',
      body: 'Bấm «Xóa lệnh SX» trong menu Thao tác sẽ mở hộp thoại xác nhận trước khi gọi DELETE /api/lenh-sx/:id.',
      tip: 'Khi xóa lệnh thành công, số lượng đã lập lệnh SX trên đơn hàng nguồn tự giảm tương ứng để lập lại lệnh mới.',
      target: 'list-delete'
    }
  ],

  create: [
    {
      id: 'create-notes',
      view: 'create',
      title: '① Ghi chú chung từ đơn hàng (tự động)',
      body: 'Khung vàng tự động gom ghi chú của các đơn hàng có trong bảng bên dưới theo định dạng «Mã ĐH - ghi chú».',
      tip: 'Có thể bấm «Chép vào ghi chú chung» để đưa vào ô Ghi chú, hoặc để trống khi lưu — server sẽ tự ghép từ don_hang.ghi_chu.',
      target: 'create-order-notes'
    },
    {
      id: 'create-code',
      view: 'create',
      title: '② Mã lệnh SX',
      body: 'Có thể để trống để hệ thống tự sinh, hoặc tự đặt theo chuẩn LSX-... (tối đa ~80 ký tự). Lệnh gộp nhiều đơn nối bằng dấu gạch ngang.',
      rules: [
        'Cấm dùng ký tự `, ; | /` trong Mã lệnh vì app tách danh sách nhiều mã theo các ký tự này.',
        'Server tự chuẩn hóa: ký tự phân cách -> `-` và bỏ gạch ngang thừa.'
      ],
      target: 'create-ma-lenh'
    },
    {
      id: 'create-start-date',
      view: 'create',
      title: '③ Ngày bắt đầu *',
      body: 'Chọn bằng lịch tiếng Việt (DD/MM/YYYY). Đổi ngày sẽ tự cập nhật Giờ bắt đầu và Ngày giờ kết thúc theo ca đang chọn.',
      target: 'create-ngay-bd'
    },
    {
      id: 'create-autofill',
      view: 'create',
      title: '④ Nút Tự điền từ đơn hàng',
      body: 'Bấm nút đỏ «Tự điền từ đơn hàng» để chọn nhanh nhiều đơn & nhiều dòng sản phẩm chưa sản xuất.',
      tip: 'Đây là cách nhanh nhất và an toàn nhất để lấy đúng san_pham_id và suất quy đổi từ đơn hàng.',
      target: 'create-autofill-btn',
      actionView: 'autofill',
      actionLabel: 'Mở view Tự điền ĐH →'
    },
    {
      id: 'create-lines',
      view: 'create',
      title: '⑤ Bảng Đơn hàng & mã hàng (13 cột)',
      body: 'Mỗi dòng gồm: STT (kéo/lên/xuống), Mã đơn *, Mã hàng *, Tên sản xuất, ĐVT, Bắc/Trung/Nam, SL *, KG, M2, M dài và Xóa.',
      rules: [
        'Đổi ô SL sẽ tự tính lại KG / M2 / M dài = Suất 1 SP × SL mới và cắt 3 số lẻ (truncateTo3Decimals — không làm tròn).',
        'Có thể gõ tay vào KG / M2 / M dài để ghi đè; xóa trắng để quay lại chế độ tự tính.',
        'Giữ riêng san_pham_id của từng dòng đơn hàng, không fallback nhầm sang mã khác.'
      ],
      target: 'create-lines'
    },
    {
      id: 'create-ca',
      view: 'create',
      title: '⑥ Ca * (SearchableMultiSelect toàn hàng)',
      body: 'Nằm trọn hàng phía trên lưới 3 cột để chip ca không làm lệch các trường bên dưới. Cho phép chọn nhiều ca (12C1, 12C2…) lưu chung 1 bản ghi lenh_sx.',
      tip: 'Khi chọn từ 2 ca trở lên, badge xanh lá hiện ngay bên nhãn Ca * và giờ kết thúc kéo dài tới ca cuối cùng.',
      target: 'create-ca'
    },
    {
      id: 'create-may',
      view: 'create',
      title: '⑦ Máy * (Cột 1 · Hàng 1)',
      body: 'Ô Máy (SearchableSelect) bị khóa khi chưa chọn Ca («Chọn ca trước»). Sau khi chọn Ca, danh sách chỉ hiện các máy chưa bận trong Ca máy của ngày/ca đó.',
      target: 'create-may'
    },
    {
      id: 'create-time-status',
      view: 'create',
      title: '⑧ Giờ bắt đầu & Ngày giờ kết thúc (Cột 2–3 · Hàng 1)',
      body: 'Cột 2 chọn Giờ bắt đầu (TimePickerInput HH:mm); Cột 3 chọn Ngày giờ kết thúc bằng VnCalendarPicker (DD/MM/YYYY) + TimePickerInput (HH:mm).',
      rules: [
        'Ngày giờ kết thúc phải bằng hoặc sau ngày giờ bắt đầu; đổi Ngày bắt đầu hoặc Ca tự cập nhật lại 2 ô giờ.'
      ],
      target: 'create-time-status'
    },
    {
      id: 'create-trang-thai',
      view: 'create',
      title: '⑨ Trạng thái (Cột 1 · Hàng 2)',
      body: 'Chọn 1 trong 5 trạng thái qua SearchableSelect: Chờ sx (mặc định), Đang sx, Tạm dừng, Hoàn thành hoặc Hủy.',
      rules: [
        'Form Thêm mới Lệnh SX KHÔNG có ô chọn nhân sự (lịch nhân sự xếp riêng ở tab Sắp xếp lịch làm việc).'
      ],
      target: 'create-trang-thai'
    },
    {
      id: 'create-note',
      view: 'create',
      title: '⑩ Ghi chú lệnh SX (Cột 2–3 · Hàng 2)',
      body: 'Ô textarea đúng 2 dòng nhìn thấy (rows=2, h-10=40px leading-5 py-0, resize-none), chiếm 2 cột ngang Trạng thái — không làm lệch lưới 3 cột. Nhập yêu cầu bổ sung hoặc bấm «Chép vào ghi chú chung» (nối bằng `; `); để trống sẽ tự lấy ghi chú đơn hàng.',
      target: 'create-ghi-chu'
    },
    {
      id: 'create-submit',
      view: 'create',
      title: '⑪ Tạo lệnh SX',
      body: 'Kiểm tra đủ dòng hàng hợp lệ, Ca và Máy rồi bấm «Tạo lệnh SX» để lưu lên `lenh_sx` và cộng dồn `SL lệnh SX` trên đơn.',
      target: 'create-submit'
    }
  ],

  autofill: [
    {
      id: 'af-search',
      view: 'autofill',
      title: '① Tìm kiếm đơn chưa sản xuất',
      body: 'Gõ mã đơn, tên khách hàng hoặc mã hàng để tìm nhanh.',
      rules: [
        'Modal Tự điền KHÔNG lọc theo Ngày bắt đầu — luôn hiện mọi đơn chưa sản xuất / còn SL chưa lập lệnh.'
      ],
      target: 'autofill-search'
    },
    {
      id: 'af-orders',
      view: 'autofill',
      title: '② Danh sách đơn hàng đủ điều kiện',
      body: 'Tick một hoặc nhiều đơn hàng muốn lập lệnh sản xuất.',
      rules: [
        'Mọi «Đơn cắt lẻ» đều bị lọc bỏ hoàn toàn (đơn cắt lẻ đi qua Lệnh cắt lẻ tại /lenh-cat-le).',
        'Đơn đặt sản xuất theo quy cách của khách, Đơn bán và Đơn sản xuất vẫn xuất hiện bình thường.'
      ],
      target: 'autofill-orders'
    },
    {
      id: 'af-filters',
      view: 'autofill',
      title: '③ Lọc sản phẩm trong các đơn đã chọn',
      body: 'Lọc riêng từng đơn đã tick, tìm theo mã/tên sản phẩm hoặc bấm «Chọn tất cả (đang lọc)» cho nhanh.',
      target: 'autofill-product-filters'
    },
    {
      id: 'af-products',
      view: 'autofill',
      title: '④ Tick từng dòng sản phẩm',
      body: 'Mỗi dòng hiển thị mã SP, mã đơn gốc, «Còn X ĐVT · SL Tồn 0» và tên sản xuất đầy đủ.',
      rules: [
        'Các dòng trùng mã hàng nhưng khác biến thể / khác san_pham_id trong cùng đơn hàng vẫn được tách riêng, không gộp SL.'
      ],
      target: 'autofill-products'
    },
    {
      id: 'af-apply',
      view: 'autofill',
      title: '⑤ Nối thêm hoặc thay mới dòng · Tự điền',
      body: 'Tick «Nối thêm vào dòng hiện có» nếu muốn giữ các dòng đã nhập trước đó; cuối cùng bấm «Tự điền» để quay lại form.',
      target: 'autofill-apply',
      actionView: 'create',
      actionLabel: 'Quay lại form Thêm mới →'
    }
  ],

  edit: [
    {
      id: 'edit-notes',
      view: 'edit',
      title: '① Ghi chú chung từ đơn hàng (khi sửa)',
      body: 'Cập nhật tự động theo các Mã đơn có trong bảng dòng hàng. Bấm «Chép vào ghi chú chung» để gộp nhanh xuống ô Ghi chú.',
      target: 'edit-order-notes'
    },
    {
      id: 'edit-code',
      view: 'edit',
      title: '② Sửa Mã lệnh SX',
      body: 'Cho phép chỉnh sửa mã lệnh (server chuẩn hóa dấu phân cách thành `-` khi lưu).',
      target: 'edit-ma-lenh'
    },
    {
      id: 'edit-date',
      view: 'edit',
      title: '③ Sửa Ngày bắt đầu *',
      body: 'Đổi Ngày bắt đầu sẽ cập nhật lại mốc ngày cho Ngày giờ bắt đầu và Ngày giờ kết thúc.',
      target: 'edit-ngay-bd'
    },
    {
      id: 'edit-lines',
      view: 'edit',
      title: '④ Chỉnh sửa dòng sản phẩm',
      body: 'Điểm khác với Thêm mới: modal Sửa không có nút «Tự điền từ đơn hàng», người dùng sửa SL/KG/M2/M dài trực tiếp hoặc thêm/xóa/kéo đổi dòng.',
      tip: 'Khi đổi đơn hàng hay chọn lại sản phẩm, SL vẫn tự điền theo đúng dòng đơn hàng gốc.',
      target: 'edit-lines'
    },
    {
      id: 'edit-ca',
      view: 'edit',
      title: '⑤ Sửa Ca * (SearchableMultiSelect toàn hàng)',
      body: 'Nằm trọn hàng phía trên lưới 3 cột. Chọn thêm/bớt ca cho lệnh SX; đổi ca tự cập nhật lại Ngày giờ bắt đầu và Ngày giờ kết thúc theo cấu hình ca.',
      target: 'edit-ca'
    },
    {
      id: 'edit-may',
      view: 'edit',
      title: '⑥ Sửa Máy (Cột 1 · Hàng 1)',
      body: 'Khác Thêm mới: modal Sửa cho phép chọn máy trong phạm vi quyền qua SearchableSelect mà không khóa ô Máy.',
      target: 'edit-may'
    },
    {
      id: 'edit-time',
      view: 'edit',
      title: '⑦ Ngày giờ bắt đầu & Ngày giờ kết thúc (Cột 2–3 · Hàng 1)',
      body: 'Chỉnh chi tiết cả Ngày giờ bắt đầu (Cột 2) lẫn Ngày giờ kết thúc (Cột 3) bằng VnCalendarPicker (DD/MM/YYYY) + TimePickerInput (HH:mm).',
      target: 'edit-time-status'
    },
    {
      id: 'edit-trang-thai',
      view: 'edit',
      title: '⑧ Sửa Trạng thái (Cột 1 · Hàng 2)',
      body: 'Chọn 1 trong 5 trạng thái thực tế qua SearchableSelect: Chờ sx, Đang sx, Tạm dừng, Hoàn thành hoặc Hủy.',
      target: 'edit-trang-thai'
    },
    {
      id: 'edit-note',
      view: 'edit',
      title: '⑨ Sửa Ghi chú lệnh SX (Cột 2–3 · Hàng 2)',
      body: 'Ô textarea đúng 2 dòng nhìn thấy (h-10=40px leading-5 py-0, resize-none) ngang hàng Trạng thái (md:col-span-2). Chỉnh sửa ghi chú ca/xưởng — lưu form Sửa không ghi vào lịch nhân sự chi tiết.',
      target: 'edit-ghi-chu'
    },
    {
      id: 'edit-submit',
      view: 'edit',
      title: '⑩ Cập nhật (PATCH /api/lenh-sx/:id)',
      body: 'Bấm «Cập nhật» để lưu thay đổi và tính lại số lượng đã lập lệnh trên đơn hàng liên quan.',
      target: 'edit-submit'
    }
  ],

  detail: [
    {
      id: 'detail-info',
      view: 'detail',
      title: '① 10 ô Thông tin chung lệnh SX (lưới 2 cột)',
      body: 'Hiển thị đầy đủ 10 thẻ thông tin (grid 2 cột): Mã lệnh, Tên lệnh, Trạng thái, Khách hàng, Đơn hàng, Ca, Bắt đầu (DD/MM/YYYY), Kết thúc (DD/MM/YYYY), Máy và Ghi chú lệnh.',
      tip: 'Header modal Chi tiết chỉ có nút Đóng; để Sửa hoặc In lệnh SX hãy mở lại menu Thao tác (...) ở Danh sách.',
      target: 'detail-info'
    },
    {
      id: 'detail-schedule',
      view: 'detail',
      title: '② Lịch làm việc nhân sự (từ /api/phan-cong-nhan-su)',
      body: 'Hiển thị các tổ/nhân sự theo từng Ngày → Ca → Máy lấy từ bảng Sắp xếp lịch làm việc.',
      rules: [
        'Form Thêm/Sửa Lệnh SX không ghi lịch nhân sự; thông tin ở đây chỉ đọc để trưởng ca/quản đốc đối chiếu.'
      ],
      target: 'detail-schedule'
    },
    {
      id: 'detail-order-notes',
      view: 'detail',
      title: '③ Ghi chú chung từ đơn hàng',
      body: 'Hiển thị ngay phía trên bảng Sản phẩm theo từng dòng «Mã ĐH - ghi chú» để không bỏ sót yêu cầu đặc biệt của khách.',
      target: 'detail-order-notes'
    },
    {
      id: 'detail-products',
      view: 'detail',
      title: '④ Bảng Sản phẩm',
      body: 'Liệt kê STT, Mã hàng thực tế (resolve theo `productId`), Tên sản xuất snapshot, Số lượng và ĐVT.',
      target: 'detail-products',
      actionView: 'print-preview',
      actionLabel: 'Mở Xem trước / In →'
    }
  ],

  'print-preview': [
    {
      id: 'print-meta',
      view: 'print-preview',
      title: '① Thông tin biểu mẫu in',
      body: 'Quản đốc / người có `canEdit` có thể nhập hoặc sửa Mã số (BM-SX-...), Lần ban hành, Ngày liên lạc và Đặc tả trước khi in.',
      target: 'print-meta'
    },
    {
      id: 'print-notes',
      view: 'print-preview',
      title: '② Ghi chú chung đơn hàng & ghi chú lệnh',
      body: 'Hiện ghi chú đơn hàng từ API `/api/lenh-sx/:id/print-preview`; nếu có ghi chú lệnh khác nội dung thì hiển thị thêm phía trên bảng.',
      target: 'print-notes'
    },
    {
      id: 'print-table',
      view: 'print-preview',
      title: '③ Bảng 14 cột · Chỉnh Ghi chú & SLSX Bắc/Trung/Nam',
      body: 'Đủ 14 cột (STT, Mã ĐH, Tên sản xuất, Ghi chú, ĐVT, Tồn kho, Tổng SX, SLSX Bắc/Trung/Nam, TL/cuộn, TL/Tấm, Tổng TL, Thực tế SX). Sửa được Ghi chú từng dòng và phân bổ Bắc / Trung / Nam.',
      rules: [
        'Cột TL/cuộn hiện định mức cho Cuộn, cột TL/Tấm hiện định mức cho Tấm; Tồn kho & Thực tế SX để trống phục vụ ghi tay trên bản in.',
        'Khi in giấy: tiền tố `Mã đơn - Mã SP - Tên ghép:` được bóc tự động để ô Ghi chú chỉ in nội dung ghi chú sạch.',
        'Nếu SLSX (Bắc + Trung + Nam) > Tổng SX, ô nhập viền đỏ và khóa nút Lưu / Lưu & In.'
      ],
      target: 'print-table'
    },
    {
      id: 'print-actions',
      view: 'print-preview',
      title: '④ Lưu & In phiếu A4',
      body: '«Lưu» chỉ lưu số liệu xem trước; «Lưu & In» lưu xong rồi kích hoạt in bản in chuẩn (`ProductionOrderPrintSheet`).',
      target: 'print-actions'
    }
  ]
};

export function BanGiaoLenhSxCoach({
  viewLabel,
  steps,
  stepIndex,
  onPrev,
  onNext,
  onJump,
  onSwitchView,
  onExit
}: {
  viewLabel: string;
  steps: BanGiaoLenhSxStep[];
  stepIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
  onSwitchView?: (view: LenhSxGuideView) => void;
  onExit: () => void;
}) {
  const safeIndex = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const step = steps[safeIndex];
  const total = steps.length;
  const progress = total > 0 ? ((safeIndex + 1) / total) * 100 : 0;

  if (!step) return null;

  return (
    <div className="shrink-0 rounded-2xl border border-[#ef1b2d]/30 bg-red-50 px-4 py-3 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-black text-[#ef1b2d]">
          {viewLabel} · Bước {safeIndex + 1}/{total}: {step.title}
        </p>
        <div className="flex items-center gap-2">
          {step.actionView && onSwitchView ? (
            <button
              type="button"
              onClick={() => onSwitchView(step.actionView!)}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#ef1b2d] px-2.5 text-[11px] font-extrabold text-white transition hover:bg-[#d61728]"
            >
              {step.actionLabel || 'Mở view này'}
              <ArrowRight className="h-3 w-3" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onExit}
            className="text-[11px] font-extrabold text-zinc-500 hover:text-zinc-800"
          >
            Thoát hướng dẫn
          </button>
        </div>
      </div>

      <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-white">
        <div className="h-full rounded-full bg-[#ef1b2d] transition-all" style={{ width: `${progress}%` }} />
      </div>

      <p className="text-[13px] font-semibold leading-relaxed text-zinc-800">{step.body}</p>

      {step.tip ? (
        <p className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950">
          Chú ý: {step.tip}
        </p>
      ) : null}

      {step.rules && step.rules.length > 0 ? (
        <div className="mt-1.5 rounded-lg border border-violet-300 bg-violet-50 px-2.5 py-1.5">
          <p className="text-[11px] font-black uppercase tracking-wide text-violet-900">Lưu ý quan trọng</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] font-semibold leading-snug text-violet-950">
            {step.rules.map(rule => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={safeIndex === 0}
          onClick={onPrev}
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-extrabold text-zinc-700 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" /> Trước
        </button>
        <button
          type="button"
          disabled={safeIndex >= total - 1}
          onClick={onNext}
          className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white disabled:opacity-40"
        >
          Tiếp <ChevronRight className="h-4 w-4" />
        </button>
        <div className="ml-auto flex flex-wrap gap-1">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onJump(idx)}
              title={s.title}
              className={`h-7 min-w-7 rounded-md px-1.5 text-[11px] font-black transition ${
                idx === safeIndex
                  ? 'bg-[#ef1b2d] text-white'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
