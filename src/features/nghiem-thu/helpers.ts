import type { NghiemThuFormState, NghiemThuImage, NghiemThuRecord } from './types';

const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function isValidTimeHm(value: string): boolean {
  return TIME_RE.test(String(value || '').trim());
}

/** Reject data URLs / raw base64 — only persist remote image URLs. */
export function normalizeNghiemThuImages(raw: unknown): NghiemThuImage[] {
  if (!Array.isArray(raw)) return [];
  const out: NghiemThuImage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const url = String(row.url ?? row.imageUrl ?? '').trim();
    if (!url || /^data:/i.test(url) || url.length > 2048) continue;
    if (!/^https?:\/\//i.test(url)) continue;
    out.push({
      url,
      public_id: String(row.public_id ?? row.publicId ?? row.imagePublicId ?? '').trim()
    });
  }
  return out;
}

export function extractClipboardImageFiles(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return [];
  const files: File[] = [];
  const items = clipboardData.items;
  if (items) {
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      if (!item || item.kind !== 'file' || !item.type.startsWith('image/')) continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  if (files.length === 0 && clipboardData.files?.length) {
    for (const file of Array.from(clipboardData.files)) {
      if (file.type.startsWith('image/')) files.push(file);
    }
  }
  return files;
}

export function splitNgayThoiGian(iso: string): { ngay: string; gio: string } {
  const raw = String(iso || '').trim();
  if (!raw) return { ngay: '', gio: '' };
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    return match ? { ngay: match[1], gio: match[2] } : { ngay: '', gio: '' };
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const get = (type: string) => parts.find(part => part.type === type)?.value || '';
  return {
    ngay: `${get('year')}-${get('month')}-${get('day')}`,
    gio: `${get('hour')}:${get('minute')}`
  };
}

export function combineNgayGio(ngay: string, gio: string): string | null {
  const day = String(ngay || '').trim();
  const time = String(gio || '').trim() || '00:00';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isValidTimeHm(time)) return null;
  const [year, month, dayNum] = day.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, dayNum);
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() + 1 !== month || probe.getUTCDate() !== dayNum) {
    return null;
  }
  const asLocal = new Date(year, month - 1, dayNum, hour, minute, 0, 0);
  if (Number.isNaN(asLocal.getTime())) return null;
  return asLocal.toISOString();
}

export function formatNgayThoiGianVN(iso: string): string {
  const { ngay, gio } = splitNgayThoiGian(iso);
  if (!ngay) return '-';
  const [y, m, d] = ngay.split('-');
  return `${d}/${m}/${y}${gio ? ` ${gio}` : ''}`;
}

export function emptyNghiemThuForm(nguoiLap = ''): NghiemThuFormState {
  const now = splitNgayThoiGian(new Date().toISOString());
  return {
    ngay: now.ngay,
    gio: now.gio || '08:00',
    mo_ta_van_de: '',
    phuong_an_giai_quyet: '',
    ngay_hoan_thanh: '',
    anh_minh_hoa: [],
    nguoi_lap: nguoiLap
  };
}

export function recordToForm(record: NghiemThuRecord): NghiemThuFormState {
  const { ngay, gio } = splitNgayThoiGian(record.ngay_thoi_gian);
  return {
    ngay,
    gio: gio || '00:00',
    mo_ta_van_de: record.mo_ta_van_de || '',
    phuong_an_giai_quyet: record.phuong_an_giai_quyet || '',
    ngay_hoan_thanh: record.ngay_hoan_thanh || '',
    anh_minh_hoa: normalizeNghiemThuImages(record.anh_minh_hoa),
    nguoi_lap: record.nguoi_lap || ''
  };
}

export function normalizeNghiemThuRecord(raw: unknown): NghiemThuRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = String(row.id || '').trim();
  if (!id) return null;
  return {
    id,
    ngay_thoi_gian: String(row.ngay_thoi_gian || ''),
    mo_ta_van_de: String(row.mo_ta_van_de || ''),
    phuong_an_giai_quyet: String(row.phuong_an_giai_quyet || ''),
    ngay_hoan_thanh: String(row.ngay_hoan_thanh || '').slice(0, 10),
    anh_minh_hoa: normalizeNghiemThuImages(row.anh_minh_hoa),
    nguoi_lap: String(row.nguoi_lap || ''),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || '')
  };
}

export function matchesNghiemThuSearch(record: NghiemThuRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    record.mo_ta_van_de,
    record.phuong_an_giai_quyet,
    record.nguoi_lap,
    formatNgayThoiGianVN(record.ngay_thoi_gian),
    record.ngay_hoan_thanh
  ].join(' ').toLowerCase();
  return hay.includes(q);
}
