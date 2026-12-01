import React from 'react';
import { AlertTriangle, FileText, Plus, Trash2, CheckCircle2, Sparkles } from 'lucide-react';

export type ProductionPlanNotesTabProps = {
  note: string;
  onChange: (note: string) => void;
  disabled?: boolean;
};

const QUICK_NOTE_TEMPLATES = [
  {
    icon: '🛡️',
    label: 'An toàn lao động',
    text: 'An toàn LĐ: Trang bị đầy đủ BHLĐ, kiểm tra nút dừng khẩn cấp trước khi khởi động máy.'
  },
  {
    icon: '🔄',
    label: 'Bàn giao ca',
    text: 'Bàn giao ca: Vệ sinh máy sạch sẽ, kiểm tra tồn liệu và ghi sổ nhật ký trước khi bàn giao ca.'
  },
  {
    icon: '🔍',
    label: 'Kiểm tra chất lượng',
    text: 'Kiểm tra chất lượng: Kiểm tra kích thước, trọng lượng và quy cách sản phẩm định kỳ 30 phút/lần.'
  },
  {
    icon: '⚙️',
    label: 'Bảo dưỡng máy',
    text: 'Bảo dưỡng máy: Báo ngay tổ trưởng / bảo trì khi máy có tiếng ồn hoặc nhiệt độ bất thường.'
  },
  {
    icon: '📦',
    label: 'Nguyên vật liệu',
    text: 'Nguyên vật liệu: Kiểm tra đúng chủng loại và mã hạt nhựa trước khi đổ vào phễu.'
  },
  {
    icon: '🚚',
    label: 'Tiến độ đơn hàng',
    text: 'Tiến độ đơn hàng: Ưu tiên hoàn thiện các đơn hàng gấp trong ca sáng để kịp tiến độ giao hàng.'
  }
];

export const DEFAULT_PLAN_MATRIX_NOTE =
  'Các tổ sản xuất thực hiện nghiêm ngặt theo kế hoạch phân bổ ca và máy. Đảm bảo an toàn lao động; kiểm tra vật tư, thông số kỹ thuật và vệ sinh máy trước khi vận hành. Bàn giao ca đúng giờ, ghi nhật ký đầy đủ. Mọi sự cố kỹ thuật hoặc chất lượng phải báo cáo ngay cho Quản đốc phân xưởng.';

export function ProductionPlanNotesTab({
  note,
  onChange,
  disabled = false
}: ProductionPlanNotesTabProps) {
  const handleAddTemplate = (templateText: string) => {
    if (disabled) return;
    const current = note.trim();
    if (!current) {
      onChange(templateText);
    } else {
      // Nếu đã có dòng này rồi thì không thêm trùng lặp
      if (current.includes(templateText)) return;
      onChange(`${current}\n• ${templateText}`);
    }
  };

  const handleClear = () => {
    if (disabled) return;
    onChange('');
  };

  const effectiveDisplayNote = note.trim() || DEFAULT_PLAN_MATRIX_NOTE;

  return (
    <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
      {/* Tiêu đề & giải thích */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
              <FileText className="h-4 w-4" />
            </span>
            <h4 className="text-sm font-black uppercase tracking-wide text-zinc-900">
              Ghi chú kế hoạch &amp; Yêu cầu sản xuất
            </h4>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              Khung vàng bản in ma trận
            </span>
          </div>
          <p className="text-xs font-medium text-zinc-500">
            Nội dung này được lưu trực tiếp vào trường <code className="rounded bg-zinc-100 px-1 font-mono text-zinc-700">ghi_chu</code> của kế hoạch SX và hiển thị nổi bật trong khung vàng ở chân trang bản in Lịch làm việc theo ngày các tổ (A4 ngang).
          </p>
        </div>

        {note.trim() && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-bold text-zinc-600 transition hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700"
            title="Xóa trắng ghi chú"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Xóa nội dung
          </button>
        )}
      </div>

      {/* Editor & Gợi ý nhanh */}
      <div className="space-y-3">
        <div>
          <label htmlFor="plan-note-editor" className="mb-1.5 flex items-center justify-between text-xs font-bold text-zinc-700">
            <span>Nội dung ghi chú kế hoạch:</span>
            <span className="font-mono text-[11px] font-semibold text-zinc-400">
              {note.length} ký tự
            </span>
          </label>
          <textarea
            id="plan-note-editor"
            value={note}
            onChange={event => onChange(event.target.value)}
            disabled={disabled}
            rows={5}
            placeholder="Nhập ghi chú chung cho toàn bộ kế hoạch sản xuất, lưu ý an toàn lao động, giao nhận ca, kiểm tra máy móc..."
            className="w-full rounded-xl border border-zinc-300 p-3 text-sm font-semibold text-zinc-800 placeholder-zinc-400 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-200 disabled:bg-zinc-100 disabled:opacity-70 leading-relaxed"
          />
        </div>

        {/* Gợi ý chèn nhanh */}
        {!disabled && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-600">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              <span>Gợi ý chèn nhanh nội dung chuẩn xưởng:</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_NOTE_TEMPLATES.map(item => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleAddTemplate(item.text)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-700 transition hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900"
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                  <Plus className="h-3 w-3 text-zinc-400" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Xem trước khung vàng trên bản in */}
      <div className="space-y-2 pt-2 border-t border-zinc-100">
        <div className="flex items-center justify-between text-xs font-bold text-zinc-700">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Xem trước khung vàng trên bản in ma trận (Lịch làm việc theo ngày các tổ):</span>
          </div>
          <span className="text-[11px] font-semibold text-zinc-400">Khổ A4 ngang</span>
        </div>

        {/* Khung vàng mô phỏng chân trang bản in */}
        <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-amber-950 shadow-sm transition">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-950">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-600 shrink-0" />
            <span>GHI CHÚ CHUNG &amp; YÊU CẦU SẢN XUẤT</span>
            {!note.trim() && (
              <span className="ml-auto text-[10px] font-bold text-amber-700">
                (Đang dùng nội dung mặc định của nhà máy)
              </span>
            )}
          </div>
          <p className="mt-2 text-xs font-semibold leading-relaxed whitespace-pre-wrap text-amber-950">
            {effectiveDisplayNote}
          </p>
        </div>

        <p className="text-[11px] font-medium text-zinc-500 flex items-center gap-1">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          Khi bấm nút <strong className="text-zinc-700">Lưu kế hoạch SX</strong> hoặc <strong className="text-zinc-700">In Kế hoạch SX</strong>, ghi chú này sẽ được đồng bộ ngay lập tức mà không cần thao tác thêm.
        </p>
      </div>
    </div>
  );
}
