import React from 'react';

export type PlanNoteSegment = {
  label?: string;
  value: string;
  full: string;
};

const COMMON_LABEL_REGEX =
  /(?:^|[;\n]|,\s*)(Ghi chú(?: kiểm tra)?|Quy cách(?: đơn hàng)?|Số lượng|Lệnh nguồn|LSX nguồn|Đơn hàng|Mã ĐH|Mã đơn hàng|Khách hàng|Lưu ý|Yêu cầu)\s*[:：]\s*/gi;

/**
 * Phân tích chuỗi ghi chú của Lệnh SX thành các phân đoạn có cấu trúc:
 * - Hỗ trợ tách theo dòng mới (\n) hoặc chấm phẩy (;)
 * - Nhận diện các nhãn thông dụng (Ghi chú kiểm tra, Quy cách đơn hàng, Số lượng, Lệnh nguồn, Mã ĐH...)
 * - Tách mã đơn hàng dạng prefix "DH-xxx - Nội dung..."
 */
export function parsePlanNoteSegments(rawNote?: string | null): PlanNoteSegment[] {
  if (!rawNote || !rawNote.trim() || rawNote.trim() === '-') return [];

  const normalized = rawNote.replace(/\r\n/g, '\n').trim();

  // 1. Tách theo dòng mới và dấu chấm phẩy
  const rawParts: string[] = [];
  const lines = normalized.split('\n');
  for (const line of lines) {
    if (line.includes(';')) {
      rawParts.push(...line.split(';'));
    } else {
      rawParts.push(line);
    }
  }

  const filteredParts = rawParts.map(p => p.trim()).filter(Boolean);

  // 2. Nếu một đoạn chứa nhiều nhãn được ngăn cách bằng dấu phẩy
  const parts: string[] = [];
  for (const part of filteredParts) {
    const matches = [...part.matchAll(COMMON_LABEL_REGEX)];
    if (matches.length > 1) {
      for (let i = 0; i < matches.length; i++) {
        const m = matches[i];
        const labelText = m[1];
        const matchStr = m[0];
        const start = m.index! + (matchStr.startsWith(',') || matchStr.startsWith(';') ? matchStr.indexOf(labelText) : 0);
        const end = i + 1 < matches.length ? matches[i + 1].index! : part.length;
        const sub = part.slice(start, end).trim().replace(/^[,;]\s*/, '');
        if (sub) parts.push(sub);
      }
    } else {
      parts.push(part);
    }
  }

  // 3. Chuẩn hóa từng phần thành { label, value, full }
  return parts.map(part => {
    const clean = part.replace(/^[-•*]\s*/, '').trim();

    // Kiểm tra định dạng "Nhãn: Giá trị"
    const colonIdx = clean.indexOf(':');
    if (colonIdx > 0 && colonIdx < 35) {
      const label = clean.slice(0, colonIdx).trim();
      const value = clean.slice(colonIdx + 1).trim();
      // Loại trừ giờ như 12:30 hoặc url http:
      if (!/^\d+$/.test(label) && !label.includes('http')) {
        return { label, value, full: clean };
      }
    }

    // Kiểm tra định dạng mã đơn hàng "DH01 - Ghi chú"
    const dashMatch = clean.match(/^([A-Za-z0-9_\-\/]+)\s*[-–—]\s*(.+)$/);
    if (dashMatch && dashMatch[1].length <= 25 && !dashMatch[1].includes(' ')) {
      return { label: dashMatch[1].trim(), value: dashMatch[2].trim(), full: clean };
    }

    return { value: clean, full: clean };
  });
}

type Props = {
  note?: string | null;
  className?: string;
  fallback?: React.ReactNode;
};

/**
 * Hiển thị cột Ghi chú gọn gàng, có cấu trúc dễ đọc, xuống dòng và phân nhóm rõ ràng.
 */
export function ProductionPlanNoteCell({
  note,
  className = '',
  fallback = <span className="text-zinc-400">—</span>
}: Props) {
  const segments = parsePlanNoteSegments(note);

  if (segments.length === 0) {
    return <>{fallback}</>;
  }

  // Trường hợp chỉ có 1 đoạn văn bản thuần không có nhãn
  if (segments.length === 1 && !segments[0].label) {
    return (
      <div
        className={`max-w-[340px] break-words whitespace-pre-wrap text-xs leading-relaxed text-zinc-700 ${className}`}
      >
        {segments[0].value}
      </div>
    );
  }

  return (
    <div className={`max-w-[360px] space-y-1 text-xs ${className}`}>
      {segments.map((item, index) => (
        <div
          key={index}
          className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 rounded border border-zinc-200/60 bg-zinc-50/70 px-2 py-0.5 leading-snug"
        >
          {item.label ? (
            <span className="shrink-0 font-bold uppercase tracking-wider text-[10px] text-zinc-700">
              {item.label}:
            </span>
          ) : (
            <span className="shrink-0 text-[10px] text-zinc-400">•</span>
          )}
          <span className="break-words font-medium text-zinc-800">
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}
