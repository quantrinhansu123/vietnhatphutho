import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import {
  MixingNormRatioPrintSheet,
  toPrintDoc,
  type MixingNormRatioPrintDoc
} from '../../components/MixingNormRatioPrintSheet';
import {
  normalizeMixingNormApiRows,
  type MixingNormRow
} from '../../components/MixingNormMaterialsTab';
import type { PlanPtdmRef } from './ptdmPlanHelpers';
import { formatPlanPtdmAttachedAtVn } from './ptdmPlanHelpers';

type Props = {
  open: boolean;
  /** Phiếu PTĐM đã gắn trên dòng kế hoạch (giữ thứ tự gắn). */
  attachments: PlanPtdmRef[];
  /** Khi mở từ 1 phiếu cụ thể, ưu tiên chọn phiếu đó trước. */
  initialId?: string;
  onClose: () => void;
};

function collectApiItems(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const record = data as { records?: unknown; items?: unknown };
    if (Array.isArray(record.records)) return record.records;
    if (Array.isArray(record.items)) return record.items;
  }
  return [];
}

export function PtdmDetailModal({ open, attachments, initialId, onClose }: Props) {
  const ids = useMemo(
    () =>
      [...new Set(attachments.map(item => String(item.dinh_muc_id || '').trim()).filter(Boolean))],
    [attachments]
  );
  const [activeId, setActiveId] = useState('');
  const [rowsById, setRowsById] = useState<Map<string, MixingNormRow>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const preferred = String(initialId || '').trim();
    setActiveId(preferred && ids.includes(preferred) ? preferred : ids[0] || '');
  }, [open, initialId, ids]);

  useEffect(() => {
    if (!open || ids.length === 0) {
      setRowsById(new Map());
      setLoading(false);
      setError(ids.length === 0 && open ? 'Dòng này chưa gắn phiếu PTĐM.' : '');
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const res = await fetch(`/api/bang-tron-vat-tu-dinh-muc?ids=${encodeURIComponent(ids.join(','))}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || 'Không thể tải chi tiết phiếu PTĐM.');
        }
        const rows = normalizeMixingNormApiRows(collectApiItems(data));
        const next = new Map(rows.map(row => [row.id, row]));
        if (!cancelled) {
          setRowsById(next);
          const missing = ids.filter(id => !next.has(id));
          if (missing.length > 0 && next.size === 0) {
            setError(`Không tìm thấy ${missing.length} phiếu PTĐM đã gắn.`);
          } else if (missing.length > 0) {
            setError(`Thiếu ${missing.length} phiếu PTĐM trong dữ liệu định mức.`);
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setRowsById(new Map());
          setError(err?.message || 'Không thể tải chi tiết phiếu PTĐM.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, ids]);

  const activeAttachment = attachments.find(item => item.dinh_muc_id === activeId) || null;
  const activeRow = activeId ? rowsById.get(activeId) || null : null;
  const doc: MixingNormRatioPrintDoc | null = activeRow ? toPrintDoc(activeRow) : null;

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-zinc-950/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết phiếu trộn định mức"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500">PTĐM đã gắn</p>
            <h3 className="truncate text-base font-black text-zinc-950">
              {activeAttachment?.ten_phieu || activeRow?.ten_phieu || 'Chi tiết phiếu trộn định mức'}
            </h3>
            {activeAttachment ? (
              <p className="mt-0.5 text-xs text-zinc-500">
                Gắn: {formatPlanPtdmAttachedAtVn(activeAttachment.thoi_gian_gan)}
                {activeAttachment.so_luong_ap_dung_theo_sp.length > 0 ? (
                  <>
                    {' · '}SL áp dụng:{' '}
                    {activeAttachment.so_luong_ap_dung_theo_sp
                      .map(q => `${q.ma_sp}:${q.so_luong_ap_dung}`)
                      .join(', ')}
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {ids.length > 1 ? (
          <div className="flex flex-wrap gap-1.5 border-b border-zinc-100 px-4 py-2">
            {attachments.map(item => {
              const id = item.dinh_muc_id;
              const selected = id === activeId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveId(id)}
                  className={
                    selected
                      ? 'rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white'
                      : 'rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-white'
                  }
                  title={item.ten_phieu}
                >
                  {item.ten_phieu || id}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-auto bg-zinc-100 p-3 sm:p-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm font-semibold text-zinc-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tải chi tiết phiếu…
            </div>
          ) : error && !doc ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-sm font-semibold text-rose-700">
              {error}
            </p>
          ) : doc ? (
            <>
              {error ? (
                <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                  {error}
                </p>
              ) : null}
              <div className="overflow-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
                <MixingNormRatioPrintSheet doc={doc} />
              </div>
            </>
          ) : (
            <p className="py-16 text-center text-sm font-semibold text-zinc-500">Không có dữ liệu phiếu để hiển thị.</p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
