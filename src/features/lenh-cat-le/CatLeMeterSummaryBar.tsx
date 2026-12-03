import React from 'react';
import { AlertTriangle, CheckCircle2, Ruler } from 'lucide-react';
import { formatMeterNumber, type CatLeLineMeterSummary } from './meterSummary';

function fmtQty(value: number | null | undefined): string {
  if (!Number.isFinite(Number(value))) return '—';
  return formatMeterNumber(Number(value));
}

export function CatLeMeterSummaryBar({
  summary,
  compact = false
}: {
  summary: CatLeLineMeterSummary;
  compact?: boolean;
}) {
  const badgeClass =
    summary.dataMode === 'actual'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
      : summary.dataMode === 'partial_actual'
        ? 'border-amber-300 bg-amber-50 text-amber-900'
        : 'border-sky-300 bg-sky-50 text-sky-900';

  const { meter, areaAndWeight } = summary;

  return (
    <div
      data-cat-le-meter-summary={summary.lineIndex + 1}
      className={`rounded-xl border border-zinc-200 bg-zinc-50/85 ${compact ? 'p-2.5' : 'p-3'} space-y-2`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-zinc-200/80 text-zinc-700">
            <Ruler className="h-3.5 w-3.5" />
          </span>
          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-800">
            Tổng hợp mét cắt &amp; còn lại cuộn gốc · Nguồn #{summary.lineIndex + 1}
          </span>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${badgeClass}`}>
          {summary.dataModeLabel}
        </span>
      </div>

      {meter.status === 'ok' && meter.totalSourceMeters !== null ? (
        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5">
              <p className="text-[10px] font-black uppercase tracking-wide text-blue-800">
                Tổng nguồn gốc
              </p>
              <p className="text-sm font-black tabular-nums text-zinc-950">
                {fmtQty(meter.totalSourceMeters)} m
              </p>
              <p className="text-[11px] font-semibold text-zinc-500">
                {fmtQty(summary.sourceQty)} {summary.unit} × {fmtQty(meter.sourceLengthPerRoll)} m/
                {summary.unit.toLocaleLowerCase('vi')}
              </p>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5">
              <p className="text-[10px] font-black uppercase tracking-wide text-emerald-800">
                Tổng mét cắt (vật lý)
              </p>
              <p className="text-sm font-black tabular-nums text-emerald-900">
                {fmtQty(meter.totalCutMeters)} m
              </p>
              <p className="text-[11px] font-semibold text-zinc-500">
                {meter.surplusCutMeters && meter.surplusCutMeters > 0
                  ? `Giao đơn ${fmtQty(meter.requestedCutMeters)}m + cắt dư ${fmtQty(meter.surplusCutMeters)}m`
                  : `Cắt theo đơn (${fmtQty(summary.slCat)} ${summary.unit.toLocaleLowerCase('vi')})`}
              </p>
            </div>

            <div className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5">
              <p className="text-[10px] font-black uppercase tracking-wide text-amber-800">
                Còn lại cuộn gốc
              </p>
              <p className="text-sm font-black tabular-nums text-amber-900">
                {fmtQty(meter.totalRemainingMeters)} m
              </p>
              <p className="text-[11px] font-semibold text-zinc-500">
                {summary.sourceQty > 1 && meter.perRollRemainingMeters !== null
                  ? `${fmtQty(meter.perRollRemainingMeters)} m / ${summary.unit.toLocaleLowerCase('vi')}`
                  : meter.totalRemainingMeters === 0
                    ? 'Hết cuộn / vừa khít'
                    : 'Đuôi còn lại giữ nguyên khổ'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span className="font-bold text-zinc-700">Ghi chú xuất cắt lẻ:</span>
            <span className="font-semibold text-zinc-900">{meter.xuatKhacNote || '—'}</span>
          </div>
        </div>
      ) : meter.status === 'non_linear' ? (
        <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs">
          <p className="font-bold text-amber-950">{meter.warningMessage}</p>
          <p className="font-semibold text-zinc-700">
            <span className="font-black text-zinc-900">Quy cách đầu ra:</span>{' '}
            {meter.xuatKhacNote}
          </p>
          <p className="text-[11px] font-semibold text-zinc-600">
            Đối soát m² &amp; kg: Vào {fmtQty(areaAndWeight.inM2)} m² ({fmtQty(areaAndWeight.inKg)} kg) → Ra{' '}
            {fmtQty(areaAndWeight.outM2)} m² ({fmtQty(areaAndWeight.outKg)} kg). {areaAndWeight.note}
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{meter.warningMessage}</span>
        </div>
      )}

      {!compact && summary.postedActions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] font-semibold text-zinc-600">
          <span className="font-black text-zinc-700">Phiếu kho đã ghi:</span>
          {summary.postedActions.map(act => (
            <span
              key={`${act.kind}-${act.maPhieu}`}
              className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800"
            >
              {act.label}: {act.maPhieu} ({act.kho})
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
