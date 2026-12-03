import { formatDateVN } from '../so-che-do-may';
import {
  catLeConQty,
  normalizeDoLiLabel,
  parseMeterLabel,
  type CatLeKieu,
  type CatLeSanPhamLine
} from './logic';
import {
  CAT_LE_STOCK_KINDS,
  catLePiece,
  catLeStockKey,
  catLeStockQty,
  type CatLeStockActions,
  type CatLeStockKind
} from './stockActions';

export interface RollCutSegmentInput {
  lengthM: number;
  qty: number;
  kind?: 'requested' | 'surplus_cut';
  label?: string;
}

export interface RollMeterSegment {
  lengthM: number;
  qty: number;
  unit: string;
  kind: 'requested' | 'surplus_cut' | 'remnant';
  label: string;
}

export interface RollMeterSummaryResult {
  status: 'ok' | 'missing_length' | 'overflow' | 'non_linear';
  linearMeterApplicable: boolean;
  rollCount: number;
  sourceLengthPerRoll: number | null;
  totalSourceMeters: number | null;
  requestedCutMeters: number | null;
  surplusCutMeters: number | null;
  totalCutMeters: number | null;
  perRollCutMeters: number | null;
  perRollRemainingMeters: number | null;
  totalRemainingMeters: number | null;
  overflowMeters: number;
  conserved: boolean;
  segments: RollMeterSegment[];
  xuatKhacNote: string;
  warningMessage: string;
}

export interface CatLePostedActionInfo {
  kind: CatLeStockKind;
  label: string;
  maPhieu: string;
  kho: string;
  nguoiLap: string;
  at: string;
}

export interface CatLeRemnantPieceSummary {
  kind: 'cat_2' | 'cat_3';
  label: string;
  code: string;
  name: string;
  widthM: number | null;
  lengthM: number | null;
  qty: number;
  kgPerUnit: number;
  m2PerUnit: number;
}

export interface CatLeLineMeterSummary {
  lineIndex: number;
  kieuCat: CatLeKieu;
  keptIdentical: boolean;
  dataMode: 'planned' | 'partial_actual' | 'actual';
  dataModeLabel: string;
  postedActions: CatLePostedActionInfo[];
  pendingKinds: CatLeStockKind[];
  sourceCode: string;
  sourceName: string;
  unit: string;
  sourceQty: number;
  sourceWidthM: number | null;
  sourceLengthM: number | null;
  cutWidthM: number | null;
  cutLengthM: number | null;
  piecesPerSource: number;
  slCat: number;
  slDu: number;
  slRa: number;
  remnantPieces: CatLeRemnantPieceSummary[];
  meter: RollMeterSummaryResult;
  areaAndWeight: {
    inM2: number;
    outM2: number;
    m2Conserved: boolean;
    inKg: number;
    outKg: number;
    kgConserved: boolean;
    thicknessChanged: boolean;
    manualWeight: boolean;
    note: string;
  };
  xuatKhacRow: {
    ngayText: string;
    dienGiai: string;
    sanPham: string;
    dvt: string;
    soLuong: number;
    m2: number;
    trongLuongKg: number;
    ghiChu: string;
  };
}

const EPS = 1e-6;

export function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Math.sign(value) * 1e-12) * 1000) / 1000;
}

export function formatMeterNumber(value: number): string {
  const rounded = round3(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function stockKindLabel(kind: CatLeStockKind, hasCat3: boolean): string {
  if (kind === 'nguon') return 'Xuất nguồn';
  if (kind === 'cat_1') return 'Nhập TP cắt';
  if (kind === 'cat_du') return 'Nhập cắt dư';
  if (kind === 'cat_2') return hasCat3 ? 'Nhập còn lại 1' : 'Nhập còn lại';
  return 'Nhập còn lại 2';
}

function formatSegmentNotePart(seg: RollMeterSegment): string {
  const unitLower = seg.unit.trim().toLocaleLowerCase('vi') || 'tấm';
  const lenText = `${formatMeterNumber(seg.lengthM)}m`;
  const qtyText = `${formatMeterNumber(seg.qty)} ${unitLower}`;
  if (seg.kind === 'surplus_cut') {
    return `${lenText} (cắt dư) = ${qtyText}`;
  }
  if (seg.kind === 'remnant') {
    return `Còn lại ${lenText} = ${qtyText}`;
  }
  return `${lenText} = ${qtyText}`;
}

/**
 * Tính dòng tổng hợp số mét cắt và còn lại cuộn gốc cho 1 dòng nguồn cắt theo chiều dài.
 * Không tự gộp nhiều dòng lệnh độc lập thành 1 cuộn vật lý.
 */
export function computeRollMeterSummary(args: {
  sourceLengthM: number | null | undefined;
  rollCount: number | null | undefined;
  unit?: string;
  remnantUnit?: string;
  segments: RollCutSegmentInput[];
}): RollMeterSummaryResult {
  const unit = String(args.unit || 'tấm').trim() || 'tấm';
  const remnantUnit = String(args.remnantUnit || unit).trim() || unit;
  const sourceLength = Number(args.sourceLengthM);
  const rollCount = Number(args.rollCount);

  if (!Number.isFinite(sourceLength) || sourceLength <= 0) {
    return {
      status: 'missing_length',
      linearMeterApplicable: false,
      rollCount: Number.isFinite(rollCount) && rollCount > 0 ? round3(rollCount) : 0,
      sourceLengthPerRoll: null,
      totalSourceMeters: null,
      requestedCutMeters: null,
      surplusCutMeters: null,
      totalCutMeters: null,
      perRollCutMeters: null,
      perRollRemainingMeters: null,
      totalRemainingMeters: null,
      overflowMeters: 0,
      conserved: false,
      segments: [],
      xuatKhacNote: '',
      warningMessage:
        'Thiếu chiều dài (m) của sản phẩm nguồn — chưa thể tính tổng mét cắt và còn lại cuộn gốc.'
    };
  }

  if (!Number.isFinite(rollCount) || rollCount <= 0) {
    return {
      status: 'missing_length',
      linearMeterApplicable: false,
      rollCount: 0,
      sourceLengthPerRoll: round3(sourceLength),
      totalSourceMeters: null,
      requestedCutMeters: null,
      surplusCutMeters: null,
      totalCutMeters: null,
      perRollCutMeters: null,
      perRollRemainingMeters: null,
      totalRemainingMeters: null,
      overflowMeters: 0,
      conserved: false,
      segments: [],
      xuatKhacNote: '',
      warningMessage: 'Thiếu số lượng nguồn (cuộn/tấm) — chưa thể tính tổng mét cắt.'
    };
  }

  const normalizedSegments: RollMeterSegment[] = [];
  let requestedRaw = 0;
  let surplusRaw = 0;

  for (const seg of args.segments) {
    const qty = Number(seg.qty);
    const len = Number(seg.lengthM);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    if (!Number.isFinite(len) || len <= 0) {
      return {
        status: 'missing_length',
        linearMeterApplicable: false,
        rollCount: round3(rollCount),
        sourceLengthPerRoll: round3(sourceLength),
        totalSourceMeters: round3(sourceLength * rollCount),
        requestedCutMeters: null,
        surplusCutMeters: null,
        totalCutMeters: null,
        perRollCutMeters: null,
        perRollRemainingMeters: null,
        totalRemainingMeters: null,
        overflowMeters: 0,
        conserved: false,
        segments: [],
        xuatKhacNote: '',
        warningMessage: 'Thiếu chiều dài (m) của đoạn cắt — chưa thể tính tổng mét cắt.'
      };
    }
    const kind = seg.kind === 'surplus_cut' ? 'surplus_cut' : 'requested';
    if (kind === 'surplus_cut') surplusRaw += len * qty;
    else requestedRaw += len * qty;

    normalizedSegments.push({
      lengthM: round3(len),
      qty: round3(qty),
      unit,
      kind,
      label: seg.label || (kind === 'surplus_cut' ? 'Cắt dư' : 'Cắt theo đơn')
    });
  }

  if (normalizedSegments.length === 0) {
    return {
      status: 'missing_length',
      linearMeterApplicable: false,
      rollCount: round3(rollCount),
      sourceLengthPerRoll: round3(sourceLength),
      totalSourceMeters: round3(sourceLength * rollCount),
      requestedCutMeters: null,
      surplusCutMeters: null,
      totalCutMeters: null,
      perRollCutMeters: null,
      perRollRemainingMeters: null,
      totalRemainingMeters: null,
      overflowMeters: 0,
      conserved: false,
      segments: [],
      xuatKhacNote: '',
      warningMessage: 'Chưa có đoạn cắt hợp lệ để tính tổng mét.'
    };
  }

  const rawTotalSource = sourceLength * rollCount;
  const totalSourceMeters = round3(rawTotalSource);
  const totalCutRaw = requestedRaw + surplusRaw;
  const requestedCutMeters = round3(requestedRaw);
  const surplusCutMeters = round3(surplusRaw);
  const totalCutMeters = round3(totalCutRaw);
  const perRollCutMeters = round3(totalCutRaw / rollCount);

  if (totalCutRaw > rawTotalSource + EPS) {
    const overflowMeters = round3(totalCutRaw - rawTotalSource);
    const noteParts = normalizedSegments.map(formatSegmentNotePart);
    return {
      status: 'overflow',
      linearMeterApplicable: true,
      rollCount: round3(rollCount),
      sourceLengthPerRoll: round3(sourceLength),
      totalSourceMeters,
      requestedCutMeters,
      surplusCutMeters,
      totalCutMeters,
      perRollCutMeters,
      perRollRemainingMeters: null,
      totalRemainingMeters: null,
      overflowMeters,
      conserved: false,
      segments: normalizedSegments,
      xuatKhacNote: noteParts.join(' ; '),
      warningMessage: `Tổng mét cắt (${formatMeterNumber(totalCutMeters)}m) vượt chiều dài nguồn (${formatMeterNumber(totalSourceMeters)}m) ${formatMeterNumber(overflowMeters)}m.`
    };
  }

  const totalRemainingMeters = Math.max(0, round3(rawTotalSource - totalCutRaw));
  const perRollRemainingMeters = Math.max(0, round3(sourceLength - totalCutRaw / rollCount));
  const conserved = Math.abs(totalCutMeters + totalRemainingMeters - totalSourceMeters) <= 0.002;

  const segmentsWithRemnant = [...normalizedSegments];
  if (perRollRemainingMeters > EPS) {
    segmentsWithRemnant.push({
      lengthM: perRollRemainingMeters,
      qty: round3(rollCount),
      unit: remnantUnit,
      kind: 'remnant',
      label: 'Còn lại cuộn gốc'
    });
  }

  const noteParts = segmentsWithRemnant.map(formatSegmentNotePart);

  return {
    status: 'ok',
    linearMeterApplicable: true,
    rollCount: round3(rollCount),
    sourceLengthPerRoll: round3(sourceLength),
    totalSourceMeters,
    requestedCutMeters,
    surplusCutMeters,
    totalCutMeters,
    perRollCutMeters,
    perRollRemainingMeters,
    totalRemainingMeters,
    overflowMeters: 0,
    conserved,
    segments: segmentsWithRemnant,
    xuatKhacNote: noteParts.join(' ; '),
    warningMessage: ''
  };
}

function resolvePieceDims(piece: { m2?: number; m_dai?: number; do_day_m?: string; do_dai_m?: string } | null | undefined): {
  widthM: number | null;
  lengthM: number | null;
} {
  if (!piece) return { widthM: null, lengthM: null };
  const lengthRaw = Number(piece.m_dai) || 0;
  const lengthM = lengthRaw > 0 ? round3(lengthRaw) : parseMeterLabel(piece.do_dai_m);
  const widthSpec = parseMeterLabel(piece.do_day_m);
  const area = Number(piece.m2) || 0;
  const widthInferred = area > 0 && lengthM && lengthM > 0 ? round3(area / lengthM) : null;
  const widthM = widthSpec ?? widthInferred;
  return { widthM, lengthM };
}

function buildNonLinearXuatKhacNote(
  kieuCat: CatLeKieu,
  cutWidthM: number | null,
  cutLengthM: number | null,
  slCat: number,
  slDu: number,
  unit: string,
  remnantPieces: CatLeRemnantPieceSummary[]
): string {
  const unitLower = unit.trim().toLocaleLowerCase('vi') || 'tấm';
  const dimText = (w: number | null, l: number | null) =>
    w && l ? `${formatMeterNumber(w)}m×${formatMeterNumber(l)}m` : l ? `${formatMeterNumber(l)}m` : w ? `khổ ${formatMeterNumber(w)}m` : '—';
  const parts: string[] = [];
  if (slCat > 0) {
    parts.push(`${dimText(cutWidthM, cutLengthM)} = ${formatMeterNumber(slCat)} ${unitLower}`);
  }
  if (slDu > 0) {
    parts.push(`${dimText(cutWidthM, cutLengthM)} (cắt dư) = ${formatMeterNumber(slDu)} ${unitLower}`);
  }
  for (const rem of remnantPieces) {
    parts.push(`${rem.label} ${dimText(rem.widthM, rem.lengthM)} = ${formatMeterNumber(rem.qty)} ${unitLower}`);
  }
  if (parts.length === 0) {
    return kieuCat === 'xe_kho' ? 'Xẻ khổ giữ chiều dài' : 'Cắt 2 chiều (khổ & dài)';
  }
  return parts.join(' ; ');
}

/**
 * Tổng hợp mét cắt / phần còn lại và đối soát diện tích-trọng lượng cho 1 dòng lệnh cắt lẻ.
 * Mỗi lần gọi chỉ xử lý đúng 1 dòng nguồn, không tự gộp nhiều dòng độc lập.
 */
export function summarizeCatLeLineMeters(
  line: CatLeSanPhamLine,
  options?: {
    lineIndex?: number;
    ngayCat?: string | null;
    trangThai?: string | null;
    khoActions?: CatLeStockActions | null;
  }
): CatLeLineMeterSummary {
  const lineIndex = options?.lineIndex ?? 0;
  const nguon = line.san_pham_nguon;
  const cat1 = line.san_pham_cat_1;
  const hasCat3 = Boolean(line.san_pham_cat_3);
  const actions = options?.khoActions || {};

  const postedActions: CatLePostedActionInfo[] = [];
  const pendingKinds: CatLeStockKind[] = [];
  let applicableKinds = 0;

  for (const kind of CAT_LE_STOCK_KINDS) {
    if (!catLePiece(line, kind)) continue;
    applicableKinds += 1;
    const key = catLeStockKey(lineIndex, kind);
    const posted = actions[key];
    if (posted) {
      postedActions.push({
        kind,
        label: stockKindLabel(kind, hasCat3),
        maPhieu: posted.ma_phieu,
        kho: posted.kho,
        nguoiLap: String(posted.nguoi_lap || '').trim(),
        at: String(posted.at || '').trim()
      });
    } else {
      pendingKinds.push(kind);
    }
  }

  const trangThai = String(options?.trangThai || '').trim();
  const dataMode: CatLeLineMeterSummary['dataMode'] =
    postedActions.length > 0 && pendingKinds.length === 0
      ? 'actual'
      : postedActions.length > 0
        ? 'partial_actual'
        : trangThai === 'hoan_thanh' && Object.keys(actions).length > 0
          ? 'actual'
          : 'planned';

  const dataModeLabel =
    dataMode === 'actual'
      ? 'Thực tế · Đã ghi sổ kho'
      : dataMode === 'partial_actual'
        ? `Thực tế một phần (${postedActions.length}/${applicableKinds} phiếu)`
        : 'Dự kiến · Chưa ghi sổ kho';

  const sourceDims = resolvePieceDims(nguon);
  const cutDims = resolvePieceDims(cat1);
  const sourceQty = round3(Number(nguon.so_luong) || 0);
  const slRa = round3(catLeConQty(line));
  const slCat = round3(catLeStockQty(line, 'cat_1'));
  const slDu = round3(catLeStockQty(line, 'cat_du'));
  const unit = String(nguon.don_vi || 'Tấm').trim() || 'Tấm';
  const cutUnit = String((cat1 as unknown as { don_vi?: string })?.don_vi || unit).trim() || unit;
  const piecesPerSource = Math.max(1, Math.floor(Number(line.so_con_mot_me) || 1));

  const sameWidth =
    sourceDims.widthM !== null &&
    cutDims.widthM !== null &&
    Math.abs(sourceDims.widthM - cutDims.widthM) <= EPS;
  const sameLength =
    sourceDims.lengthM !== null &&
    cutDims.lengthM !== null &&
    Math.abs(sourceDims.lengthM - cutDims.lengthM) <= EPS;
  const doLiNguon = normalizeDoLiLabel(nguon.do_li);
  const doLiCat = normalizeDoLiLabel(cat1.do_li);
  const thicknessChanged = Boolean(doLiNguon && doLiCat && doLiNguon !== doLiCat);
  const keptIdentical =
    sameWidth &&
    sameLength &&
    !thicknessChanged &&
    !line.san_pham_cat_2 &&
    !line.san_pham_cat_3;

  let kieuCat: CatLeKieu = line.kieu_cat || 'cat_tam';
  if (
    kieuCat === 'cat_tam' &&
    sourceDims.widthM !== null &&
    cutDims.widthM !== null &&
    Math.abs(sourceDims.widthM - cutDims.widthM) > EPS
  ) {
    kieuCat = sameLength ? 'xe_kho' : 'ca_hai';
  }

  const remnantPieces: CatLeRemnantPieceSummary[] = [];
  if (line.san_pham_cat_2) {
    const dims2 = resolvePieceDims(line.san_pham_cat_2);
    remnantPieces.push({
      kind: 'cat_2',
      label: hasCat3 ? 'Còn lại 1 (dải khổ)' : 'Còn lại',
      code: String(line.san_pham_cat_2.ma_amis || nguon.ma_sp || '').trim(),
      name: String(line.san_pham_cat_2.ten_sp || '').trim(),
      widthM: dims2.widthM,
      lengthM: dims2.lengthM,
      qty: sourceQty,
      kgPerUnit: round3(Number(line.san_pham_cat_2.kg) || 0),
      m2PerUnit: round3(Number(line.san_pham_cat_2.m2) || 0)
    });
  }
  if (line.san_pham_cat_3) {
    const dims3 = resolvePieceDims(line.san_pham_cat_3);
    remnantPieces.push({
      kind: 'cat_3',
      label: 'Còn lại 2 (đuôi dài)',
      code: String(line.san_pham_cat_3.ma_amis || nguon.ma_sp || '').trim(),
      name: String(line.san_pham_cat_3.ten_sp || '').trim(),
      widthM: dims3.widthM,
      lengthM: dims3.lengthM,
      qty: sourceQty,
      kgPerUnit: round3(Number(line.san_pham_cat_3.kg) || 0),
      m2PerUnit: round3(Number(line.san_pham_cat_3.m2) || 0)
    });
  }

  let meter: RollMeterSummaryResult;
  if (kieuCat === 'xe_kho' || kieuCat === 'ca_hai') {
    const totalSourceMeters =
      sourceDims.lengthM && sourceQty > 0 ? round3(sourceDims.lengthM * sourceQty) : null;
    const noteText = buildNonLinearXuatKhacNote(
      kieuCat,
      cutDims.widthM,
      cutDims.lengthM,
      slCat,
      slDu,
      cutUnit,
      remnantPieces
    );
    meter = {
      status: 'non_linear',
      linearMeterApplicable: false,
      rollCount: sourceQty,
      sourceLengthPerRoll: sourceDims.lengthM,
      totalSourceMeters,
      requestedCutMeters: null,
      surplusCutMeters: null,
      totalCutMeters: null,
      perRollCutMeters: null,
      perRollRemainingMeters: null,
      totalRemainingMeters: null,
      overflowMeters: 0,
      conserved: false,
      segments: [],
      xuatKhacNote: noteText,
      warningMessage:
        kieuCat === 'xe_kho'
          ? 'Xẻ khổ giữ chiều dài: các dải song song trùng chiều dài nên không cộng tổng mét tuyến tính để đối soát — kiểm tra theo khổ × dài, m² và kg.'
          : 'Cắt cả 2 chiều (khổ & dài): sinh phần thừa 1 (w₁−w₂)×l₁ và phần thừa 2 w₂×(l₁−l₂) nên không dùng tổng mét tuyến tính — kiểm tra theo khổ × dài, m² và kg.'
    };
  } else {
    const segments: RollCutSegmentInput[] = [];
    if (slCat > 0) {
      segments.push({
        lengthM: cutDims.lengthM ?? 0,
        qty: slCat,
        kind: 'requested',
        label: 'Cắt theo đơn'
      });
    }
    if (slDu > 0) {
      segments.push({
        lengthM: cutDims.lengthM ?? 0,
        qty: slDu,
        kind: 'surplus_cut',
        label: 'Cắt dư'
      });
    }
    meter = computeRollMeterSummary({
      sourceLengthM: sourceDims.lengthM,
      rollCount: sourceQty,
      unit: cutUnit,
      remnantUnit: unit,
      segments
    });
  }

  const inM2 = round3((Number(nguon.m2) || 0) * sourceQty);
  const outM2 = round3(
    (Number(cat1.m2) || 0) * slRa +
      (line.san_pham_cat_2 ? (Number(line.san_pham_cat_2.m2) || 0) * sourceQty : 0) +
      (line.san_pham_cat_3 ? (Number(line.san_pham_cat_3.m2) || 0) * sourceQty : 0)
  );
  const m2Conserved = inM2 > 0 && outM2 > 0 && Math.abs(inM2 - outM2) <= 0.05;

  const inKg = round3((Number(nguon.kg) || 0) * sourceQty);
  const outKg = round3(
    (Number(cat1.kg) || 0) * slRa +
      (line.san_pham_cat_2 ? (Number(line.san_pham_cat_2.kg) || 0) * sourceQty : 0) +
      (line.san_pham_cat_3 ? (Number(line.san_pham_cat_3.kg) || 0) * sourceQty : 0)
  );
  const manualWeight = Boolean(line.tong_kg && Number(String(line.tong_kg).replace(',', '.')) > 0);
  const kgConserved = !thicknessChanged && !manualWeight && inKg > 0 && outKg > 0 && Math.abs(inKg - outKg) <= 0.05;

  const areaWeightNote = thicknessChanged
    ? `Đổi độ li (${doLiNguon} → ${doLiCat}): không mặc định bảo toàn trọng lượng kg.`
    : manualWeight
      ? 'Có trọng lượng nhập/cân tay: đối chiếu thực tế riêng với phiếu cân.'
      : inM2 > 0 && outM2 > 0
        ? m2Conserved
          ? 'Bảo toàn diện tích m² trước và sau cắt.'
          : `Chênh lệch diện tích ${formatMeterNumber(round3(outM2 - inM2))} m² — kiểm tra lại quy cách.`
        : 'Chưa đủ hệ số m² nguồn để đối soát.';

  const sourceCode = String(nguon.ma_amis || nguon.ma_sp || '').trim();
  const sourceName = String(nguon.ten_sp || '').trim();
  const ngayRaw = String(options?.ngayCat || '').slice(0, 10);
  const ngayText = ngayRaw ? formatDateVN(ngayRaw) : '—';

  return {
    lineIndex,
    kieuCat,
    keptIdentical,
    dataMode,
    dataModeLabel,
    postedActions,
    pendingKinds,
    sourceCode,
    sourceName,
    unit,
    sourceQty,
    sourceWidthM: sourceDims.widthM,
    sourceLengthM: sourceDims.lengthM,
    cutWidthM: cutDims.widthM,
    cutLengthM: cutDims.lengthM,
    piecesPerSource,
    slCat,
    slDu,
    slRa,
    remnantPieces,
    meter,
    areaAndWeight: {
      inM2,
      outM2,
      m2Conserved,
      inKg,
      outKg,
      kgConserved,
      thicknessChanged,
      manualWeight,
      note: areaWeightNote
    },
    xuatKhacRow: {
      ngayText,
      dienGiai: 'Xuất hàng cắt lẻ',
      sanPham: sourceName || sourceCode || '—',
      dvt: unit,
      soLuong: sourceQty,
      m2: inM2,
      trongLuongKg: inKg,
      ghiChu: meter.xuatKhacNote || String(line.ghi_chu || '').trim()
    }
  };
}
