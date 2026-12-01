import React, { useMemo } from 'react';
import { BanGiaoGuideShell } from '../ban-giao-shared/BanGiaoGuideShell';
import { createAnnotationPersistence, type ElementAnnotation } from '../ban-giao-shared/annotations';

const STORAGE_KEY = 'ban-giao-ke-hoach-cv-annotations-v1';

const ELEMENT_LABELS: Record<string, string> = {
  'ngay-ke-hoach': 'Ngày kế hoạch',
  ca: 'Ca lọc',
  may: 'Tên máy (nhóm CV)',
  'ca-nhom': 'Ca nhóm CV',
  'nhan-su': 'Nhân sự dòng con',
  'ten-cv': 'Tên công việc',
  'gio-bd': 'Giờ bắt đầu',
  'gio-kt': 'Giờ kết thúc',
  'them-cv': '+ Kế hoạch CV',
  luu: 'Lưu kế hoạch SX'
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

export function BanGiaoKeHoachCvPanel({ onBack }: { onBack: () => void }) {
  const persistence = useMemo(
    () => createAnnotationPersistence(STORAGE_KEY, DEFAULT_ELEMENTS),
    []
  );

  return (
    <BanGiaoGuideShell
      onBack={onBack}
      title="Bàn giao · Kế hoạch công việc"
      description="Bản tập tab Kế hoạch CV: khoanh vùng máy/ca và ghi nhiều ghi chú độc lập (Ctrl+copy yêu cầu)."
      realRoute="/ke-hoach-san-xuat"
      persistence={persistence}
      elementLabels={ELEMENT_LABELS}
      formatCopyExtra={() =>
        [
          '## Đọc nhanh (AI)',
          '- Manifest: `docs/ai-tables/ke_hoach_san_xuat.md`',
          '- Feature: `src/features/ke-hoach-san-xuat/WorkPlanEditor.tsx`',
          '- Bản tập: `src/features/ban-giao-ke-hoach-cv/index.tsx`'
        ].join('\n')
      }
    >
      <div className="space-y-3 p-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950">
          Form mẫu tab 2 · Kế hoạch công việc — không lưu KHSX thật, chỉ khoanh vùng / ghi chú bàn giao.
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Spot target="ngay-ke-hoach">
            <label>
              <span className={label}>Ngày kế hoạch</span>
              <div className={field}>01/12/2026</div>
            </label>
          </Spot>
          <Spot target="ca">
            <label>
              <span className={label}>Ca lọc</span>
              <div className={field}>12C1 · 12C2</div>
            </label>
          </Spot>
        </div>
        <Spot target="them-cv">
          <div className="inline-flex h-8 items-center rounded-lg bg-amber-600 px-3 text-xs font-bold text-white opacity-90">
            + Kế hoạch CV
          </div>
        </Spot>
        <section className="overflow-hidden rounded-xl border border-zinc-200">
          <div className="grid gap-3 bg-emerald-50 p-3 md:grid-cols-2">
            <Spot target="may">
              <label>
                <span className={label}>Tên máy</span>
                <div className={field}>MAY01 · Máy đùn 1</div>
              </label>
            </Spot>
            <Spot target="ca-nhom">
              <label>
                <span className={label}>Ca làm việc (1 ca)</span>
                <div className={field}>12C1</div>
              </label>
            </Spot>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-zinc-100 text-xs">
                <tr>
                  {['STT', 'Nhân sự', 'Làm việc gì', 'Giờ BĐ', 'Giờ KT'].map(h => (
                    <th key={h} className="px-3 py-2">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-zinc-100">
                  <td className="px-3 py-2">1</td>
                  <td className="px-3 py-2">
                    <Spot target="nhan-su">
                      <div className={field}>Nguyễn Văn A</div>
                    </Spot>
                  </td>
                  <td className="px-3 py-2">
                    <Spot target="ten-cv">
                      <div className={field}>Vệ sinh máy</div>
                    </Spot>
                  </td>
                  <td className="px-3 py-2">
                    <Spot target="gio-bd">
                      <div className={field}>08:00</div>
                    </Spot>
                  </td>
                  <td className="px-3 py-2">
                    <Spot target="gio-kt">
                      <div className={field}>09:00</div>
                    </Spot>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <Spot target="luu">
          <div className="inline-flex h-10 items-center rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white opacity-80">
            Lưu kế hoạch SX
          </div>
        </Spot>
      </div>
    </BanGiaoGuideShell>
  );
}
