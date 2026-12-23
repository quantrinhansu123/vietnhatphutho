import { parseSlipNumber } from './parseSlipNumber';

/**
 * Tổng sử dụng sửa tay. `chenh[khối SP]` = số sửa tay − tổng các lần của khối đó.
 * `goc` là dấu vết kg + sản phẩm từng lần lúc sửa: đổi số hoặc sản phẩm một lần thì hết hiệu lực, tổng tự tính lại.
 */
export type TongTay = { goc: string; chenh: Record<string, number> };

type DongNvl = { lan: unknown[]; tong_tay?: TongTay };

const round3 = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;

function dauVet(lan: unknown[], spTheoLan: string[]): string {
  return lan
    .map((value, i) => {
      const kg = round3(parseSlipNumber(value));
      return kg ? `${i + 1}:${kg}:${spTheoLan[i] || ''}` : '';
    })
    .filter(Boolean)
    .join(';');
}

/** Phần sửa tay còn hiệu lực, không thì undefined. */
export function tongTayHieuLuc(row: DongNvl, spTheoLan: string[]): TongTay | undefined {
  return row.tong_tay && row.tong_tay.goc === dauVet(row.lan, spTheoLan) ? row.tong_tay : undefined;
}

export function congLan(lan: unknown[], chiSo?: number[]): number {
  const list = chiSo ? chiSo.map(i => lan[i]) : lan;
  return round3(list.reduce<number>((sum, value) => sum + parseSlipNumber(value), 0));
}

/** Tổng sử dụng cả dòng NVL (mọi khối), đã gồm phần sửa tay. */
export function tongSuDungDong(row: DongNvl, spTheoLan: string[]): number {
  const chenh = Object.values(tongTayHieuLuc(row, spTheoLan)?.chenh || {});
  return round3(chenh.reduce((sum, value) => sum + value, congLan(row.lan)));
}

/** Ghi số sửa tay cho một khối. Ô trống hoặc bằng tổng các lần thì trở lại tự tính. */
export function datTongTay<T extends DongNvl>(row: T, khoi: string, chiSo: number[], text: string, spTheoLan: string[]): T {
  const chenh = { ...(tongTayHieuLuc(row, spTheoLan)?.chenh || {}) };
  delete chenh[khoi];
  const lech = round3(parseSlipNumber(text) - congLan(row.lan, chiSo));
  if (text.trim() && lech !== 0) chenh[khoi] = lech;
  return {
    ...row,
    tong_tay: Object.keys(chenh).length > 0 ? { goc: dauVet(row.lan, spTheoLan), chenh } : undefined
  };
}

/** Bỏ NVL khỏi một khối: xóa kg ở `xoaLan`, giữ nguyên số sửa tay của các khối khác. */
export function boKhoiKhoi<T extends DongNvl & { lan: string[] }>(row: T, khoi: string, xoaLan: Set<number>, spTheoLan: string[]): T {
  const chenh = { ...(tongTayHieuLuc(row, spTheoLan)?.chenh || {}) };
  delete chenh[khoi];
  const lan = row.lan.map((value, i) => (xoaLan.has(i) ? '' : value));
  return { ...row, lan, tong_tay: Object.keys(chenh).length > 0 ? { goc: dauVet(lan, spTheoLan), chenh } : undefined };
}

/** Đọc lại từ `bang_nvl[].tong_tay`. */
export function docTongTay(raw: unknown): TongTay | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const { goc, chenh } = raw as { goc?: unknown; chenh?: unknown };
  if (typeof goc !== 'string' || !chenh || typeof chenh !== 'object') return undefined;
  const entries = Object.entries(chenh).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]));
  return entries.length > 0 ? { goc, chenh: Object.fromEntries(entries) } : undefined;
}
