import { useEffect, useState } from 'react';
import type { CutTarget } from '../../utils/cutTarget';
import { cutTargetSummary } from '../../utils/cutTarget';
import { suggestCutStock, type CutStockRow, type CutStockSuggestion } from './stockSuggestions';

let stockRequest: Promise<CutStockRow[]> | null = null;

/** Xóa cache gợi ý tồn để lần mở/tìm tiếp theo đọc lại tồn kho mới sau khi ghi phiếu. */
export function invalidateCutStockCache(): void {
  stockRequest = null;
}

function loadCutStockRows(): Promise<CutStockRow[]> {
  if (!stockRequest) {
    const now = new Date();
    const to = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    stockRequest = fetch(`/api/nhap-kho?from=2020-01-01&to=${to}`)
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(String(data.error || 'Không tải được tồn kho.'));
        return Array.isArray(data.rows) ? data.rows as CutStockRow[] : [];
      })
      .catch(error => {
        stockRequest = null;
        throw error;
      });
  }
  return stockRequest;
}

/** Gợi ý tấm tồn theo thông số đích. Bấm chọn chỉ điền mã nguồn, không ghi kho. */
export function CutStockHint({
  target,
  onPick
}: {
  target: CutTarget;
  onPick: (maSp: string) => void;
}) {
  const [rows, setRows] = useState<CutStockRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadCutStockRows()
      .then(next => {
        if (!cancelled) setRows(next);
      })
      .catch(err => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được tồn kho.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const ready = Boolean(target.originCode.trim() && target.width.trim() && target.length.trim() && target.quantity > 0);
  const suggestions: CutStockSuggestion[] = ready ? suggestCutStock(target, rows).slice(0, 5) : [];

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-2">
      <p className="text-[11px] font-black uppercase tracking-wide text-amber-900">Gợi ý tồn theo thông số đích</p>
      <p className="mt-0.5 text-[11px] font-semibold text-amber-950/80">
        {cutTargetSummary(target)}. Bấm nhiều lần để thêm từng tấm nguồn cho đủ đơn đích. Chưa ghi kho.
      </p>
      {loading ? <p className="mt-1 text-[11px] font-semibold text-zinc-600">Đang đối chiếu tồn...</p> : null}
      {error ? <p className="mt-1 text-[11px] font-bold text-red-700">{error}</p> : null}
      {!loading && !error && !ready ? (
        <p className="mt-1 text-[11px] font-semibold text-zinc-600">
          Cần mã nguồn, khổ đích, dài đích và số lượng. Ô khổ để trống nghĩa là giữ khổ nguồn, chưa đủ để đối chiếu tồn.
        </p>
      ) : null}
      {!loading && !error && ready && suggestions.length === 0 ? (
        <p className="mt-1 text-[11px] font-semibold text-zinc-600">Không có tấm tồn khớp mã gốc, đơn vị và kích thước đích.</p>
      ) : null}
      {suggestions.length > 0 ? (
        <ul className="mt-1.5 space-y-1">
          {suggestions.map(item => (
            <li key={item.key} className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-white px-2 py-1">
              <span className="min-w-0 flex-1 text-[11px] font-semibold text-zinc-800">
                {item.row.ten_kho} · {item.row.ma_sp} · tồn {item.available}
                {item.remnant ? ' · phần thừa' : ''} · xuất {item.needed} · ra {item.capacity}
                {item.missing > 0 ? ` · thiếu ${item.missing}` : ''}
              </span>
              <button
                type="button"
                onClick={() => onPick(item.row.ma_sp)}
                className="rounded border border-amber-400 bg-amber-100 px-2 py-1 text-[11px] font-black text-amber-950"
              >
                Dùng làm nguồn
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
