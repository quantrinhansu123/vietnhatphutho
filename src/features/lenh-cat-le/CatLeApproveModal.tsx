import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, PackageCheck, Printer, RefreshCw, Warehouse, X } from 'lucide-react';
import { formatDateVN } from '../so-che-do-may';
import type { CatLeLenh } from './index';
import {
  inferKhoChinhTuNhom,
  isRetiredCatLeKho,
  normalizeCatLeSanPhamList,
  resolveCatLeNhomVthh,
  type CatLeSanPhamLine
} from './logic';
import {
  CAT_LE_IMPORT_KINDS,
  catLePiece,
  catLeStockKey,
  catLeStockQty,
  pendingCatLeExports,
  pendingCatLeImports,
  type CatLeStockKind
} from './stockActions';

interface CatLeApproveModalProps {
  lenh: CatLeLenh;
  warehouses: string[];
  warehousesLoading: boolean;
  warehousesError: string;
  onReloadWarehouses: () => void;
  exportBusy: boolean;
  importBusy: boolean;
  actionError: string;
  onApproveExport: () => Promise<void>;
  onApproveImport: (khoByKey: Record<string, string>) => Promise<void>;
  onPrint: (row: CatLeLenh) => void;
  onClose: () => void;
}

function fmtQty(value: number | null | undefined): string {
  if (!Number.isFinite(Number(value))) return '—';
  return String(Math.round(Number(value) * 1000) / 1000);
}

function defaultKhoNguon(lenh: CatLeLenh, line: CatLeSanPhamLine): string {
  const lenhKho = String(lenh.kho_nguon || '').trim();
  if (lenhKho && !isRetiredCatLeKho(lenhKho)) return lenhKho;
  const nhom = resolveCatLeNhomVthh(
    line.san_pham_nguon?.nhom_vthh,
    line.san_pham_nguon?.ten_sp,
    line.san_pham_nguon?.ma_sp || line.san_pham_nguon?.ma_amis
  );
  return inferKhoChinhTuNhom(nhom) || '';
}

function importKindLabel(kind: Exclude<CatLeStockKind, 'nguon'>, line: CatLeSanPhamLine): string {
  if (kind === 'cat_1') return 'Cắt (TP)';
  if (kind === 'cat_du') return 'Cắt dư';
  if (kind === 'cat_2') return line.san_pham_cat_3 ? 'Còn lại 1' : 'Còn lại';
  return 'Còn lại 2';
}

function importKindBadgeClass(kind: Exclude<CatLeStockKind, 'nguon'>): string {
  if (kind === 'cat_1') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (kind === 'cat_du') return 'border-sky-200 bg-sky-50 text-sky-800';
  if (kind === 'cat_2') return 'border-amber-200 bg-amber-50 text-amber-800';
  return 'border-orange-200 bg-orange-50 text-orange-800';
}

export function CatLeApproveModal({
  lenh,
  warehouses,
  warehousesLoading,
  warehousesError,
  onReloadWarehouses,
  exportBusy,
  importBusy,
  actionError,
  onApproveExport,
  onApproveImport,
  onPrint,
  onClose
}: CatLeApproveModalProps) {
  const [khoByKey, setKhoByKey] = useState<Record<string, string>>({});
  const [bulkKho, setBulkKho] = useState('');

  const lines = useMemo(() => normalizeCatLeSanPhamList(lenh.san_pham), [lenh.san_pham]);
  const actions = lenh.kho_actions || {};

  const pendingExports = useMemo(() => pendingCatLeExports(lines, actions), [lines, actions]);
  const pendingImports = useMemo(() => pendingCatLeImports(lines, actions), [lines, actions]);

  useEffect(() => {
    setKhoByKey({});
    setBulkKho('');
  }, [lenh.id]);

  useEffect(() => {
    setKhoByKey(prev => {
      let changed = false;
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (actions[k]) {
          changed = true;
        } else {
          next[k] = v;
        }
      }
      return changed ? next : prev;
    });
  }, [actions]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !exportBusy && !importBusy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exportBusy, importBusy, onClose]);

  const exportRows = useMemo(
    () =>
      lines.flatMap((line, index) => {
        const piece = catLePiece(line, 'nguon');
        if (!piece) return [];
        const key = catLeStockKey(index, 'nguon');
        const qty = catLeStockQty(line, 'nguon');
        const kg = Number(piece.kg) || 0;
        const m2 = Number(piece.m2) || 0;
        return [
          {
            key,
            index,
            line,
            code: String(line.san_pham_nguon.ma_amis || line.san_pham_nguon.ma_sp || '').trim(),
            tenSp: String(piece.ten_sp || '').trim(),
            donVi: String(line.san_pham_nguon.don_vi || 'Tấm').trim(),
            qty,
            totalKg: Math.round(qty * kg * 1000) / 1000,
            totalM2: Math.round(qty * m2 * 1000) / 1000,
            khoXuat: defaultKhoNguon(lenh, line),
            done: actions[key]
          }
        ];
      }),
    [lines, actions, lenh]
  );

  const importRows = useMemo(
    () =>
      lines.flatMap((line, index) =>
        CAT_LE_IMPORT_KINDS.flatMap(kind => {
          const piece = catLePiece(line, kind);
          if (!piece) return [];
          const key = catLeStockKey(index, kind);
          const qty = catLeStockQty(line, kind);
          const kg = Number(piece.kg) || 0;
          const m2 = Number(piece.m2) || 0;
          const nguonCode = String(line.san_pham_nguon.ma_amis || line.san_pham_nguon.ma_sp || '').trim();
          return [
            {
              key,
              index,
              kind,
              line,
              label: importKindLabel(kind, line),
              code: String(piece.ma_amis || '').trim() || nguonCode,
              tenSp: String(piece.ten_sp || '').trim(),
              donVi: String(line.san_pham_nguon.don_vi || 'Tấm').trim(),
              qty,
              totalKg: Math.round(qty * kg * 1000) / 1000,
              totalM2: Math.round(qty * m2 * 1000) / 1000,
              suggestedKho: defaultKhoNguon(lenh, line),
              done: actions[key]
            }
          ];
        })
      ),
    [lines, actions, lenh]
  );

  const allExportsDone = exportRows.length > 0 && pendingExports.length === 0;
  const selectedImportCount = pendingImports.filter(item => Boolean(String(khoByKey[item.key] || '').trim())).length;
  const allImportWarehousesPicked = pendingImports.length === 0 || selectedImportCount === pendingImports.length;
  const busy = exportBusy || importBusy;
  const canSubmitImport =
    !busy &&
    !warehousesLoading &&
    allExportsDone &&
    allImportWarehousesPicked &&
    lenh.trang_thai === 'moi';

  const applyAllKho = () => {
    if (!bulkKho) return;
    setKhoByKey(prev => {
      const next = { ...prev };
      for (const item of pendingImports) {
        next[item.key] = bulkKho;
      }
      return next;
    });
  };

  const applySourceKho = () => {
    if (warehouses.length === 0) return;
    setKhoByKey(prev => {
      const next = { ...prev };
      for (const row of importRows) {
        if (row.done) continue;
        if (warehouses.includes(row.suggestedKho)) {
          next[row.key] = row.suggestedKho;
        }
      }
      return next;
    });
  };

  const handleSubmitImport = () => {
    if (!canSubmitImport) return;
    const payload: Record<string, string> = {};
    for (const item of pendingImports) {
      const picked = String(khoByKey[item.key] || '').trim();
      if (picked) payload[item.key] = picked;
    }
    void onApproveImport(payload);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-2 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Duyệt lệnh cắt lẻ ${lenh.ma_lenh}`}
      onClick={event => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-[96vw] max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <PackageCheck className="h-3.5 w-3.5" />
              </span>
              <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                Duyệt lệnh cắt lẻ · {lenh.ma_lenh}
              </h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  allExportsDone
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-sky-300 bg-sky-50 text-sky-800'
                }`}
              >
                Bước 1: {allExportsDone ? 'Đã xuất kho nguồn' : 'Duyệt xuất kho'}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  pendingImports.length === 0 && allExportsDone
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : allExportsDone
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-zinc-200 bg-zinc-100 text-zinc-500'
                }`}
              >
                Bước 2: Chọn kho đích &amp; nhập kho
              </span>
            </div>
            <p className="text-xs font-semibold text-zinc-500">
              Ngày lệnh: {formatDateVN(lenh.ngay_cat)} · Người TH: {lenh.nguoi_thuc_hien || '—'} · Người lập:{' '}
              {lenh.nguoi_lap || '—'}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng duyệt lệnh"
            className="rounded-lg border border-zinc-200 p-2 text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {actionError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{actionError}</span>
            </div>
          ) : null}

          {/* Bước 1: Duyệt lệnh xuất kho (SP nguồn) */}
          <section
            data-approve-step="export"
            className={`space-y-3 rounded-xl border p-3.5 ${
              allExportsDone ? 'border-emerald-200 bg-emerald-50/25' : 'border-sky-200 bg-sky-50/35'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-sky-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                  Bước 1 · Lệnh xuất kho
                </span>
                <span className="text-xs font-bold text-zinc-800">
                  Xuất sản phẩm nguồn trước khi tạo phiếu nhập kho thành phẩm và phần còn lại
                </span>
              </div>
              {allExportsDone ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Đã duyệt xuất kho đủ {exportRows.length}/{exportRows.length} dòng nguồn
                  </span>
                  <button
                    type="button"
                    onClick={() => onPrint(lenh)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> In phiếu xuất
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-approve-action="export"
                  disabled={busy || exportRows.length === 0}
                  onClick={() => void onApproveExport()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-black text-white shadow-xs transition hover:bg-sky-700 disabled:opacity-50"
                >
                  {exportBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PackageCheck className="h-3.5 w-3.5" />}
                  {exportBusy ? 'Đang duyệt xuất kho…' : `Duyệt lệnh xuất kho (${pendingExports.length} dòng)`}
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-2.5 py-2">SP</th>
                    <th className="px-2.5 py-2">Mã AMIS nguồn</th>
                    <th className="px-2.5 py-2">Tên sản xuất</th>
                    <th className="px-2.5 py-2 text-right">SL</th>
                    <th className="px-2.5 py-2">ĐVT</th>
                    <th className="px-2.5 py-2 text-right">Tổng kg</th>
                    <th className="px-2.5 py-2 text-right">m²</th>
                    <th className="px-2.5 py-2">Kho xuất</th>
                    <th className="px-2.5 py-2">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {exportRows.map(row => (
                    <tr key={row.key}>
                      <td className="px-2.5 py-2 font-black text-zinc-700">SP {row.index + 1}</td>
                      <td className="px-2.5 py-2 font-mono font-bold text-zinc-900">{row.code || '—'}</td>
                      <td className="px-2.5 py-2 font-semibold text-zinc-800">{row.tenSp || '—'}</td>
                      <td className="px-2.5 py-2 text-right font-black tabular-nums text-zinc-900">{fmtQty(row.qty)}</td>
                      <td className="px-2.5 py-2 font-semibold text-zinc-600">{row.donVi}</td>
                      <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-zinc-700">
                        {row.totalKg > 0 ? `${fmtQty(row.totalKg)} kg` : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-zinc-700">
                        {row.totalM2 > 0 ? `${fmtQty(row.totalM2)} m²` : '—'}
                      </td>
                      <td className="px-2.5 py-2 font-bold text-sky-900">{row.done?.kho || row.khoXuat || 'Chưa xác định kho'}</td>
                      <td className="px-2.5 py-2">
                        {row.done ? (
                          <div className="space-y-0.5 text-[11px] font-bold text-emerald-700">
                            <span className="block">Đã xuất · {row.done.kho}</span>
                            <button
                              type="button"
                              onClick={() => onPrint(lenh)}
                              className="font-mono underline hover:text-emerald-900"
                            >
                              {row.done.ma_phieu}
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            Chờ xuất kho
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {exportRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-4 text-center font-bold text-zinc-400">
                        Lệnh chưa có dòng sản phẩm nguồn.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bước 2: Chọn kho đích cho sản phẩm cuối & Duyệt tạo phiếu nhập kho */}
          <section
            data-approve-step="import"
            className={`space-y-3 rounded-xl border p-3.5 ${
              allExportsDone ? 'border-emerald-200 bg-emerald-50/25' : 'border-zinc-200 bg-zinc-50/70'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                  Bước 2 · Chọn kho đích &amp; Nhập kho
                </span>
                <span className="text-xs font-bold text-zinc-800">
                  Chọn kho đích cho từng sản phẩm sau cắt và duyệt để tạo toàn bộ phiếu nhập kho liên quan
                </span>
              </div>
              {pendingImports.length > 0 ? (
                <span className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-black text-zinc-700">
                  Đã chọn kho đích: {selectedImportCount}/{pendingImports.length} dòng
                </span>
              ) : null}
            </div>

            {!allExportsDone ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
                Hoàn thành Bước 1 (Duyệt lệnh xuất kho) trước khi duyệt tạo phiếu nhập kho. Bạn vẫn có thể chọn trước kho đích bên dưới.
              </div>
            ) : null}

            {warehousesError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                <span>{warehousesError}</span>
                <button
                  type="button"
                  onClick={onReloadWarehouses}
                  className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1 text-xs font-black text-red-700 hover:bg-red-50"
                >
                  <RefreshCw className="h-3 w-3" /> Tải lại kho
                </button>
              </div>
            ) : null}

            {pendingImports.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 bg-white p-2.5">
                <span className="inline-flex items-center gap-1 text-xs font-black text-zinc-700">
                  <Warehouse className="h-3.5 w-3.5 text-zinc-500" />
                  Chọn nhanh kho đích:
                </span>
                <select
                  aria-label="Chọn kho đích chung"
                  value={bulkKho}
                  disabled={busy || warehousesLoading}
                  onChange={e => setBulkKho(e.target.value)}
                  className="h-9 min-w-[200px] rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-bold text-zinc-800 outline-none focus:border-emerald-500"
                >
                  <option value="">
                    {warehousesLoading ? 'Đang tải danh mục kho…' : '— Chọn kho đích chung —'}
                  </option>
                  {warehouses.map(kho => (
                    <option key={kho} value={kho}>
                      {kho}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-approve-action="apply-all-kho"
                  disabled={!bulkKho || busy || warehousesLoading}
                  onClick={applyAllKho}
                  className="h-9 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-black text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-40"
                >
                  Áp dụng cho tất cả
                </button>
                <button
                  type="button"
                  data-approve-action="fill-source-kho"
                  disabled={busy || warehousesLoading || warehouses.length === 0}
                  onClick={applySourceKho}
                  className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-40"
                >
                  Theo kho nguồn
                </button>
              </div>
            ) : null}

            <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
              <table className="w-full min-w-[880px] text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-2.5 py-2">SP / Loại</th>
                    <th className="px-2.5 py-2">Mã AMIS mới</th>
                    <th className="px-2.5 py-2">Tên sản xuất</th>
                    <th className="px-2.5 py-2 text-right">SL</th>
                    <th className="px-2.5 py-2">ĐVT</th>
                    <th className="px-2.5 py-2 text-right">Tổng kg</th>
                    <th className="px-2.5 py-2 text-right">m²</th>
                    <th className="px-2.5 py-2 min-w-[220px]">Kho đích *</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {importRows.map(row => (
                    <tr key={row.key}>
                      <td className="px-2.5 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-black text-zinc-700">SP {row.index + 1}</span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${importKindBadgeClass(row.kind)}`}>
                            {row.label}
                          </span>
                        </div>
                      </td>
                      <td className="px-2.5 py-2 font-mono font-bold text-zinc-900">{row.code || '—'}</td>
                      <td className="px-2.5 py-2 font-semibold text-zinc-800">{row.tenSp || '—'}</td>
                      <td className="px-2.5 py-2 text-right font-black tabular-nums text-zinc-900">{fmtQty(row.qty)}</td>
                      <td className="px-2.5 py-2 font-semibold text-zinc-600">{row.donVi}</td>
                      <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-zinc-700">
                        {row.totalKg > 0 ? `${fmtQty(row.totalKg)} kg` : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-zinc-700">
                        {row.totalM2 > 0 ? `${fmtQty(row.totalM2)} m²` : '—'}
                      </td>
                      <td className="px-2.5 py-2">
                        {row.done ? (
                          <div className="space-y-0.5 text-[11px] font-bold text-emerald-700">
                            <span className="block">Đã nhập · {row.done.kho}</span>
                            <button
                              type="button"
                              onClick={() => onPrint(lenh)}
                              className="font-mono underline hover:text-emerald-900"
                            >
                              {row.done.ma_phieu}
                            </button>
                          </div>
                        ) : (
                          <select
                            aria-label={`Kho đích SP ${row.index + 1} ${row.kind}`}
                            value={khoByKey[row.key] || ''}
                            disabled={busy || warehousesLoading}
                            onChange={e =>
                              setKhoByKey(prev => ({
                                ...prev,
                                [row.key]: e.target.value
                              }))
                            }
                            className={`h-9 w-full rounded-lg border px-2 text-xs font-bold outline-none focus:border-emerald-500 ${
                              khoByKey[row.key]
                                ? 'border-emerald-300 bg-emerald-50/40 text-zinc-900'
                                : 'border-zinc-300 bg-white text-zinc-700'
                            }`}
                          >
                            <option value="">
                              {warehousesLoading ? 'Đang tải kho…' : '— Chọn kho đích —'}
                            </option>
                            {warehouses.map(kho => (
                              <option key={kho} value={kho}>
                                {kho}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                  {importRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-4 text-center font-bold text-zinc-400">
                        Lệnh chưa có sản phẩm sau cắt.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <span className="text-xs font-semibold text-zinc-500">
            Bước 1 trừ tồn kho nguồn; Bước 2 tạo phiếu nhập kho + cập nhật tồn vào từng kho đích đã chọn.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
            >
              Đóng
            </button>
            <button
              type="button"
              data-approve-action="import"
              disabled={!canSubmitImport}
              onClick={handleSubmitImport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-40"
            >
              {importBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              {importBusy
                ? 'Đang tạo phiếu nhập kho…'
                : pendingImports.length === 0 && allExportsDone
                  ? 'Hoàn tất duyệt lệnh'
                  : `Duyệt & tạo phiếu nhập kho (${pendingImports.length} phiếu)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
