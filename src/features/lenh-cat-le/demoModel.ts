import { parseLocalizedNumber } from '../../utils';
import {
  normalizeDoLiLabel,
  parseMeterInput,
  parseMeterLabel,
  type CatLeKieu,
  type CatLeMother,
  type CatLeResult,
  type CatLeSanPhamLine
} from './logic';
import { summarizeCatLeLineMeters, type CatLeLineMeterSummary } from './meterSummary';
import {
  CAT_LE_STOCK_KINDS,
  catLePiece,
  catLeStockKey,
  catLeStockQty,
  type CatLeStockActions,
  type CatLeStockKind
} from './stockActions';

export type DemoPieceKind = 'finished' | 'surplus_cut' | 'remnant_1' | 'remnant_2';
export type DemoSheetMode = 'standard' | 'last';

export interface CatLeDemoChecklistItem {
  key: 'source' | 'length' | 'width' | 'qty' | 'weight';
  label: string;
  status: 'ok' | 'missing' | 'error';
  detail: string;
}

export interface CatLeDemoSourcePreview {
  code: string;
  productionName: string;
  widthM: number;
  lengthM: number;
  widthKnown: boolean;
  areaM2: number;
  kgPerUnit: number;
  doLi: string;
  unit: string;
}

export interface DemoRectPiece {
  id: string;
  kind: DemoPieceKind;
  shortLabel: string;
  roleLabel: string;
  x: number;
  y: number;
  lengthM: number;
  widthM: number;
  widthKnown: boolean;
  areaM2: number;
  kg: number;
  doLi: string;
  code: string;
  productionName: string;
  explodeDx: number;
  explodeDy: number;
}

export interface DemoCutLine {
  id: string;
  order: number;
  axis: 'vertical' | 'horizontal';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  measureText: string;
}

export interface DemoSummaryGroup {
  kind: 'source' | DemoPieceKind;
  label: string;
  code: string;
  productionName: string;
  specText: string;
  qty: number;
  unit: string;
  kgPerUnit: number;
  totalKg: number;
  m2PerUnit: number;
  totalM2: number;
}

export interface CatLeDemoLineInput {
  amisCode: string;
  productionName: string;
  productName: string;
  unit: string;
  mDaiText: string;
  khoRongText: string;
  doLiDmText: string;
  conCanText: string;
  orderCode: string;
  region?: 'slBac' | 'slTrung' | 'slNam' | '';
  tongKgText?: string;
}

export interface CatLeDemoPreviewInput {
  mother: CatLeMother | null;
  nhomVthh: string;
  w2: number | null;
  l2: number | null;
  qty: number;
  pieces: number;
  result: CatLeResult | null;
  error: string;
}

export type CatLeDemoModel =
  | {
      ready: false;
      title: string;
      subtitle: string;
      summaryMessage: string;
      sourcePreview: CatLeDemoSourcePreview | null;
      checklist: CatLeDemoChecklistItem[];
      tips: string[];
    }
  | {
      ready: true;
      kieuCat: CatLeKieu;
      keptIdentical: boolean;
      cutModeLabel: string;
      unit: string;
      source: {
        widthM: number;
        lengthM: number;
        widthKnown: boolean;
        areaM2: number;
        kgPerUnit: number;
        qty: number;
        doLi: string;
        code: string;
        productionName: string;
        productName: string;
      };
      target: {
        widthM: number;
        lengthM: number;
        doLi: string;
        piecesPerSheet: number;
        slRa: number;
        slCat: number;
        slDu: number;
        slThua1: number;
        slThua2: number;
      };
      hasDistinctLastSheet: boolean;
      activeSheetMode: DemoSheetMode;
      pieces: DemoRectPiece[];
      cuts: DemoCutLine[];
      groups: DemoSummaryGroup[];
      conservation: {
        totalInM2: number;
        totalOutM2: number;
        totalInKg: number;
        totalOutKg: number;
        thicknessChanged: boolean;
      };
    };

const EPS = 1e-6;

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function fmtNum(value: number): string {
  const rounded = round3(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function changedCode(sourceCode: string, nextCode?: string | null): string {
  const next = String(nextCode || '').trim();
  const source = String(sourceCode || '').trim();
  if (!next || next.toLocaleLowerCase('vi') === source.toLocaleLowerCase('vi')) {
    return source || next;
  }
  return next;
}

function formatSpec(widthM: number, lengthM: number, widthKnown: boolean, doLi?: string): string {
  const dims = widthKnown ? `${fmtNum(widthM)}m × ${fmtNum(lengthM)}m` : `Dài ${fmtNum(lengthM)}m`;
  return doLi ? `${dims} · ${doLi}` : dims;
}

function buildNotReadyModel(
  line: CatLeDemoLineInput,
  preview: CatLeDemoPreviewInput
): CatLeDemoModel {
  const mother = preview.mother;
  const motherW = mother && mother.l1 > 0 ? mother.a1 / mother.l1 : null;
  const motherL = mother && mother.l1 > 0 ? mother.l1 : null;
  const motherWidthKnown = Boolean(mother && String(mother.doDayM || '').trim());
  const unit = line.unit.trim() || mother?.donVi || 'Tấm';
  const sourcePreview: CatLeDemoSourcePreview | null =
    mother && motherL && motherW
      ? {
          code: line.amisCode.trim() || mother.maAmis || mother.maSp,
          productionName: mother.tenSp,
          widthM: round3(motherW),
          lengthM: round3(motherL),
          widthKnown: motherWidthKnown,
          areaM2: round3(mother.a1),
          kgPerUnit: round3(mother.kg1),
          doLi: mother.doLi,
          unit
        }
      : null;

  const sourceItem: CatLeDemoChecklistItem = !line.amisCode.trim()
    ? {
        key: 'source',
        label: '1. Mã AMIS nguồn *',
        status: 'missing',
        detail:
          'Chọn Mã AMIS nguồn * ở mục 1. SP nguồn hoặc bấm «Tự điền từ đơn hàng» để xác định kích thước tấm nguồn.'
      }
    : !mother || !motherL || !motherW
      ? {
          key: 'source',
          label: '1. Mã AMIS nguồn *',
          status: 'error',
          detail:
            preview.error ||
            'Chưa xác định được khổ rộng / chiều dài tấm nguồn — chọn đúng Mã AMIS nguồn * trong danh sách sản phẩm.'
        }
      : {
          key: 'source',
          label: '1. Mã AMIS nguồn *',
          status: 'ok',
          detail: `${mother.maAmis || mother.maSp} · ${
            motherWidthKnown
              ? `Nguồn ${fmtNum(motherW)}m × ${fmtNum(motherL)}m`
              : `Nguồn dài ${fmtNum(motherL)}m`
          }${mother.doLi ? ` · ${mother.doLi}` : ''}`
        };

  const l2 = parseMeterInput(line.mDaiText);
  const lengthItem: CatLeDemoChecklistItem =
    !l2 || l2 <= 0
      ? {
          key: 'length',
          label: 'Dài cắt (m) *',
          status: 'missing',
          detail: 'Nhập chiều dài cần cắt vào ô Dài cắt (m) * ở mục 2. SP đích.'
        }
      : motherL && l2 > motherL + 1e-9
        ? {
            key: 'length',
            label: 'Dài cắt (m) *',
            status: 'error',
            detail: `Dài cắt (${fmtNum(l2)}m) lớn hơn chiều dài tấm nguồn (${fmtNum(motherL)}m).`
          }
        : {
            key: 'length',
            label: 'Dài cắt (m) *',
            status: 'ok',
            detail: `Cắt dài ${fmtNum(l2)}m.`
          };

  const rawWidth = line.khoRongText.trim();
  const w2 = parseMeterInput(rawWidth);
  const widthItem: CatLeDemoChecklistItem = !rawWidth
    ? {
        key: 'width',
        label: 'Hạ khổ rộng (m)',
        status: 'ok',
        detail:
          motherW && motherWidthKnown
            ? `Giữ nguyên khổ nguồn (${fmtNum(motherW)}m).`
            : 'Giữ nguyên khổ tấm nguồn.'
      }
    : !w2 || w2 <= 0
      ? {
          key: 'width',
          label: 'Hạ khổ rộng (m)',
          status: 'error',
          detail: 'Hạ khổ rộng (m) phải là số lớn hơn 0.'
        }
      : motherW && w2 > motherW + 1e-9
        ? {
            key: 'width',
            label: 'Hạ khổ rộng (m)',
            status: 'error',
            detail: `Khổ mới (${fmtNum(w2)}m) lớn hơn khổ tấm nguồn (${fmtNum(motherW)}m).`
          }
        : {
            key: 'width',
            label: 'Hạ khổ rộng (m)',
            status: 'ok',
            detail: `Hạ khổ xuống ${fmtNum(w2)}m.`
          };

  const qtyVal = parseLocalizedNumber(line.conCanText);
  const qtyItem: CatLeDemoChecklistItem =
    line.region === ''
      ? {
          key: 'qty',
          label: 'Miền & Số lượng *',
          status: 'missing',
          detail: 'Dòng đang có nhiều miền — chọn lại ô Miền rồi nhập Số lượng * ở mục 2. SP đích.'
        }
      : !Number.isFinite(qtyVal) || qtyVal <= 0
        ? {
            key: 'qty',
            label: 'Số lượng *',
            status: 'missing',
            detail:
              'Chọn Miền và nhập số lượng thành phẩm cần cắt vào ô Số lượng * ở mục 2. SP đích.'
          }
        : {
            key: 'qty',
            label: 'Số lượng *',
            status: 'ok',
            detail: `Cần cắt ${fmtNum(qtyVal)} ${unit}.`
          };

  const weightItem: CatLeDemoChecklistItem | null =
    mother && !(mother.kg1 > 0)
      ? {
          key: 'weight',
          label: 'Tổng KG (nhập)',
          status: 'missing',
          detail:
            'Sản phẩm nguồn chưa có trọng lượng chuẩn trong danh mục — nhập Tổng KG (nhập) ở mục 2. SP đích để tính quy đổi kg.'
        }
      : null;

  return {
    ready: false,
    title: line.amisCode.trim() ? `Demo cắt lẻ · ${line.amisCode.trim()}` : 'Demo cắt lẻ',
    subtitle:
      line.productionName.trim() ||
      line.productName.trim() ||
      'Chưa đủ thông số để mô phỏng tấm nguồn và đường cắt',
    summaryMessage:
      preview.error || 'Điền đủ các mục còn thiếu bên dưới để xem sơ đồ khổ tấm trước và sau cắt.',
    sourcePreview,
    checklist: [sourceItem, lengthItem, widthItem, qtyItem, ...(weightItem ? [weightItem] : [])],
    tips: [
      'Dùng nút «Tự điền từ đơn hàng» để nạp tự động từ đơn cắt lẻ (có sẵn quy cách nguồn từ san_pham_mb cho miền Bắc).',
      'Nếu nhập tay: chọn Mã AMIS nguồn * ở phần 1, sau đó nhập Dài cắt (m) *, chọn Miền và nhập Số lượng * ở phần 2.'
    ]
  };
}

function cutModeLabelFor(result: CatLeResult): string {
  if (result.keptIdentical) return 'Giữ nguyên quy cách (không cắt)';
  if (result.kieuCat === 'doi_li') return 'Đổi độ li (giữ khổ & chiều dài)';
  if (result.kieuCat === 'xe_kho') return 'Xẻ khổ rộng (giữ chiều dài)';
  if (result.kieuCat === 'ca_hai') return 'Cắt cả 2 chiều (xẻ khổ & cắt dài)';
  return 'Cắt chiều dài (giữ khổ rộng)';
}

/**
 * Dựng dữ liệu hình học, đường cắt và bảng đối chiếu cho modal Xem demo
 * dựa hoàn toàn trên kết quả của computeCatLe / buildCatLeSanPhamLine.
 */
export function buildCatLeDemoModel(args: {
  line: CatLeDemoLineInput;
  preview: CatLeDemoPreviewInput;
  built: CatLeSanPhamLine | null;
  sheetMode?: DemoSheetMode;
}): CatLeDemoModel {
  const { line, preview, built } = args;
  if (!preview.mother || !preview.result || preview.error) {
    return buildNotReadyModel(line, preview);
  }

  const mother = preview.mother;
  const result = preview.result;
  const l1 = mother.l1;
  const w1 = mother.l1 > 0 ? mother.a1 / mother.l1 : 1;
  const w2 = preview.w2 && preview.w2 > 0 ? preview.w2 : w1;
  const l2 = preview.l2 && preview.l2 > 0 ? preview.l2 : l1;
  const widthKnown =
    Boolean(String(mother.doDayM || '').trim()) || Math.abs(w2 - w1) > 1e-9;

  const unit = line.unit.trim() || mother.donVi || 'Tấm';
  const sourceCode = line.amisCode.trim() || mother.maAmis || mother.maSp;
  const sourceProductionName = built?.san_pham_nguon.ten_sp || mother.tenSp;
  const sourceProductName = line.productName.trim() || mother.tenGoc || sourceProductionName;

  const xuatChinh = Math.max(1, Number(preview.qty) || 1);
  const piecesPerSheet = Math.max(1, Number(result.pieces) || 1);
  const slRa = built
    ? Number(built.so_luong_cat_1) || xuatChinh * piecesPerSheet
    : xuatChinh * piecesPerSheet;
  const slCan = parseLocalizedNumber(line.conCanText);
  const slCat = Number.isFinite(slCan) && slCan > 0 && slCan < slRa ? slCan : slRa;
  const slDu = Math.max(0, round3(slRa - slCat));
  const slThua1 = result.tenSpThua ? xuatChinh : 0;
  const slThua2 = result.tenSpThua2 ? xuatChinh : 0;

  const hasDistinctLastSheet = xuatChinh > 1 && slDu > 0 && slDu < piecesPerSheet;
  const activeSheetMode: DemoSheetMode = hasDistinctLastSheet
    ? (args.sheetMode ?? 'last')
    : 'last';

  let neededOnSheet = piecesPerSheet;
  if (xuatChinh === 1) {
    neededOnSheet =
      slCat > 0 ? Math.min(piecesPerSheet, Math.max(1, Math.round(slCat))) : piecesPerSheet;
  } else if (hasDistinctLastSheet && activeSheetMode === 'standard') {
    neededOnSheet = piecesPerSheet;
  } else if (hasDistinctLastSheet && activeSheetMode === 'last') {
    neededOnSheet = Math.max(0, piecesPerSheet - Math.round(slDu));
  }

  const catCode = changedCode(sourceCode, built?.san_pham_cat_1?.ma_amis);
  const catProductionName = built?.san_pham_cat_1?.ten_sp || result.tenSpCon;
  const thua1Code = changedCode(sourceCode, built?.san_pham_cat_2?.ma_amis);
  const thua1ProductionName = built?.san_pham_cat_2?.ten_sp || result.tenSpThua;
  const thua2Code = changedCode(sourceCode, built?.san_pham_cat_3?.ma_amis);
  const thua2ProductionName = built?.san_pham_cat_3?.ten_sp || result.tenSpThua2 || '';

  const pieces: DemoRectPiece[] = [];
  const cuts: DemoCutLine[] = [];

  if (result.keptIdentical || result.kieuCat === 'doi_li') {
    pieces.push({
      id: 'piece-0',
      kind: 'finished',
      shortLabel: 'Thành phẩm',
      roleLabel: result.keptIdentical ? 'Giữ nguyên quy cách' : `Đổi độ li → ${result.doLiCon}`,
      x: 0,
      y: 0,
      lengthM: l1,
      widthM: w1,
      widthKnown,
      areaM2: result.m2Con,
      kg: result.kgCon,
      doLi: result.doLiCon,
      code: catCode,
      productionName: catProductionName,
      explodeDx: 0,
      explodeDy: 0
    });
  } else if (result.kieuCat === 'ca_hai') {
    const hasRemnant1 = Boolean(result.tenSpThua) && w1 - w2 > EPS;
    const hasRemnant2 = Boolean(result.tenSpThua2) && l1 - l2 > EPS;

    pieces.push({
      id: 'piece-finished',
      kind: 'finished',
      shortLabel: 'TP',
      roleLabel: 'Thành phẩm',
      x: 0,
      y: 0,
      lengthM: l2,
      widthM: w2,
      widthKnown: true,
      areaM2: result.m2Con,
      kg: result.kgCon,
      doLi: result.doLiCon,
      code: catCode,
      productionName: catProductionName,
      explodeDx: -9,
      explodeDy: -8
    });

    if (hasRemnant1) {
      pieces.push({
        id: 'piece-remnant-1',
        kind: 'remnant_1',
        shortLabel: 'Còn lại 1',
        roleLabel: 'Phần dư hạ khổ',
        x: 0,
        y: w2,
        lengthM: l1,
        widthM: Math.max(0, w1 - w2),
        widthKnown: true,
        areaM2: result.m2Thua,
        kg: result.kgThua,
        doLi: result.doLiThua || mother.doLi,
        code: thua1Code,
        productionName: thua1ProductionName,
        explodeDx: 0,
        explodeDy: 10
      });
    }

    if (hasRemnant2) {
      pieces.push({
        id: 'piece-remnant-2',
        kind: 'remnant_2',
        shortLabel: 'Còn lại 2',
        roleLabel: 'Phần dư chiều dài',
        x: l2,
        y: 0,
        lengthM: Math.max(0, l1 - l2),
        widthM: w2,
        widthKnown: true,
        areaM2: result.m2Thua2 ?? 0,
        kg: result.kgThua2 ?? 0,
        doLi: result.doLiThua2 || mother.doLi,
        code: thua2Code,
        productionName: thua2ProductionName,
        explodeDx: 10,
        explodeDy: -8
      });
    }

    if (w1 - w2 > EPS) {
      cuts.push({
        id: 'cut-width-1',
        order: 1,
        axis: 'horizontal',
        x1: 0,
        y1: w2,
        x2: l1,
        y2: w2,
        label: `Nhát 1 · Xẻ khổ ${fmtNum(w2)}m`,
        measureText: `y = ${fmtNum(w2)}m`
      });
    }
    if (l1 - l2 > EPS) {
      cuts.push({
        id: 'cut-length-2',
        order: cuts.length + 1,
        axis: 'vertical',
        x1: l2,
        y1: 0,
        x2: l2,
        y2: w2,
        label: `Nhát ${cuts.length + 1} · Cắt dài ${fmtNum(l2)}m`,
        measureText: `x = ${fmtNum(l2)}m`
      });
    }
  } else if (result.kieuCat === 'xe_kho') {
    const remnantW = Math.max(0, w1 - w2 * piecesPerSheet);
    const hasRemnant = Boolean(result.tenSpThua) && remnantW > EPS;
    const totalRows = piecesPerSheet + (hasRemnant ? 1 : 0);
    const sepY = Math.min(10, Math.max(3, 36 / Math.max(1, totalRows)));

    for (let i = 0; i < piecesPerSheet; i += 1) {
      const isFinished = i < neededOnSheet;
      pieces.push({
        id: `piece-${i}`,
        kind: isFinished ? 'finished' : 'surplus_cut',
        shortLabel: isFinished ? `TP ${i + 1}` : `Dư ${i - neededOnSheet + 1}`,
        roleLabel: isFinished ? 'Thành phẩm giao đơn' : 'Cắt dư cùng quy cách',
        x: 0,
        y: i * w2,
        lengthM: l1,
        widthM: w2,
        widthKnown: true,
        areaM2: result.m2Con,
        kg: result.kgCon,
        doLi: result.doLiCon,
        code: catCode,
        productionName: catProductionName,
        explodeDx: 0,
        explodeDy: (i - (totalRows - 1) / 2) * sepY
      });
    }

    if (hasRemnant) {
      pieces.push({
        id: 'piece-remnant-1',
        kind: 'remnant_1',
        shortLabel: 'Còn lại',
        roleLabel: 'Phần dư hạ khổ',
        x: 0,
        y: piecesPerSheet * w2,
        lengthM: l1,
        widthM: remnantW,
        widthKnown: true,
        areaM2: result.m2Thua,
        kg: result.kgThua,
        doLi: result.doLiThua || mother.doLi,
        code: thua1Code,
        productionName: thua1ProductionName,
        explodeDx: 0,
        explodeDy: (piecesPerSheet - (totalRows - 1) / 2) * sepY + 4
      });
    }

    const numCuts = hasRemnant ? piecesPerSheet : Math.max(0, piecesPerSheet - 1);
    for (let k = 1; k <= numCuts; k += 1) {
      const posY = round3(k * w2);
      cuts.push({
        id: `cut-h-${k}`,
        order: k,
        axis: 'horizontal',
        x1: 0,
        y1: posY,
        x2: l1,
        y2: posY,
        label: `Nhát ${k} · ${fmtNum(posY)}m`,
        measureText: `${fmtNum(posY)}m`
      });
    }
  } else {
    // cat_tam: cắt chiều dài, giữ nguyên khổ
    const remnantL = Math.max(0, l1 - l2 * piecesPerSheet);
    const hasRemnant = Boolean(result.tenSpThua) && result.mDaiThua > EPS && remnantL > EPS;
    const totalCols = piecesPerSheet + (hasRemnant ? 1 : 0);
    const sepX = Math.min(10, Math.max(3, 52 / Math.max(1, totalCols)));

    for (let i = 0; i < piecesPerSheet; i += 1) {
      const isFinished = i < neededOnSheet;
      pieces.push({
        id: `piece-${i}`,
        kind: isFinished ? 'finished' : 'surplus_cut',
        shortLabel: isFinished ? `TP ${i + 1}` : `Dư ${i - neededOnSheet + 1}`,
        roleLabel: isFinished ? 'Thành phẩm giao đơn' : 'Cắt dư cùng quy cách',
        x: i * l2,
        y: 0,
        lengthM: l2,
        widthM: w1,
        widthKnown,
        areaM2: result.m2Con,
        kg: result.kgCon,
        doLi: result.doLiCon,
        code: catCode,
        productionName: catProductionName,
        explodeDx: (i - (totalCols - 1) / 2) * sepX,
        explodeDy: 0
      });
    }

    if (hasRemnant) {
      pieces.push({
        id: 'piece-remnant-1',
        kind: 'remnant_1',
        shortLabel: 'Còn lại',
        roleLabel: 'Phần dư chiều dài',
        x: piecesPerSheet * l2,
        y: 0,
        lengthM: remnantL,
        widthM: w1,
        widthKnown,
        areaM2: result.m2Thua,
        kg: result.kgThua,
        doLi: result.doLiThua || mother.doLi,
        code: thua1Code,
        productionName: thua1ProductionName,
        explodeDx: (piecesPerSheet - (totalCols - 1) / 2) * sepX + 4,
        explodeDy: 0
      });
    }

    const numCuts = hasRemnant ? piecesPerSheet : Math.max(0, piecesPerSheet - 1);
    for (let k = 1; k <= numCuts; k += 1) {
      const posX = round3(k * l2);
      cuts.push({
        id: `cut-v-${k}`,
        order: k,
        axis: 'vertical',
        x1: posX,
        y1: 0,
        x2: posX,
        y2: w1,
        label: `Nhát ${k} · ${fmtNum(posX)}m`,
        measureText: `${fmtNum(posX)}m`
      });
    }
  }

  const groups: DemoSummaryGroup[] = [
    {
      kind: 'source',
      label: 'Xuất tấm nguồn',
      code: sourceCode,
      productionName: sourceProductionName,
      specText: formatSpec(w1, l1, widthKnown, mother.doLi),
      qty: xuatChinh,
      unit,
      kgPerUnit: round3(mother.kg1),
      totalKg: round3(mother.kg1 * xuatChinh),
      m2PerUnit: round3(mother.a1),
      totalM2: round3(mother.a1 * xuatChinh)
    },
    {
      kind: 'finished',
      label: 'Thành phẩm giao đơn',
      code: catCode,
      productionName: catProductionName,
      specText: formatSpec(w2, l2, widthKnown, result.doLiCon),
      qty: slCat,
      unit,
      kgPerUnit: round3(result.kgCon),
      totalKg: round3(result.kgCon * slCat),
      m2PerUnit: round3(result.m2Con),
      totalM2: round3(result.m2Con * slCat)
    }
  ];

  if (slDu > 0) {
    groups.push({
      kind: 'surplus_cut',
      label: 'Cắt dư (nhập kho)',
      code: catCode,
      productionName: catProductionName,
      specText: formatSpec(w2, l2, widthKnown, result.doLiCon),
      qty: slDu,
      unit,
      kgPerUnit: round3(result.kgCon),
      totalKg: round3(result.kgCon * slDu),
      m2PerUnit: round3(result.m2Con),
      totalM2: round3(result.m2Con * slDu)
    });
  }

  if (result.tenSpThua) {
    const r1Width =
      result.kieuCat === 'xe_kho'
        ? Math.max(0, w1 - w2 * piecesPerSheet)
        : result.kieuCat === 'ca_hai'
          ? Math.max(0, w1 - w2)
          : w1;
    const r1Length = result.mDaiThua || l1;
    groups.push({
      kind: 'remnant_1',
      label: result.tenSpThua2 ? 'Còn lại 1 (dải dư)' : 'Còn lại (phần dư)',
      code: thua1Code,
      productionName: thua1ProductionName,
      specText: formatSpec(r1Width, r1Length, widthKnown, result.doLiThua || mother.doLi),
      qty: slThua1,
      unit,
      kgPerUnit: round3(result.kgThua),
      totalKg: round3(result.kgThua * slThua1),
      m2PerUnit: round3(result.m2Thua),
      totalM2: round3(result.m2Thua * slThua1)
    });
  }

  if (result.tenSpThua2) {
    const r2Length = result.mDaiThua2 ?? Math.max(0, l1 - l2);
    groups.push({
      kind: 'remnant_2',
      label: 'Còn lại 2 (đuôi dư)',
      code: thua2Code,
      productionName: thua2ProductionName,
      specText: formatSpec(w2, r2Length, widthKnown, result.doLiThua2 || mother.doLi),
      qty: slThua2,
      unit,
      kgPerUnit: round3(result.kgThua2 ?? 0),
      totalKg: round3((result.kgThua2 ?? 0) * slThua2),
      m2PerUnit: round3(result.m2Thua2 ?? 0),
      totalM2: round3((result.m2Thua2 ?? 0) * slThua2)
    });
  }

  const totalInM2 = round3(mother.a1 * xuatChinh);
  const totalOutM2 = round3(
    result.m2Con * slRa +
      (result.tenSpThua ? result.m2Thua * xuatChinh : 0) +
      (result.tenSpThua2 ? (result.m2Thua2 ?? 0) * xuatChinh : 0)
  );
  const totalInKg = round3(mother.kg1 * xuatChinh);
  const totalOutKg = round3(
    result.kgCon * slRa +
      (result.tenSpThua ? result.kgThua * xuatChinh : 0) +
      (result.tenSpThua2 ? (result.kgThua2 ?? 0) * xuatChinh : 0)
  );
  const thicknessChanged =
    result.kieuCat === 'doi_li' ||
    (Boolean(result.doLiCon) &&
      Boolean(mother.doLi) &&
      result.doLiCon.trim().toLocaleLowerCase('vi') !==
        mother.doLi.trim().toLocaleLowerCase('vi'));

  return {
    ready: true,
    kieuCat: result.kieuCat,
    keptIdentical: Boolean(result.keptIdentical),
    cutModeLabel: cutModeLabelFor(result),
    unit,
    source: {
      widthM: round3(w1),
      lengthM: round3(l1),
      widthKnown,
      areaM2: round3(mother.a1),
      kgPerUnit: round3(mother.kg1),
      qty: xuatChinh,
      doLi: mother.doLi,
      code: sourceCode,
      productionName: sourceProductionName,
      productName: sourceProductName
    },
    target: {
      widthM: round3(w2),
      lengthM: round3(l2),
      doLi: result.doLiCon,
      piecesPerSheet,
      slRa,
      slCat,
      slDu,
      slThua1,
      slThua2
    },
    hasDistinctLastSheet,
    activeSheetMode,
    pieces,
    cuts,
    groups,
    conservation: {
      totalInM2,
      totalOutM2,
      totalInKg,
      totalOutKg,
      thicknessChanged
    }
  };
}

export interface CatLeSavedLineLedgerItem {
  kind: CatLeStockKind;
  label: string;
  qty: number;
  code: string;
  posted: boolean;
  maPhieu: string;
  kho: string;
  nguoiLap: string;
  at: string;
}

export interface CatLeSavedLineLedgerSummary {
  dataMode: 'planned' | 'partial_actual' | 'actual';
  label: string;
  items: CatLeSavedLineLedgerItem[];
}

export interface CatLeSavedLineDemoArgs {
  line: CatLeDemoLineInput;
  preview: CatLeDemoPreviewInput;
  built: CatLeSanPhamLine | null;
  ledger: CatLeSavedLineLedgerSummary;
  meterSummary: CatLeLineMeterSummary;
}

function savedLedgerKindLabel(kind: CatLeStockKind, hasCat3: boolean): string {
  if (kind === 'nguon') return 'Xuất nguồn';
  if (kind === 'cat_1') return 'Nhập TP cắt';
  if (kind === 'cat_du') return 'Nhập cắt dư';
  if (kind === 'cat_2') return hasCat3 ? 'Nhập còn lại 1' : 'Nhập còn lại';
  return 'Nhập còn lại 2';
}

/** Đối chiếu từng kết quả của 1 dòng lệnh với dấu vết sổ kho `kho_actions`. */
export function buildCatLeSavedLineLedger(
  line: CatLeSanPhamLine,
  lineIndex: number,
  khoActions?: CatLeStockActions | null,
  trangThai?: string | null
): CatLeSavedLineLedgerSummary {
  const actions = khoActions || {};
  const hasCat3 = Boolean(line.san_pham_cat_3);
  const nguonCode = String(line.san_pham_nguon.ma_amis || line.san_pham_nguon.ma_sp || '').trim();
  const items: CatLeSavedLineLedgerItem[] = [];

  for (const kind of CAT_LE_STOCK_KINDS) {
    const piece = catLePiece(line, kind);
    if (!piece) continue;
    const key = catLeStockKey(lineIndex, kind);
    const postedAction = actions[key];
    const code =
      kind === 'nguon'
        ? nguonCode
        : String((piece as { ma_amis?: string }).ma_amis || nguonCode).trim();
    items.push({
      kind,
      label: savedLedgerKindLabel(kind, hasCat3),
      qty: round3(catLeStockQty(line, kind)),
      code,
      posted: Boolean(postedAction),
      maPhieu: String(postedAction?.ma_phieu || '').trim(),
      kho: String(postedAction?.kho || '').trim(),
      nguoiLap: String(postedAction?.nguoi_lap || '').trim(),
      at: String(postedAction?.at || '').trim()
    });
  }

  const postedCount = items.filter(item => item.posted).length;
  const isCompleted = String(trangThai || '').trim() === 'hoan_thanh';
  const dataMode: CatLeSavedLineLedgerSummary['dataMode'] =
    items.length > 0 && postedCount === items.length
      ? 'actual'
      : postedCount > 0
        ? 'partial_actual'
        : isCompleted && Object.keys(actions).length > 0
          ? 'actual'
          : 'planned';

  const label =
    dataMode === 'actual'
      ? 'Thực tế · Đã ghi đủ sổ kho'
      : dataMode === 'partial_actual'
        ? `Thực tế một phần (${postedCount}/${items.length} phiếu đã ghi)`
        : 'Dự kiến · Chưa ghi sổ kho';

  return { dataMode, label, items };
}

/**
 * Dựng dữ liệu xem demo trực tiếp từ snapshot dòng đã lưu của một phiếu `lenh_cat_le`.
 * Không tự suy diễn kích thước nếu bản ghi cũ thiếu dữ liệu, và không tự ghi kho.
 */
export function buildCatLeDemoArgsFromSavedLine(
  line: CatLeSanPhamLine,
  options?: {
    lineIndex?: number;
    ngayCat?: string | null;
    trangThai?: string | null;
    khoActions?: CatLeStockActions | null;
    orderCode?: string | null;
  }
): CatLeSavedLineDemoArgs {
  const lineIndex = options?.lineIndex ?? 0;
  const ledger = buildCatLeSavedLineLedger(
    line,
    lineIndex,
    options?.khoActions,
    options?.trangThai
  );
  const meterSummary = summarizeCatLeLineMeters(line, {
    lineIndex,
    ngayCat: options?.ngayCat,
    trangThai: options?.trangThai,
    khoActions: options?.khoActions
  });

  const nguon = line.san_pham_nguon;
  const cat1 = line.san_pham_cat_1;
  const cat2 = line.san_pham_cat_2;
  const cat3 = line.san_pham_cat_3;

  const l1 =
    Number(nguon.m_dai) > 0
      ? Number(nguon.m_dai)
      : parseMeterLabel(nguon.do_dai_m) || 0;
  const w1Spec = parseMeterLabel(nguon.do_day_m);
  const rawA1 = Number(nguon.m2) > 0 ? Number(nguon.m2) : w1Spec && l1 > 0 ? round3(w1Spec * l1) : 0;
  const w1 = rawA1 > 0 && l1 > 0 ? rawA1 / l1 : w1Spec || 0;
  const a1 = rawA1 > 0 ? rawA1 : w1 > 0 && l1 > 0 ? round3(w1 * l1) : 0;

  const sourceCode = String(nguon.ma_amis || nguon.ma_sp || '').trim();
  const mother: CatLeMother | null =
    sourceCode || nguon.ten_sp
      ? {
          maSp: String(nguon.ma_sp || sourceCode).trim(),
          tenSp: String(nguon.ten_sp || '').trim(),
          donVi: String(nguon.don_vi || 'Tấm').trim() || 'Tấm',
          kg1: Number(nguon.kg) || 0,
          a1,
          l1,
          tenGoc: String(nguon.ten_goc || '').trim(),
          doLi: String(nguon.do_li || '').trim(),
          doLiDm: String(nguon.do_li_dm || '').trim(),
          doDayM: String(nguon.do_day_m || '').trim(),
          doDaiM: String(nguon.do_dai_m || '').trim(),
          mang: String(nguon.mang || '').trim(),
          hangPhe: String(nguon.hang_phe || '').trim(),
          maAmis: sourceCode,
          moTaTem: String(nguon.mo_ta_tem || '').trim()
        }
      : null;

  const l2 =
    Number(cat1.m_dai) > 0
      ? Number(cat1.m_dai)
      : parseMeterLabel(cat1.do_dai_m);
  const w2 =
    parseMeterLabel(cat1.do_day_m) ??
    (Number(cat1.m2) > 0 && l2 && l2 > 0 ? Number(cat1.m2) / l2 : w1 > 0 ? w1 : null);
  const qty = Number(nguon.so_luong) || 0;
  const pieces = Math.max(1, Math.floor(Number(line.so_con_mot_me) || 1));
  const slCat = catLeStockQty(line, 'cat_1');

  const region: CatLeDemoLineInput['region'] = line.sl_nam
    ? 'slNam'
    : line.sl_trung
      ? 'slTrung'
      : 'slBac';

  const lineInput: CatLeDemoLineInput = {
    amisCode: sourceCode,
    productionName: String(cat1.ten_sp || nguon.ten_sp || '').trim(),
    productName: String(nguon.ten_goc || nguon.ten_sp || '').trim(),
    unit: String(nguon.don_vi || 'Tấm').trim() || 'Tấm',
    mDaiText: l2 ? fmtNum(l2) : '',
    khoRongText: w2 && w1 > 0 && Math.abs(w2 - w1) > EPS ? fmtNum(w2) : '',
    doLiDmText: String(cat1.do_li_dm || nguon.do_li_dm || '').trim(),
    conCanText: slCat > 0 ? fmtNum(slCat) : '',
    orderCode: String(options?.orderCode || '').trim(),
    region,
    tongKgText: String(line.tong_kg || '').trim()
  };

  let error = '';
  if (!sourceCode || !mother || !(l1 > 0) || !(a1 > 0) || !(w1 > 0)) {
    error = 'Bản ghi phiếu thiếu kích thước nguồn (m dài / m²) nên chưa thể mô phỏng tấm nguồn.';
  } else if (!l2 || !(l2 > 0) || !w2 || !(w2 > 0)) {
    error = 'Bản ghi phiếu thiếu kích thước sản phẩm cắt (m dài / khổ) nên chưa thể mô phỏng.';
  } else if (!(qty > 0)) {
    error = 'Bản ghi phiếu thiếu số lượng nguồn (SL > 0).';
  }

  if (error || !mother || !l2 || !w2) {
    return {
      line: lineInput,
      preview: {
        mother,
        nhomVthh: String(nguon.nhom_vthh || '').trim(),
        w2: w2 ?? null,
        l2: l2 ?? null,
        qty,
        pieces,
        result: null,
        error
      },
      built: null,
      ledger,
      meterSummary
    };
  }

  const sameWidth = Math.abs(w2 - w1) <= EPS;
  const sameLength = Math.abs(l2 - l1) <= EPS;
  const liNguon = normalizeDoLiLabel(nguon.do_li);
  const liCat = normalizeDoLiLabel(cat1.do_li);
  const liChanged = Boolean(liNguon && liCat && liNguon !== liCat);
  const keptIdentical = sameWidth && sameLength && !liChanged && !cat2 && !cat3;

  let kieuCat: CatLeKieu = line.kieu_cat || 'cat_tam';
  if (!sameWidth && !sameLength) kieuCat = 'ca_hai';
  else if (!sameWidth) kieuCat = 'xe_kho';
  else if (sameWidth && sameLength && liChanged) kieuCat = 'doi_li';

  const maxPieces =
    kieuCat === 'cat_tam'
      ? Math.max(1, Math.floor(l1 / l2 + 1e-9))
      : kieuCat === 'xe_kho'
        ? Math.max(1, Math.floor(w1 / w2 + 1e-9))
        : 1;

  const lThua1 = cat2
    ? Number(cat2.m_dai) > 0
      ? Number(cat2.m_dai)
      : parseMeterLabel(cat2.do_dai_m) || 0
    : 0;
  const lThua2 = cat3
    ? Number(cat3.m_dai) > 0
      ? Number(cat3.m_dai)
      : parseMeterLabel(cat3.do_dai_m) || 0
    : 0;

  const result: CatLeResult = {
    kieuCat,
    pieces,
    maxPieces,
    tenSpCon: String(cat1.ten_sp || '').trim(),
    kgCon: round3(Number(cat1.kg) || 0),
    m2Con: round3(Number(cat1.m2) || 0),
    mDaiCon: round3(l2),
    doLiCon: String(cat1.do_li || nguon.do_li || '').trim(),
    doDayMCon: String(cat1.do_day_m || '').trim(),
    doDaiMCon: String(cat1.do_dai_m || `${fmtNum(l2)}m`).trim(),
    doLiDmCon: String(cat1.do_li_dm || '').trim(),
    tenSpThua: cat2 ? String(cat2.ten_sp || '').trim() : '',
    kgThua: cat2 ? round3(Number(cat2.kg) || 0) : 0,
    m2Thua: cat2 ? round3(Number(cat2.m2) || 0) : 0,
    mDaiThua: round3(lThua1),
    doLiThua: cat2 ? String(cat2.do_li || '').trim() : '',
    doDayMThua: cat2 ? String(cat2.do_day_m || '').trim() : '',
    doDaiMThua: cat2 ? String(cat2.do_dai_m || '').trim() : '',
    ...(cat3
      ? {
          tenSpThua2: String(cat3.ten_sp || '').trim(),
          kgThua2: round3(Number(cat3.kg) || 0),
          m2Thua2: round3(Number(cat3.m2) || 0),
          mDaiThua2: round3(lThua2),
          doLiThua2: String(cat3.do_li || '').trim(),
          doDayMThua2: String(cat3.do_day_m || '').trim(),
          doDaiMThua2: String(cat3.do_dai_m || '').trim()
        }
      : {}),
    tuCanTay: false,
    keptIdentical
  };

  return {
    line: lineInput,
    preview: {
      mother,
      nhomVthh: String(nguon.nhom_vthh || '').trim(),
      w2,
      l2,
      qty,
      pieces,
      result,
      error: ''
    },
    built: line,
    ledger,
    meterSummary
  };
}
