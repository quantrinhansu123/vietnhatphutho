import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type BanGiaoDhStep = {
  id: string;
  title: string;
  body: string;
  tip?: string;
  /** Lưu ý quan trọng / dễ nhầm — hiện khung riêng dưới Chú ý. */
  rules?: string[];
  target: string;
};

/** Các bước khoanh đỏ trên form Thêm đơn hàng mới (đúng UI thật). Viết lời dễ hiểu cho công nhân. */
export const BAN_GIAO_DH_STEPS: BanGiaoDhStep[] = [
  {
    id: 'ma-don',
    title: '① Mã đơn',
    body: 'Mã đơn máy tự tạo (DH001, DH002…). Khi thêm đơn mới, ô này chỉ nhìn, không gõ tay.',
    tip: 'Chỉ sửa mã khi đang sửa đơn cũ (nếu được phép).',
    target: 'ma-don'
  },
  {
    id: 'ngay',
    title: '② Ngày tạo · Ngày giao',
    body: 'Ngày tạo mặc định là hôm nay. Ngày giao hàng điền theo thỏa thuận với khách (ngày/tháng/năm).',
    tip: 'Để trống ngày giao vẫn lưu được, nhưng nên điền để kho và xưởng theo dõi.',
    target: 'ngay'
  },
  {
    id: 'mien-loai',
    title: '③ Loại đơn · Miền',
    body: 'Chọn Miền trước (Tất cả / Bắc / Nam), rồi chọn Loại đơn đúng với miền đó. Đổi miền thì danh sách loại đơn và hàng hóa cũng đổi theo.',
    tip: 'Chọn sai cặp miền và loại đơn thì máy không cho lưu. Đổi miền có thể hỏi lại vì hàng đã chọn có thể không còn đúng.',
    rules: [
      'Miền Tất cả: chỉ làm Đơn sản xuất (cần quyền Quản đốc). Danh sách hàng lấy cả Bắc và Nam.',
      'Miền Bắc: Đơn bán, Đơn đặt sản xuất theo quy cách của khách, Đơn cắt lẻ miền Bắc (và Đơn sản xuất nếu có quyền). Chỉ lấy hàng miền Bắc.',
      'Miền Nam: Đơn miền nam, Đơn cắt lẻ miền Nam (và Đơn sản xuất nếu có quyền). Chỉ lấy hàng miền Nam.',
      'Chọn Đơn sản xuất thì miền tự về Tất cả.',
      'Đổi miền Bắc sang Nam (hoặc ngược lại): đơn cắt lẻ tự đổi sang cắt lẻ cùng miền; loại khác thì chọn lại loại đúng đầu tiên.',
      'Sau khi lưu: đơn cắt lẻ Bắc/Nam đi làm Lệnh cắt lẻ (không vào Lệnh sản xuất). Đơn bán, đơn sản xuất, đơn đặt sản xuất theo quy cách của khách đi làm Lệnh sản xuất.',
      'Đơn cũ ghi «Đơn cắt lẻ» khi mở lại được hiểu là Đơn cắt lẻ miền Bắc.'
    ],
    target: 'mien-loai'
  },
  {
    id: 'trang-thai-nv',
    title: '④ Trạng thái · Nhân viên',
    body: 'Trạng thái để theo dõi đơn (ví dụ Chờ sản xuất). Nhân viên là người Phòng Kinh doanh phụ trách đơn.',
    tip: 'Chọn đúng người phụ trách để bàn giao và tìm lại đơn sau này.',
    target: 'trang-thai-nv'
  },
  {
    id: 'khach-hang',
    title: '⑤ Khách hàng *',
    body: 'Bắt buộc phải chọn. Gõ tên để tìm trong danh sách khách. Không có khách thì không lưu được đơn.',
    tip: 'Chưa có khách thì vào Kinh doanh → Khách hàng để thêm, rồi quay lại.',
    target: 'khach-hang'
  },
  {
    id: 'ghi-chu',
    title: '⑥ Ghi chú đơn hàng',
    body: 'Ghi chú chung cả đơn (yêu cầu giao, lưu ý cắt, màu…). Ô cao 2 dòng, không bắt buộc.',
    tip: 'Ghi chú từng dòng hàng (trong bảng sản phẩm) khác ô này — dùng cho từng mã hàng.',
    target: 'ghi-chu'
  },
  {
    id: 'dong-sp',
    title: '⑦ Dòng sản phẩm · Mã AMIS',
    body: 'Bấm «+ Thêm dòng». Chọn Mã AMIS (hoặc tìm theo tên). Tên hàng và Màng tự điền theo danh mục.',
    tip: 'Ở cột STT: nút thêm hàng mới (biến thể), nút + chép dòng, mũi tên lên/xuống sắp xếp, nút Xóa bỏ dòng.',
    target: 'dong-sp'
  },
  {
    id: 'ten-sx',
    title: '⑧ Tên sản xuất',
    body: 'Chọn đúng tên sản xuất theo quy cách. Ô này quyết định mã và quy đổi khi cắt hoặc tạo hàng mới.',
    tip: 'Hiện «Không có dữ liệu» nghĩa là chưa chọn hàng, hoặc hàng đó chưa có tên sản xuất trong danh mục.',
    target: 'ten-sx'
  },
  {
    id: 'sl-vung',
    title: '⑨ SL Bắc / Trung / Nam · SL (tổng)',
    body: 'Nhập số lượng theo miền. Ô SL (tổng) tự cộng Bắc + Trung + Nam (với đơn bán / đơn sản xuất).',
    tip: 'Đây là số khách đặt — khác với ô «SL lệnh sản xuất».',
    target: 'sl-vung'
  },
  {
    id: 'sl-lenh-sx',
    title: '⑩ SL lệnh sản xuất (ô vàng)',
    body: 'Ô viền vàng chỉ nhìn, không gõ: tổng số lượng đã lập lệnh sản xuất cho đúng dòng đơn này.',
    tip: 'Không nhập tay. Đơn mới hoặc dòng mới = 0. Sau khi tạo lệnh sản xuất từ đơn, số này tăng.',
    target: 'sl-lenh-sx'
  },
  {
    id: 'kg',
    title: '⑪ KG (nhập) · M2 · M dài',
    body: 'Ô KG (nhập) có thể gõ tay theo khách (ưu tiên hơn định mức). M2 và M dài máy tự tính, chỉ nhìn.',
    tip: 'Trọng lượng 1 sản phẩm lấy từ bảng quy đổi (kg/tấm hoặc kg/cuộn).',
    target: 'kg'
  },
  {
    id: 'luu',
    title: '⑫ Lưu đơn',
    body: 'Kiểm tra đã chọn Khách hàng và ít nhất một dòng hàng có số lượng đúng, rồi bấm «Lưu đơn».',
    tip: 'Nút «Đồng bộ sản phẩm» chỉ tải lại danh mục để chọn — không tự đổi lại định mức dòng đã chọn.',
    target: 'luu'
  }
];

export function GuideSpot({
  active,
  stepNo,
  title,
  body,
  tip,
  rules,
  showNote = false,
  children,
  className = ''
}: {
  active: boolean;
  stepNo?: number;
  title?: string;
  body?: string;
  tip?: string;
  rules?: string[];
  /** Hiện khung Diễn giải / Chú ý / Rule ẩn ngay dưới ô (chỉ 1 lần mỗi bước). */
  showNote?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const hasNote = Boolean(body || tip || (rules && rules.length > 0));
  return (
    <div className={`relative ${className}`} data-guide-active={active ? '1' : undefined}>
      <div className="relative">
        {children}
        {active ? (
          <>
            <span
              aria-hidden
              className="pointer-events-none absolute -inset-1 z-20 rounded-xl ring-[3px] ring-[#ef1b2d] ring-offset-2 ring-offset-white animate-pulse"
            />
            {stepNo != null ? (
              <span
                aria-hidden
                className="pointer-events-none absolute -left-2 -top-2 z-30 flex h-7 min-w-7 items-center justify-center rounded-full bg-[#ef1b2d] px-1.5 text-[11px] font-black text-white shadow-md"
              >
                {stepNo}
              </span>
            ) : null}
          </>
        ) : null}
      </div>
      {active && showNote && hasNote ? (
        <div className="relative z-30 mt-2 w-full max-w-2xl rounded-xl border border-[#ef1b2d]/40 bg-white p-2.5 shadow-sm">
          {title ? (
            <p className="mb-1 text-[11px] font-black uppercase tracking-wide text-[#ef1b2d]">{title}</p>
          ) : null}
          {body ? (
            <p className="text-[12px] font-semibold leading-snug text-zinc-800">
              <span className="font-black text-zinc-950">Diễn giải: </span>
              {body}
            </p>
          ) : null}
          {tip ? (
            <p className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] font-semibold leading-snug text-amber-950">
              <span className="font-black">Chú ý: </span>
              {tip}
            </p>
          ) : null}
          {rules && rules.length > 0 ? (
            <div className="mt-1.5 rounded-lg border border-violet-300 bg-violet-50 px-2 py-1.5">
              <p className="text-[11px] font-black uppercase tracking-wide text-violet-900">Lưu ý quan trọng</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] font-semibold leading-snug text-violet-950">
                {rules.map(rule => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function BanGiaoDhCoach({
  stepIndex,
  onPrev,
  onNext,
  onJump,
  onExit
}: {
  stepIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
  onExit: () => void;
}) {
  const step = BAN_GIAO_DH_STEPS[stepIndex];
  const total = BAN_GIAO_DH_STEPS.length;
  const progress = ((stepIndex + 1) / total) * 100;

  return (
    <div className="shrink-0 border-t border-[#ef1b2d]/30 bg-red-50 px-4 py-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-black text-[#ef1b2d]">
          Hướng dẫn bàn giao · Bước {stepIndex + 1}/{total}: {step.title}
        </p>
        <button type="button" onClick={onExit} className="text-[11px] font-extrabold text-zinc-500 hover:text-zinc-800">
          Thoát hướng dẫn
        </button>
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
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={stepIndex === 0}
          onClick={onPrev}
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-extrabold text-zinc-700 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" /> Trước
        </button>
        <button
          type="button"
          disabled={stepIndex >= total - 1}
          onClick={onNext}
          className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white disabled:opacity-40"
        >
          Tiếp <ChevronRight className="h-4 w-4" />
        </button>
        <ol className="ml-auto hidden max-w-xl flex-wrap justify-end gap-1 md:flex">
          {BAN_GIAO_DH_STEPS.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                title={item.title}
                onClick={() => onJump(index)}
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black ${
                  index === stepIndex ? 'bg-[#ef1b2d] text-white' : 'bg-white text-zinc-500 ring-1 ring-zinc-200'
                }`}
              >
                {index + 1}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
