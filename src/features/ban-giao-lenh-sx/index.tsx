import React, { useMemo } from 'react';
import { BanGiaoGuideShell } from '../ban-giao-shared/BanGiaoGuideShell';
import { createAnnotationPersistence, type ElementAnnotation } from '../ban-giao-shared/annotations';

const STORAGE_KEY = 'ban-giao-lenh-sx-annotations-v1';

const ELEMENT_LABELS: Record<string, string> = {
  'ma-lenh': 'Mã lệnh SX',
  'ngay-bat-dau': 'Ngày bắt đầu',
  ca: 'Ca làm việc',
  may: 'Máy',
  'don-hang': 'Đơn hàng',
  'san-pham': 'Sản phẩm',
  'so-luong': 'Số lượng',
  'nhan-su': 'Nhân sự',
  luu: 'Lưu lệnh'
};

const DEFAULT_ELEMENTS: ElementAnnotation[] = Object.entries(ELEMENT_LABELS).map(([target, title]) => ({
  id: `el-${target}`,
  kind: 'element',
  target,
  title,
  note: ''
}));

const field =
  'h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-sm font-semibold text-zinc-800';
const label = 'mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500';

function Spot({ target, children }: { target: string; children: React.ReactNode }) {
  return (
    <div data-annot-target={target} className="min-w-0 rounded-lg ring-offset-2 hover:ring-2 hover:ring-violet-300">
      {children}
    </div>
  );
}

export function BanGiaoLenhSxPanel({ onBack }: { onBack: () => void }) {
  const persistence = useMemo(
    () => createAnnotationPersistence(STORAGE_KEY, DEFAULT_ELEMENTS),
    []
  );

  return (
    <BanGiaoGuideShell
      onBack={onBack}
      title="Bàn giao · Lệnh Sản xuất"
      description="Bản tập hướng dẫn: khoanh vùng và ghi nhiều ghi chú độc lập cho form lệnh SX."
      realRoute="/lenh-san-xuat"
      persistence={persistence}
      elementLabels={ELEMENT_LABELS}
      formatCopyExtra={() =>
        [
          '## Đọc nhanh (AI)',
          '- Manifest: `docs/ai-tables/lenh_sx.md`',
          '- Feature: `src/features/lenh-sx/index.tsx`',
          '- Bản tập: `src/features/ban-giao-lenh-sx/index.tsx`'
        ].join('\n')
      }
    >
      <div className="space-y-3 p-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
          Form mẫu lệnh SX — không gọi API, chỉ để khoanh vùng / ghi chú bàn giao.
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Spot target="ma-lenh">
            <label>
              <span className={label}>Mã lệnh SX *</span>
              <div className={field}>LSX001</div>
            </label>
          </Spot>
          <Spot target="ngay-bat-dau">
            <label>
              <span className={label}>Ngày bắt đầu *</span>
              <div className={field}>01/12/2026</div>
            </label>
          </Spot>
          <Spot target="ca">
            <label>
              <span className={label}>Ca làm việc</span>
              <div className={field}>12C1</div>
            </label>
          </Spot>
          <Spot target="may">
            <label>
              <span className={label}>Máy</span>
              <div className={field}>MAY01 · Máy đùn 1</div>
            </label>
          </Spot>
          <Spot target="don-hang">
            <label className="sm:col-span-2 block">
              <span className={label}>Đơn hàng</span>
              <div className={field}>DH001 · Công ty ABC</div>
            </label>
          </Spot>
          <Spot target="san-pham">
            <label className="sm:col-span-2 block">
              <span className={label}>Sản phẩm</span>
              <div className={field}>STD08… · Tấm đặc mẫu</div>
            </label>
          </Spot>
          <Spot target="so-luong">
            <label>
              <span className={label}>Số lượng</span>
              <div className={field}>15</div>
            </label>
          </Spot>
          <Spot target="nhan-su">
            <label>
              <span className={label}>Nhân sự</span>
              <div className={field}>Nguyễn Văn A, Trần B</div>
            </label>
          </Spot>
        </div>
        <Spot target="luu">
          <div className="inline-flex h-10 items-center rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white opacity-80">
            Lưu lệnh SX
          </div>
        </Spot>
      </div>
    </BanGiaoGuideShell>
  );
}
