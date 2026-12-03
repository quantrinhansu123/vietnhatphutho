import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  X
} from 'lucide-react';
import { formatDateVN } from '../so-che-do-may';
import {
  buildCatLeDemoModel,
  type CatLeDemoLineInput,
  type CatLeDemoModel,
  type CatLeDemoPreviewInput,
  type CatLeDemoSourcePreview,
  type CatLeSavedLineLedgerSummary,
  type DemoCutLine,
  type DemoPieceKind,
  type DemoRectPiece,
  type DemoSheetMode
} from './demoModel';
import type { CatLeSanPhamLine } from './logic';
import type { CatLeLineMeterSummary } from './meterSummary';

export interface CatLeDemoSlipContext {
  maLenh: string;
  ngayCat: string;
  trangThai: string;
  nguoiLap?: string | null;
  nguoiThucHien?: string | null;
  totalLines: number;
  activeLineIndex: number;
  lineTabs: Array<{
    index: number;
    label: string;
    code: string;
    postedLabel: string;
  }>;
  onSelectLine: (nextIndex: number) => void;
  ledger: CatLeSavedLineLedgerSummary;
}

interface CatLeDemoModalProps {
  open: boolean;
  lineIndex: number;
  line: CatLeDemoLineInput;
  preview: CatLeDemoPreviewInput;
  built: CatLeSanPhamLine | null;
  meterSummary?: CatLeLineMeterSummary | null;
  slipContext?: CatLeDemoSlipContext | null;
  onClose: () => void;
}

const STAGE_LABELS = ['1. Bố cục cắt', '2. Đường cắt', '3. Tách miếng'] as const;

const BEFORE_SVG_W = 460;
const BEFORE_SVG_H = 290;
const AFTER_SVG_W = 560;
const AFTER_SVG_H = 290;

interface PlateBox {
  plateX: number;
  plateY: number;
  plateW: number;
  plateH: number;
  aspectClamped: boolean;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function fmtQty(value: number | null | undefined): string {
  if (!Number.isFinite(Number(value))) return '—';
  return String(round3(Number(value)));
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Tính khung hình tỷ lệ của tấm/cuộn trong vùng vẽ SVG, kẹp tỷ lệ cực đoan để dễ đọc.
 */
function computePlateBox(
  lengthM: number,
  widthM: number,
  svgW: number,
  svgH: number,
  padLeft: number,
  padRight: number,
  padTop: number,
  padBottom: number
): PlateBox {
  const boxW = Math.max(40, svgW - padLeft - padRight);
  const boxH = Math.max(40, svgH - padTop - padBottom);
  const rawAspect = lengthM / Math.max(0.001, widthM);
  const aspectClamped = rawAspect > 3.2 || rawAspect < 1.1;
  const visualAspect = Math.min(3.2, Math.max(1.1, rawAspect));
  let plateW = boxW;
  let plateH = plateW / visualAspect;
  if (plateH > boxH) {
    plateH = boxH;
    plateW = plateH * visualAspect;
  }
  return {
    plateX: padLeft + (boxW - plateW) / 2,
    plateY: padTop + (boxH - plateH) / 2,
    plateW,
    plateH,
    aspectClamped
  };
}

function formatPieceDim(widthM: number, lengthM: number, widthKnown: boolean): string {
  return widthKnown ? `${fmtQty(widthM)}×${fmtQty(lengthM)}m` : `Dài ${fmtQty(lengthM)}m`;
}

const PIECE_STYLE: Record<
  DemoPieceKind,
  { fill: string; stroke: string; text: string; badgeBg: string; shortRole: string; dashed?: boolean }
> = {
  finished: {
    fill: '#d1fae5',
    stroke: '#059669',
    text: '#065f46',
    badgeBg: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    shortRole: 'Thành phẩm'
  },
  surplus_cut: {
    fill: '#e0f2fe',
    stroke: '#0284c7',
    text: '#075985',
    badgeBg: 'border-sky-300 bg-sky-50 text-sky-900',
    shortRole: 'Cắt dư',
    dashed: true
  },
  remnant_1: {
    fill: '#fef3c7',
    stroke: '#d97706',
    text: '#92400e',
    badgeBg: 'border-amber-300 bg-amber-50 text-amber-900',
    shortRole: 'Còn lại 1'
  },
  remnant_2: {
    fill: '#ffedd5',
    stroke: '#ea580c',
    text: '#9a3412',
    badgeBg: 'border-orange-300 bg-orange-50 text-orange-900',
    shortRole: 'Còn lại 2'
  }
};

function PlateRulers({
  box,
  lengthM,
  widthM,
  widthKnown
}: {
  box: PlateBox;
  lengthM: number;
  widthM: number;
  widthKnown: boolean;
}) {
  const { plateX, plateY, plateW, plateH } = box;
  return (
    <g pointerEvents="none">
      {/* Thước đo chiều dài phía trên */}
      <line x1={plateX} y1={plateY - 26} x2={plateX + plateW} y2={plateY - 26} stroke="#64748b" strokeWidth={1.4} />
      <line x1={plateX} y1={plateY - 31} x2={plateX} y2={plateY - 21} stroke="#64748b" strokeWidth={1.4} />
      <line x1={plateX + plateW} y1={plateY - 31} x2={plateX + plateW} y2={plateY - 21} stroke="#64748b" strokeWidth={1.4} />
      <text
        x={plateX + plateW / 2}
        y={plateY - 34}
        textAnchor="middle"
        fontSize={11.5}
        fontWeight={700}
        fill="#334155"
      >
        Dài: {fmtQty(lengthM)} m
      </text>

      {/* Thước đo khổ rộng bên trái */}
      <line x1={plateX - 14} y1={plateY} x2={plateX - 14} y2={plateY + plateH} stroke="#64748b" strokeWidth={1.4} />
      <line x1={plateX - 19} y1={plateY} x2={plateX - 9} y2={plateY} stroke="#64748b" strokeWidth={1.4} />
      <line x1={plateX - 19} y1={plateY + plateH} x2={plateX - 9} y2={plateY + plateH} stroke="#64748b" strokeWidth={1.4} />
      <text
        x={plateX - 20}
        y={plateY + plateH / 2 + 4}
        textAnchor="end"
        fontSize={11.5}
        fontWeight={700}
        fill="#334155"
      >
        {widthKnown ? `Khổ ${fmtQty(widthM)}m` : 'Khổ chuẩn'}
      </text>
    </g>
  );
}

function BeforePlatePanel({
  source,
  qty,
  piecesPerSheet,
  cuts = [],
  stage = 0,
  hoveredKind = null,
  onHoverSource,
  missingNote
}: {
  source: CatLeDemoSourcePreview;
  qty?: number;
  piecesPerSheet?: number;
  cuts?: DemoCutLine[];
  stage?: 0 | 1 | 2;
  hoveredKind?: DemoPieceKind | 'source' | null;
  onHoverSource?: (hover: boolean) => void;
  missingNote?: string;
}) {
  const box = computePlateBox(source.lengthM, source.widthM, BEFORE_SVG_W, BEFORE_SVG_H, 86, 24, 52, 42);
  const { plateX, plateY, plateW, plateH } = box;
  const specSummary = source.widthKnown
    ? `${fmtQty(source.widthM)}m × ${fmtQty(source.lengthM)}m`
    : `Dài ${fmtQty(source.lengthM)}m`;
  const unitLower = source.unit.toLocaleLowerCase('vi');
  const codeText = source.code || 'Tấm nguồn';
  const codeFontSize = codeText.length > 24 ? 11 : codeText.length > 18 ? 12 : 13.5;

  return (
    <div
      data-demo-panel="before"
      className="flex flex-col rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50/45 to-white p-2.5 sm:p-3"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
            TRƯỚC CẮT · Tấm nguồn
          </span>
          <span className="text-[11px] font-bold text-blue-950">
            {specSummary}
            {source.doLi ? ` · ${source.doLi}` : ''}
          </span>
        </div>
        {qty && qty > 0 ? (
          <span className="rounded-md border border-blue-300 bg-blue-100 px-2 py-0.5 text-[11px] font-black text-blue-900">
            Xuất {fmtQty(qty)} {source.unit}
          </span>
        ) : null}
      </div>

      <svg
        viewBox={`0 0 ${BEFORE_SVG_W} ${BEFORE_SVG_H}`}
        role="img"
        aria-label="Hình khổ tấm nguồn trước cắt"
        className="mx-auto block h-auto max-h-[290px] w-full flex-1"
      >
        <PlateRulers
          box={box}
          lengthM={source.lengthM}
          widthM={source.widthM}
          widthKnown={source.widthKnown}
        />

        <g
          className={onHoverSource ? 'cursor-pointer' : undefined}
          onMouseEnter={onHoverSource ? () => onHoverSource(true) : undefined}
          onMouseLeave={onHoverSource ? () => onHoverSource(false) : undefined}
        >
          <rect
            x={plateX}
            y={plateY}
            width={plateW}
            height={plateH}
            rx={6}
            fill="#dbeafe"
            stroke={hoveredKind === 'source' ? '#1d4ed8' : '#2563eb'}
            strokeWidth={hoveredKind === 'source' ? 3 : 2}
          />
          <text
            x={plateX + plateW / 2}
            y={plateY + plateH / 2 - 14}
            textAnchor="middle"
            fontSize={codeFontSize}
            fontWeight={800}
            fill="#1e3a8a"
          >
            {codeText}
          </text>
          <text
            x={plateX + plateW / 2}
            y={plateY + plateH / 2 + 5}
            textAnchor="middle"
            fontSize={12}
            fontWeight={700}
            fill="#1e40af"
          >
            {specSummary}
            {source.doLi ? ` · ${source.doLi}` : ''}
          </text>
          <text
            x={plateX + plateW / 2}
            y={plateY + plateH / 2 + 23}
            textAnchor="middle"
            fontSize={11}
            fontWeight={600}
            fill={source.kgPerUnit > 0 ? '#1e40af' : '#b45309'}
          >
            {source.kgPerUnit > 0
              ? `${fmtQty(source.areaM2)} m² · ${fmtQty(source.kgPerUnit)} kg/${unitLower}`
              : `${fmtQty(source.areaM2)} m² · Chưa có trọng lượng chuẩn`}
          </text>
        </g>

        {stage >= 1 && cuts.length > 0 ? (
          <g pointerEvents="none">
            {cuts.map(cut => (
              <line
                key={`before-ref-${cut.id}`}
                x1={plateX + (cut.x1 / source.lengthM) * plateW}
                y1={plateY + (cut.y1 / source.widthM) * plateH}
                x2={plateX + (cut.x2 / source.lengthM) * plateW}
                y2={plateY + (cut.y2 / source.widthM) * plateH}
                stroke="#ef1b2d"
                strokeOpacity={0.55}
                strokeWidth={1.6}
                strokeDasharray="5 4"
              />
            ))}
          </g>
        ) : null}

        <text
          x={BEFORE_SVG_W / 2}
          y={BEFORE_SVG_H - 12}
          textAnchor="middle"
          fontSize={11.5}
          fontWeight={700}
          fill="#475569"
        >
          {missingNote
            ? missingNote
            : `1 ${source.unit} nguồn → ${piecesPerSheet ?? 1} thành phẩm${cuts.length > 0 ? ` (${cuts.length} nhát cắt)` : ''}`}
        </text>
      </svg>
    </div>
  );
}

interface StripGroup {
  key: string;
  kind: DemoPieceKind;
  label: string;
  dimText: string;
  count: number;
  kg: number;
}

function buildPieceStripGroups(pieces: DemoRectPiece[], hasMultipleRemnants: boolean): StripGroup[] {
  const map = new Map<string, StripGroup>();
  for (const piece of pieces) {
    const dimText = formatPieceDim(piece.widthM, piece.lengthM, piece.widthKnown);
    const key = `${piece.kind}|${round3(piece.widthM)}|${round3(piece.lengthM)}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      const label =
        piece.kind === 'remnant_1' && !hasMultipleRemnants
          ? 'Phần còn lại'
          : PIECE_STYLE[piece.kind].shortRole;
      map.set(key, {
        key,
        kind: piece.kind,
        label,
        dimText,
        count: 1,
        kg: piece.kg
      });
    }
  }
  return Array.from(map.values());
}

export function CatLeDemoModal({
  open,
  lineIndex,
  line,
  preview,
  built,
  slipContext = null,
  onClose
}: CatLeDemoModalProps) {
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [playing, setPlaying] = useState(true);
  const [replayNonce, setReplayNonce] = useState(0);
  const [sheetMode, setSheetMode] = useState<DemoSheetMode>('last');
  const [hoveredKind, setHoveredKind] = useState<DemoPieceKind | 'source' | null>(null);

  const model = useMemo(
    () => buildCatLeDemoModel({ line, preview, built, sheetMode }),
    [line, preview, built, sheetMode]
  );
  const readyModel = model.ready
    ? (model as Extract<CatLeDemoModel, { ready: true }>)
    : null;
  const notReadyModel = !model.ready
    ? (model as Extract<CatLeDemoModel, { ready: false }>)
    : null;

  useEffect(() => {
    if (!open) return;
    setHoveredKind(null);
    setSheetMode('last');
    if (prefersReducedMotion()) {
      setStage(2);
      setPlaying(false);
    } else {
      setStage(0);
      setPlaying(true);
    }
    setReplayNonce(n => n + 1);
  }, [open, lineIndex]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const cutCount = readyModel ? readyModel.cuts.length : 0;

  useEffect(() => {
    if (!open || !readyModel || !playing) return;
    if (stage === 0) {
      const id = window.setTimeout(() => {
        setStage(1);
        setReplayNonce(n => n + 1);
      }, 850);
      return () => window.clearTimeout(id);
    }
    if (stage === 1) {
      const waitMs = cutCount > 0 ? Math.max(1050, 720 + cutCount * 320) : 750;
      const id = window.setTimeout(() => {
        setStage(2);
      }, waitMs);
      return () => window.clearTimeout(id);
    }
    setPlaying(false);
    return undefined;
  }, [open, readyModel, playing, stage, cutCount]);

  if (!open) return null;

  const handleReplay = () => {
    if (prefersReducedMotion()) {
      setStage(2);
      setPlaying(false);
    } else {
      setStage(0);
      setPlaying(true);
    }
    setReplayNonce(n => n + 1);
  };

  const handleTogglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (stage === 2) {
      handleReplay();
      return;
    }
    if (stage === 1) setReplayNonce(n => n + 1);
    setPlaying(true);
  };

  const handleSelectStage = (nextStage: 0 | 1 | 2) => {
    setPlaying(false);
    setStage(nextStage);
    if (nextStage === 1) setReplayNonce(n => n + 1);
  };

  const afterBox = readyModel
    ? computePlateBox(
        readyModel.source.lengthM,
        readyModel.source.widthM,
        AFTER_SVG_W,
        AFTER_SVG_H,
        86,
        94,
        56,
        48
      )
    : null;
  const stripGroups = readyModel
    ? buildPieceStripGroups(readyModel.pieces, readyModel.target.slThua2 > 0)
    : [];
  const missingItems = notReadyModel
    ? notReadyModel.checklist.filter(item => item.status !== 'ok')
    : [];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/55 p-1 sm:p-2 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Xem demo cắt lẻ dòng ${lineIndex + 1}`}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <style>{`
        @keyframes catLeCutDraw {
          from { stroke-dashoffset: var(--cut-len, 300); opacity: 0.35; }
          to { stroke-dashoffset: 0; opacity: 1; }
        }
        @keyframes catLeBadgePop {
          from { opacity: 0; transform: scale(0.86); }
          to { opacity: 1; transform: scale(1); }
        }
        .cat-le-cut-draw {
          stroke-dasharray: var(--cut-len, 300);
          stroke-dashoffset: var(--cut-len, 300);
          animation: catLeCutDraw 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .cat-le-cut-badge {
          opacity: 0;
          animation: catLeBadgePop 260ms ease-out forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .cat-le-cut-draw {
            stroke-dashoffset: 0 !important;
            animation: none !important;
            opacity: 1 !important;
          }
          .cat-le-cut-badge {
            animation: none !important;
            opacity: 1 !important;
          }
        }
      `}</style>

      <div className="flex h-[98dvh] w-[99vw] max-w-none flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                <Scissors className="h-3.5 w-3.5" />
              </span>
              <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                {slipContext
                  ? `Xem demo phiếu ${slipContext.maLenh} · Dòng #${lineIndex + 1}/${slipContext.totalLines}`
                  : `Xem demo cắt lẻ · Dòng #${lineIndex + 1}`}
              </h3>
              {slipContext ? (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    slipContext.ledger.dataMode === 'actual'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : slipContext.ledger.dataMode === 'partial_actual'
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-sky-300 bg-sky-50 text-sky-900'
                  }`}
                >
                  {slipContext.ledger.label}
                </span>
              ) : null}
              {readyModel ? (
                <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                  {readyModel.cutModeLabel}
                </span>
              ) : null}
              {line.orderCode ? (
                <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700">
                  Đơn {line.orderCode}
                </span>
              ) : null}
            </div>
            {slipContext ? (
              <p className="mt-1 text-xs font-semibold text-zinc-500">
                Ngày: {formatDateVN(slipContext.ngayCat) || '—'} · Người TH:{' '}
                {slipContext.nguoiThucHien || '—'} · Người lập: {slipContext.nguoiLap || '—'}
              </p>
            ) : null}
            <p className="mt-1 truncate text-xs font-semibold text-zinc-500">
              {readyModel ? readyModel.source.productionName : notReadyModel?.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-zinc-200 p-2 text-zinc-600 transition hover:bg-zinc-50"
            aria-label="Đóng demo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {slipContext && slipContext.lineTabs.length > 0 ? (
            <div
              data-demo-slip-switcher
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {slipContext.lineTabs.map(tab => {
                  const active = tab.index === slipContext.activeLineIndex;
                  return (
                    <button
                      key={tab.index}
                      type="button"
                      onClick={() => slipContext.onSelectLine(tab.index)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                        active
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.code ? (
                        <span className="font-mono text-[10px] opacity-80">{tab.code}</span>
                      ) : null}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                          active ? 'bg-white/20 text-white' : 'bg-zinc-100 text-zinc-600'
                        }`}
                      >
                        {tab.postedLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
              {slipContext.totalLines > 1 ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={slipContext.activeLineIndex <= 0}
                    onClick={() =>
                      slipContext.onSelectLine(Math.max(0, slipContext.activeLineIndex - 1))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-bold text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Trước
                  </button>
                  <button
                    type="button"
                    disabled={slipContext.activeLineIndex >= slipContext.totalLines - 1}
                    onClick={() =>
                      slipContext.onSelectLine(
                        Math.min(slipContext.totalLines - 1, slipContext.activeLineIndex + 1)
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-bold text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
                  >
                    Sau <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {notReadyModel || !readyModel ? (
            <div className="space-y-4">
              {/* Khung hình minh họa trạng thái thiếu dữ liệu */}
              <div data-demo-panel="missing-preview">
                {notReadyModel?.sourcePreview ? (
                  <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.15fr)]">
                    <BeforePlatePanel
                      source={notReadyModel.sourcePreview}
                      missingNote="Đã xác định khổ tấm nguồn — điền thêm thông số cắt"
                    />

                    <div
                      data-demo-panel="arrow"
                      className="flex items-center justify-center gap-1.5 py-0.5 lg:flex-col lg:px-1"
                    >
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-300 bg-amber-50 text-amber-700">
                        <ArrowRight className="hidden h-4 w-4 lg:block" />
                        <ArrowDown className="h-4 w-4 lg:hidden" />
                      </span>
                      <span className="text-[10px] font-black uppercase tracking-wide text-amber-700">
                        Thiếu thông số
                      </span>
                    </div>

                    <div className="flex flex-col justify-center rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/40 p-4">
                      <div className="mb-2 flex items-center gap-2">
                        <span className="rounded-md bg-amber-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                          SAU CẮT · Chưa thể mô phỏng
                        </span>
                      </div>
                      <p className="text-xs font-bold text-amber-950">
                        {notReadyModel.summaryMessage}
                      </p>
                      {missingItems.length > 0 ? (
                        <ul className="mt-2.5 space-y-1.5">
                          {missingItems.map(item => (
                            <li
                              key={item.key}
                              className="flex items-start gap-2 rounded-lg border border-amber-200/80 bg-white/85 px-2.5 py-1.5 text-xs"
                            >
                              <AlertCircle
                                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                  item.status === 'error' ? 'text-rose-600' : 'text-amber-600'
                                }`}
                              />
                              <span className="font-semibold text-zinc-700">
                                <strong className="font-black text-zinc-900">{item.label}:</strong>{' '}
                                {item.detail}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                    <div className="flex min-h-[104px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/35 p-3 text-center">
                      <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                        TRƯỚC CẮT · Tấm nguồn
                      </span>
                      <p className="mt-2 text-xs font-bold text-zinc-700">
                        Chưa xác định được khổ tấm nguồn
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">
                        Chọn Mã AMIS nguồn * ở mục 1. SP nguồn
                      </p>
                    </div>
                    <div className="flex items-center justify-center text-zinc-400">
                      <ArrowRight className="hidden h-4 w-4 sm:block" />
                      <ArrowDown className="h-4 w-4 sm:hidden" />
                    </div>
                    <div className="flex min-h-[104px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-200 bg-zinc-50 p-3 text-center">
                      <span className="rounded-md bg-zinc-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                        SAU CẮT · Các phần sau cắt
                      </span>
                      <p className="mt-2 text-xs font-bold text-zinc-700">
                        Chưa có dữ liệu cắt
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">
                        Nhập Dài cắt (m) *, chọn Miền và nhập Số lượng * ở mục 2. SP đích
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="text-xs font-black uppercase tracking-wide text-amber-800">
                    Chưa đủ dữ liệu để mô phỏng
                  </p>
                  <p className="mt-0.5 text-sm font-bold">{notReadyModel?.summaryMessage}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(notReadyModel?.checklist || []).map(item => {
                  const isOk = item.status === 'ok';
                  const isErr = item.status === 'error';
                  return (
                    <div
                      key={item.key}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                        isOk
                          ? 'border-emerald-200 bg-emerald-50/60'
                          : isErr
                            ? 'border-rose-200 bg-rose-50/70'
                            : 'border-amber-200 bg-amber-50/50'
                      }`}
                    >
                      {isOk ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isErr ? 'text-rose-600' : 'text-amber-600'
                          }`}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-black uppercase tracking-wide text-zinc-800">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-zinc-600">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
                <p className="text-xs font-black uppercase tracking-wide text-zinc-700">
                  Hướng dẫn nhập nhanh
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs font-semibold text-zinc-600">
                  {(notReadyModel?.tips || []).map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Thanh điều khiển bước & phát lại */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {STAGE_LABELS.map((label, idx) => {
                    const stepNum = idx as 0 | 1 | 2;
                    const active = stage === stepNum;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => handleSelectStage(stepNum)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition ${
                          active
                            ? 'border-sky-600 bg-sky-600 text-white shadow-xs'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {readyModel.hasDistinctLastSheet ? (
                    <div className="mr-1 inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setSheetMode('standard')}
                        className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                          readyModel.activeSheetMode === 'standard'
                            ? 'bg-zinc-900 text-white'
                            : 'text-zinc-600 hover:bg-zinc-100'
                        }`}
                      >
                        Tấm 1–{readyModel.source.qty - 1}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSheetMode('last')}
                        className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                          readyModel.activeSheetMode === 'last'
                            ? 'bg-zinc-900 text-white'
                            : 'text-zinc-600 hover:bg-zinc-100'
                        }`}
                      >
                        Tấm cuối (#{readyModel.source.qty})
                      </button>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-extrabold text-zinc-700 hover:bg-zinc-100"
                  >
                    {playing ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Tạm dừng
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> Phát
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-extrabold text-sky-800 hover:bg-sky-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Phát lại
                  </button>
                </div>
              </div>

              {/* So sánh trực quan TRƯỚC CẮT → SAU CẮT */}
              <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.22fr)]">
                <BeforePlatePanel
                  source={{
                    code: readyModel.source.code,
                    productionName: readyModel.source.productionName,
                    widthM: readyModel.source.widthM,
                    lengthM: readyModel.source.lengthM,
                    widthKnown: readyModel.source.widthKnown,
                    areaM2: readyModel.source.areaM2,
                    kgPerUnit: readyModel.source.kgPerUnit,
                    doLi: readyModel.source.doLi,
                    unit: readyModel.unit
                  }}
                  qty={readyModel.source.qty}
                  piecesPerSheet={readyModel.target.piecesPerSheet}
                  cuts={readyModel.cuts}
                  stage={stage}
                  hoveredKind={hoveredKind}
                  onHoverSource={hover => setHoveredKind(hover ? 'source' : null)}
                />

                <div
                  data-demo-panel="arrow"
                  className="flex items-center justify-center gap-1.5 py-0.5 lg:flex-col lg:px-1"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-700">
                    <ArrowRight className="hidden h-4 w-4 lg:block" />
                    <ArrowDown className="h-4 w-4 lg:hidden" />
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">
                    {readyModel.cuts.length > 0 ? `${readyModel.cuts.length} nhát cắt` : 'Không cắt'}
                  </span>
                </div>

                {/* Khung phải: SAU CẮT (Các phần sau cắt) */}
                {afterBox ? (
                  <div
                    data-demo-panel="after"
                    className="flex flex-col rounded-xl border border-emerald-200 bg-gradient-to-b from-emerald-50/35 to-white p-2.5 sm:p-3"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                          SAU CẮT · Các phần sau cắt
                        </span>
                        <span className="text-[11px] font-bold text-emerald-950">
                          {readyModel.source.widthKnown
                            ? `${fmtQty(readyModel.target.widthM)}m × ${fmtQty(readyModel.target.lengthM)}m`
                            : `Dài ${fmtQty(readyModel.target.lengthM)}m`}
                          {readyModel.target.doLi ? ` · ${readyModel.target.doLi}` : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {readyModel.hasDistinctLastSheet ? (
                          <span className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-bold text-zinc-700">
                            {readyModel.activeSheetMode === 'last'
                              ? `Tấm cuối (#${readyModel.source.qty})`
                              : `Tấm 1–${readyModel.source.qty - 1}`}
                          </span>
                        ) : null}
                        <span className="rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-black text-emerald-900">
                          SL: {fmtQty(readyModel.target.slCat)} {readyModel.unit}
                        </span>
                      </div>
                    </div>

                    <svg
                      viewBox={`0 0 ${AFTER_SVG_W} ${AFTER_SVG_H}`}
                      role="img"
                      aria-label="Hoạt ảnh mô phỏng các phần sau cắt"
                      className="mx-auto block h-auto max-h-[290px] w-full flex-1"
                    >
                      <PlateRulers
                        box={afterBox}
                        lengthM={readyModel.source.lengthM}
                        widthM={readyModel.source.widthM}
                        widthKnown={readyModel.source.widthKnown}
                      />

                      {/* Bóng mờ tấm nguồn gốc khi tách miếng */}
                      {stage === 2 ? (
                        <rect
                          x={afterBox.plateX}
                          y={afterBox.plateY}
                          width={afterBox.plateW}
                          height={afterBox.plateH}
                          rx={4}
                          fill="none"
                          stroke="#cbd5e1"
                          strokeWidth={1.5}
                          strokeDasharray="6 4"
                        />
                      ) : null}

                      {/* Các miếng sau cắt hiển thị xuyên suốt cả 3 bước */}
                      <g>
                        {readyModel.pieces.map(piece => {
                          const px =
                            afterBox.plateX +
                            (piece.x / readyModel.source.lengthM) * afterBox.plateW;
                          const py =
                            afterBox.plateY +
                            (piece.y / readyModel.source.widthM) * afterBox.plateH;
                          const pw =
                            (piece.lengthM / readyModel.source.lengthM) * afterBox.plateW;
                          const ph =
                            (piece.widthM / readyModel.source.widthM) * afterBox.plateH;
                          const style = PIECE_STYLE[piece.kind];
                          const isHovered = hoveredKind === piece.kind;
                          const isDimmed = hoveredKind !== null && !isHovered;
                          const dx = stage === 2 ? piece.explodeDx : 0;
                          const dy = stage === 2 ? piece.explodeDy : 0;
                          const dimText = formatPieceDim(
                            piece.widthM,
                            piece.lengthM,
                            piece.widthKnown
                          );

                          return (
                            <g
                              key={piece.id}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredKind(piece.kind)}
                              onMouseLeave={() => setHoveredKind(null)}
                              style={{
                                transform: `translate(${dx}px, ${dy}px)`,
                                transition: 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)',
                                opacity: isDimmed ? 0.55 : 1
                              }}
                            >
                              <title>
                                {`${piece.roleLabel} (${piece.shortLabel})\nMã: ${piece.code}\nQuy cách: ${dimText}${piece.doLi ? ` · ${piece.doLi}` : ''}\nDiện tích: ${fmtQty(piece.areaM2)} m² · Trọng lượng: ${fmtQty(piece.kg)} kg`}
                              </title>
                              <rect
                                x={px}
                                y={py}
                                width={Math.max(2, pw)}
                                height={Math.max(2, ph)}
                                rx={3}
                                fill={style.fill}
                                stroke={style.stroke}
                                strokeWidth={isHovered ? 2.8 : 1.6}
                                strokeDasharray={style.dashed ? '6 3' : undefined}
                              />
                              {pw >= 92 && ph >= 52 ? (
                                <>
                                  <text
                                    x={px + pw / 2}
                                    y={py + ph / 2 - 9}
                                    textAnchor="middle"
                                    fontSize={11.5}
                                    fontWeight={800}
                                    fill={style.text}
                                  >
                                    {piece.shortLabel}
                                  </text>
                                  <text
                                    x={px + pw / 2}
                                    y={py + ph / 2 + 7}
                                    textAnchor="middle"
                                    fontSize={10.5}
                                    fontWeight={700}
                                    fill={style.text}
                                  >
                                    {dimText}
                                  </text>
                                  {ph >= 72 ? (
                                    <text
                                      x={px + pw / 2}
                                      y={py + ph / 2 + 21}
                                      textAnchor="middle"
                                      fontSize={9.5}
                                      fontWeight={600}
                                      fill={style.text}
                                    >
                                      {fmtQty(piece.kg)} kg
                                    </text>
                                  ) : null}
                                </>
                              ) : pw >= 44 && ph >= 30 ? (
                                <>
                                  <text
                                    x={px + pw / 2}
                                    y={py + ph / 2 - 2}
                                    textAnchor="middle"
                                    fontSize={10}
                                    fontWeight={800}
                                    fill={style.text}
                                  >
                                    {piece.shortLabel}
                                  </text>
                                  <text
                                    x={px + pw / 2}
                                    y={py + ph / 2 + 10}
                                    textAnchor="middle"
                                    fontSize={9}
                                    fontWeight={600}
                                    fill={style.text}
                                  >
                                    {dimText}
                                  </text>
                                </>
                              ) : pw >= 26 && ph >= 20 ? (
                                <text
                                  x={px + pw / 2}
                                  y={py + ph / 2 + 3.5}
                                  textAnchor="middle"
                                  fontSize={9}
                                  fontWeight={800}
                                  fill={style.text}
                                >
                                  {piece.shortLabel}
                                </text>
                              ) : null}
                            </g>
                          );
                        })}
                      </g>

                      {/* Đường cắt đỏ ở Bước 1 (chạy nét) và mờ nhẹ ở Bước 2 */}
                      {stage >= 1 && readyModel.cuts.length > 0 ? (
                        <g pointerEvents="none">
                          {readyModel.cuts.map((cut, cutIdx) => {
                            const cx1 =
                              afterBox.plateX +
                              (cut.x1 / readyModel.source.lengthM) * afterBox.plateW;
                            const cy1 =
                              afterBox.plateY +
                              (cut.y1 / readyModel.source.widthM) * afterBox.plateH;
                            const cx2 =
                              afterBox.plateX +
                              (cut.x2 / readyModel.source.lengthM) * afterBox.plateW;
                            const cy2 =
                              afterBox.plateY +
                              (cut.y2 / readyModel.source.widthM) * afterBox.plateH;
                            const x1 = cut.axis === 'horizontal' ? cx1 - 8 : cx1;
                            const y1 = cut.axis === 'vertical' ? cy1 - 8 : cy1;
                            const x2 = cut.axis === 'horizontal' ? cx2 + 8 : cx2;
                            const y2 = cut.axis === 'vertical' ? cy2 + 8 : cy2;
                            const lenPx = Math.max(10, Math.hypot(x2 - x1, y2 - y1));
                            const delayMs = (cut.order - 1) * 320;
                            const badgeBelow = cut.axis === 'vertical' && cutIdx % 2 === 1;
                            const labelX = cut.axis === 'vertical' ? x1 : x2 + 6;
                            const labelY =
                              cut.axis === 'vertical'
                                ? badgeBelow
                                  ? y2 + 15
                                  : y1 - 6
                                : y1 + 4;

                            if (stage === 2) {
                              return (
                                <line
                                  key={`ref-${cut.id}`}
                                  x1={cx1}
                                  y1={cy1}
                                  x2={cx2}
                                  y2={cy2}
                                  stroke="#ef1b2d"
                                  strokeOpacity={0.28}
                                  strokeWidth={1.5}
                                  strokeDasharray="5 4"
                                />
                              );
                            }

                            return (
                              <g key={`${replayNonce}-${cut.id}`}>
                                <line
                                  x1={x1}
                                  y1={y1}
                                  x2={x2}
                                  y2={y2}
                                  stroke="#fecaca"
                                  strokeWidth={2}
                                  strokeDasharray="6 4"
                                />
                                <line
                                  x1={x1}
                                  y1={y1}
                                  x2={x2}
                                  y2={y2}
                                  stroke="#ef1b2d"
                                  strokeWidth={3}
                                  strokeLinecap="round"
                                  className="cat-le-cut-draw"
                                  style={
                                    {
                                      '--cut-len': `${Math.ceil(lenPx)}`,
                                      animationDelay: `${delayMs}ms`
                                    } as React.CSSProperties
                                  }
                                />
                                <text
                                  x={labelX}
                                  y={labelY}
                                  textAnchor={cut.axis === 'vertical' ? 'middle' : 'start'}
                                  fontSize={10}
                                  fontWeight={800}
                                  fill="#dc2626"
                                  className="cat-le-cut-badge"
                                  style={{ animationDelay: `${delayMs + 160}ms` }}
                                >
                                  #{cut.order} · {cut.measureText}
                                </text>
                              </g>
                            );
                          })}
                        </g>
                      ) : null}

                      {/* Ghi chú trạng thái dưới tấm */}
                      <text
                        x={AFTER_SVG_W / 2}
                        y={AFTER_SVG_H - 12}
                        textAnchor="middle"
                        fontSize={11.5}
                        fontWeight={700}
                        fill="#475569"
                      >
                        {stage === 0
                          ? `Bố cục dự kiến trên 1 ${readyModel.unit} nguồn`
                          : readyModel.cuts.length === 0
                            ? readyModel.keptIdentical
                              ? 'Giữ nguyên kích thước tấm nguồn — không phát sinh đường cắt hay phần thừa.'
                              : `Chuyển đổi độ li (${readyModel.source.doLi || '—'} → ${readyModel.target.doLi}) — giữ nguyên khổ và chiều dài.`
                            : stage === 1
                              ? `Thực hiện ${readyModel.cuts.length} nhát cắt trên mỗi ${readyModel.unit} nguồn`
                              : `Hoàn tất tách miếng trên ${readyModel.hasDistinctLastSheet ? (readyModel.activeSheetMode === 'last' ? `tấm cuối (#${readyModel.source.qty})` : `mỗi tấm 1–${readyModel.source.qty - 1}`) : `mỗi ${readyModel.unit} nguồn`}`}
                      </text>
                    </svg>

                    {/* Dải chip kích thước từng phần trên 1 tấm */}
                    <div
                      data-demo-pieces-strip
                      className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-emerald-200/70 pt-2"
                    >
                      {stripGroups.map(group => {
                        const style = PIECE_STYLE[group.kind];
                        const active = hoveredKind === group.kind;
                        return (
                          <span
                            key={group.key}
                            onMouseEnter={() => setHoveredKind(group.kind)}
                            onMouseLeave={() => setHoveredKind(null)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                              style.badgeBg
                            } ${active ? 'ring-2 ring-zinc-900/20' : ''}`}
                          >
                            <span className="font-black">{group.label}:</span>
                            <span>{group.dimText}</span>
                            {group.count > 1 ? <span className="font-black">×{group.count}</span> : null}
                            <span className="opacity-75">({fmtQty(group.kg)} kg/miếng)</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Chú thích màu & ghi chú nén tỷ lệ */}
              <div className="space-y-1 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2">
                <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold text-zinc-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-blue-600 bg-blue-100" />
                    Tấm nguồn (Trước cắt)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-emerald-600 bg-emerald-100" />
                    Thành phẩm giao đơn
                  </span>
                  {readyModel.target.slDu > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-dashed border-sky-600 bg-sky-100" />
                      Cắt dư (cùng quy cách)
                    </span>
                  ) : null}
                  {readyModel.target.slThua1 > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-amber-600 bg-amber-100" />
                      {readyModel.target.slThua2 > 0 ? 'Còn lại 1 (dải dư)' : 'Phần còn lại'}
                    </span>
                  ) : null}
                  {readyModel.target.slThua2 > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-orange-600 bg-orange-100" />
                      Còn lại 2 (đuôi dư)
                    </span>
                  ) : null}
                  {readyModel.cuts.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-0.5 w-4 bg-[#ef1b2d]" />
                      Đường cắt
                    </span>
                  ) : null}
                </div>
                {afterBox?.aspectClamped ? (
                  <p className="text-center text-[11px] font-semibold text-zinc-500">
                    Hình minh họa nén tỷ lệ chiều dài cho dễ xem — kích thước hiển thị theo số liệu thực tế.
                  </p>
                ) : null}
              </div>

              {/* 4 thẻ số liệu tổng quan */}
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-blue-800">
                    Xuất tấm nguồn
                  </p>
                  <p className="mt-1 text-base font-black text-zinc-950">
                    {fmtQty(readyModel.source.qty)} {readyModel.unit}
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-600">
                    {readyModel.source.widthKnown
                      ? `${fmtQty(readyModel.source.widthM)}m × ${fmtQty(readyModel.source.lengthM)}m`
                      : `Dài ${fmtQty(readyModel.source.lengthM)}m`}
                    {' · '}
                    {fmtQty(readyModel.conservation.totalInKg)} kg
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                    Thành phẩm giao đơn
                  </p>
                  <p className="mt-1 text-base font-black text-zinc-950">
                    {fmtQty(readyModel.target.slCat)} {readyModel.unit}
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-600">
                    {readyModel.source.widthKnown
                      ? `${fmtQty(readyModel.target.widthM)}m × ${fmtQty(readyModel.target.lengthM)}m`
                      : `Dài ${fmtQty(readyModel.target.lengthM)}m`}
                    {readyModel.target.doLi ? ` · ${readyModel.target.doLi}` : ''}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                    Cắt dư / Còn lại
                  </p>
                  <p className="mt-1 text-base font-black text-zinc-950">
                    {readyModel.target.slDu > 0 || readyModel.target.slThua1 > 0
                      ? [
                          readyModel.target.slDu > 0
                            ? `${fmtQty(readyModel.target.slDu)} ${readyModel.unit} dư`
                            : '',
                          readyModel.target.slThua1 > 0
                            ? `${fmtQty(readyModel.target.slThua1 + readyModel.target.slThua2)} phần thừa`
                            : ''
                        ]
                          .filter(Boolean)
                          .join(' + ')
                      : 'Vừa khít (không dư)'}
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-600">
                    {readyModel.target.piecesPerSheet} miếng / 1 {readyModel.unit} nguồn
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-zinc-600">
                    Đối chiếu m² & kg
                  </p>
                  <p className="mt-1 text-sm font-black text-zinc-950">
                    {fmtQty(readyModel.conservation.totalOutM2)} / {fmtQty(readyModel.conservation.totalInM2)}{' '}
                    m²
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-600">
                    {fmtQty(readyModel.conservation.totalOutKg)} / {fmtQty(readyModel.conservation.totalInKg)}{' '}
                    kg
                    {readyModel.conservation.thicknessChanged ? ' (đổi độ li)' : ''}
                  </p>
                </div>
              </div>

              {/* Chi tiết từng nhóm sản phẩm */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-600">
                  Chi tiết quy cách & trọng lượng (di chuột vào dòng hoặc hình để đối chiếu)
                </p>
                <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="bg-zinc-50 text-[10px] font-black uppercase tracking-wide text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">Phần</th>
                        <th className="px-3 py-2">Mã SP</th>
                        <th className="px-3 py-2">Tên sản xuất</th>
                        <th className="px-3 py-2">Quy cách</th>
                        <th className="px-3 py-2 text-right">SL</th>
                        <th className="px-3 py-2 text-right">1 {readyModel.unit}</th>
                        <th className="px-3 py-2 text-right">Tổng kg</th>
                        <th className="px-3 py-2 text-right">Tổng m²</th>
                      </tr>
                    </thead>
                    <tbody>
                      {readyModel.groups.map(group => {
                        const isSource = group.kind === 'source';
                        const active = hoveredKind === group.kind;
                        const badgeClass = isSource
                          ? 'border-blue-300 bg-blue-50 text-blue-900'
                          : PIECE_STYLE[group.kind as DemoPieceKind].badgeBg;
                        return (
                          <tr
                            key={group.kind}
                            onMouseEnter={() => setHoveredKind(group.kind)}
                            onMouseLeave={() => setHoveredKind(null)}
                            className={`border-t border-zinc-100 transition ${
                              active ? 'bg-zinc-100' : 'hover:bg-zinc-50'
                            }`}
                          >
                            <td className="px-3 py-2">
                              <span className={`inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-black uppercase ${badgeClass}`}>
                                {group.label}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-black text-zinc-800">{group.code || '—'}</td>
                            <td className="px-3 py-2 font-semibold text-zinc-600">{group.productionName || '—'}</td>
                            <td className="px-3 py-2 font-bold text-zinc-500">{group.specText || '—'}</td>
                            <td className="px-3 py-2 text-right font-black text-zinc-900">
                              {fmtQty(group.qty)} {group.unit}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-zinc-700">
                              {fmtQty(group.kgPerUnit)} kg · {fmtQty(group.m2PerUnit)} m²
                            </td>
                            <td className="px-3 py-2 text-right font-black text-zinc-900">{fmtQty(group.totalKg)} kg</td>
                            <td className="px-3 py-2 text-right font-black text-zinc-900">{fmtQty(group.totalM2)} m²</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          {slipContext ? (
            <section className="rounded-xl border border-zinc-200 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-700">Dự kiến (mô phỏng từ lệnh) và thực tế (sổ kho)</p>
                <span className="text-[11px] font-semibold text-zinc-500">{slipContext.ledger.dataMode === 'planned' ? 'Chưa ghi sổ kho — chỉ mô phỏng dự kiến' : slipContext.ledger.label}</span>
              </div>
              <div className="mt-2 overflow-x-auto rounded-lg border border-zinc-200">
                <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="bg-zinc-50 text-[10px] font-black uppercase text-zinc-500"><tr><th className="px-3 py-2">Hành động</th><th className="px-3 py-2">Mã sản phẩm</th><th className="px-3 py-2 text-right">Số lượng</th><th className="px-3 py-2">Trạng thái</th><th className="px-3 py-2">Phiếu / Kho</th></tr></thead>
                  <tbody className="divide-y divide-zinc-100">{slipContext.ledger.items.map(item => <tr key={item.kind} className="text-zinc-700"><td className="px-3 py-2 font-bold">{item.label}</td><td className="px-3 py-2 font-mono font-semibold">{item.code || '—'}</td><td className="px-3 py-2 text-right font-bold tabular-nums">{fmtQty(item.qty)}</td><td className="px-3 py-2"><span className={`rounded px-1.5 py-0.5 text-[10px] font-black ${item.posted ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-900'}`}>{item.posted ? 'Thực tế' : 'Dự kiến'}</span></td><td className="px-3 py-2">{item.posted ? `Phiếu ${item.maPhieu} · ${item.kho}` : 'Chưa phát sinh phiếu kho'}</td></tr>)}</tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <span className="text-xs font-semibold text-zinc-500">
            Chế độ xem demo chỉ đọc — không lưu lệnh và không tự ghi kho.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-extrabold text-zinc-700 hover:bg-zinc-100"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
