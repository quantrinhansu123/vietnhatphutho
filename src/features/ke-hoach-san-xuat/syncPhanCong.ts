import { isExternalStaffCode } from '../../utils/externalStaff';
import { shiftNamesMatch, type ShiftOption, type ShiftSetting } from '../../utils/shiftSettings';
import { normalizeWorkTasks } from './workTasks';

export const SCHEDULE_NOTE_MARKER = '__SCHEDULE_NOTE__';
export const GENERAL_SCHEDULE_NOTE_MARKER = 'GENERAL_NOTE';

export const EXTRA_SCHEDULE_MACHINES = [
  { code: 'CONG_VIEC_KHAC', name: 'Công việc khác' },
  { code: 'HANH_CHINH', name: 'Hành chính' },
  { code: 'KHONG_CHAY', name: 'Không chạy' }
] as const;

export type SyncMachineCatalogItem = {
  ma_may?: unknown;
  code?: unknown;
  ten_may?: unknown;
  name?: unknown;
};

export type SyncStaffCatalogItem = {
  ma_nhan_su?: unknown;
  code?: unknown;
  nhan_su?: unknown;
  name?: unknown;
};

export type SyncPlanLineInput = {
  nguon?: string | null;
  cong_viec?: string | null;
  chi_tiet_cong_viec?: unknown;
  lenh_sx_id?: number | string | null;
  ma_lenh_sx?: string | null;
  ca?: string | null;
  may?: string | null;
  vi_tri?: string | null;
  nhan_su?: string | null;
  ghi_chu?: string | null;
};

export type ExistingPhanCongRow = {
  id: string | number;
  id_lenh_sx?: number | string | null;
  ma_lenh_sx?: string | null;
  ngay_lam_viec?: string | null;
  ca_lam_viec?: string | null;
  vai_tro?: string | null;
  ma_nhan_su?: string | null;
  ma_may?: string | null;
  may?: string | null;
  thoi_gian_bat_dau?: string | null;
  thoi_gian_ket_thuc?: string | null;
  ghi_chu?: string | null;
  removable?: boolean | null;
};

export type DesiredPhanCongEntry = {
  ngay_lam_viec: string;
  ma_may: string;
  may: string;
  ca_lam_viec: string;
  ma_nhan_su: string;
  id_lenh_sx: number | null;
  ma_lenh_sx: string | null;
  explicitStart: string;
  explicitEnd: string;
  shiftStart: string;
  shiftEnd: string;
  ghi_chu: string;
};

export type PhanCongInsertRow = {
  id_lenh_sx: number | null;
  ma_lenh_sx: string | null;
  ngay_lam_viec: string;
  ca_lam_viec: string;
  vai_tro: null;
  ma_nhan_su: string;
  ma_may: string;
  may: string | null;
  thoi_gian_bat_dau: string | null;
  thoi_gian_ket_thuc: string | null;
  ghi_chu: string | null;
  removable: boolean;
};

export type PhanCongUpdatePatch = {
  id_lenh_sx?: number | null;
  ma_lenh_sx?: string | null;
  may?: string | null;
  thoi_gian_bat_dau?: string | null;
  thoi_gian_ket_thuc?: string | null;
  ghi_chu?: string | null;
};

export type PhanCongSyncOperations = {
  toInsert: PhanCongInsertRow[];
  toUpdate: Array<{ id: string; patch: PhanCongUpdatePatch }>;
  toDeleteIds: string[];
};

function normText(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTimeHHMM(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw || raw === '-') return '';
  const match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return '';
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function buildShiftOptionsForMatch(shiftSettings: readonly ShiftSetting[]): ShiftOption[] {
  const timeSettings = shiftSettings.filter(item => item.loaiCaiDat === 'Thời gian');
  const source = timeSettings.length > 0 ? timeSettings : shiftSettings;
  return source
    .map(item => ({
      value: item.name || item.code,
      label: item.name || item.code
    }))
    .filter(item => Boolean(item.value));
}

export function resolveMachineForSync(
  rawMachine: string,
  machines: readonly SyncMachineCatalogItem[] = []
): { ma_may: string; may: string } | null {
  const trimmed = String(rawMachine ?? '').trim();
  if (!trimmed || trimmed === '-') return null;

  const targetLower = trimmed.toLowerCase();
  const targetNorm = normText(trimmed);

  const catalog = [
    ...machines
      .map(item => {
        const code = String(item.ma_may ?? item.code ?? '').trim();
        const name = String(item.ten_may ?? item.name ?? code).trim();
        return code || name ? { ma_may: code || name, may: name || code } : null;
      })
      .filter((item): item is { ma_may: string; may: string } => Boolean(item)),
    ...EXTRA_SCHEDULE_MACHINES.map(extra => ({ ma_may: extra.code, may: extra.name }))
  ];

  const aliases = (entry: { ma_may: string; may: string }) => [
    entry.ma_may,
    entry.may,
    `${entry.ma_may} · ${entry.may}`,
    `${entry.may} (${entry.ma_may})`
  ];

  const exactMatch = catalog.find(entry =>
    aliases(entry).some(alias => alias.trim().toLowerCase() === targetLower)
  );
  if (exactMatch) return exactMatch;

  const normMatch = catalog.find(entry =>
    aliases(entry).some(alias => normText(alias) === targetNorm)
  );
  if (normMatch) return normMatch;

  return { ma_may: trimmed, may: trimmed };
}

export function resolveStaffCodeForSync(
  rawToken: string,
  staffCatalog: readonly SyncStaffCatalogItem[] = []
): string {
  const trimmed = String(rawToken ?? '').trim();
  if (!trimmed || trimmed === '-') return '';
  const normalizedToken = normText(trimmed);
  if (normalizedToken === 'chua phan cong') return '';
  if (isExternalStaffCode(trimmed)) return trimmed;

  const lower = trimmed.toLowerCase();
  const normalizedCatalog = staffCatalog
    .map(item => {
      const code = String(item.ma_nhan_su ?? item.code ?? '').trim();
      const name = String(item.nhan_su ?? item.name ?? '').trim();
      return code || name ? { code: code || name, name: name || code } : null;
    })
    .filter((item): item is { code: string; name: string } => Boolean(item));

  const byCode = normalizedCatalog.find(item => item.code.toLowerCase() === lower);
  if (byCode) return byCode.code;

  const byNameExact = normalizedCatalog.find(item => item.name.toLowerCase() === lower);
  if (byNameExact) return byNameExact.code;

  const byNameNorm = normalizedCatalog.find(item => normText(item.name) === normalizedToken);
  if (byNameNorm) return byNameNorm.code;

  return trimmed;
}

export function resolveShiftForSync(
  rawShift: string,
  shiftSettings: readonly ShiftSetting[] = []
): { ca_lam_viec: string; startTime: string; endTime: string } {
  const trimmed = String(rawShift ?? '').trim();
  if (!trimmed || trimmed === '-') {
    return { ca_lam_viec: '', startTime: '', endTime: '' };
  }

  const timeSettings = shiftSettings.filter(item => item.loaiCaiDat === 'Thời gian');
  const pool = [...timeSettings, ...shiftSettings.filter(item => item.loaiCaiDat !== 'Thời gian')];
  const shiftOpts = buildShiftOptionsForMatch(shiftSettings);

  const match = pool.find(setting => {
    const primary = setting.name || setting.code;
    return (
      (primary && shiftNamesMatch(primary, trimmed, shiftOpts)) ||
      (setting.code && shiftNamesMatch(setting.code, trimmed, shiftOpts))
    );
  });

  if (match) {
    return {
      ca_lam_viec: match.name || match.code,
      startTime: normalizeTimeHHMM(match.startTime),
      endTime: normalizeTimeHHMM(match.endTime)
    };
  }

  return { ca_lam_viec: trimmed, startTime: '', endTime: '' };
}

function splitStaffTokens(raw: unknown): string[] {
  return String(raw ?? '')
    .split(',')
    .map(token => token.trim())
    .filter(token => token && token !== '-');
}

function splitShiftTokens(raw: unknown): string[] {
  return String(raw ?? '')
    .split(',')
    .map(token => token.trim())
    .filter(token => token && token !== '-');
}

function appendUniqueNote(existingNote: string, incomingNote: string): string {
  const incoming = incomingNote.trim();
  if (!incoming) return existingNote;
  if (!existingNote) return incoming;
  const parts = existingNote.split('; ').map(part => part.trim()).filter(Boolean);
  if (parts.includes(incoming)) return existingNote;
  return `${existingNote}; ${incoming}`;
}

export function extractDesiredPhanCongEntries(options: {
  planDate: string;
  lines: readonly SyncPlanLineInput[];
  machines?: readonly SyncMachineCatalogItem[];
  staffCatalog?: readonly SyncStaffCatalogItem[];
  shiftSettings?: readonly ShiftSetting[];
}): DesiredPhanCongEntry[] {
  const planDate = String(options.planDate ?? '').trim().slice(0, 10);
  if (!planDate) return [];

  const machines = options.machines ?? [];
  const staffCatalog = options.staffCatalog ?? [];
  const shiftSettings = options.shiftSettings ?? [];
  const shiftOpts = buildShiftOptionsForMatch(shiftSettings);
  const entries: DesiredPhanCongEntry[] = [];

  const pushOrMerge = (candidate: DesiredPhanCongEntry) => {
    const existing = entries.find(item =>
      item.ngay_lam_viec === candidate.ngay_lam_viec &&
      item.ma_may.toLowerCase() === candidate.ma_may.toLowerCase() &&
      item.ma_nhan_su.toLowerCase() === candidate.ma_nhan_su.toLowerCase() &&
      shiftNamesMatch(item.ca_lam_viec, candidate.ca_lam_viec, shiftOpts)
    );
    if (!existing) {
      entries.push(candidate);
      return;
    }

    if (candidate.id_lenh_sx !== null && existing.id_lenh_sx === null) {
      existing.id_lenh_sx = candidate.id_lenh_sx;
    }
    if (candidate.ma_lenh_sx !== null && existing.ma_lenh_sx === null) {
      existing.ma_lenh_sx = candidate.ma_lenh_sx;
    }
    if (!existing.explicitStart && candidate.explicitStart) {
      existing.explicitStart = candidate.explicitStart;
    }
    if (candidate.explicitEnd) {
      existing.explicitEnd = candidate.explicitEnd;
    }
    if (!existing.shiftStart && candidate.shiftStart) {
      existing.shiftStart = candidate.shiftStart;
    }
    if (!existing.shiftEnd && candidate.shiftEnd) {
      existing.shiftEnd = candidate.shiftEnd;
    }
    existing.ghi_chu = appendUniqueNote(existing.ghi_chu, candidate.ghi_chu);
  };

  for (const line of options.lines) {
    const machine = resolveMachineForSync(String(line.may || line.vi_tri || ''), machines);
    if (!machine) continue;

    const shiftTokens = splitShiftTokens(line.ca);
    if (shiftTokens.length === 0) continue;

    const resolvedShifts = shiftTokens
      .map(token => resolveShiftForSync(token, shiftSettings))
      .filter(item => Boolean(item.ca_lam_viec));
    if (resolvedShifts.length === 0) continue;

    if (line.nguon === 'ke_hoach_cv') {
      const tasks = normalizeWorkTasks(line.chi_tiet_cong_viec, {
        description: String(line.cong_viec || ''),
        staff: String(line.nhan_su || ''),
        note: String(line.ghi_chu || '')
      });

      for (const task of tasks) {
        const staffCodes = splitStaffTokens(task.staff)
          .map(token => resolveStaffCodeForSync(token, staffCatalog))
          .filter(Boolean);
        if (staffCodes.length === 0) continue;

        const ghiChu = [task.description.trim(), task.note.trim()].filter(Boolean).join(' — ');
        const explicitStart = normalizeTimeHHMM(task.startTime);
        const explicitEnd = normalizeTimeHHMM(task.endTime);

        for (const shift of resolvedShifts) {
          for (const maNhanSu of staffCodes) {
            pushOrMerge({
              ngay_lam_viec: planDate,
              ma_may: machine.ma_may,
              may: machine.may,
              ca_lam_viec: shift.ca_lam_viec,
              ma_nhan_su: maNhanSu,
              id_lenh_sx: null,
              ma_lenh_sx: null,
              explicitStart,
              explicitEnd,
              shiftStart: shift.startTime,
              shiftEnd: shift.endTime,
              ghi_chu: ghiChu
            });
          }
        }
      }
      continue;
    }

    const staffCodes = splitStaffTokens(line.nhan_su)
      .map(token => resolveStaffCodeForSync(token, staffCatalog))
      .filter(Boolean);
    if (staffCodes.length === 0) continue;

    const parsedOrderId = Number(line.lenh_sx_id);
    const idLenhSx = Number.isFinite(parsedOrderId) && parsedOrderId > 0 ? Math.round(parsedOrderId) : null;
    const maLenhSx = String(line.ma_lenh_sx ?? '').trim() || null;

    for (const shift of resolvedShifts) {
      for (const maNhanSu of staffCodes) {
        pushOrMerge({
          ngay_lam_viec: planDate,
          ma_may: machine.ma_may,
          may: machine.may,
          ca_lam_viec: shift.ca_lam_viec,
          ma_nhan_su: maNhanSu,
          id_lenh_sx: idLenhSx,
          ma_lenh_sx: maLenhSx,
          explicitStart: '',
          explicitEnd: '',
          shiftStart: shift.startTime,
          shiftEnd: shift.endTime,
          ghi_chu: ''
        });
      }
    }
  }

  return entries;
}

function isNoteRow(row: ExistingPhanCongRow): boolean {
  const maNhanSu = String(row.ma_nhan_su ?? '').trim();
  const maLenhSx = String(row.ma_lenh_sx ?? '').trim();
  return (
    maNhanSu === SCHEDULE_NOTE_MARKER ||
    maLenhSx === GENERAL_SCHEDULE_NOTE_MARKER ||
    maLenhSx === '__GENERAL_SCHEDULE_NOTE__'
  );
}

function normalizeNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
}

function normalizeNullableText(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}

export function buildPhanCongSyncOperations(options: {
  planDate: string;
  currentLines: readonly SyncPlanLineInput[];
  previousPlanDate?: string;
  previousLines?: readonly SyncPlanLineInput[];
  existingRows: readonly ExistingPhanCongRow[];
  machines?: readonly SyncMachineCatalogItem[];
  staffCatalog?: readonly SyncStaffCatalogItem[];
  shiftSettings?: readonly ShiftSetting[];
}): PhanCongSyncOperations {
  const machines = options.machines ?? [];
  const staffCatalog = options.staffCatalog ?? [];
  const shiftSettings = options.shiftSettings ?? [];
  const shiftOpts = buildShiftOptionsForMatch(shiftSettings);

  const desired = extractDesiredPhanCongEntries({
    planDate: options.planDate,
    lines: options.currentLines,
    machines,
    staffCatalog,
    shiftSettings
  });

  const previousEntries =
    options.previousLines && options.previousLines.length > 0
      ? extractDesiredPhanCongEntries({
          planDate: options.previousPlanDate || options.planDate,
          lines: options.previousLines,
          machines,
          staffCatalog,
          shiftSettings
        })
      : [];

  const nonNoteExisting = options.existingRows.filter(row => !isNoteRow(row));

  const rowMatchesEntry = (row: ExistingPhanCongRow, entry: DesiredPhanCongEntry) =>
    String(row.ngay_lam_viec ?? '').trim().slice(0, 10) === entry.ngay_lam_viec &&
    String(row.ma_may ?? '').trim().toLowerCase() === entry.ma_may.toLowerCase() &&
    String(row.ma_nhan_su ?? '').trim().toLowerCase() === entry.ma_nhan_su.toLowerCase() &&
    shiftNamesMatch(String(row.ca_lam_viec ?? ''), entry.ca_lam_viec, shiftOpts);

  const toInsert: PhanCongInsertRow[] = [];
  const toUpdate: Array<{ id: string; patch: PhanCongUpdatePatch }> = [];
  const matchedExistingIds = new Set<string>();

  for (const entry of desired) {
    const existing = nonNoteExisting.find(row => rowMatchesEntry(row, entry));
    if (!existing) {
      toInsert.push({
        id_lenh_sx: entry.id_lenh_sx,
        ma_lenh_sx: entry.ma_lenh_sx,
        ngay_lam_viec: entry.ngay_lam_viec,
        ca_lam_viec: entry.ca_lam_viec,
        vai_tro: null,
        ma_nhan_su: entry.ma_nhan_su,
        ma_may: entry.ma_may,
        may: entry.may || null,
        thoi_gian_bat_dau: entry.explicitStart || entry.shiftStart || null,
        thoi_gian_ket_thuc: entry.explicitEnd || entry.shiftEnd || null,
        ghi_chu: entry.ghi_chu || null,
        removable: true
      });
      continue;
    }

    const existingId = String(existing.id);
    matchedExistingIds.add(existingId);

    const existingStart = normalizeTimeHHMM(existing.thoi_gian_bat_dau) || null;
    const existingEnd = normalizeTimeHHMM(existing.thoi_gian_ket_thuc) || null;
    const existingIdLenh = normalizeNullableNumber(existing.id_lenh_sx);
    const existingMaLenh = normalizeNullableText(existing.ma_lenh_sx);
    const existingGhiChu = normalizeNullableText(existing.ghi_chu);
    const existingMay = normalizeNullableText(existing.may);

    const nextStart = (entry.explicitStart || existingStart || entry.shiftStart || null) as string | null;
    const nextEnd = (entry.explicitEnd || existingEnd || entry.shiftEnd || null) as string | null;
    const nextIdLenh = entry.id_lenh_sx !== null ? entry.id_lenh_sx : existingIdLenh;
    const nextMaLenh = entry.ma_lenh_sx !== null ? entry.ma_lenh_sx : existingMaLenh;
    const nextGhiChu = entry.ghi_chu ? entry.ghi_chu : existingGhiChu;
    const nextMay = existingMay || normalizeNullableText(entry.may);

    const patch: PhanCongUpdatePatch = {};
    if (nextIdLenh !== existingIdLenh) patch.id_lenh_sx = nextIdLenh;
    if (nextMaLenh !== existingMaLenh) patch.ma_lenh_sx = nextMaLenh;
    if (nextMay !== existingMay) patch.may = nextMay;
    if (nextStart !== existingStart) patch.thoi_gian_bat_dau = nextStart;
    if (nextEnd !== existingEnd) patch.thoi_gian_ket_thuc = nextEnd;
    if (nextGhiChu !== existingGhiChu) patch.ghi_chu = nextGhiChu;

    if (Object.keys(patch).length > 0) {
      toUpdate.push({ id: existingId, patch });
    }
  }

  const toDeleteIds: string[] = [];
  for (const existing of nonNoteExisting) {
    const existingId = String(existing.id);
    if (matchedExistingIds.has(existingId)) continue;
    if (isExternalStaffCode(existing.ma_nhan_su)) continue;
    if (previousEntries.some(prev => rowMatchesEntry(existing, prev))) {
      toDeleteIds.push(existingId);
    }
  }

  return { toInsert, toUpdate, toDeleteIds };
}
