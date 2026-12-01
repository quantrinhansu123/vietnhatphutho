import React, { useState, useEffect, useMemo } from 'react';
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
import { StaffAssignmentPrintSheet } from '../ke-hoach-san-xuat/StaffAssignmentPrintSheet';
import { ProductionPlanMatrixPrintSheet } from '../ke-hoach-san-xuat/ProductionPlanMatrixPrintSheet';
import { ProductionOrderPrintSheet } from '../ke-hoach-san-xuat';
import { ChiPhiBaoDuongPrintSheet } from '../chi-phi-bao-duong/ChiPhiBaoDuongPrintSheet';
import { DotSanXuatPrintSheet } from '../dot-san-xuat/PrintPreviewModal';
import { BaoCaoThangPrintSheet } from '../bao-cao-thang/PrintPreviewModal';
import { buildSoCheDoMaySlipsHtml } from '../so-che-do-may/print';
import { buildSoGiaoCaMmtbSlipHtml } from '../so-giao-ca-mmtb/print';
import { buildSoTestMauNhuaHtml } from '../so-test-mau-nhua/print';
import { buildSoTronSlipHtml } from '../so-tron/print';
import { buildPhieuGiaoCaHtml } from '../so-tron/printPhieuGiaoCa';

import {
  mockStandardOrder,
  mockCutOrder,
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
  mockQrLabels
} from './mockData';

export const PRINT_TEMPLATES = [
  { id: 'order', name: '1. Đơn hàng chuẩn (bán lẻ/buôn)', orientation: 'portrait' },
  { id: 'order-cut', name: '2. Đơn đặt cắt lẻ', orientation: 'portrait' },
  { id: 'production-order', name: '3. Lệnh sản xuất', orientation: 'portrait' },
  { id: 'production-plan-matrix', name: '4. Lịch làm việc các tổ (KHSX Ma trận)', orientation: 'landscape' },
  { id: 'production-plan-general', name: '5. Kế hoạch sản xuất tổng hợp', orientation: 'portrait' },
  { id: 'production-plan-nvl', name: '6. Phiếu NVL theo kế hoạch SX', orientation: 'portrait' },
  { id: 'staff-assignment', name: '7. Phân công nhân sự theo ca', orientation: 'landscape' },
  { id: 'mixing-norm-ratio', name: '8. Phiếu tỷ lệ trộn vật tư (PTĐM)', orientation: 'landscape' },
  { id: 'mixing-report', name: '9. Nhật ký trộn nguyên liệu (Sổ trộn)', orientation: 'portrait' },
  { id: 'warehouse-export', name: '10. Phiếu xuất kho', orientation: 'portrait' },
  { id: 'warehouse-import', name: '11. Phiếu nhập kho', orientation: 'portrait' },
  { id: 'weighing-slip', name: '12. Phiếu cân hàng / cân xe', orientation: 'portrait' },
  { id: 'acceptance-report', name: '13. Báo cáo sản lượng / nghiệm thu', orientation: 'portrait' },
  { id: 'machine-downtime', name: '14. Phiếu báo dừng máy sự cố', orientation: 'portrait' },
  { id: 'machine-nvl', name: '15. Báo cáo NVL máy (Đầu/Cuối ca)', orientation: 'portrait' },
  { id: 'machine-run-log', name: '16. Nhật ký chạy máy', orientation: 'portrait' },
  { id: 'chi-phi-bao-duong', name: '17. Báo cáo chi phí bảo dưỡng máy', orientation: 'portrait' },
  { id: 'dot-san-xuat', name: '18. Báo cáo định giá đợt sản xuất', orientation: 'portrait' },
  { id: 'bao-cao-thang', name: '19. Báo cáo tổng hợp tháng', orientation: 'portrait' },
  { id: 'so-che-do-may', name: '20. Sổ chế độ máy (HTML)', orientation: 'landscape' },
  { id: 'so-giao-ca-mmtb', name: '21. Sổ giao ca MMTB (HTML)', orientation: 'landscape' },
  { id: 'so-test-mau-nhua', name: '22. Sổ test mẫu nhựa (HTML)', orientation: 'portrait' },
  { id: 'so-tron-slip', name: '23. Sổ trộn giấy A4 ngang (HTML)', orientation: 'landscape' },
  { id: 'phieu-giao-ca-so-tron', name: '24. Phiếu giao ca sổ trộn 2 trang (HTML)', orientation: 'portrait' }
] as const;

function HtmlEmbed({ html }: { html: string }) {
  const parsed = useMemo(() => {
    const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const style = styleMatch ? styleMatch[1] : '';
    const body = bodyMatch ? bodyMatch[1] : html;
    return { style, body };
  }, [html]);

  return (
    <div className="html-print-embed w-full">
      {parsed.style && <style dangerouslySetInnerHTML={{ __html: parsed.style }} />}
      <div dangerouslySetInnerHTML={{ __html: parsed.body }} />
    </div>
  );
}

export function PrintAuditHarness() {
  const getInitialTemplate = () => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('template');
      if (param && PRINT_TEMPLATES.some(t => t.id === param)) return param;
    }
    return 'order';
  };

  const [activeId, setActiveId] = useState<string>(getInitialTemplate);
  const current = PRINT_TEMPLATES.find(t => t.id === activeId) || PRINT_TEMPLATES[0];

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('template', activeId);
      window.history.replaceState({}, '', url.toString());
    }
  }, [activeId]);

  // Sinh HTML cho các mẫu in độc lập
  const renderHtmlTemplate = (id: string): string => {
    switch (id) {
      case 'so-che-do-may':
        return buildSoCheDoMaySlipsHtml([
          {
            thang: 11,
            nam: 2026,
            mayLabel: 'Máy Đặc 1 (MAY01)',
            days: 30,
            cells: { '0-0-1': 'V', '0-1-1': 'V', '1-0-2': 'X' },
            handover: { '1-1': { ban_giao: 'Nguyễn Văn Toàn', nhan: 'Lê Văn Hưng' } },
            notes: [{ tu: '2026-11-05', den: '2026-11-06', mayText: 'Máy Đặc 1', noi_dung: 'Bảo dưỡng hộp số', span: { tu: 5, den: 6 } }],
            areas: ['Khu vực phễu', 'Khu vực trục đùn', 'Khu vực làm nguội', 'Khu vực cắt tấm'],
            cas: ['Ca 1', 'Ca 2', 'Ca 3']
          }
        ]);
      case 'so-giao-ca-mmtb':
        return buildSoGiaoCaMmtbSlipHtml({
          id: 'sgc-01',
          ngay: '2026-11-30',
          ca: 'Ca 12C1',
          ma_may: 'MAY01',
          ten_may: 'Máy Đặc 1',
          truong_ca: 'Nguyễn Văn Toàn',
          cong_nhan: 'Lê Văn Hưng, Vũ Đức Thịnh',
          bang_che_do_chay: [
            {
              stt: 1,
              thoi_gian_kiem_tra: '07:30',
              toc_do_bom: '45',
              toc_do_lo: '15.2',
              do_day: '2.5',
              chieu_rong: '1220',
              chieu_dai: '2440',
              thay_mang_note: 'Đạt',
              thay_mang: {},
              khu_khuon: {},
              lo_ep_quang: { tren: '85', giua: '90', duoi: '88' }
            }
          ],
          bang_san_pham: [
            { stt: 1, ma_sp: 'SP-PE-01', ten_sp: 'Tấm PE Trắng 2.5mm', don_vi: 'Tấm', so_luong: '320', ghi_chu: 'Màu đều, chuẩn bavia' }
          ],
          hang_loi: 'Không có lỗi nghiêm trọng',
          su_co: 'Máy chạy êm, nhiệt độ ổn định',
          ban_giao_ca_sau: 'Bàn giao ca 12C2 tiếp tục chạy lệnh LSX-0035'
        } as any);
      case 'so-test-mau-nhua':
        return buildSoTestMauNhuaHtml('2026-11-30', [
          {
            material_id: 'm1',
            ma_npl: 'HDPE-5502',
            ten_npl: 'Hạt nhựa HDPE Yuzhou 5502',
            may_ep_mau: 'Đạt (bóng, không bọt)',
            may_va_dap: '18.5 kJ/m2',
            chi_so_mi: '0.35 g/10min',
            ket_luan: 'Đạt tiêu chuẩn nhập kho',
            nguoi_thuc_hien: 'KTV Hoàng Lan'
          }
        ]);
      case 'so-tron-slip':
        return buildSoTronSlipHtml({
          ngay: '2026-11-30',
          mayCa: 'Máy Đặc 1 - Ca 12C1',
          nhanSu: 'Nguyễn Văn Toàn, Lê Văn Hưng',
          lenhSx: ['LSX-202611-0035'],
          numLan: 5,
          nvl: [
            { ma_nvl: 'HDPE-5502', ten_nvl: 'Hạt nhựa HDPE', ten_nvl_sx: 'HDPE Yuzhou', dvt: 'kg', lan: ['187.5', '187.5', '187.5', '187.5', '187.5'], tong: 937.5 },
            { ma_nvl: 'LLDPE-218W', ten_nvl: 'Hạt nhựa LLDPE', ten_nvl_sx: 'LLDPE Sabic', dvt: 'kg', lan: ['50', '50', '50', '50', '50'], tong: 250 }
          ],
          sp: [{ ma_lenh_sx: 'LSX-0035', ten_sp: 'Tấm PE Trắng 2.5mm', so_luong: '620', dinh_muc: '2.5kg', trong_luong: '1550kg', ghi_chu: 'Đạt chuẩn' }],
          loi: [{ ten_loi: 'Bavia nhẹ mép', so_luong: '2 tấm' }],
          banGiao: [{ ma_nvl: 'HDPE-5502', ten_nvl: 'HDPE', lay_trong_kho: '1000', ton_dau_ca: '200', tong_su_dung: 937.5, ton_cuoi_ca: 262.5 }]
        });
      case 'phieu-giao-ca-so-tron':
        return buildPhieuGiaoCaHtml({
          header: {
            tieuDeMay: 'NHẬT KÝ SẢN XUẤT KIÊM PHIẾU GIAO CA',
            kyHieu: 'BM-SX-08',
            lanBanHanh: '02',
            ngayHieuLuc: '01/01/2026',
            gioTu: '06:00',
            gioDen: '18:00',
            ngay: '2026-11-30',
            soPhieu: 'PGC-202611-0088',
            nguoiThucHien: 'Nguyễn Văn Toàn',
            tenMay: 'Máy Đặc 1 (MAY01)'
          },
          vatTu: [
            {
              key: 'vt-1',
              ma_nvl: 'HDPE-5502',
              ten_nvl: 'Hạt nhựa HDPE Yuzhou 5502',
              dvt: 'kg',
              dinh_muc: '75%',
              ton_dau_ca: 450,
              lay_trong_kho: 1500,
              lan: ['187.5', '187.5', '187.5', '187.5', '187.5', '', '', '', '', ''],
              tong_su_dung: 937.5,
              ton_cuoi_ca: 1012.5
            }
          ],
          thanhPham: [
            { key: 'tp-1', ma_sp: 'SP-PE-01', ten_sp: 'Tấm nhựa PE Trắng 2.5mm', dinh_muc: '2.40 kg/tấm', lan_1: '200', lan_2: '210', lan_3: '210', tong: 620, ghi_chu: 'Đạt chuẩn' }
          ],
          hangLoi: [
            { key: 'hl-1', ten_loi: 'Bavia đầu tấm', so_luong: '5 kg' }
          ],
          suCo: 'Không phát sinh sự cố lớn, bảo dưỡng sensor nhiệt lúc 09:15-10:00',
          kyTen: {
            quanDoc: 'Phạm Minh Đức',
            truongCaGiao: 'Nguyễn Văn Toàn',
            truongCaNhan: 'Hoàng Văn Long',
            qc: 'Đỗ Thị Hạnh'
          },
          chuKy: {
            thuKhoVatTu: 'Trần Văn Cường',
            truongCa: 'Nguyễn Văn Toàn',
            thuKhoThanhPham: 'Lê Thị Mai',
            keHoachSanXuat: 'Phạm Minh Đức'
          }
        } as any);
      default:
        return '<p>Chưa có HTML</p>';
    }
  };

  const isHtml = ['so-che-do-may', 'so-giao-ca-mmtb', 'so-test-mau-nhua', 'so-tron-slip', 'phieu-giao-ca-so-tron'].includes(current.id);

  return (
    <div className="min-h-screen bg-zinc-800 text-zinc-900">
      {/* Thanh công cụ xem trước */}
      <header className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-700 bg-zinc-900 px-4 py-2.5 text-white shadow-md">
        <div className="flex items-center gap-3">
          <span className="rounded bg-rose-600 px-2 py-0.5 text-xs font-black uppercase tracking-wider text-white">
            Rà soát mẫu in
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

      {/* Vùng hiển thị tờ in chuẩn A4 */}
      <main className="p-4 sm:p-8 flex justify-center">
        <div
          id="print-audit-paper-sheet"
          className="bg-white p-6 sm:p-8 shadow-2xl rounded-sm transition-all print-audit-preview-sheet warehouse-slip-print-preview dot-san-xuat-print-preview bao-cao-thang-print-preview"
          style={{
            width: current.orientation === 'landscape' ? '297mm' : '210mm',
            minHeight: current.orientation === 'landscape' ? '210mm' : '297mm',
            boxSizing: 'border-box'
          }}
        >
          <style>{`
            #print-audit-paper-sheet .order-print-sheet,
            #print-audit-paper-sheet .production-order-print-sheet,
            #print-audit-paper-sheet .production-plan-print-sheet,
            #print-audit-paper-sheet .production-plan-nvl-print-sheet,
            #print-audit-paper-sheet .warehouse-slip-print-sheet,
            #print-audit-paper-sheet .warehouse-slip-print-batch,
            #print-audit-paper-sheet .mixing-norm-ratio-print-batch,
            #print-audit-paper-sheet .mixing-norm-ratio-print-sheet,
            #print-audit-paper-sheet .mixing-report-print-sheet,
            #print-audit-paper-sheet .mixing-report-print-batch,
            #print-audit-paper-sheet .weighing-slip-print-sheet,
            #print-audit-paper-sheet .weighing-slip-print-batch,
            #print-audit-paper-sheet .dot-san-xuat-print-sheet,
            #print-audit-paper-sheet .dot-san-xuat-print-batch,
            #print-audit-paper-sheet .bao-cao-thang-print-sheet,
            #print-audit-paper-sheet .bao-cao-thang-print-batch,
            #print-audit-paper-sheet .qr-print-sheet,
            #print-audit-paper-sheet .production-plan-qr-print-sheet {
              display: block !important;
              visibility: visible !important;
              position: static !important;
              opacity: 1 !important;
              width: 100% !important;
            }
            #print-audit-paper-sheet * {
              visibility: visible !important;
            }
          `}</style>

          {isHtml && <HtmlEmbed html={renderHtmlTemplate(current.id)} />}

          {!isHtml && (
            <>
              {activeId === 'order' && <OrderPrintSheet order={mockStandardOrder} />}
              {activeId === 'order-cut' && <OrderPrintSheet order={mockCutOrder} />}
              {activeId === 'production-order' && (
                <ProductionOrderPrintSheet
                  order={mockProductionOrder as any}
                  materials={mockProductionMaterials as any}
                  machineLabel="Máy Đặc 1 (MAY01)"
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
              {activeId === 'production-plan-general' && (
                <ProductionPlanMatrixPrintSheet
                  lines={mockPlanLines}
                  planDate="2026-11-30"
                  planCode="KHSX-202611-002"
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
            </>
          )}
        </div>
      </main>
    </div>
  );
}
