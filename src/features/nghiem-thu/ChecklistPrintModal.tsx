import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileCheck2, FileText, Printer, X } from 'lucide-react';
import {
  CUT_ORDER_COMPANY_ADDRESS,
  CUT_ORDER_COMPANY_HOTLINE,
  CUT_ORDER_COMPANY_NAME,
  formatPhuThoDateLower
} from '../../components/cutOrderPrint';
import { vietNhatLogoUrl } from '../../components/layout/constants';
import { formatDateVN } from '../so-che-do-may';
import {
  NGHIEM_THU_DEPARTMENTS,
  NGHIEM_THU_NOTICE_INFO,
  sortChecklistItems,
  summarizeChecklist,
  todayIsoVN
} from './checklistData';
import {
  buildNghiemThuPrintHtml,
  groupDepartmentPrintRows,
  type ChecklistPrintMode
} from './checklistPrint';
import type { NghiemThuChecklistItem } from './types';

function waitForIframeImages(doc: Document, timeoutMs = 3000): Promise<void> {
  return new Promise(resolve => {
    const pending = Array.from(doc.images).filter(img => !img.complete);
    if (pending.length === 0) {
      resolve();
      return;
    }
    let left = pending.length;
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const onEach = () => {
      left -= 1;
      if (left <= 0) done();
    };
    pending.forEach(img => {
      img.addEventListener('load', onEach, { once: true });
      img.addEventListener('error', onEach, { once: true });
    });
    const timer = window.setTimeout(done, timeoutMs);
  });
}

export function ChecklistPrintModal({
  open,
  items,
  onClose
}: {
  open: boolean;
  items: NghiemThuChecklistItem[];
  onClose: () => void;
}) {
  const [mode, setMode] = useState<ChecklistPrintMode>('bien-ban');
  const [printing, setPrinting] = useState(false);

  const summary = useMemo(() => summarizeChecklist(items), [items]);
  const todayIso = todayIsoVN();
  const todayVN = formatDateVN(todayIso);

  const grouped = useMemo(() => {
    const sorted = sortChecklistItems(items);
    return NGHIEM_THU_DEPARTMENTS.map(dept => {
      const rows = sorted.filter(item => item.ma_bo_phan === dept.code);
      return {
        dept,
        progress: summary.departments.find(d => d.code === dept.code),
        rows,
        subGroups: groupDepartmentPrintRows(rows)
      };
    });
  }, [items, summary]);

  const completedDepartmentNames = useMemo(
    () => summary.departments.filter(d => d.isComplete).map(d => d.name),
    [summary.departments]
  );

  if (!open) return null;

  const handlePrint = async () => {
    setPrinting(true);
    try {
      const resolvedLogoUrl = new URL(vietNhatLogoUrl, window.location.href).href;
      const html = buildNghiemThuPrintHtml({
        mode,
        items,
        logoUrl: resolvedLogoUrl,
        reportDateIso: todayIso
      });

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const cleanup = () => {
        window.setTimeout(() => {
          iframe.remove();
        }, 1200);
      };

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        cleanup();
        return;
      }
      doc.open();
      doc.write(html);
      doc.close();

      await waitForIframeImages(doc);
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      cleanup();
    } finally {
      setPrinting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và in mẫu chuẩn A4"
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        {/* Thanh điều khiển */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 px-4 py-3">
          <div>
            <h3 className="text-base font-black text-zinc-900">
              Xem trước &amp; In mẫu chuẩn A4
            </h3>
            <p className="text-xs text-zinc-500">
              Theo thể thức văn bản {NGHIEM_THU_NOTICE_INFO.soVanBan} · Tiến độ {summary.done}/{summary.total} ({summary.percent}%)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setMode('bien-ban')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition ${
                  mode === 'bien-ban'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                Biên bản nghiệm thu
              </button>
              <button
                type="button"
                onClick={() => setMode('thong-bao')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition ${
                  mode === 'thong-bao'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5 text-sky-600" />
                Thông báo 131126/TB-VN
              </button>
            </div>

            <button
              type="button"
              disabled={printing}
              onClick={() => void handlePrint()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-3.5 text-xs font-extrabold text-white hover:bg-[#d91627] disabled:opacity-60"
            >
              <Printer className="h-4 w-4" /> In mẫu A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tờ giấy A4 mô phỏng chuẩn văn bản ảnh */}
        <div className="flex-1 overflow-y-auto bg-zinc-200/80 p-3 sm:p-6">
          <div
            className="mx-auto w-full max-w-[210mm] border border-zinc-300 bg-white px-6 py-6 text-[13.5px] leading-relaxed text-slate-900 shadow-xl sm:px-12 sm:py-10"
            style={{ fontFamily: '"Times New Roman", Times, serif' }}
          >
            {/* Quốc hiệu & Logo công ty */}
            <header className="flex flex-col gap-3 border-b-2 border-slate-900 pb-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <img
                  src={vietNhatLogoUrl}
                  alt={CUT_ORDER_COMPANY_NAME}
                  className="h-14 w-auto max-w-[82px] shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <div className="text-[12px] font-bold uppercase leading-tight text-slate-950">
                    {CUT_ORDER_COMPANY_NAME}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-tight text-slate-700">
                    {CUT_ORDER_COMPANY_ADDRESS}
                  </div>
                  <div className="mt-0.5 text-[11px] font-bold leading-tight text-slate-800">
                    {CUT_ORDER_COMPANY_HOTLINE}
                  </div>
                </div>
              </div>

              <div className="shrink-0 text-center">
                <div className="text-[12px] font-bold uppercase leading-tight text-slate-950">
                  CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                </div>
                <div className="mt-0.5 text-[12.5px] font-bold leading-tight text-slate-950">
                  Độc lập - Tự do - Hạnh phúc
                </div>
                <div className="mx-auto mt-1 h-[1px] w-28 bg-slate-900" />
              </div>
            </header>

            <div className="mt-3 text-[13px] italic text-slate-800">
              Số: {mode === 'thong-bao' ? NGHIEM_THU_NOTICE_INFO.soVanBan : '131126/BBNT-VN'}
            </div>

            {mode === 'thong-bao' ? (
              <div className="mt-2 space-y-2.5 text-slate-900">
                <h1 className="text-center text-[20px] font-bold uppercase tracking-wide">
                  THÔNG BÁO
                </h1>
                <div className="text-center text-[14.5px] font-bold">
                  {NGHIEM_THU_NOTICE_INFO.tieuDe}
                </div>

                <div className="space-y-1 pt-1 italic">
                  <p className="text-justify indent-8">
                    Căn cứ chỉ đạo của Chủ tịch HĐQT Công ty về việc đốc thúc triển khai dự án số hóa quản trị tại Nhà máy Phú Thọ;
                  </p>
                  <p className="text-justify indent-8">
                    Căn cứ theo Biên bản làm việc ngày 12/11/2026 giữa bộ phận IT và Nhà máy Phú Thọ;
                  </p>
                </div>

                <p className="text-justify indent-8">
                  Nay Công ty thông báo cụ thể các nội dung cần hoàn thành trong tháng 11/2026 như sau:
                </p>

                <div className="pl-5 font-bold">
                  1. Giao chỉ tiêu hoàn thành đến ngày {formatDateVN(NGHIEM_THU_NOTICE_INFO.hanHoanThanh)}:
                </div>
                <ul className="space-y-1.5 pl-9">
                  {NGHIEM_THU_DEPARTMENTS.map(dept => {
                    const prog = summary.departments.find(d => d.code === dept.code);
                    const done = prog?.done || 0;
                    const total = prog?.total || 0;
                    const percent = prog?.percent || 0;
                    return (
                      <li key={dept.code} className="relative pl-4 text-justify">
                        <span className="absolute left-0 top-0">-</span>
                        <strong>{dept.name}:</strong>{' '}
                        {dept.target.charAt(0).toLowerCase() + dept.target.slice(1)}{' '}
                        <span
                          className={`ml-1 inline-block rounded border px-1.5 py-0 text-[11px] font-bold ${
                            prog?.isComplete
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-amber-300 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {prog?.isComplete ? `☑ Đạt 100% (${done}/${total})` : `☐ ${done}/${total} (${percent}%)`}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="pl-5 font-bold">2. Cuối tháng đánh giá kết quả thực hiện:</div>
                <ul className="space-y-1.5 pl-9">
                  <li className="relative pl-4 text-justify">
                    <span className="absolute left-0 top-0">-</span>
                    Tất cả các bộ phận của Nhà máy hoàn thiện 100% chỉ tiêu giao được thưởng: 1.000.000đ/bộ phận và được khen thưởng cuối năm.
                  </li>
                  <li className="relative pl-4 text-justify">
                    <span className="absolute left-0 top-0">-</span>
                    Thưởng Bộ phận IT: 2.000.000đ/người (tính theo số người tham gia trực tiếp tại Nhà máy Phú Thọ).
                  </li>
                </ul>

                <p className="pl-9">
                  <strong>Hình thức chi thưởng:</strong> thanh toán vào bảng lương tháng 11/2026.
                </p>
                <p className="text-justify indent-8">
                  Vậy Công ty thông báo tới các bộ phận liên quan được biết và thực hiện.
                </p>

                <div className="mt-4 flex flex-wrap justify-between gap-2 rounded border border-zinc-300 bg-zinc-50 px-3 py-2 text-[12px]">
                  <span>
                    <strong>Tiến độ hiện tại:</strong> {summary.done}/{summary.total} hạng mục ({summary.percent}%)
                  </span>
                  <span>
                    <strong>Bộ phận đạt 100%:</strong> {summary.completedDepartments}/{summary.totalDepartments} bộ phận
                  </span>
                </div>

                <div className="flex justify-end pt-5">
                  <div className="min-w-[220px] text-center">
                    <div className="italic">{formatPhuThoDateLower(NGHIEM_THU_NOTICE_INFO.ngayBanHanh)}</div>
                    <div className="mt-1 text-[14px] font-bold uppercase">CHỦ TỊCH HĐQT</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2 space-y-2.5 text-slate-900">
                <h1 className="text-center text-[20px] font-bold uppercase tracking-wide">
                  BIÊN BẢN NGHIỆM THU
                </h1>
                <div className="text-center text-[14px] font-bold">
                  V/v đánh giá hoàn thành chỉ tiêu triển khai phần mềm QLSX (Theo Thông báo số {NGHIEM_THU_NOTICE_INFO.soVanBan})
                </div>

                <div className="space-y-1 pt-1 text-[12.5px] italic">
                  <p className="text-justify indent-8">
                    Căn cứ chỉ đạo của Chủ tịch HĐQT Công ty về việc đốc thúc triển khai dự án số hóa quản trị tại Nhà máy Phú Thọ;
                  </p>
                  <p className="text-justify indent-8">
                    Căn cứ theo Biên bản làm việc ngày 12/11/2026 giữa bộ phận IT và Nhà máy Phú Thọ;
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-zinc-300 bg-zinc-50 px-3 py-2 text-[12.5px]">
                  <span><strong>Ngày lập biên bản:</strong> {todayVN}</span>
                  <span><strong>Tổng tiến độ:</strong> {summary.done}/{summary.total} mục ({summary.percent}%)</span>
                  <span><strong>Bộ phận đạt 100%:</strong> <span className="font-bold text-emerald-800">{summary.completedDepartments}/{summary.totalDepartments}</span></span>
                </div>

                <div className="pl-3 pt-1 font-bold">
                  1. Kết quả nghiệm thu chi tiết đến ngày {formatDateVN(NGHIEM_THU_NOTICE_INFO.hanHoanThanh)}:
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-left text-[11.5px]">
                    <thead>
                      <tr className="bg-zinc-100 text-center text-[11px] uppercase">
                        <th className="w-10 border border-zinc-500 px-2 py-1.5">STT</th>
                        <th className="border border-zinc-500 px-2 py-1.5">Nội dung kiểm tra / nghiệm thu</th>
                        <th className="w-24 border border-zinc-500 px-2 py-1.5">Kết quả</th>
                        <th className="w-24 border border-zinc-500 px-2 py-1.5">Ngày / Hạn</th>
                        <th className="w-28 border border-zinc-500 px-2 py-1.5">Người xác nhận</th>
                        <th className="w-28 border border-zinc-500 px-2 py-1.5">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grouped.map(({ dept, progress, rows, subGroups }) => {
                        let itemSeq = 0;
                        return (
                          <React.Fragment key={dept.code}>
                            <tr className="bg-zinc-200/80">
                              <td colSpan={6} className="border border-zinc-500 px-2.5 py-1.5 text-[12px] font-bold">
                                {dept.order}. {dept.name} — <span className="font-normal">{dept.target}</span>{' '}
                                <span className="ml-1 font-bold">
                                  ({progress?.done || 0}/{progress?.total || 0} mục · {progress?.percent || 0}%
                                  {progress?.isComplete ? ' · ĐẠT 100%' : ''})
                                </span>
                              </td>
                            </tr>
                            {rows.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="border border-zinc-500 px-2 py-2 text-center italic text-zinc-500">
                                  Chưa có hạng mục kiểm tra.
                                </td>
                              </tr>
                            ) : (
                              subGroups.map(subGroup => (
                                <React.Fragment key={`${dept.code}-${subGroup.key}`}>
                                  {subGroup.label ? (
                                    <tr className="bg-slate-50">
                                      <td className="border border-zinc-500 px-2 py-1" />
                                      <td
                                        colSpan={5}
                                        className="border border-zinc-500 px-2 py-1 text-[10.5px] font-bold uppercase tracking-wide text-slate-700"
                                      >
                                        {subGroup.label}
                                      </td>
                                    </tr>
                                  ) : null}
                                  {subGroup.items.map(item => {
                                    itemSeq += 1;
                                    return (
                                      <tr key={item.id} className="align-top">
                                        <td className="whitespace-nowrap border border-zinc-500 px-2 py-1.5 text-center font-bold">
                                          {dept.order}.{itemSeq}
                                        </td>
                                        <td className="border border-zinc-500 px-2 py-1.5">
                                          <div className="font-bold">{item.tieu_de}</div>
                                          {item.mo_ta ? (
                                            <div className="mt-0.5 text-[11px] text-zinc-600">{item.mo_ta}</div>
                                          ) : null}
                                        </td>
                                        <td
                                          className={`whitespace-nowrap border border-zinc-500 px-2 py-1.5 text-center font-bold ${
                                            item.da_hoan_thanh ? 'text-emerald-800' : 'text-amber-800'
                                          }`}
                                        >
                                          {item.da_hoan_thanh ? '☑ Đã xong' : '☐ Chưa xong'}
                                        </td>
                                        <td className="whitespace-nowrap border border-zinc-500 px-2 py-1.5 text-center">
                                          {item.da_hoan_thanh
                                            ? item.ngay_hoan_thanh
                                              ? formatDateVN(item.ngay_hoan_thanh)
                                              : '-'
                                            : item.han_hoan_thanh
                                              ? `Hạn ${formatDateVN(item.han_hoan_thanh)}`
                                              : '-'}
                                        </td>
                                        <td className="border border-zinc-500 px-2 py-1.5" />
                                        <td className="border border-zinc-500 px-2 py-1.5">{item.ghi_chu || ''}</td>
                                      </tr>
                                    );
                                  })}
                                </React.Fragment>
                              ))
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="pl-3 pt-1 font-bold">
                  2. Đánh giá kết quả thực hiện &amp; xét thưởng cuối tháng:
                </div>
                <ul className="space-y-1 pl-8 text-[12.5px]">
                  <li className="relative pl-4">
                    <span className="absolute left-0 top-0">-</span>
                    Tất cả các bộ phận của Nhà máy hoàn thiện 100% chỉ tiêu giao được thưởng:{' '}
                    <strong>1.000.000đ/bộ phận</strong> và được khen thưởng cuối năm.
                  </li>
                  <li className="relative pl-4">
                    <span className="absolute left-0 top-0">-</span>
                    Thưởng Bộ phận IT: <strong>2.000.000đ/người</strong> (tính theo số người tham gia trực tiếp tại Nhà máy Phú Thọ).
                  </li>
                  <li className="relative pl-4">
                    <span className="absolute left-0 top-0">-</span>
                    <strong>Bộ phận đã hoàn thiện 100%:</strong>{' '}
                    {completedDepartmentNames.length > 0 ? (
                      completedDepartmentNames.join(', ')
                    ) : (
                      <span className="italic text-zinc-600">Chưa có bộ phận đạt 100%</span>
                    )}
                    .
                  </li>
                </ul>
                <p className="pl-8 text-[12.5px]">
                  <strong>Hình thức chi thưởng:</strong> thanh toán vào bảng lương tháng 11/2026.
                </p>

                <div className="pt-3 text-right italic">{formatPhuThoDateLower(todayIso)}</div>
                <div className="grid grid-cols-2 gap-4 pt-1 text-center sm:grid-cols-4">
                  <div>
                    <div className="text-[12px] font-bold uppercase">ĐẠI DIỆN CÁC BỘ PHẬN</div>
                    <div className="mt-0.5 text-[11px] italic text-zinc-600">(Ký, ghi rõ họ tên)</div>
                    <div className="h-12" />
                  </div>
                  <div>
                    <div className="text-[12px] font-bold uppercase">KIỂM SOÁT NỘI BỘ</div>
                    <div className="mt-0.5 text-[11px] italic text-zinc-600">(Ký, ghi rõ họ tên)</div>
                    <div className="h-12" />
                  </div>
                  <div>
                    <div className="text-[12px] font-bold uppercase">BỘ PHẬN IT</div>
                    <div className="mt-0.5 text-[11px] italic text-zinc-600">(Ký, ghi rõ họ tên)</div>
                    <div className="h-12" />
                  </div>
                  <div>
                    <div className="text-[12px] font-bold uppercase">CHỦ TỊCH HĐQT</div>
                    <div className="mt-0.5 text-[11px] italic text-zinc-600">(Ký, duyệt)</div>
                    <div className="h-12" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
