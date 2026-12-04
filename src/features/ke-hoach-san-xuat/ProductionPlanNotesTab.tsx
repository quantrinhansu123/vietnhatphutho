import React from 'react';
import { FileText, Trash2 } from 'lucide-react';

export type ProductionPlanNotesTabProps = {
  note: string;
  onChange: (note: string) => void;
  disabled?: boolean;
};

export const DEFAULT_PLAN_MATRIX_NOTE =
  'Các tổ sản xuất thực hiện nghiêm ngặt theo kế hoạch phân bổ ca và máy. Đảm bảo an toàn lao động; kiểm tra vật tư, thông số kỹ thuật và vệ sinh máy trước khi vận hành. Bàn giao ca đúng giờ, ghi nhật ký đầy đủ. Mọi sự cố kỹ thuật hoặc chất lượng phải báo cáo ngay cho Quản đốc phân xưởng.';

export function ProductionPlanNotesTab({
  note,
  onChange,
  disabled = false
}: ProductionPlanNotesTabProps) {
  const handleClear = () => {
    if (disabled) return;
    onChange('');
  };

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

      </div>
    </div>
  );
}
