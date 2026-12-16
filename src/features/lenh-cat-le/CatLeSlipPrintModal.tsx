import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Loader2, Printer, X } from 'lucide-react';
import {
  CUT_ORDER_COMPANY_ADDRESS,
  CUT_ORDER_COMPANY_HOTLINE,
  CUT_ORDER_COMPANY_NAME
} from '../../components/cutOrderPrint';
import { vietNhatLogoUrl } from '../../components/layout/constants';
import { formatQty } from '../../utils';
import { waitForPrintImagesReady } from '../../utils/printReady';
import type { CatLeSlipPrintModel } from './catLeSlipPrint';
import { formatMeterNumber } from './meterSummary';

const CAT_LE_SLIP_PRINT_STYLE_ID = 'cat-le-slip-print-page-portrait';

function enableCatLeSlipPortraitPage() {
  document.getElementById(CAT_LE_SLIP_PRINT_STYLE_ID)?.remove();
  const style = document.createElement('style');
  style.id = CAT_LE_SLIP_PRINT_STYLE_ID;
  style.media = 'print';
  style.textContent = '@page { size: A4 portrait; margin: 5mm; }';
  document.head.appendChild(style);
}

function disableCatLeSlipPortraitPage() {
  document.getElementById(CAT_LE_SLIP_PRINT_STYLE_ID)?.remove();
}

export function CatLeSlipPrintSheet({ model }: { model: CatLeSlipPrintModel }) {
  const pkdNote = model.ghiChu
    ? /^pkd\s*:/iu.test(model.ghiChu)
      ? model.ghiChu
      : `PKD: ${model.ghiChu}`
    : '';

  return (
    <div className="cat-le-slip-print-sheet">
      <div className="cat-le-slip-print-doc">
        <header className="order-print-cut-letterhead">
          <img
            src={vietNhatLogoUrl}
            alt={CUT_ORDER_COMPANY_NAME}
            className="order-print-cut-logo"
          />
          <div className="order-print-cut-company">
            <p className="order-print-cut-company-name">{CUT_ORDER_COMPANY_NAME}</p>
            <p className="order-print-cut-company-line">{CUT_ORDER_COMPANY_ADDRESS}</p>
            <p className="order-print-cut-company-line order-print-cut-company-hotline">
              {CUT_ORDER_COMPANY_HOTLINE}
            </p>
          </div>
        </header>

        {model.dataMode !== 'actual' ? (
          <p className="cat-le-slip-print-status-stamp">
            {model.dataMode === 'partial_actual'
              ? 'ĐÃ GHI KHO MỘT PHẦN · PHẦN CHƯA GHI LÀ DỰ KIẾN'
              : 'BẢN DỰ KIẾN · CHƯA GHI SỔ KHO'}
          </p>
        ) : model.ledgerSlipCodes.length > 0 ? (
          <p className="cat-le-slip-print-ledger-ref">
            Chứng từ kho thực tế: {model.ledgerSlipCodes.join(', ')}
          </p>
        ) : null}

        <p className="order-print-cut-place">{model.placeDateText}</p>
        <h1 className="order-print-cut-title">ĐƠN ĐẶT CẮT LẺ</h1>
        <p className="order-print-cut-meta">Số đơn: {model.maLenh}</p>
        <p className="order-print-cut-meta">Loại đơn: {model.loaiDon}</p>
        {pkdNote ? <p className="order-print-cut-note">{pkdNote}</p> : null}

        <table className="order-print-cut-table">
          <colgroup>
            <col style={{ width: '5%' }} />
            <col style={{ width: '25%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '12%' }} />
          </colgroup>
          <thead>
            <tr>
              <th rowSpan={2}>STT</th>
              <th rowSpan={2}>Tên hàng</th>
              <th rowSpan={2}>KH</th>
              <th rowSpan={2}>ĐVT</th>
              <th colSpan={3}>Kích thước</th>
              <th rowSpan={2}>Số lượng</th>
              <th rowSpan={2}>Ghi chú</th>
            </tr>
            <tr>
              <th>Độ li</th>
              <th>Khổ</th>
              <th>Dài (m)</th>
            </tr>
          </thead>
          <tbody>
            {model.orderRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="order-print-empty-row">
                  Chưa có dòng sản phẩm cắt lẻ
                </td>
              </tr>
            ) : (
              model.orderRows.map(row => (
                <tr key={row.stt}>
                  <td className="order-print-center">{row.stt}</td>
                  <td>
                    <div className="order-print-cut-name">{row.maMoi || row.maGoc || '—'}</div>
                    <div className="order-print-cut-production-name">
                      {row.tenHang || '—'}
                      {row.maGoc && row.maGoc !== row.maMoi ? ` · Mã gốc: ${row.maGoc}` : ''}
                    </div>
                  </td>
                  <td>{row.khachHang || '—'}</td>
                  <td className="order-print-center">{row.dvt}</td>
                  <td className="order-print-center">{row.doLi}</td>
                  <td className="order-print-center">{row.kho}</td>
                  <td className="order-print-center">{row.dai}</td>
                  <td className="order-print-center">
                    {row.soLuong > 0 ? formatQty(row.soLuong) : '—'}
                  </td>
                  <td>{row.ghiChu}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {model.sourceSummaries.length > 0 ? (
          <section className="cat-le-print-xuat-khac">
            <h2 className="cat-le-print-xuat-khac-title">
              XUẤT KHÁC (XUẤT XỬ LÝ TÁI CHẾ, XUẤT CẮT LẺ) — TỔNG HỢP MÉT CẮT &amp; CÒN LẠI CUỘN GỐC
            </h2>
            <table className="cat-le-print-xuat-khac-table">
              <thead>
                <tr>
                  <th>NT</th>
                  <th>Diễn giải</th>
                  <th>Sản phẩm nguồn</th>
                  <th>Đvt</th>
                  <th>Số lượng</th>
                  <th>m2</th>
                  <th>Trọng lượng</th>
                  <th>Ghi chú (Đoạn cắt &amp; còn lại)</th>
                </tr>
              </thead>
              <tbody>
                {model.sourceSummaries.map(summary => {
                  const isActualRow = summary.dataMode === 'actual';
                  return (
                    <React.Fragment key={summary.lineIndex}>
                      <tr>
                        <td className="order-print-center">{summary.xuatKhacRow.ngayText}</td>
                        <td>{summary.xuatKhacRow.dienGiai}</td>
                        <td>
                          <div className="order-print-cut-name">{summary.xuatKhacRow.sanPham}</div>
                          {summary.sourceCode ? (
                            <div className="cat-le-slip-print-subcode">Mã nguồn: {summary.sourceCode}</div>
                          ) : null}
                        </td>
                        <td className="order-print-center">{summary.xuatKhacRow.dvt}</td>
                        <td className="order-print-center">{formatQty(summary.xuatKhacRow.soLuong)}</td>
                        <td className="cat-le-slip-print-right">
                          {summary.xuatKhacRow.m2 > 0 ? formatQty(summary.xuatKhacRow.m2) : '—'}
                        </td>
                        <td className="cat-le-slip-print-right">
                          {summary.xuatKhacRow.trongLuongKg > 0
                            ? formatQty(summary.xuatKhacRow.trongLuongKg)
                            : '—'}
                        </td>
                        <td>
                          <div>{summary.xuatKhacRow.ghiChu || '—'}</div>
                          <div className="cat-le-slip-print-subcode">
                            {isActualRow ? 'Thực tế sổ kho' : 'Số dự kiến theo lệnh'}
                            {summary.postedActions.length > 0
                              ? ` · Phiếu: ${summary.postedActions.map(a => a.maPhieu).join(', ')}`
                              : ''}
                          </div>
                        </td>
                      </tr>
                      <tr className="cat-le-print-summary-subrow">
                        <td colSpan={8}>
                          {summary.meter.status === 'ok' && summary.meter.totalSourceMeters !== null ? (
                            <span>
                              <strong>Dòng {summary.lineIndex + 1} · Tổng hợp mét:</strong>{' '}
                              Nguồn {formatMeterNumber(summary.meter.totalSourceMeters)}m
                              {summary.sourceQty > 1 && summary.meter.sourceLengthPerRoll
                                ? ` (${formatMeterNumber(summary.sourceQty)} × ${formatMeterNumber(summary.meter.sourceLengthPerRoll)}m)`
                                : ''}
                              {' · '}
                              Tổng mét cắt: <strong>{formatMeterNumber(summary.meter.totalCutMeters ?? 0)}m</strong>
                              {summary.meter.surplusCutMeters && summary.meter.surplusCutMeters > 0
                                ? ` (đặt ${formatMeterNumber(summary.meter.requestedCutMeters ?? 0)}m + cắt dư ${formatMeterNumber(summary.meter.surplusCutMeters)}m)`
                                : ''}
                              {' · '}
                              Còn lại cuộn gốc:{' '}
                              <strong>{formatMeterNumber(summary.meter.totalRemainingMeters ?? 0)}m</strong>
                              {summary.sourceQty > 1 && summary.meter.perRollRemainingMeters !== null
                                ? ` (${formatMeterNumber(summary.meter.perRollRemainingMeters)}m/cuộn)`
                                : ''}
                            </span>
                          ) : (
                            <span>
                              <strong>Dòng {summary.lineIndex + 1} · Đối soát quy cách:</strong>{' '}
                              {summary.meter.warningMessage} (Vào: {formatQty(summary.areaAndWeight.inM2)} m²,{' '}
                              {formatQty(summary.areaAndWeight.inKg)} kg · Ra:{' '}
                              {formatQty(summary.areaAndWeight.outM2)} m²,{' '}
                              {formatQty(summary.areaAndWeight.outKg)} kg)
                            </span>
                          )}
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </section>
        ) : null}

        <div className="cat-le-print-signs">
          <div>
            <p>Người thực hiện</p>
            <span>(Ký, ghi rõ họ tên)</span>
            {model.nguoiThucHien ? (
              <strong className="order-print-cut-signer-name">{model.nguoiThucHien}</strong>
            ) : null}
          </div>
          <div>
            <p>Thủ kho</p>
            <span>(Ký, ghi rõ họ tên)</span>
          </div>
          <div>
            <p>Người lập</p>
            <span>(Ký, ghi rõ họ tên)</span>
            {model.nguoiLap ? (
              <strong className="order-print-cut-signer-name">{model.nguoiLap}</strong>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CatLeSlipPrintModal({
  open,
  model = null,
  models = null,
  onClose
}: {
  open: boolean;
  model?: CatLeSlipPrintModel | null;
  models?: CatLeSlipPrintModel[] | null;
  onClose: () => void;
}) {
  const [pendingPrint, setPendingPrint] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const list = useMemo(
    () => (models && models.length > 0 ? models : model ? [model] : []),
    [models, model]
  );

  useEffect(() => {
    if (!open) {
      setPendingPrint(false);
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (activeIndex >= list.length && list.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, list.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pendingPrint) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, pendingPrint, onClose]);

  useEffect(() => {
    if (!pendingPrint || list.length === 0) return;
    document.body.classList.add('cat-le-slip-print-active');
    enableCatLeSlipPortraitPage();
    let cancelled = false;
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        try {
          window.print();
        } finally {
          setPendingPrint(false);
          document.body.classList.remove('cat-le-slip-print-active');
          disableCatLeSlipPortraitPage();
        }
      });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.body.classList.remove('cat-le-slip-print-active');
      disableCatLeSlipPortraitPage();
    };
  }, [pendingPrint, list]);

  const printPortal =
    pendingPrint && list.length > 0
      ? createPortal(
          <div className="cat-le-slip-print-batch">
            {list.map((item, idx) => (
              <CatLeSlipPrintSheet key={`${item.maLenh}-${idx}`} model={item} />
            ))}
          </div>,
          document.body
        )
      : null;

  if (!open || list.length === 0) {
    return printPortal;
  }

  const current = list[activeIndex] || list[0];
  const badgeClass =
    current.dataMode === 'actual'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
      : current.dataMode === 'partial_actual'
        ? 'border-amber-300 bg-amber-50 text-amber-900'
        : 'border-sky-300 bg-sky-50 text-sky-900';

  return (
    <>
      {printPortal}

      <div className="cat-le-slip-print-modal fixed inset-0 z-[70] flex items-end justify-center bg-zinc-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
        <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-black text-zinc-950">
                  Xem trước mẫu phiếu cắt lẻ · {current.maLenh}
                </h3>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}>
                  {current.dataModeLabel}
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-zinc-500">
                Mẫu ĐƠN ĐẶT CẮT LẺ &amp; dòng tổng hợp số mét cắt / còn lại cuộn gốc (chỉ xem trước &amp; in, không tự ghi sổ kho).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {list.length > 1 ? (
                <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 py-1 text-xs font-bold">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => setActiveIndex(i => Math.max(0, i - 1))}
                    className="rounded p-1 text-zinc-700 hover:bg-white disabled:opacity-35"
                    aria-label="Phiếu trước"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-1.5 tabular-nums text-zinc-800">
                    Phiếu {activeIndex + 1} / {list.length}
                  </span>
                  <button
                    type="button"
                    disabled={activeIndex >= list.length - 1}
                    onClick={() => setActiveIndex(i => Math.min(list.length - 1, i + 1))}
                    className="rounded p-1 text-zinc-700 hover:bg-white disabled:opacity-35"
                    aria-label="Phiếu tiếp theo"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                disabled={pendingPrint}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50"
                aria-label="Đóng xem trước phiếu cắt lẻ"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-100 px-4 py-4 sm:px-5">
            <div className="mx-auto flex w-full max-w-[210mm] flex-col gap-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
                <CatLeSlipPrintSheet model={current} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 px-4 py-3 sm:px-5">
            <span className="text-xs font-semibold text-zinc-500">
              Không thay thế phiếu nhập/xuất kho ledger — nút này chỉ in mẫu phiếu cắt lẻ.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-bold text-zinc-700"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => setPendingPrint(true)}
                disabled={pendingPrint}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-sm font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
              >
                {pendingPrint ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                {list.length > 1 ? `In ${list.length} phiếu cắt lẻ` : 'In phiếu cắt lẻ'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
