export type MembraneProductWeightInput = {
  ma_sp?: unknown;
  ten_sp?: unknown;
  mang?: unknown;
  so_luong?: unknown;
  trong_luong?: unknown;
  kg_1_sp?: unknown;
  m2_1_sp?: unknown;
  m_dai_1_sp?: unknown;
};

const SOLID_FILM_KG_M2: Record<string, number> = {
  '1.22': 0.092896,
  '1.52': 0.1120219,
  '1.56': 0.0918803,
  '1.82': 0.0897436,
  '2.1': 0.0857143
};

const HOLLOW_FILM_KG_M: Record<string, number> = {
  HA: 0.13,
  SUN: 0.132759,
  ECO: 0.136667,
  ST: 0.133333
};

function numeric(value: unknown): number {
  const raw = String(value ?? '').trim().replace(/\s/g, '');
  if (!raw) return 0;
  const lastComma = raw.lastIndexOf(',');
  const lastDot = raw.lastIndexOf('.');
  let normalized = raw;
  if (lastComma >= 0 && lastDot >= 0) {
    normalized = lastDot > lastComma ? raw.replace(/,/g, '') : raw.replace(/\./g, '').replace(',', '.');
  } else if (lastComma >= 0) {
    normalized = /^-?\d{1,3}(,\d{3})+$/.test(raw) ? raw.replace(/,/g, '') : raw.replace(',', '.');
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function productionKind(row: MembraneProductWeightInput, machine: string): 'dac' | 'rong' | 'song' | '' {
  const product = `${String(row.ten_sp || '')} ${String(row.ma_sp || '')}`.toLocaleLowerCase('vi');
  if (/rỗng/u.test(product)) return 'rong';
  if (/đặc/u.test(product)) return 'dac';
  if (/sóng/u.test(product)) return 'song';
  const machineText = String(machine || '').toLocaleLowerCase('vi');
  if (/rỗng/u.test(machineText)) return 'rong';
  if (/đặc/u.test(machineText)) return 'dac';
  if (/sóng/u.test(machineText)) return 'song';
  return '';
}

function filmKey(value: unknown): string {
  const normalized = String(value || '').trim().toLocaleUpperCase('vi').replace(/\s+/g, ' ');
  if (normalized === 'SUN PC') return 'SUN';
  if (normalized === 'STD' || normalized === 'STANDA') return 'ST';
  return normalized;
}

function widthKey(row: MembraneProductWeightInput, areaPerUnit: number, lengthPerUnit: number): string {
  const ratio = areaPerUnit > 0 && lengthPerUnit > 0 ? areaPerUnit / lengthPerUnit : 0;
  const fromRatio = Object.keys(SOLID_FILM_KG_M2).find(width => Math.abs(Number(width) - ratio) <= 0.035);
  if (fromRatio) return fromRatio;
  const name = String(row.ten_sp || '').match(/(\d+(?:[.,]\d+)?)\s*m\b/iu);
  if (!name) return '';
  const width = numeric(name[1]);
  return Object.keys(SOLID_FILM_KG_M2).find(item => Math.abs(Number(item) - width) <= 0.035) || '';
}

/** Trọng lượng nhựa chưa tính màng; undefined khi thiếu thông số để tính chính xác. */
export function weightWithoutMembrane(row: MembraneProductWeightInput, machine: string): number | undefined {
  const gross = numeric(row.trong_luong) || numeric(row.kg_1_sp) * numeric(row.so_luong);
  if (!(gross >= 0) || !Number.isFinite(gross)) return undefined;
  const kind = productionKind(row, machine);
  const membrane = filmKey(row.mang);
  if (!membrane || kind === 'song') return Number(gross.toFixed(6));

  const quantity = numeric(row.so_luong);
  if (!(quantity > 0)) return undefined;
  let filmWeight = 0;
  if (kind === 'dac') {
    const m2PerUnit = numeric(row.m2_1_sp);
    const lengthPerUnit = numeric(row.m_dai_1_sp);
    const width = widthKey(row, m2PerUnit, lengthPerUnit);
    const rate = SOLID_FILM_KG_M2[width];
    if (!rate || !(m2PerUnit > 0)) return undefined;
    filmWeight = rate * m2PerUnit * quantity;
  } else if (kind === 'rong') {
    const rate = HOLLOW_FILM_KG_M[membrane];
    const lengthPerUnit = numeric(row.m_dai_1_sp);
    if (!rate || !(lengthPerUnit > 0)) return undefined;
    filmWeight = rate * lengthPerUnit * quantity;
  } else {
    return undefined;
  }
  return Number(Math.max(0, gross - filmWeight).toFixed(6));
}
