/** Tồn cuối ca của một dòng Sổ trộn sau khi trừ phần đã nhập lại kho (`tra_kho` do GET /api/so-tron gắn vào). */
export type SoTronTraKho = Record<string, number>;

export function tonSauTraKho(report: { tra_kho?: unknown }, line: Record<string, any>): number {
  const ton = Number(line.ton_cuoi_ca) || 0;
  const traKho = (report.tra_kho && typeof report.tra_kho === 'object' ? report.tra_kho : {}) as SoTronTraKho;
  const returned = Number(traKho[String(line.ma_nvl || line.ma_npl || '').trim()]) || 0;
  return returned > 0 ? Math.max(0, Math.round((ton - returned) * 1000) / 1000) : ton;
}
