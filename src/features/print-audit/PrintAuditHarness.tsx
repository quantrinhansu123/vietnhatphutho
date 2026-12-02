import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import OrderPrintSheet from '../../components/OrderPrintSheet';
import { AcceptanceReportPrintSheet } from '../../components/AcceptanceReportPrintSheet';
import { MachineDowntimePrintSheet } from '../../components/MachineDowntimePrintSheet';
import { MachineNvlPrintSheet } from '../../components/MachineNvlPrintSheet';
import { MachineRunLogPrintSheet } from '../../components/MachineRunLogPrintSheet';
import { MixingNormRatioPrintSheet } from '../../components/MixingNormRatioPrintSheet';
import { MixingReportPrintSheet } from '../../components/MixingReportPrintSheet';
import { WarehouseSlipPrintSheet } from '../../components/WarehouseSlipPrintModal';
import { WeighingSlipPrintSheet } from '../../components/WeighingSlipPrintSheet';
import ProductionPlanNvlPrintSheet from '../../components/ProductionPlanNvlPrintSheet';
import { ProductQrCards, createQrDataUrl } from '../../components/ProductQrPrintModal';
import { ControlBoardShiftSummaryPrintSheet } from '../../components/ControlBoardShiftSummaryPrintSheet';
import ControlBoardBbMachineReportPrintBatch from '../../components/ControlBoardBbMachineReportPrintSheet';
import { StaffAssignmentPrintSheet } from '../ke-hoach-san-xuat/StaffAssignmentPrintSheet';
import { ProductionPlanMatrixPrintSheet } from '../ke-hoach-san-xuat/ProductionPlanMatrixPrintSheet';
import { ProductionOrderPrintSheet, ProductionPlanQrPrintSheet } from '../ke-hoach-san-xuat';
import { ChiPhiBaoDuongPrintSheet } from '../chi-phi-bao-duong/ChiPhiBaoDuongPrintSheet';
import { DotSanXuatPrintSheet } from '../dot-san-xuat/PrintPreviewModal';
import { BaoCaoThangPrintSheet } from '../bao-cao-thang/PrintPreviewModal';
import { ChuyenKhoPrintSheet } from '../chuyen-kho';
import { DinhGiaNhanCongPrintSheet } from '../chi-phi-nhan-cong/DinhGiaNhanCongModal';
import { buildSoCheDoMaySlipsHtml } from '../so-che-do-may/print';
import { buildSoGiaoCaMmtbSlipHtml } from '../so-giao-ca-mmtb/print';
import { buildSoTestMauNhuaHtml } from '../so-test-mau-nhua/print';
import { buildSoTronSlipHtml } from '../so-tron/print';
import { buildPhieuGiaoCaHtml } from '../so-tron/printPhieuGiaoCa';
import { buildLichLamViecPrintHtml } from '../sap-xep-lich-lam-viec/LichLamViecPrintModal';
import { buildBaoCaoNgayPrintHtml, buildBaoCaoNgayHaoHutPrintHtml } from '../bao-cao-ngay';
import { buildBaoCaoTuanPrintHtml } from '../bao-cao-tuan';
import { buildVehicleExpensesPrintHtml, buildVehicleKmPrintHtml } from '../danh-sach-xe/VehicleOperations';

import {
  mockStandardOrder,
  mockCutOrder,
  mockProductCatalog,
  mockProductionOrder,
  mockProductionMaterials,
  mockPlanLines,
  mockStaffAssignmentRows,
  mockAcceptanceSlip,
  mockDowntimeSlip,
  mockMachineNvlReport,
  mockRunLogSlip,
  mockWarehouseExport,
  mockWarehouseImport,
  mockWeighingData,
  mockMixingNormDoc,
  mockMixingReport,
  mockMixingContext,
  mockPlanNvlGroups,
  mockChiPhiBaoDuongRows,
  mockDotSanXuatData,
  mockBaoCaoThangData,
  mockQrLabels,
  mockPlanQrLabels,
  mockChuyenKhoPhieu,
  mockDinhGiaNhanCongProps,
  mockShiftSummaryProps,
  mockControlBoardBbMachineProps,
  mockLichLamViecSchedule,
  mockBaoCaoNgayData,
  mockBaoCaoNgayHaoHutData,
  mockBaoCaoTuanInput,
  mockVehicleExpensesProps,
  mockVehicleKmProps,
  mockSoCheDoMaySheet,
  mockSoGiaoCaMmtbRecord,
  mockSoTestMauNhuaRows,
  mockPhieuGiaoCaSoTronInput
} from './mockData';

export interface PrintAuditTemplateDef {
  id: string;
  name: string;
  orientation: 'portrait' | 'landscape';
  kind: 'react' | 'html';
}

export const PRINT_TEMPLATES: readonly PrintAuditTemplateDef[] = [
  { id: 'order', name: '1. Đơn hàng chuẩn (bán lẻ/buôn)', orientation: 'portrait', kind: 'react' },
  { id: 'order-cut', name: '2. Đơn đặt cắt lẻ', orientation: 'portrait', kind: 'react' },
  { id: 'production-order', name: '3. Lệnh sản xuất', orientation: 'portrait', kind: 'react' },
  { id: 'production-plan-matrix', name: '4. Lịch làm việc các tổ (KHSX Ma trận)', orientation: 'landscape', kind: 'react' },
  { id: 'production-plan-nvl', name: '5. Phiếu NVL theo kế hoạch SX', orientation: 'portrait', kind: 'react' },
  { id: 'staff-assignment', name: '6. Phân công nhân sự theo ca', orientation: 'landscape', kind: 'react' },
  { id: 'mixing-norm-ratio', name: '7. Phiếu tỷ lệ trộn vật tư (PTĐM)', orientation: 'landscape', kind: 'react' },
  { id: 'mixing-report', name: '8. Nhật ký trộn nguyên liệu (Sổ trộn)', orientation: 'portrait', kind: 'react' },
  { id: 'warehouse-export', name: '9. Phiếu xuất kho', orientation: 'portrait', kind: 'react' },
  { id: 'warehouse-import', name: '10. Phiếu nhập kho', orientation: 'portrait', kind: 'react' },
  { id: 'weighing-slip', name: '11. Phiếu cân hàng / cân xe', orientation: 'portrait', kind: 'react' },
  { id: 'acceptance-report', name: '12. Báo cáo sản lượng / nghiệm thu', orientation: 'portrait', kind: 'react' },
  { id: 'machine-downtime', name: '13. Phiếu báo dừng máy sự cố', orientation: 'portrait', kind: 'react' },
  { id: 'machine-nvl', name: '14. Báo cáo NVL máy (Đầu/Cuối ca)', orientation: 'portrait', kind: 'react' },
  { id: 'machine-run-log', name: '15. Nhật ký chạy máy', orientation: 'portrait', kind: 'react' },
  { id: 'chi-phi-bao-duong', name: '16. Báo cáo chi phí bảo dưỡng máy', orientation: 'portrait', kind: 'react' },
  { id: 'dot-san-xuat', name: '17. Báo cáo định giá đợt sản xuất', orientation: 'portrait', kind: 'react' },
  { id: 'bao-cao-thang', name: '18. Báo cáo tổng hợp tháng', orientation: 'portrait', kind: 'react' },
  { id: 'product-qr', name: '19. Tem QR sản phẩm / NVL', orientation: 'portrait', kind: 'react' },
  { id: 'production-plan-qr', name: '20. Tem QR kế hoạch sản xuất', orientation: 'portrait', kind: 'react' },
  { id: 'chuyen-kho', name: '21. Phiếu chuyển kho nội bộ', orientation: 'portrait', kind: 'react' },
  { id: 'dinh-gia-nhan-cong', name: '22. Báo cáo định giá nhân công', orientation: 'portrait', kind: 'react' },
  { id: 'control-board-shift-summary', name: '23. Bảng tổng hợp theo ca (Bảng ĐK)', orientation: 'portrait', kind: 'react' },
  { id: 'control-board-bb-machine', name: '24. Báo cáo máy Bao Bì theo ca', orientation: 'landscape', kind: 'react' },
  { id: 'so-che-do-may', name: '25. Sổ chế độ máy (HTML)', orientation: 'landscape', kind: 'html' },
  { id: 'so-giao-ca-mmtb', name: '26. Sổ giao ca MMTB (HTML)', orientation: 'landscape', kind: 'html' },
  { id: 'so-test-mau-nhua', name: '27. Sổ test mẫu nhựa (HTML)', orientation: 'portrait', kind: 'html' },
  { id: 'so-tron-slip', name: '28. Sổ trộn giấy A4 ngang (HTML)', orientation: 'landscape', kind: 'html' },
  { id: 'phieu-giao-ca-so-tron', name: '29. Phiếu giao ca sổ trộn 2 trang (HTML)', orientation: 'portrait', kind: 'html' },
  { id: 'lich-lam-viec-nhansu', name: '30. Lịch làm việc theo ngày các tổ (HTML)', orientation: 'landscape', kind: 'html' },
  { id: 'bao-cao-ngay', name: '31. Báo cáo ngày (HTML)', orientation: 'landscape', kind: 'html' },
  { id: 'bao-cao-ngay-hao-hut', name: '32. Báo cáo ngày - Hao hụt thống kê (HTML)', orientation: 'portrait', kind: 'html' },
  { id: 'bao-cao-tuan', name: '33. Báo cáo tuần sản xuất (HTML)', orientation: 'portrait', kind: 'html' },
  { id: 'vehicle-expenses', name: '34. Báo cáo chi phí lái xe (HTML)', orientation: 'portrait', kind: 'html' },
  { id: 'vehicle-km', name: '35. Phiếu xác nhận KM lái xe (HTML)', orientation: 'portrait', kind: 'html' }
] as const;

if (typeof window !== 'undefined') {
  (window as unknown as { __PRINT_AUDIT_TEMPLATES__?: readonly PrintAuditTemplateDef[] }).__PRINT_AUDIT_TEMPLATES__ = PRINT_TEMPLATES;
}

function sanitizeHtmlForIframePreview(html: string): string {
  const noopScript = '<script>window.print=function(){};window.close=function(){};window.alert=function(){};</script>';
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, match => `${match}${noopScript}`);
  }
  return `${noopScript}${html}`;
}

function extractPageMarginFromDoc(doc: Document): string {
  let matchedMargin = '';
  const styles = Array.from(doc.querySelectorAll('style'));
  for (const styleEl of styles) {
    const cssText = styleEl.textContent || '';
    const pageMatch = cssText.match(/@page[^{]*\{([^}]*)\}/i);
    if (!pageMatch) continue;
    const marginMatch = pageMatch[1].match(/margin\s*:\s*([^;]+)/i);
    if (marginMatch && marginMatch[1]) {
      matchedMargin = marginMatch[1].trim();
      break;
    }
  }
  return matchedMargin || '8mm';
}

function HtmlIframeEmbed({
  templateId,
  html,
  onReady
}: {
  templateId: string;
  html: string;
  onReady: (id: string) => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [iframeHeight, setIframeHeight] = useState<number>(600);

  const safeHtml = useMemo(() => sanitizeHtmlForIframePreview(html), [html]);

  const handleLoad = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    const win = iframe.contentWindow as (Window & { layoutPhieuGiaoCa?: () => void }) | null;
    const doc = iframe.contentDocument;
    if (!win || !doc || !doc.body) {
      onReady(templateId);
      return;
    }

    const pageMargin = extractPageMarginFromDoc(doc);
    const bodyStyle = win.getComputedStyle(doc.body);
    const hasBodyPadding =
      parseFloat(bodyStyle.paddingTop || '0') > 0 ||
      parseFloat(bodyStyle.paddingLeft || '0') > 0;

    let previewStyle = doc.getElementById('print-audit-iframe-preview-style') as HTMLStyleElement | null;
    if (!previewStyle) {
      previewStyle = doc.createElement('style');
      previewStyle.id = 'print-audit-iframe-preview-style';
      doc.head.appendChild(previewStyle);
    }
    previewStyle.textContent = `
      html {
        width: 100% !important;
        min-width: 100% !important;
        height: auto !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      body {
        width: 100% !important;
        min-width: 100% !important;
        height: auto !important;
        margin: 0 !important;
        box-sizing: border-box !important;
        ${hasBodyPadding ? '' : `padding: ${pageMargin} !important;`}
      }
    `;

    try {
      if (typeof win.layoutPhieuGiaoCa === 'function') {
        win.layoutPhieuGiaoCa();
      }
    } catch {
      // ignore layout script error inside preview
    }

    const finalize = async () => {
      try {
        await doc.fonts?.ready;
      } catch {
        // ignore font wait errors
      }
      const imgs = Array.from(doc.images || []);
      await Promise.all(
        imgs.map(
          img =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>(resolve => {
                  img.addEventListener('load', () => resolve(), { once: true });
                  img.addEventListener('error', () => resolve(), { once: true });
                })
        )
      );
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const rectBottom = Array.from(doc.body.children).reduce((max, el) => {
            const style = win.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return max;
            const r = el.getBoundingClientRect();
            return r.height > 0 ? Math.max(max, r.bottom) : max;
          }, 0);
          const bodyPaddingBottom = parseFloat(win.getComputedStyle(doc.body).paddingBottom || '0') || 0;
          const measured = Math.max(
            doc.body?.scrollHeight || 0,
            doc.documentElement?.scrollHeight || 0,
            Math.ceil(rectBottom + bodyPaddingBottom),
            400
          );
          const nextHeight = measured + 8;
          iframe.style.height = `${nextHeight}px`;
          setIframeHeight(nextHeight);
          window.requestAnimationFrame(() => {
            onReady(templateId);
          });
        });
      });
    };

    void finalize();
  }, [templateId, onReady]);

  return (
    <iframe
      ref={iframeRef}
      id="print-audit-iframe"
      title={`print-preview-${templateId}`}
      srcDoc={safeHtml}
      onLoad={handleLoad}
      scrolling="no"
      style={{
        display: 'block',
        width: '100%',
        height: `${iframeHeight}px`,
        border: 'none',
        overflow: 'hidden',
        background: '#ffffff'
      }}
    />
  );
}

export function PrintAuditHarness() {
  const searchParams = useMemo(
    () => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()),
    []
  );
  const captureMode = searchParams.get('capture') === '1';

  const getInitialTemplate = () => {
    const param = searchParams.get('template');
    if (param && PRINT_TEMPLATES.some(t => t.id === param)) return param;
    return 'order';
  };

  const [activeId, setActiveId] = useState<string>(getInitialTemplate);
  const current = PRINT_TEMPLATES.find(t => t.id === activeId) || PRINT_TEMPLATES[0];

  const [productQrImages, setProductQrImages] = useState<Record<string, string>>({});
  const [planQrImages, setPlanQrImages] = useState<Record<string, string>>({});
  const [qrReadyForId, setQrReadyForId] = useState<string>('');
  const [htmlReadyId, setHtmlReadyId] = useState<string>('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.get('template') !== activeId) {
        url.searchParams.set('template', activeId);
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, [activeId]);

  useEffect(() => {
    let cancelled = false;
    if (activeId === 'product-qr') {
      void Promise.all(mockQrLabels.map(async label => [label.payload, await createQrDataUrl(label.payload)] as const))
        .then(entries => {
          if (cancelled) return;
          setProductQrImages(Object.fromEntries(entries));
          setQrReadyForId('product-qr');
        });
    } else if (activeId === 'production-plan-qr') {
      void Promise.all(mockPlanQrLabels.map(async label => [label.qrPayload, await createQrDataUrl(label.qrPayload)] as const))
        .then(entries => {
          if (cancelled) return;
          setPlanQrImages(Object.fromEntries(entries));
          setQrReadyForId('production-plan-qr');
        });
    }
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const handleHtmlReady = useCallback((id: string) => {
    setHtmlReadyId(id);
  }, []);

  const renderHtmlTemplate = (id: string): string => {
    switch (id) {
      case 'so-che-do-may':
        return buildSoCheDoMaySlipsHtml([mockSoCheDoMaySheet]);
      case 'so-giao-ca-mmtb':
        return buildSoGiaoCaMmtbSlipHtml(mockSoGiaoCaMmtbRecord);
      case 'so-test-mau-nhua':
        return buildSoTestMauNhuaHtml('2026-11-30', mockSoTestMauNhuaRows);
      case 'so-tron-slip':
        return buildSoTronSlipHtml({
          ngay: '2026-11-30',
          mayCa: 'Máy Đặc 1 (MAY01) - Ca 12C1',
          nhanSu: 'Nguyễn Văn Toàn, Lê Văn Hưng',
          lenhSx: ['LSX-202611-0035'],
          numLan: 5,
          nvl: [
            { ma_nvl: 'HDPE-5502', ten_nvl: 'Hạt nhựa HDPE Yuzhou 5502', ten_nvl_sx: 'HDPE Yuzhou', dvt: 'kg', lan: ['187.5', '187.5', '187.5', '187.5', '187.5'], tong: 937.5 },
            { ma_nvl: 'LLDPE-218W', ten_nvl: 'Hạt nhựa LLDPE Sabic 218W', ten_nvl_sx: 'LLDPE Sabic', dvt: 'kg', lan: ['50', '50', '50', '50', '50'], tong: 250 }
          ],
          sp: [{ ma_lenh_sx: 'LSX-202611-0035', ten_sp: 'Tấm PE Trắng sữa 2.5mm x 1220 x 2440', so_luong: '620', dinh_muc: '7.45 kg/tấm', trong_luong: '4619 kg', ghi_chu: 'Đạt chuẩn' }],
          loi: [{ ten_loi: 'Bavia nhẹ mép', so_luong: '42.5 kg' }],
          banGiao: [{ ma_nvl: 'HDPE-5502', ten_nvl: 'HDPE', ten_nvl_sx: 'HDPE Yuzhou 5502', lay_trong_kho: '1500', ton_dau_ca: '450', tong_su_dung: 937.5, ton_cuoi_ca: 1012.5 }],
          ghiChu: 'Bàn giao đủ nguyên liệu cho ca 12C2.'
        });
      case 'phieu-giao-ca-so-tron':
        return buildPhieuGiaoCaHtml(mockPhieuGiaoCaSoTronInput);
      case 'lich-lam-viec-nhansu':
        return buildLichLamViecPrintHtml(mockLichLamViecSchedule as any);
      case 'bao-cao-ngay':
        return buildBaoCaoNgayPrintHtml(mockBaoCaoNgayData);
      case 'bao-cao-ngay-hao-hut':
        return buildBaoCaoNgayHaoHutPrintHtml(mockBaoCaoNgayHaoHutData);
      case 'bao-cao-tuan':
        return buildBaoCaoTuanPrintHtml(mockBaoCaoTuanInput);
      case 'vehicle-expenses':
        return buildVehicleExpensesPrintHtml(mockVehicleExpensesProps.rows, mockVehicleExpensesProps.filters);
      case 'vehicle-km':
        return buildVehicleKmPrintHtml(mockVehicleKmProps.rows, mockVehicleKmProps.filters);
      default:
        return '<!doctype html><html><body><p>Chưa có HTML</p></body></html>';
    }
  };

  const isHtml = current.kind === 'html';
  const isReady = isHtml
    ? htmlReadyId === current.id
    : activeId === 'product-qr' || activeId === 'production-plan-qr'
      ? qrReadyForId === activeId
      : true;

  const paperWidthMm = current.orientation === 'landscape' ? '297mm' : '210mm';
  const paperMinHeightMm = current.orientation === 'landscape' ? '210mm' : '297mm';

  return (
    <div className="min-h-screen bg-zinc-800 text-zinc-900">
      {!captureMode && (
        <header className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-700 bg-zinc-900 px-4 py-2.5 text-white shadow-md">
          <div className="flex items-center gap-3">
            <span className="rounded bg-rose-600 px-2 py-0.5 text-xs font-black uppercase tracking-wider text-white">
              Rà soát mẫu in ({PRINT_TEMPLATES.length})
            </span>
            <h1 className="text-sm font-bold text-zinc-100">
              Visual Print Audit Harness — {current.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
              <span>Chọn mẫu in:</span>
              <select
                value={activeId}
                onChange={e => setActiveId(e.target.value)}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-rose-500"
              >
                {PRINT_TEMPLATES.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.orientation === 'landscape' ? 'A4 Ngang' : 'A4 Dọc'})
                  </option>
                ))}
              </select>
            </label>

            <span className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] font-mono text-zinc-300">
              Khổ: {current.orientation.toUpperCase()}
            </span>

            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700"
            >
              In thử (Print)
            </button>
          </div>
        </header>
      )}

      <main className={captureMode ? 'flex justify-center bg-zinc-700 p-4' : 'flex justify-center overflow-x-auto p-4 sm:p-8'}>
        <div
          id="print-audit-paper"
          data-template-id={current.id}
          data-orientation={current.orientation}
          data-kind={current.kind}
          data-ready={isReady ? 'true' : 'false'}
          className="shrink-0 bg-white shadow-2xl print-audit-preview-sheet warehouse-slip-print-preview dot-san-xuat-print-preview bao-cao-thang-print-preview"
          style={{
            width: paperWidthMm,
            minHeight: paperMinHeightMm,
            padding: isHtml ? '0' : '10mm',
            boxSizing: 'border-box'
          }}
        >
          <style>{`
            html, body, #root {
              height: auto !important;
              min-height: 100% !important;
              overflow: visible !important;
            }
            #print-audit-paper .order-print-sheet,
            #print-audit-paper .production-order-print-sheet,
            #print-audit-paper .production-order-print-batch,
            #print-audit-paper .production-plan-print-sheet,
            #print-audit-paper .production-plan-nvl-print-sheet,
            #print-audit-paper .warehouse-slip-print-sheet,
            #print-audit-paper .warehouse-slip-print-batch,
            #print-audit-paper .mixing-norm-ratio-print-batch,
            #print-audit-paper .mixing-norm-ratio-print-sheet,
            #print-audit-paper .mixing-report-print-sheet,
            #print-audit-paper .mixing-report-print-batch,
            #print-audit-paper .weighing-slip-print-sheet,
            #print-audit-paper .weighing-slip-print-batch,
            #print-audit-paper .dot-san-xuat-print-sheet,
            #print-audit-paper .dot-san-xuat-print-batch,
            #print-audit-paper .bao-cao-thang-print-sheet,
            #print-audit-paper .bao-cao-thang-print-batch,
            #print-audit-paper .shift-summary-print-batch,
            #print-audit-paper .shift-summary-print-sheet,
            #print-audit-paper .bb-machine-report-print-batch,
            #print-audit-paper .bb-machine-report-print-sheet,
            #print-audit-paper .qr-print-sheet,
            #print-audit-paper .production-plan-qr-print-sheet {
              display: block !important;
              visibility: visible !important;
              position: static !important;
              opacity: 1 !important;
              width: 100% !important;
              overflow: visible !important;
            }
            #print-audit-paper * {
              visibility: visible !important;
            }
          `}</style>

          {isHtml && (
            <HtmlIframeEmbed
              key={current.id}
              templateId={current.id}
              html={renderHtmlTemplate(current.id)}
              onReady={handleHtmlReady}
            />
          )}

          {!isHtml && (
            <>
              {activeId === 'order' && <OrderPrintSheet order={mockStandardOrder} />}
              {activeId === 'order-cut' && <OrderPrintSheet order={mockCutOrder} />}
              {activeId === 'production-order' && (
                <ProductionOrderPrintSheet
                  order={mockProductionOrder}
                  materials={mockProductionMaterials}
                  machineLabel="Máy Đặc 1 (MAY01)"
                  productCatalog={mockProductCatalog}
                  orders={[mockStandardOrder]}
                  showActualQuantity
                />
              )}
              {activeId === 'production-plan-matrix' && (
                <ProductionPlanMatrixPrintSheet
                  lines={mockPlanLines}
                  planDate="2026-11-30"
                  planCode="KHSX-202611-002"
                  planNote="Đảm bảo an toàn lao động, kiểm tra nhiệt độ đùn trước khi chạy máy."
                />
              )}
              {activeId === 'production-plan-nvl' && (
                <ProductionPlanNvlPrintSheet
                  planDate="2026-11-30"
                  planNote="Xuất đủ mẻ đầu ca"
                  shiftGroups={mockPlanNvlGroups}
                />
              )}
              {activeId === 'staff-assignment' && (
                <StaffAssignmentPrintSheet
                  planDate="2026-11-30"
                  planNote="Đi làm đúng giờ, tuân thủ BHLĐ"
                  rows={mockStaffAssignmentRows}
                />
              )}
              {activeId === 'mixing-norm-ratio' && (
                <MixingNormRatioPrintSheet doc={mockMixingNormDoc} />
              )}
              {activeId === 'mixing-report' && (
                <MixingReportPrintSheet
                  reports={[mockMixingReport]}
                  context={mockMixingContext}
                />
              )}
              {activeId === 'warehouse-export' && (
                <WarehouseSlipPrintSheet data={mockWarehouseExport} />
              )}
              {activeId === 'warehouse-import' && (
                <WarehouseSlipPrintSheet data={mockWarehouseImport} />
              )}
              {activeId === 'weighing-slip' && (
                <WeighingSlipPrintSheet
                  slip={mockWeighingData}
                  title="PHIẾU CÂN HÀNG HÓA"
                />
              )}
              {activeId === 'acceptance-report' && (
                <AcceptanceReportPrintSheet slip={mockAcceptanceSlip} />
              )}
              {activeId === 'machine-downtime' && (
                <MachineDowntimePrintSheet slip={mockDowntimeSlip} />
              )}
              {activeId === 'machine-nvl' && (
                <MachineNvlPrintSheet report={mockMachineNvlReport} />
              )}
              {activeId === 'machine-run-log' && (
                <MachineRunLogPrintSheet slip={mockRunLogSlip} />
              )}
              {activeId === 'chi-phi-bao-duong' && (
                <ChiPhiBaoDuongPrintSheet
                  thang={11}
                  nam={2026}
                  rows={mockChiPhiBaoDuongRows}
                />
              )}
              {activeId === 'dot-san-xuat' && (
                <DotSanXuatPrintSheet data={mockDotSanXuatData} />
              )}
              {activeId === 'bao-cao-thang' && (
                <BaoCaoThangPrintSheet data={mockBaoCaoThangData} />
              )}
              {activeId === 'product-qr' && (
                <div className="qr-print-sheet">
                  <ProductQrCards labels={mockQrLabels} images={productQrImages} printLayout showPayload />
                </div>
              )}
              {activeId === 'production-plan-qr' && (
                <ProductionPlanQrPrintSheet labels={mockPlanQrLabels} qrImages={planQrImages} />
              )}
              {activeId === 'chuyen-kho' && (
                <ChuyenKhoPrintSheet phieu={mockChuyenKhoPhieu} />
              )}
              {activeId === 'dinh-gia-nhan-cong' && (
                <DinhGiaNhanCongPrintSheet {...mockDinhGiaNhanCongProps} />
              )}
              {activeId === 'control-board-shift-summary' && (
                <div className="shift-summary-print-batch">
                  <ControlBoardShiftSummaryPrintSheet {...mockShiftSummaryProps} />
                </div>
              )}
              {activeId === 'control-board-bb-machine' && (
                <ControlBoardBbMachineReportPrintBatch {...mockControlBoardBbMachineProps} />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
export default PrintAuditHarness;
