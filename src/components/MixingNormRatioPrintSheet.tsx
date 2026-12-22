import { NvlGroupCode } from './NvlGroupCode';
import { nvlIdentityKey } from '../utils/nvlDocument';
import React from 'react';
import { createPortal } from 'react-dom';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from './layout/constants';
import type { MixingNormLine, MixingNormProduct, MixingNormRow } from './MixingNormMaterialsTab';
import { collectWorkshopPxLabels, formatMixingNormSlipName, stripMixingNormStdPrefix } from '../utils/mixingNormAuxiliary';
import { parseLocalizedNumber } from '../utils';
import { truncateTo4Decimals } from '../utils/weightTruncate';

export type MixingNormRatioPrintDoc = {
  tenPhieu?: string;
  maLenhSx: string;
  may?: string;
  ngay: string;
  ca?: string;
  ghiChu?: string;
  isActual?: boolean;
  actualValues?: Array<Array<{ percent: number | null; weight: number | null }>>;
  actualRounds?: Array<Array<Array<{ percent: number | null; weight: number | null }>>>;
  intro?: string;
  products: Array<MixingNormProduct & { print_name?: string; loai_px?: string }>;
};

function formatPrintDateLong(iso: string) {
  const raw = String(iso || '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    const now = new Date();
    return {
      day: String(now.getDate()).padStart(2, '0'),
      month: String(now.getMonth() + 1).padStart(2, '0'),
      year: String(now.getFullYear())
    };
  }
  return { day: match[3], month: match[2], year: match[1] };
}

function formatNumberVi(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  // Tổng trọng lượng ngoài danh sách NVL: cắt 4 số lẻ, không làm tròn.
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 4,
    minimumFractionDigits: 0
  }).format(truncateTo4Decimals(value));
}

/** Cột trong bảng NVL — hiển thị tối đa 2 số lẻ (chỉ format, không đổi nguồn tổng ngoài list). */
function formatNumberVi2(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
}

function formatActualPercentVi(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

function resolveLinePercentAndKg(
  line: MixingNormLine,
  tongTrongLuong: number | null
): { percent: string; kg: string } {
  const value = line.gia_tri;
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return { percent: '', kg: formatNumberVi(line.khoi_luong) };
  }
  const unit = String(line.don_vi || 'kg').trim();
  if (unit === '%') {
    const kg =
      line.khoi_luong !== null && Number.isFinite(line.khoi_luong)
        ? line.khoi_luong
        : tongTrongLuong !== null && Number.isFinite(tongTrongLuong)
          ? (tongTrongLuong * value) / 100
          : null;
    return { percent: `${formatNumberVi(value)}%`, kg: formatNumberVi(kg) };
  }
  const percent =
    tongTrongLuong && tongTrongLuong > 0
      ? `${formatNumberVi((value / tongTrongLuong) * 100)}%`
      : '';
  const kg =
    line.khoi_luong !== null && Number.isFinite(line.khoi_luong) ? line.khoi_luong : value;
  return { percent, kg: formatNumberVi(kg) };
}

/** Cối trộn mẫu tiêu chuẩn: quy đổi 1 dòng NVL về %Cối trộn, KL/cối và Tổng trọng lượng cả SP. */
function resolveStandardBatchRow(line: MixingNormLine, product: MixingNormProduct) {
  const batch = product.dinh_luong_coi ?? null;
  const tong = product.tong_trong_luong ?? null;
  const kgPerBatch =
    line.khoi_luong !== null && line.khoi_luong !== undefined && Number.isFinite(line.khoi_luong)
      ? line.khoi_luong
      : line.don_vi === '%' && line.gia_tri != null && batch
        ? (batch * line.gia_tri) / 100
        : line.gia_tri ?? null;
  const percentCoi =
    line.ty_le_coi !== null && line.ty_le_coi !== undefined && Number.isFinite(line.ty_le_coi)
      ? line.ty_le_coi
      : kgPerBatch !== null && batch
        ? (kgPerBatch / batch) * 100
        : null;
  const tongKg =
    line.tong_khoi_luong !== null && line.tong_khoi_luong !== undefined && Number.isFinite(line.tong_khoi_luong)
      ? line.tong_khoi_luong
      : percentCoi !== null && tong
        ? (percentCoi / 100) * tong
        : null;
  return { percentCoi, kgPerBatch, tongKg };
}

function materialPrintName(line: MixingNormLine) {
  return line.ten_nvl_san_xuat?.trim() || '';
}

export function formatWorkerName(name: string | null | undefined): string {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('[') && trimmed.endsWith(']') ? trimmed : `[${trimmed}]`;
}

function resolveSecondaryActualWeight(line: MixingNormLine) {
  const row = line as Record<string, unknown>;
  const val = row.trong_luong_thuc_te ?? row.thuc_te ?? row.actual_weight;
  if (val !== null && val !== undefined && String(val).trim() !== '') {
    const parsed = parseLocalizedNumber(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function resolveSecondaryTotalWeight(line: MixingNormLine) {
  if (line.tong_khoi_luong !== null && line.tong_khoi_luong !== undefined && Number.isFinite(line.tong_khoi_luong)) {
    return line.tong_khoi_luong;
  }
  if (line.khoi_luong !== null && line.khoi_luong !== undefined && Number.isFinite(line.khoi_luong)) {
    return line.khoi_luong;
  }
  if (line.gia_tri !== null && line.gia_tri !== undefined && Number.isFinite(line.gia_tri)) return line.gia_tri;
  return null;
}

/** NVL chính trước, NVL phụ sau. Trong mỗi nhóm giữ đúng thứ tự lúc tạo phiếu. */
function comparePrintProducts(a: MixingNormProduct, b: MixingNormProduct) {
  const aSecondary = a.loai === 'nvl_phu' ? 1 : 0;
  const bSecondary = b.loai === 'nvl_phu' ? 1 : 0;
  return aSecondary - bSecondary;
}

function resolveProductPrintName(
  product: MixingNormProduct,
  resolveName?: (code: string) => string
) {
  const stored = String(product.ten_san_xuat || '').trim();
  if (stored) return stored;
  const names = product.ma_sp
    .split(',')
    .map(code => String(resolveName?.(code.trim()) ?? '').trim())
    .filter(Boolean);
  const uniqueNames = [...new Set(names)];
  return uniqueNames.length > 0 ? uniqueNames.join(' / ') : '';
}

const MIXING_ROUNDS_PER_TABLE = 5;

function buildMixingRoundWeights(product: MixingNormProduct, isActual?: boolean) {
  const batch = product.dinh_luong_coi ?? 100;
  if (isActual) {
    const actualCount = product.lan_tron?.length ?? 0;
    // Khi in phiếu trộn thực tế:
    // Nếu chưa nhập cối nào: in chuẩn 10 cối (2 bảng L1-L5 và L6-L10) làm mẫu ghi tay trong ca, đảm bảo vừa vặn 1 trang
    // Nếu đã nhập: hiển thị theo bội số 5 (tối thiểu 5 cối)
    const targetCount = actualCount === 0 ? 10 : Math.max(5, Math.ceil(actualCount / 5) * 5);
    return Array.from({ length: targetCount }, (_, index) => {
      const savedRound = product.lan_tron?.[index];
      if (savedRound?.tong_trong_luong && savedRound.tong_trong_luong > 0) {
        return savedRound.tong_trong_luong;
      }
      return batch;
    });
  }
  if (product.lan_tron?.length) {
    return product.lan_tron.map(round => round.tong_trong_luong ?? 0);
  }
  const total = product.tong_trong_luong ?? 0;
  if (total <= 0 || batch <= 0) return [];
  return Array.from({ length: Math.ceil(total / batch) }, (_, index) =>
    Math.min(batch, Math.max(0, total - batch * index))
  );
}

function chunks<T>(items: T[], size: number) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, index * size + size)
  );
}

function localTodayIso() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0'))
    .join('-');
}

/** Một phiếu DB → một tờ in (nhiều khối SP). */
export function toPrintDoc(
  row: MixingNormRow,
  resolveProductName?: (code: string) => string,
  resolvePxLabel?: (product: MixingNormProduct) => string,
  resolveMaterialCode?: (line: MixingNormLine) => string
): MixingNormRatioPrintDoc {
  return {
    tenPhieu: row.ten_phieu || formatMixingNormSlipName(row.may || row.ca, row.ma_lenh_sx),
    maLenhSx: row.ma_lenh_sx.trim(),
    may: row.may?.trim(),
    ngay: row.ngay || localTodayIso(),
    ca: row.ca,
    ghiChu: row.ghi_chu?.trim(),
    products: [...row.products]
      .filter(product => product.loai !== 'nvl_phu' || (product.nvl_phu?.length ?? 0) > 0)
      .sort(comparePrintProducts)
      .map(product => ({
        ...product,
        ...(resolveMaterialCode ? {
          chi_tiet: product.chi_tiet.map(line => ({ ...line, ma_nvl: resolveMaterialCode(line) })),
          nvl_phu: product.nvl_phu?.map(line => ({ ...line, ma_nvl: resolveMaterialCode(line) }))
        } : {}),
        print_name: resolveProductPrintName(product, resolveProductName),
        loai_px:
          String(resolvePxLabel?.(product) || '').trim() ||
          collectWorkshopPxLabels([product.ten_san_xuat, product.ten_sp]).join(' · ')
      }))
  };
}

function resolvePrintPxLabel(product: MixingNormProduct & { print_name?: string; loai_px?: string }): string {
  return (
    String(product.loai_px || '').trim() ||
    collectWorkshopPxLabels([product.ten_san_xuat, product.print_name, product.ten_sp]).join(' · ')
  );
}

/** Ghi chú nhiều dòng: in đúng các dòng người dùng đã xuống dòng trên form. */
function PrintNote({ text }: { text: string }) {
  return (
    <p className="mixing-norm-ratio-print-note">
      <span>Ghi chú:</span>
      <span className="mixing-norm-ratio-print-note-text">{text}</span>
    </p>
  );
}

function NormPrintProductSection({
  product,
  index,
  mode,
  isActual
}: {
  product: MixingNormProduct & { print_name?: string; loai_px?: string };
  index: number;
  mode: 'primary' | 'secondary';
  isActual?: boolean;
}) {
  const primaryLines = mode === 'primary' ? product.chi_tiet : [];
  const secondaryLines =
    mode === 'secondary'
      ? ((product.nvl_phu?.length ?? 0) > 0 ? product.nvl_phu! : (product.chi_tiet ?? []))
      : [];
  const showBatchMeta = mode === 'primary';
  const noteText = stripMixingNormStdPrefix(product.ghi_chu);
  // Tên hiển thị cho công nhân trộn: ưu tiên ten_sp (ô "Tên sản phẩm / tên hiển thị
  // cho công nhân trộn" trên form), fallback về ten_san_xuat/print_name rồi mã SP.
  const workerName = String(product.ten_sp || '').trim();
  const techName = String(product.print_name || product.ten_san_xuat || '').trim();
  const maSp = String(product.ma_sp || '').trim();
  const displayName = workerName || techName || maSp || 'SẢN PHẨM';
  const subParts: string[] = [];
  // Phiếu định mức: ẩn hẳn dòng phụ dưới tên hiển thị cho CN
  // (không Mã SP, không ten_san_xuat). Phiếu thực tế giữ nguyên.
  if (isActual) {
    if (maSp && maSp !== displayName) subParts.push(`Mã SP: ${maSp}`);
    if (techName && techName !== displayName) subParts.push(techName);
  }
  const subLine = subParts.join(' · ');

  return (
    <section className={`mixing-norm-ratio-print-block ${isActual ? 'is-actual' : ''}`}>
      <h2 className="mixing-norm-ratio-print-product">
        <span className="mixing-norm-ratio-print-product-title">
          <span className="mixing-norm-ratio-print-ordinal">{index + 1}.</span>
          <span className="mixing-norm-ratio-print-product-code">{displayName}</span>
        </span>
        {subLine ? <span className="mixing-norm-ratio-print-product-name">{subLine}</span> : null}
      </h2>
      {showBatchMeta && product.tong_trong_luong !== null && product.tong_trong_luong !== undefined ? (
        <p className="mixing-norm-ratio-print-tonnage">
          Tổng trọng lượng: <strong>{formatNumberVi(product.tong_trong_luong)} kg</strong>
        </p>
      ) : null}
      {showBatchMeta && product.dinh_luong_coi ? (
        <p className="mixing-norm-ratio-print-tonnage">
          Cối trộn mẫu tiêu chuẩn: <strong>{formatNumberVi(product.dinh_luong_coi)} kg</strong>
        </p>
      ) : null}

      {mode === 'primary' && primaryLines.length > 0 ? (
        <table className="mixing-norm-ratio-print-table">
          <colgroup>
            <col style={{ width: '5%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '45%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '18%' }} />
          </colgroup>
          <thead>
            <tr>
              <th className="col-stt">STT</th>
              <th className="col-code">Mã NVL</th>
              <th className="col-name">Tên sản xuất</th>
              <th className="col-kg">Giá trị (kg/cối trộn mẫu)</th>
              <th className="col-kg">Tổng trọng lượng</th>
            </tr>
          </thead>
          <tbody>
            {primaryLines.map((line, lineIndex) => {
              const { kgPerBatch, tongKg } = resolveStandardBatchRow(line, product);
              return (
                <tr key={`${product.ma_sp}-primary-${line.ma_nvl}-${lineIndex}`} className="is-primary-material">
                  <td className="col-stt">{lineIndex + 1}</td>
                  <td className="col-code"><NvlGroupCode id={line.material_id} code={line.ma_nvl} name={line.ten_nvl_san_xuat} empty="" /></td>
                  <td className="col-name">{materialPrintName(line)}</td>
                  <td className="col-kg">{kgPerBatch !== null ? `${formatNumberVi(kgPerBatch)} kg` : ''}</td>
                  <td className="col-kg">{tongKg !== null ? `${formatNumberVi2(tongKg)} kg` : ''}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} className="mixing-norm-ratio-print-total-label">
                Tổng trọng lượng NVL chính cần
              </td>
              <td className="col-kg">
                {/* Không cộng các dòng đã làm tròn 2 số — lấy tổng SP ngoài danh sách. */}
                {formatNumberVi(
                  product.tong_trong_luong !== null && product.tong_trong_luong !== undefined
                    ? product.tong_trong_luong
                    : primaryLines.reduce(
                        (sum, line) => sum + (resolveStandardBatchRow(line, product).tongKg ?? 0),
                        0
                      )
                )}{' '}kg
              </td>
            </tr>
          </tfoot>
        </table>
      ) : null}

      {mode === 'secondary' && secondaryLines.length > 0 ? (
        <table className={`mixing-norm-ratio-print-table is-secondary-only ${isActual ? 'is-actual' : ''}`}>
          <colgroup>
            <col style={{ width: '5%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: isActual ? '27%' : '35%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: isActual ? '15%' : '22%' }} />
            {isActual ? <col style={{ width: '15%' }} /> : null}
          </colgroup>
          <thead>
            <tr>
              <th className="col-stt">STT</th>
              <th className="col-code">Mã NVL</th>
              <th className="col-name">Tên sản xuất</th>
              <th className="col-val">Giá trị</th>
              <th className="col-unit">ĐVT</th>
              <th className="col-kg">{isActual ? 'Định mức (kg)' : 'Tổng trọng lượng (kg)'}</th>
              {isActual ? <th className="col-kg col-round-actual">Thực tế (kg)</th> : null}
            </tr>
          </thead>
          <tbody>
            {secondaryLines.map((line, lineIndex) => {
              const totalWeight = resolveSecondaryTotalWeight(line);
              const actualWeight = resolveSecondaryActualWeight(line);
              return (
                <tr key={`${product.ma_sp}-secondary-${line.ma_nvl}-${lineIndex}`} className="is-secondary-material">
                  <td className="col-stt">{lineIndex + 1}</td>
                  <td className="col-code"><NvlGroupCode id={line.material_id} code={line.ma_nvl} name={line.ten_nvl_san_xuat} empty="" /></td>
                  <td className="col-name">{materialPrintName(line)}</td>
                  <td className="col-val">{line.gia_tri !== null && line.gia_tri !== undefined ? formatNumberVi(line.gia_tri) : ''}</td>
                  <td className="col-unit">{line.don_vi || 'kg'}</td>
                  <td className="col-kg">{totalWeight !== null ? `${formatNumberVi(totalWeight)} kg` : ''}</td>
                  {isActual ? (
                    <td className="col-kg col-round-actual">
                      {actualWeight !== null ? `${formatNumberVi(actualWeight)} kg` : ''}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5} className="mixing-norm-ratio-print-total-label">
                Tổng trọng lượng NVL phụ {isActual ? 'cần' : ''}
              </td>
              <td className="col-kg">
                {formatNumberVi(secondaryLines.reduce(
                  (sum, line) => sum + (resolveSecondaryTotalWeight(line) ?? 0),
                  0
                ))}{' '}kg
              </td>
              {isActual ? (
                <td className="col-kg">
                  {formatNumberVi(secondaryLines.reduce(
                    (sum, line) => sum + (resolveSecondaryActualWeight(line) ?? 0),
                    0
                  ))}{' '}kg
                </td>
              ) : null}
            </tr>
          </tfoot>
        </table>
      ) : null}

      {mode === 'primary' && primaryLines.length === 0 ? (
        <p className="mixing-norm-ratio-print-empty">Chưa có dòng NVL</p>
      ) : null}

      {mode === 'secondary' && secondaryLines.length === 0 ? (
        <p className="mixing-norm-ratio-print-empty">Chưa có dòng NVL phụ</p>
      ) : null}

      {noteText ? (
        <PrintNote text={noteText} />
      ) : null}
    </section>
  );
}

export function MixingNormRatioPrintSheet({ doc }: { doc: MixingNormRatioPrintDoc }) {
  const dateParts = formatPrintDateLong(doc.ngay || '');
  const intro = doc.intro?.trim() || 'Hiện tại BPSX thay đổi tỷ lệ như sau';
  const pxSummary = collectWorkshopPxLabels(
    doc.products
      .filter(product => product.loai !== 'nvl_phu')
      .flatMap(product => resolvePrintPxLabel(product).split('·'))
  ).join(' · ');
  const formulaProducts = doc.products.filter(
    product => product.loai !== 'nvl_phu' && ((product.chi_tiet?.length ?? 0) > 0 || (product.lan_tron?.length ?? 0) > 0)
  );
  const secondaryProducts = doc.products.filter(
    product => product.loai === 'nvl_phu' || (product.nvl_phu?.length ?? 0) > 0
  );

  return (
    <div className="mixing-norm-ratio-print-sheet">
      <div className={`mixing-norm-ratio-print-doc ${doc.isActual ? 'is-actual' : ''}`}>
        <header className="mixing-norm-ratio-print-header">
          <img src={vietNhatLogoUrl} alt={PRINT_COMPANY_NAME} className="mixing-norm-ratio-print-logo" />
          <div className="mixing-norm-ratio-print-company">
            <p className="mixing-norm-ratio-print-company-name">{PRINT_COMPANY_NAME}</p>
            <p className="mixing-norm-ratio-print-company-sub">Phiếu tỷ lệ trộn {doc.isActual ? 'thực tế' : 'định mức'}</p>
          </div>
        </header>

        <h1 className="mixing-norm-ratio-print-title">TỶ LỆ TRỘN {doc.isActual ? 'THỰC TẾ' : 'ĐỊNH MỨC'}</h1>
        <p className="mixing-norm-ratio-print-intro">{intro}</p>
        <p className="mixing-norm-ratio-print-meta">
          {doc.tenPhieu ? (
            <>
              Tên phiếu: <strong>{doc.tenPhieu}</strong>
              <span className="mixing-norm-ratio-print-meta-sep">·</span>
            </>
          ) : null}
          {doc.may ? (
            <>
              Máy: <strong>{doc.may}</strong>
              <span className="mixing-norm-ratio-print-meta-sep">·</span>
            </>
          ) : null}
          {pxSummary ? (
            <>
              Loại: <strong>{pxSummary}</strong>
              <span className="mixing-norm-ratio-print-meta-sep">·</span>
            </>
          ) : null}
          Lệnh SX: <strong>{doc.maLenhSx || '—'}</strong>
          <span className="mixing-norm-ratio-print-meta-sep">·</span>
          Ngày: <strong>{`${dateParts.day}/${dateParts.month}/${dateParts.year}`}</strong>
          {doc.ca ? <><span className="mixing-norm-ratio-print-meta-sep">·</span>Ca: <strong>{doc.ca}</strong></> : null}
        </p>

        {doc.ghiChu ? (
          <p className="mixing-norm-ratio-print-doc-note">
            <strong>Ghi chú chung:</strong> {doc.ghiChu}
          </p>
        ) : null}

        {formulaProducts.length === 0 && (doc.isActual ? secondaryProducts.length === 0 : true) ? (
          <p className="mixing-norm-ratio-print-empty">Chưa có sản phẩm định mức cho lệnh này.</p>
        ) : doc.isActual ? (
          <>
            {formulaProducts.length > 0 && secondaryProducts.length > 0 ? (
              <h2 className="mixing-norm-ratio-print-group-title">Nguyên liệu chính</h2>
            ) : null}
            {formulaProducts.map((product, index) => {
              const tong = product.tong_trong_luong;
              const displayLines = product.chi_tiet;
              const roundWeights = buildMixingRoundWeights(product, doc.isActual);
              const noteText = stripMixingNormStdPrefix(product.ghi_chu);
              const workerName = String(product.ten_sp || '').trim();
              const techName = String(product.print_name || product.ten_san_xuat || '').trim();
              const maSp = String(product.ma_sp || '').trim();
              const displayName = workerName || techName || maSp || 'SẢN PHẨM';
              const subParts: string[] = [];
              if (maSp && maSp !== displayName) subParts.push(`Mã SP: ${maSp}`);
              if (techName && techName !== displayName) subParts.push(techName);
              const subLine = subParts.join(' · ');
              return (
                <section
                  key={`actual-${product.ma_sp}-${index}`}
                  className="mixing-norm-ratio-print-block is-actual"
                >
                  <h2 className="mixing-norm-ratio-print-product">
                    <span className="mixing-norm-ratio-print-product-title">
                      <span className="mixing-norm-ratio-print-ordinal">{index + 1}.</span>
                      <span className="mixing-norm-ratio-print-product-code">
                        {displayName}
                      </span>
                    </span>
                    {subLine ? <span className="mixing-norm-ratio-print-product-name">{subLine}</span> : null}
                  </h2>
                  {tong !== null && tong !== undefined ? (
                    <p className="mixing-norm-ratio-print-tonnage">
                      Tổng trọng lượng: <strong>{formatNumberVi(tong)} kg</strong>
                    </p>
                  ) : null}
                  {product.dinh_luong_coi ? (
                    <p className="mixing-norm-ratio-print-tonnage">
                      Cối trộn mẫu tiêu chuẩn: <strong>{formatNumberVi(product.dinh_luong_coi)} kg</strong>
                    </p>
                  ) : null}

                  {roundWeights.length > 0 ? (
                    chunks(roundWeights, MIXING_ROUNDS_PER_TABLE).map((rounds, tableIndex) => (
                      <table key={tableIndex} className="mixing-norm-ratio-print-table mixing-norm-ratio-round-table is-actual">
                        <colgroup>
                          <col className="col-stt" />
                          <col className="col-code" />
                          <col className="col-name" />
                          {Array.from({ length: MIXING_ROUNDS_PER_TABLE }, (_, roundIndex) => (
                            <React.Fragment key={roundIndex}>
                              <col className="col-round" />
                              <col className="col-round col-round-actual" />
                            </React.Fragment>
                          ))}
                        </colgroup>
                        <thead><tr>
                          <th className="col-stt">STT</th><th className="col-code">Mã NVL</th><th className="col-name">Tên sản xuất</th>
                          {Array.from({ length: MIXING_ROUNDS_PER_TABLE }, (_, index) => (
                            <React.Fragment key={index}>
                              <th className="col-round">{index < rounds.length ? `L${tableIndex * MIXING_ROUNDS_PER_TABLE + index + 1}` : ''}</th>
                              <th className="col-round col-round-actual">{index < rounds.length ? `L${tableIndex * MIXING_ROUNDS_PER_TABLE + index + 1} TT` : ''}</th>
                            </React.Fragment>
                          ))}
                        </tr></thead>
                        <tbody>{(() => {
                          const roundOffset = tableIndex * MIXING_ROUNDS_PER_TABLE;
                          const normRounds = Array.from({ length: rounds.length }, (_, index) =>
                            product.lan_tron?.[roundOffset + index]?.nvl ?? displayLines
                          );
                          const uniqueLines = new Map<string, MixingNormLine>();
                          normRounds.flat().forEach(line => uniqueLines.set(nvlIdentityKey(line.material_id, line.ma_nvl, line.ten_nvl_san_xuat), line));
                          return [...uniqueLines.values()].map((displayLine, lineIndex) => (
                            <tr key={`${displayLine.ma_nvl}-${displayLine.ten_nvl}-${lineIndex}`}>
                              <td className="col-stt">{lineIndex + 1}</td><td className="col-code"><NvlGroupCode id={displayLine.material_id} code={displayLine.ma_nvl} name={displayLine.ten_nvl_san_xuat} empty="" /></td><td className="col-name">{materialPrintName(displayLine)}</td>
                              {Array.from({ length: MIXING_ROUNDS_PER_TABLE }, (_, slotIndex) => {
                                const roundWeight = rounds[slotIndex];
                                if (roundWeight === undefined) return <React.Fragment key={slotIndex}><td className="col-round" /><td className="col-round col-round-actual" /></React.Fragment>;
                                const globalRoundIndex = roundOffset + slotIndex;
                                const normLines = normRounds[slotIndex] ?? [];
                                const normLineIndex = normLines.findIndex(line => nvlIdentityKey(line.material_id, line.ma_nvl, line.ten_nvl_san_xuat) === nvlIdentityKey(displayLine.material_id, displayLine.ma_nvl, displayLine.ten_nvl_san_xuat));
                                const normLine = normLines[normLineIndex] ?? displayLine;
                                const pct = normLine?.ty_le_coi ?? (normLine?.don_vi === '%' ? normLine?.gia_tri : null);
                                const kg = normLine
                                  ? (pct !== null && roundWeight > 0
                                      ? (roundWeight * pct) / 100
                                      : (normLine.khoi_luong !== null && Number.isFinite(normLine.khoi_luong)
                                          ? normLine.khoi_luong
                                          : normLine.gia_tri))
                                  : null;
                                const actualWeight = normLineIndex >= 0 ? doc.actualRounds?.[index]?.[globalRoundIndex]?.[normLineIndex]?.weight : null;
                                return <React.Fragment key={slotIndex}><td className="col-round">{formatNumberVi(kg)}</td><td className="col-round col-round-actual">{formatNumberVi(actualWeight)}</td></React.Fragment>;
                              })}
                            </tr>
                          ));
                        })()}</tbody>
                      </table>
                    ))
                  ) : (
                  <table className="mixing-norm-ratio-print-table">
                    <thead>
                      <tr>
                        <th className="col-stt">STT</th>
                        <th className="col-code">Mã NVL</th>
                        <th className="col-name">Tên sản xuất</th>
                        <th className="col-pct">Tỷ lệ</th>
                        <th className="col-kg">Khối lượng</th>
                        <th className="col-kg">Thực tế</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayLines.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="mixing-norm-ratio-print-empty-cell">
                            Chưa có dòng NVL
                          </td>
                        </tr>
                      ) : (
                        displayLines.map((line, lineIndex) => {
                          const { percent, kg } = resolveLinePercentAndKg(line, tong);
                          return (
                            <tr key={`${product.ma_sp}-${line.ma_nvl}-${lineIndex}`}>
                              <td className="col-stt">{lineIndex + 1}</td>
                              <td className="col-code"><NvlGroupCode id={line.material_id} code={line.ma_nvl} name={line.ten_nvl_san_xuat} empty="" /></td>
                              <td className="col-name">{materialPrintName(line)}</td>
                              <td className="col-pct">{percent}</td>
                              <td className="col-kg">{kg ? `${kg} kg` : ''}</td>
                              <td className="col-kg">
                                {formatActualPercentVi(doc.actualValues?.[index]?.[lineIndex]?.percent)}%
                                {' · '}
                                {formatNumberVi(doc.actualValues?.[index]?.[lineIndex]?.weight)} kg
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                  )}

                  {noteText ? (
                    <PrintNote text={noteText} />
                  ) : null}
                </section>
              );
            })}

            {secondaryProducts.length > 0 ? (
              <>
                <h2 className="mixing-norm-ratio-print-group-title">Nguyên liệu phụ</h2>
                {secondaryProducts.map((product, index) => (
                  <NormPrintProductSection
                    key={`secondary-${product.ma_sp}-${index}`}
                    product={product}
                    index={index}
                    mode="secondary"
                    isActual={true}
                  />
                ))}
              </>
            ) : null}
          </>
        ) : (
          <>
            {formulaProducts.map((product, index) => (
              <NormPrintProductSection
                key={`primary-${product.ma_sp}-${index}`}
                product={product}
                index={index}
                mode="primary"
              />
            ))}
          </>
        )}

        {doc.isActual ? <p className="mixing-norm-ratio-print-legend"><strong>Ghi chú:</strong> TT là Thực tế.</p> : null}

        <div className="mixing-norm-ratio-print-footer">
          <div className="mixing-norm-ratio-print-place">
            Việt Trì, ngày {dateParts.day} tháng {dateParts.month} năm {dateParts.year}
          </div>

          <div className="mixing-norm-ratio-print-signatures">
            <div>
              <p className="role">Người lập</p>
              <span>(Ký, ghi rõ họ tên)</span>
            </div>
            <div>
              <p className="role">Người kiểm tra</p>
              <span>(Ký, ghi rõ họ tên)</span>
            </div>
            <div>
              <p className="role">Duyệt</p>
              <span>(Ký, ghi rõ họ tên)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MixingNormRatioPrintBatch({ docs }: { docs: MixingNormRatioPrintDoc[] }) {
  if (docs.length === 0) return null;

  return createPortal(
    <div className="mixing-norm-ratio-print-batch">
      {docs.map((doc, index) => (
        <div
          key={`${doc.maLenhSx || 'none'}-${doc.ngay}-${index}`}
          className="mixing-norm-ratio-print-page"
        >
          <MixingNormRatioPrintSheet doc={doc} />
        </div>
      ))}
    </div>,
    document.body
  );
}
