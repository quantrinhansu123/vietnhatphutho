/**
 * Phần NVL của một Sổ trộn đã nhập lại kho (`tra_kho` do GET /api/so-tron gắn vào, không lưu trong sổ).
 * `bang_ban_giao[].ton_cuoi_ca` luôn lưu số TRƯỚC khi trả kho: ca sau, form trả kho và Thống kê NVL tự trừ.
 * Màn hình và bản in hiện số đã trừ. Đừng lưu số đã trừ vào sổ, sẽ bị trừ hai lần.
 */
export type SoTronTraKho = Record<string, number>;

const maCua = (line: Record<string, any>) => String(line.ma_nvl || line.ma_npl || '').trim();
const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** SL đã trả kho của từng dòng. Trùng mã thì tính vào dòng cuối, cùng cách với bước gửi yêu cầu trả kho. */
export function traKhoTheoDong(lines: Record<string, any>[], traKho: unknown): number[] {
  const byCode = (traKho && typeof traKho === 'object' ? traKho : {}) as SoTronTraKho;
  const last = new Map(lines.map((line, index) => [maCua(line), index]));
  return lines.map((line, index) => {
    const code = maCua(line);
    return code && last.get(code) === index ? Math.max(0, Number(byCode[code]) || 0) : 0;
  });
}

/** Tồn cuối hiện cho người dùng = tồn cuối trước khi trả − đã trả kho. */
export const tonCuoiSauTra = (tonTruocTra: number, daTra: number) => (daTra > 0 ? round3(tonTruocTra - daTra) : tonTruocTra);

/** Tồn cuối ca của một dòng Sổ trộn sau khi trừ phần đã nhập lại kho, dùng làm tồn đầu ca sau. */
export function tonSauTraKho(report: { tra_kho?: unknown; bang_ban_giao?: Record<string, any>[] }, line: Record<string, any>): number {
  const ton = Number(line.ton_cuoi_ca) || 0;
  const lines = report.bang_ban_giao?.includes(line) ? report.bang_ban_giao : [line];
  const returned = traKhoTheoDong(lines, report.tra_kho)[lines.indexOf(line)];
  return returned > 0 ? Math.max(0, tonCuoiSauTra(ton, returned)) : ton;
}
