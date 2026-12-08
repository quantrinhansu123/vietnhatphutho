import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Loader2, X } from 'lucide-react';
import { planAllCutSources, type BatchLineInput, type CutTier } from './batchSourcePlan';
import { packCutSheets, packPlanFromBatch, type PackGroup, type PackPlan } from './sheetPacking';
import { fetchRegionalSourceStockPeriod, type SourceStockItem } from './sourceStock';
import { formatMeterNumber } from './meterSummary';
import { parseMeterInput } from './logic';
import { formatDateVN } from '../so-che-do-may';

export interface BatchJob extends BatchLineInput {
  /** Số thứ tự dòng trên form. */
  no: number;
}

export interface BatchApplyEntry {
  lineKey: string;
  items: SourceStockItem[];
  qtyByKey: Record<string, number>;
}

const TIER_STYLE: Record<CutTier, { label: string; glyph: string; fill: string; stroke: string; chip: string }> = {
  same: { label: 'Y hệt', glyph: '＝', fill: '#a7f3d0', stroke: '#059669', chip: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  length: { label: 'Cắt dài', glyph: '↕', fill: '#bfdbfe', stroke: '#2563eb', chip: 'bg-blue-100 text-blue-800 border-blue-300' },
  width: { label: 'Hạ khổ', glyph: '↔', fill: '#fde68a', stroke: '#d97706', chip: 'bg-amber-100 text-amber-800 border-amber-300' },
  both: { label: 'Cả hai', glyph: '⤢', fill: '#ddd6fe', stroke: '#7c3aed', chip: 'bg-violet-100 text-violet-800 border-violet-300' }
};

/** Màu theo dòng đích: số dòng ở bảng Đích và miếng cắt trên sơ đồ cùng màu. */
const LINE_COLORS = [
  { fill: '#fbcfe8', stroke: '#db2777' }, { fill: '#a5f3fc', stroke: '#0891b2' }, { fill: '#d9f99d', stroke: '#65a30d' },
  { fill: '#fed7aa', stroke: '#ea580c' }, { fill: '#e9d5ff', stroke: '#9333ea' }, { fill: '#fecdd3', stroke: '#e11d48' },
  { fill: '#bfdbfe', stroke: '#2563eb' }, { fill: '#fde68a', stroke: '#ca8a04' }
];
const lineColor = (no: number) => LINE_COLORS[Math.abs(no) % LINE_COLORS.length];

/** Ngân sách SVG: dài nằm ngang, khổ nằm dọc. */
const MAX_W = 220;
const MAX_H = 64;
const TARGET_MAX_W = 110;
const TARGET_MAX_H = 56;
const MIN_SIDE = 16;
const LABEL = 12;

function todayLocalISO(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

const fmt = (value: number) => formatMeterNumber(value);

interface DiagramPiece { x: number; y: number; l: number; w: number; fill: string; stroke: string; label: string }

/** Tấm vẽ theo tỉ lệ: dài nằm ngang, khổ nằm dọc; số đo trên cạnh. Miếng tô màu theo dòng đích, phần thừa gạch chéo. */
function SheetDiagram({
  sw, sl, pieces, scale, stroke, hatch = true
}: { sw: number; sl: number; pieces: DiagramPiece[]; scale: number; stroke: string; hatch?: boolean }) {
  const w = Math.max(MIN_SIDE, sl * scale);
  const h = Math.max(MIN_SIDE, sw * scale);
  const total = w + LABEL + 2;
  return (
    <svg width={total} height={h + LABEL + 2} viewBox={`0 0 ${total} ${h + LABEL + 2}`} className="shrink-0" aria-hidden="true">
      <defs>
        <pattern id="bsp-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="#a1a1aa" strokeWidth="1" />
        </pattern>
      </defs>
      <text x={LABEL + w / 2} y="10" textAnchor="middle" fontSize="11" fontWeight="800" fill="#52525b">{fmt(sl)}</text>
      <text x="0" y="0" textAnchor="middle" fontSize="11" fontWeight="800" fill="#52525b"
        transform={`translate(8 ${LABEL + h / 2}) rotate(-90)`}>{fmt(sw)}</text>
      <g transform={`translate(${LABEL} ${LABEL})`}>
        <rect x="0" y="0" width={w} height={h} fill={hatch ? 'url(#bsp-hatch)' : 'none'} stroke={stroke} strokeWidth="1.5" rx="2" />
        {pieces.map((piece, i) => {
          const x = (piece.x / sl) * w, y = (piece.y / sw) * h, pw = (piece.l / sl) * w, ph = (piece.w / sw) * h;
          return (
            <g key={i}>
              <rect x={x} y={y} width={pw} height={ph} fill={piece.fill} stroke={piece.stroke} strokeWidth="1" />
              {pw > 14 && ph > 12 ? (
                <text x={x + pw / 2} y={y + ph / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="900" fill="#27272a">{piece.label}</text>
              ) : null}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

const stockOf = (group: PackGroup) => {
  const sl = Math.max(0, Number(group.row.ton_cuoi?.sl) || 0);
  return { sl, m: sl * group.mother.l1, m2: sl * group.mother.a1 };
};

const thClass = 'border-b border-zinc-200 bg-zinc-100 px-3 py-2.5 text-left text-[13px] font-black uppercase tracking-wider text-zinc-600';
const tdClass = 'border-b border-zinc-100 px-3 py-2.5 align-top text-[15px] leading-6 text-zinc-700';

export function BatchSourcePlanModal({
  jobs, reservedByCode, warehouses: _warehouses, onClose, onApply
}: {
  jobs: BatchJob[];
  reservedByCode: Record<string, number>;
  warehouses?: string[];
  onClose: () => void;
  onApply: (entries: BatchApplyEntry[], skipped: string[], sharedSheets: number) => void;
}) {
  const [items, setItems] = useState<SourceStockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  /** Bật: gộp nhiều mã đích lên cùng một tấm (ít tấm nhất). Tắt: mỗi dòng đích lấy tấm riêng. */
  const [merge, setMerge] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const today = todayLocalISO();
    setLoading(true);
    fetchRegionalSourceStockPeriod({ from: `${today.slice(0, 7)}-01`, to: today, tenKho: '' })
      .then(result => { if (!cancelled) setItems(result.rows); })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được tồn kho.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const noOf = useMemo(() => new Map(jobs.map(job => [job.lineKey, job.no])), [jobs]);
  const jobNo = (lineKey: string) => noOf.get(lineKey) ?? 0;

  const plan: PackPlan | null = useMemo(() => {
    if (loading || error) return null;
    const reserved = new Map<string, number>();
    for (const item of items) {
      const qty = reservedByCode[item.maSp.trim().toLocaleLowerCase('vi')];
      if (qty > 0) reserved.set(item.key, qty);
    }
    const lines = jobs.map(job => ({ lineKey: job.lineKey, target: job.target, options: job.options }));
    const candidates = items.map(item => ({ key: item.key, row: item.raw, region: item.region }));
    return merge
      ? packCutSheets(lines, candidates, reserved)
      : packPlanFromBatch(planAllCutSources(lines, candidates, reserved, { shareLeftover: false }));
  }, [jobs, items, reservedByCode, loading, error, merge]);

  const doneLines = plan ? plan.lines.filter(line => !line.invalid && line.missing === 0).length : 0;
  const shortLines = plan ? plan.lines.length - doneLines : 0;

  const apply = () => {
    if (!plan) return;
    const byKey = new Map(items.map(item => [item.key, item]));
    // Mọi dòng đích có miếng trên một tấm đều được điền tấm đó, SL = số tấm mà dòng tham gia.
    const perLine = new Map<string, Map<string, number>>();
    let sharedSheets = 0;
    for (const group of plan.groups) {
      const lineKeys = Object.keys(group.perLine);
      if (lineKeys.length > 1) sharedSheets += group.count;
      for (const lineKey of lineKeys) {
        const qty = perLine.get(lineKey) || new Map<string, number>();
        qty.set(group.key, (qty.get(group.key) || 0) + group.count);
        perLine.set(lineKey, qty);
      }
    }
    const entries: BatchApplyEntry[] = [...perLine.entries()].map(([lineKey, qty]) => ({
      lineKey,
      items: [...qty.keys()].map(key => byKey.get(key)).filter((item): item is SourceStockItem => Boolean(item)),
      qtyByKey: Object.fromEntries(qty)
    }));
    const skipped: string[] = [];
    for (const line of plan.lines) {
      if (line.covered === 0) skipped.push(`dòng ${jobNo(line.lineKey)} (${line.invalid ? 'thiếu thông số đích' : 'không có tồn khớp'})`);
    }
    if (entries.length) onApply(entries, skipped, sharedSheets);
  };

  const canApply = Boolean(plan && plan.sheets > 0);

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-zinc-950/55 p-1.5 backdrop-blur-sm sm:p-3"
      role="dialog" aria-modal="true" aria-label="Gợi ý nguồn cả đơn"
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="flex h-[98dvh] max-h-[98dvh] w-[98vw] max-w-[98vw] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 shadow-2xl">
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-white px-4 py-3">
          <h3 className="mr-auto text-base font-black uppercase tracking-wider text-zinc-950">Gợi ý nguồn</h3>
          {plan ? (
            <>
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-sm font-black text-emerald-800">✓ {doneLines}</span>
              {shortLines > 0 ? (
                <span className="rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-sm font-black text-red-700">✕ {shortLines}</span>
              ) : null}
              <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-1 text-sm font-black tabular-nums text-zinc-700">▦ {plan.sheets}</span>
            </>
          ) : null}
          <button type="button" onClick={onClose} aria-label="Đóng"
            className="rounded-lg border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-50">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-zinc-200 bg-white px-4 py-2">
          {(Object.keys(TIER_STYLE) as CutTier[]).map(tier => (
            <span key={tier} className={`inline-flex items-center gap-1 rounded-full border px-2.5 text-[13px] font-black leading-6 ${TIER_STYLE[tier].chip}`}>
              {TIER_STYLE[tier].glyph} {TIER_STYLE[tier].label}
            </span>
          ))}
          <span className="ml-auto flex items-center gap-2 text-[13px] font-bold text-zinc-500">
            <svg width="14" height="14" aria-hidden="true">
              <defs>
                <pattern id="bsp-hatch-legend" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="5" stroke="#a1a1aa" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="14" height="14" fill="url(#bsp-hatch-legend)" stroke="#a1a1aa" />
            </svg>
            thừa
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden p-3">
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2 text-zinc-500">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : error ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>
          ) : plan ? (
            <div className="grid h-full min-h-0 grid-cols-1 gap-3 xl:grid-cols-[minmax(520px,1fr)_minmax(560px,1.4fr)]">
              <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-red-200 bg-white shadow-sm">
                <div className="flex items-center gap-2 border-b border-red-100 bg-red-50 px-3 py-2">
                  <span className="rounded-md bg-[#ef1b2d] px-2.5 py-1 text-[13px] font-black uppercase tracking-wider text-white">Đích</span>
                  <span className="text-sm font-bold text-red-800">{jobs.length} dòng cần cắt</span>
                </div>
                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="w-full min-w-[720px] border-collapse">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className={`${thClass} w-10`} rowSpan={2}>#</th>
                        <th className={thClass} rowSpan={2}>Tấm đích</th>
                        <th className={thClass} rowSpan={2}>Tên SP</th>
                        <th className={thClass} rowSpan={2}>Khổ × Dài</th>
                        <th className={thClass} rowSpan={2}>Cần</th>
                        <th className={thClass} colSpan={2} style={{ textAlign: 'center' }}>Số lượng</th>
                        <th className={thClass} rowSpan={2}>Tấm</th>
                        <th className={thClass} rowSpan={2}>TT</th>
                      </tr>
                      <tr>
                        <th className={thClass}>Theo m dài</th>
                        <th className={thClass}>Theo m2</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobs.map(job => {
                        const line = plan.lines.find(item => item.lineKey === job.lineKey);
                        if (!line) return null;
                        const tl = parseMeterInput(job.target.length) || 0;
                        const tw = parseMeterInput(job.target.width)
                          || plan.groups.flatMap(group => group.pieces).find(piece => piece.lineKey === job.lineKey)?.w
                          || 0;
                        const invalid = line.invalid || !(tl > 0);
                        const color = lineColor(job.no);
                        const ok = !invalid && line.missing === 0;
                        const m = line.needed * tl;
                        const m2 = line.needed * tw * tl;
                        const scale = Math.min(TARGET_MAX_W / Math.max(tl, 0.01), TARGET_MAX_H / Math.max(tw || 1, 0.01));
                        const sheetNos = plan.groups
                          .map((group, index) => ({ index, n: group.perLine[job.lineKey] || 0 }))
                          .filter(item => item.n > 0);
                        const tenSp = String(job.target.productionName || '').trim() || String(job.target.originCode || '').trim();
                        const maGoc = String(job.target.originCode || '').trim();
                        return (
                          <tr key={job.lineKey} className={ok ? 'bg-white' : 'bg-red-50/50'}>
                            <td className={`${tdClass} font-black text-zinc-500`}>
                              <span className="rounded px-1.5 py-0.5 text-zinc-800" style={{ background: color.fill, border: `1px solid ${color.stroke}` }}>{job.no}</span>
                            </td>
                            <td className={tdClass}>
                              {invalid ? <span className="text-zinc-400">—</span> : (
                                <SheetDiagram sw={tw || 1} sl={tl} scale={scale} stroke={color.stroke} hatch={false}
                                  pieces={[{ x: 0, y: 0, l: tl, w: tw || 1, ...color, label: String(job.no) }]} />
                              )}
                            </td>
                            <td className={`${tdClass} min-w-[180px] max-w-[240px]`}>
                              {tenSp ? (
                                <>
                                  <p className="break-words font-bold text-zinc-900" title={tenSp}>{tenSp}</p>
                                  {maGoc && maGoc !== tenSp ? <p className="mt-0.5 break-words text-[13px] font-semibold text-zinc-400" title={`Mã gốc ${maGoc}`}>{maGoc}</p> : null}
                                </>
                              ) : (
                                <span className="text-zinc-400">—</span>
                              )}
                            </td>
                            <td className={`${tdClass} whitespace-nowrap font-bold tabular-nums`}>
                              {invalid ? '—' : `${tw ? fmt(tw) : 'giữ khổ'} × ${fmt(tl)} m`}
                            </td>
                            <td className={`${tdClass} whitespace-nowrap font-black text-[#ef1b2d]`}>{invalid ? '—' : `×${line.needed}`}</td>
                            <td className={`${tdClass} whitespace-nowrap font-bold tabular-nums text-zinc-800`}>{invalid ? '—' : `${fmt(m)} m`}</td>
                            <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{invalid || !tw ? '—' : `${fmt(m2)} m²`}</td>
                            <td className={tdClass}>
                              <div className="flex flex-wrap gap-1">
                                {sheetNos.map(item => (
                                  <span key={item.index} className="rounded-full border border-sky-200 bg-sky-50 px-2 text-[12px] font-black leading-5 text-sky-800">
                                    #{item.index + 1}{item.n > 1 ? ` ×${item.n}` : ''}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className={tdClass}>
                              {invalid ? (
                                <AlertTriangle className="h-4 w-4 text-zinc-400" />
                              ) : ok ? (
                                <Check className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-black text-red-700">
                                  <AlertTriangle className="h-4 w-4" />
                                  {line.covered === 0 ? 'Không có tồn' : `Thiếu ${line.missing}`}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-sky-200 bg-white shadow-sm">
                <div className="flex items-center gap-2 border-b border-sky-100 bg-sky-50 px-3 py-2">
                  <span className="rounded-md bg-sky-600 px-2.5 py-1 text-[13px] font-black uppercase tracking-wider text-white">Nguồn</span>
                  <span className="text-sm font-bold text-sky-900">{plan.sheets} tấm · theo từng mã Đích</span>
                </div>
                <div className="min-h-0 flex-1 overflow-auto">
                  {plan.groups.length === 0 ? (
                    <p className="p-6 text-center text-sm font-bold text-zinc-400">Không có tấm tồn nào khớp</p>
                  ) : (
                    <div className="space-y-3 p-2">
                      {jobs.map(job => {
                        const line = plan.lines.find(item => item.lineKey === job.lineKey);
                        const groupsForJob = plan.groups
                          .map((group, index) => ({ group, index }))
                          .filter(item => (item.group.perLine[job.lineKey] || 0) > 0);
                        const color = lineColor(job.no);
                        const tenSp = String(job.target.productionName || '').trim() || String(job.target.originCode || '').trim();
                        const maGoc = String(job.target.originCode || '').trim();
                        return (
                          <div key={job.lineKey} className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
                            <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 bg-zinc-50 px-3 py-2">
                              <span className="rounded px-2 py-0.5 text-[13px] font-black text-zinc-800" style={{ background: color.fill, border: `1px solid ${color.stroke}` }}>
                                #{job.no}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[15px] font-black text-zinc-900" title={tenSp || maGoc}>{tenSp || maGoc || `Dòng ${job.no}`}</p>
                                {maGoc && maGoc !== tenSp ? <p className="truncate font-mono text-[13px] font-bold text-zinc-500">{maGoc}</p> : null}
                              </div>
                              <span className="text-[13px] font-bold text-zinc-500">
                                {groupsForJob.length === 0
                                  ? (line?.invalid ? 'Thiếu thông số' : 'Chưa có nguồn')
                                  : `${groupsForJob.reduce((sum, item) => sum + item.group.count, 0)} tấm nguồn`}
                              </span>
                            </div>
                            {groupsForJob.length === 0 ? (
                              <p className="px-3 py-4 text-center text-sm font-semibold text-zinc-400">Không có tấm nguồn cho mã này</p>
                            ) : (
                              <table className="w-full min-w-[820px] border-collapse">
                                <thead>
                                  <tr>
                                    <th className={`${thClass} w-10`}>#</th>
                                    <th className={thClass}>Sơ đồ cắt</th>
                                    <th className={thClass}>Tên SP / Kho nguồn</th>
                                    <th className={thClass}>Tấm nguồn</th>
                                    <th className={thClass}>Tồn</th>
                                    <th className={thClass}>Xuất</th>
                                    <th className={thClass}>Thừa</th>
                                    <th className={thClass}>Tồn lại</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {groupsForJob.map(({ group, index }) => {
                                    const style = TIER_STYLE[group.tier];
                                    const stock = stockOf(group);
                                    const piecesForJob = group.perLine[job.lineKey] || 0;
                                    const usedM = group.count * group.mother.l1;
                                    const usedM2 = group.count * group.mother.a1;
                                    const remainSl = Math.max(0, stock.sl - group.count);
                                    const scale = Math.min(MAX_W / Math.max(group.length, 0.01), MAX_H / Math.max(group.width, 0.01));
                                    const diagramPieces: DiagramPiece[] = group.pieces
                                      .filter(piece => piece.lineKey === job.lineKey)
                                      .map(piece => ({
                                        x: piece.x, y: piece.y, l: piece.l, w: piece.w,
                                        ...lineColor(job.no), label: String(job.no)
                                      }));
                                    // Giữ miếng dòng khác mờ để thấy bố cục tấm khi gộp.
                                    const otherPieces: DiagramPiece[] = group.pieces
                                      .filter(piece => piece.lineKey !== job.lineKey)
                                      .map(piece => {
                                        const no = jobNo(piece.lineKey);
                                        const other = lineColor(no);
                                        return { x: piece.x, y: piece.y, l: piece.l, w: piece.w, fill: '#e4e4e7', stroke: other.stroke, label: String(no) };
                                      });
                                    return (
                                      <tr key={`${job.lineKey}:${group.key}:${index}`} className="bg-white">
                                        <td className={`${tdClass} font-black text-zinc-500`}>{index + 1}</td>
                                        <td className={tdClass}>
                                          <div className="flex flex-col items-start gap-1">
                                            <SheetDiagram
                                              sw={group.width}
                                              sl={group.length}
                                              pieces={[...otherPieces, ...diagramPieces]}
                                              scale={scale}
                                              stroke={style.stroke}
                                            />
                                            <div className="flex flex-wrap items-center gap-1">
                                              <span className={`rounded-full border px-2 text-[12px] font-black leading-5 ${style.chip}`}>{style.glyph} {style.label}</span>
                                              <span className="rounded px-2 text-[12px] font-black leading-5 text-zinc-800" style={{ background: color.fill, border: `1px solid ${color.stroke}` }}>
                                                {job.no}{piecesForJob > 1 ? ` ×${piecesForJob}` : ''}
                                              </span>
                                            </div>
                                          </div>
                                        </td>
                                        <td className={`${tdClass} min-w-[180px]`}>
                                          <p className="truncate font-black text-zinc-900" title={String(group.row.ten_sp || '')}>
                                            {String(group.row.ten_sp || '—')}
                                          </p>
                                          <p className="truncate font-mono text-[13px] font-bold text-zinc-600" title={String(group.row.ma_sp || '')}>
                                            {String(group.row.ma_sp || '—')}
                                          </p>
                                          <p className="text-[13px] font-bold text-violet-700" title="Ngày nhập kho của lô cũ nhất còn tồn">
                                            {group.ngayNhapCu ? `Nhập ${formatDateVN(group.ngayNhapCu)}` : 'Nhập: tồn đầu'}
                                          </p>
                                          <p className="truncate text-[13px] font-semibold text-zinc-400">{String(group.row.ten_kho || '—')}</p>
                                        </td>
                                        <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                                          <div className="font-bold text-zinc-800">{fmt(group.width)} × {fmt(group.length)} m</div>
                                          <div className="text-[13px] font-semibold text-zinc-500">{fmt(group.mother.a1)} m²</div>
                                        </td>
                                        <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                                          <div className="font-black text-zinc-900">{fmt(stock.sl)} tấm</div>
                                          <div className="text-[13px] font-semibold text-zinc-500">{fmt(stock.m)} m · {fmt(stock.m2)} m²</div>
                                        </td>
                                        <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                                          <div className="font-black text-sky-800">{group.count} tấm</div>
                                          <div className="text-[13px] font-semibold text-zinc-500">{fmt(usedM)} m · {fmt(usedM2)} m²</div>
                                        </td>
                                        <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                                          {group.wasteM2PerSheet > 0
                                            ? <span className="font-bold text-amber-700">{fmt(group.wasteM2PerSheet * group.count)} m²</span>
                                            : <span className="text-zinc-400">—</span>}
                                        </td>
                                        <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                                          <div className="font-black text-emerald-800">{fmt(remainSl)} tấm</div>
                                          <div className="text-[13px] font-semibold text-zinc-500">{fmt(remainSl * group.mother.l1)} m · {fmt(remainSl * group.mother.a1)} m²</div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 bg-white px-4 py-3">
          <label className="mr-auto flex cursor-pointer items-center gap-2 text-sm font-extrabold text-zinc-700">
            <input type="checkbox" checked={merge} onChange={event => setMerge(event.target.checked)} className="h-4 w-4 accent-[#ef1b2d]" />
            Gộp nhiều mã lên cùng một tấm (ít tấm nhất)
          </label>
          <button type="button" onClick={onClose}
            className="h-11 rounded-lg border border-zinc-200 px-4 text-[15px] font-extrabold text-zinc-700 hover:bg-zinc-50">
            Đóng
          </button>
          <button type="button" onClick={apply} disabled={!canApply}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-5 text-[15px] font-extrabold text-white shadow-sm hover:bg-red-700 disabled:opacity-40">
            <Check className="h-4 w-4" /> Áp dụng
          </button>
        </div>
      </div>
    </div>
  );
}
