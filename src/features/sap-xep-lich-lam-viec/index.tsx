import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { scheduleShiftsConflict } from '../../utils/scheduleShiftConflict';
import { createPortal } from 'react-dom';
import { ArrowRightLeft, ChevronLeft, Eye, Loader2, Pencil, Plus, Printer, RotateCcw, Trash2, UserPlus, X } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';
import { DateInputVi } from '../../components/shared/DateInputVi';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import { TimePicker24h } from '../../components/shared/TimePicker24h';
import { RowActionsMenu } from '../../components/shared/table';
import {
  getProductionShiftOptions,
  normalizeShiftSettings,
  type ShiftSetting
} from '../../utils/shiftSettings';
import { LichLamViecPrintModal } from './LichLamViecPrintModal';
import {
  encodeExternalStaffCode,
  externalStaffDisplayName,
  isExternalStaffCode,
  resolveScheduleStaffName
} from '../../utils/externalStaff';

/** Máy bổ sung (không thuộc danh_sach_may) — luôn có trong dropdown chọn máy. */
const EXTRA_MACHINE_OPTS = [
  { code: 'CONG_VIEC_KHAC', name: 'Công việc khác' },
  { code: 'KHONG_CHAY', name: 'Không chạy' }
] as const;

/** Vai trò cố định theo nhóm máy (thêm form lịch). */
const ROLES_DAC_SONG_4 = ['Trưởng ca', 'Trộn', 'Ra Tấm', 'Ra Tấm'] as const;
const ROLES_RONG_3 = ['Trưởng ca', 'Trộn', 'Ra Tấm'] as const;
const ROLES_BAM_NEP = ['Trưởng ca', 'Thợ'] as const;

const inputClass =
  'h-10 w-full rounded-lg border border-zinc-200 bg-white px-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';
const SCHEDULE_NOTE_MARKER = '__SCHEDULE_NOTE__';

// Dòng lịch cũ từng được tạo với chữ "C" làm giá trị mặc định cho Công việc.
// Coi giá trị này như chưa nhập để bảng và form không hiển thị công việc giả.
function normalizeWorkDescription(value: unknown): string {
  const text = String(value ?? '').trim();
  return text.toLocaleUpperCase('vi') === 'C' ? '' : text;
}

function normalizeMachineText(value: string) {
  return String(value || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const SCHEDULE_STAFF_DEPARTMENTS = new Set([
  'px dac',
  'px song',
  'px pc',
  'px rong',
  'phan xuong san xuat',
  'san xuat'
]);

/** Thống kê-QC thuộc phòng Kế toán+Kho nhưng vẫn làm theo lịch xưởng. */
function isScheduleStaff(department: string, role: string) {
  return (
    SCHEDULE_STAFF_DEPARTMENTS.has(normalizeMachineText(department)) ||
    /^thong ke ?- ?qc$/.test(normalizeMachineText(role))
  );
}

/** Gợi ý vai trò cho ô Vai trò: vai trò cố định của máy; máy không có vai trò cố định thì gộp mọi vai trò đã cấu hình. */
function roleOptionsForMachine(machineName: string, machineCode = ''): string[] {
  const fixed = resolveFixedRolesForMachine(machineName, machineCode);
  const source = fixed.length > 0 ? fixed : [...ROLES_DAC_SONG_4, ...ROLES_RONG_3, ...ROLES_BAM_NEP];
  return [...new Set(source)];
}

/** Vai trò cố định theo tên/mã máy — chưa gồm ô trống cuối. */
function resolveFixedRolesForMachine(machineName: string, machineCode = ''): string[] {
  const text = normalizeMachineText(`${machineName} ${machineCode}`);
  // Máy bổ sung: không áp vai trò cố định — để trống cho người dùng tự nhập.
  if (
    text.includes('cong viec khac') ||
    text.includes('khong chay')
  ) {
    return [];
  }
  if (
    text.includes('bam nuoc') ||
    text.includes('may bam') ||
    /(^| )nep( |$)/.test(text) ||
    text.includes('may nep')
  ) {
    return [...ROLES_BAM_NEP];
  }
  if (text.includes('dac') || text.includes('song')) {
    return [...ROLES_DAC_SONG_4];
  }
  if (text.includes('rong')) {
    return [...ROLES_RONG_3];
  }
  return [...ROLES_RONG_3];
}

// ── Kiểu dữ liệu ─────────────────────────────────────────────────────────────
type SchedRow = {
  id: string;
  ma_lenh_sx: string;
  ngay_lam_viec: string;
  ca_lam_viec: string;
  vai_tro: string;
  ma_nhan_su: string;
  ma_may: string;
  may: string;
  ghi_chu_may_ca: string;
  thoi_gian_bat_dau: string;
  thoi_gian_ket_thuc: string;
  ghi_chu: string;
  removable: boolean;
};

type SchedGroup = {
  key: string;
  ma_may: string;
  ten_may: string;
  ma_lenh_sx: string;
  ngay_lam_viec: string;
  ca_lam_viec: string;
  ghi_chu_may_ca: string;
  rows: SchedRow[];
};

type MachineOpt = { code: string; name: string };
type StaffOpt = {
  code: string;
  name: string;
  department: string;
  role: string;
  status: string;
};
type ShiftOpt = { value: string; label: string };

/** Chỉ nhân sự trạng thái "Đang làm" mới được chọn mới. */
function isActiveStaffStatus(status: unknown): boolean {
  const text = String(status ?? '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Trống (dữ liệu cũ thiếu trạng thái) coi như đang làm để tương thích ngược.
  if (!text) return true;
  // Một số hồ sơ đang lưu trạng thái dạng bật/tắt ON/OFF thay cho nhãn tiếng Việt.
  return text === 'dang lam' || text === 'on';
}

/**
 * Mỗi dòng vai trò — mỗi ô chỉ chọn 1 người + giờ từ → đến.
 * Giờ auto-fill theo ca, cho phép bỏ trống, không validate.
 */
type PersonForm = {
  key: string;
  vaiTro: string;
  maNhanSu: string;
  /** Ghi chú theo dòng (lưu vào ghi_chu). */
  congViec: string;
  thoiGianBatDau: string;
  thoiGianKetThuc: string;
  removable: boolean;
  /** true: nhập tên tay, không chọn trong danh sách nhân viên. */
  thueNgoai: boolean;
};

type ScheduleBlock = {
  key: string;
  maMay: string;
  /** Mỗi block chỉ 1 ca (yêu cầu #4). */
  caLamViec: string;
  /** Ghi chú chung cho máy/ca; lưu riêng khỏi ghi chú từng người. */
  congViec: string;
  /** Giờ từ–đến tổng của ca — fill xuống dòng chưa có giờ. */
  thoiGianBatDau: string;
  thoiGianKetThuc: string;
  people: PersonForm[];
};

type PendingScheduleDispatch = {
  key: string;
  /** ID bản ghi dieu_dong_nhan_su; trống = chưa lưu. */
  id?: string;
  /** Giữ lại khi sửa bản ghi đã lưu (PUT ghi đè cả dòng). */
  ma_lenh_sx?: string;
  ngay_lam_viec: string;
  ca: string;
  ca_dieu_dong: string;
  ma_nhan_su: string;
  vai_tro: string;
  may_goc: string;
  may_dieu_dong: string;
  thoi_gian_bat_dau: string;
  thoi_gian_ket_thuc: string;
  ghi_chu: string;
};

function toScheduleDispatch(record: Record<string, unknown>, index: number, fallbackDate: string): PendingScheduleDispatch {
  return {
    key: String(record.id || `saved-${index}`),
    id: String(record.id || ''),
    ma_lenh_sx: String(record.ma_lenh_sx || ''),
    ngay_lam_viec: String(record.ngay_lam_viec || fallbackDate),
    ca: String(record.ca || ''),
    ca_dieu_dong: String(record.ca_dieu_dong || ''),
    ma_nhan_su: String(record.ma_nhan_su || ''),
    vai_tro: String(record.vai_tro || ''),
    may_goc: String(record.may_goc || ''),
    may_dieu_dong: String(record.may_dieu_dong || ''),
    thoi_gian_bat_dau: String(record.thoi_gian_bat_dau || ''),
    thoi_gian_ket_thuc: String(record.thoi_gian_ket_thuc || ''),
    ghi_chu: String(record.ghi_chu || '')
  };
}

type ShiftTimeRange = { start: string; end: string };

function buildShiftTimeMap(settings: ShiftSetting[]): Map<string, ShiftTimeRange> {
  const map = new Map<string, ShiftTimeRange>();
  for (const s of settings) {
    const range = {
      start: s.startTime || '',
      end: s.endTime || ''
    };
    if (s.name) map.set(s.name, range);
    if (s.code) map.set(s.code, range);
  }
  return map;
}

function lookupShiftTimes(ca: string, timeMap: Map<string, ShiftTimeRange>): ShiftTimeRange {
  const key = String(ca || '').trim();
  if (!key) return { start: '', end: '' };
  if (timeMap.has(key)) return timeMap.get(key)!;
  for (const [name, range] of timeMap.entries()) {
    if (name.toLowerCase() === key.toLowerCase()) return range;
    if (key.includes(name) || name.includes(key)) return range;
  }
  return { start: '', end: '' };
}

function dispatchTimeDifferenceLabels(
  start: string,
  end: string,
  scheduledStart: string,
  scheduledEnd: string,
  showAnyDifference = false
): string[] {
  const toMinutes = (value: string) => {
    const match = String(value || '').trim().slice(0, 5).match(/^(\d{1,2}):(\d{2})$/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const result: string[] = [];
  const startMinutes = toMinutes(start);
  const scheduledStartMinutes = toMinutes(scheduledStart);
  const endMinutes = toMinutes(end);
  const scheduledEndMinutes = toMinutes(scheduledEnd);
  if (startMinutes !== null && scheduledStartMinutes !== null && (showAnyDifference ? startMinutes !== scheduledStartMinutes : startMinutes < scheduledStartMinutes)) {
    result.push(`làm lúc ${start.slice(0, 5)}`);
  }
  if (endMinutes !== null && scheduledEndMinutes !== null && (showAnyDifference ? endMinutes !== scheduledEndMinutes : endMinutes > scheduledEndMinutes)) {
    result.push(`về lúc ${end.slice(0, 5)}`);
  }
  return result;
}


// ── Helpers ─────────────────────────────────────────────────────────────────
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** Bỏ trùng + bỏ rỗng, giữ kiểu string[] */
function uniq(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    if (v && !seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

const groupKey = (maMay: string, ngay: string, ca: string) => `${maMay}||${ngay}||${ca}`;
const HANH_CHINH_MACHINE_CODE = 'HANH_CHINH';
const LEGACY_ADMIN_MACHINE_CODE = 'KHONG_CHAY';

function isAdministrativeShift(value: string): boolean {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized === 'hc' || normalized === 'hanh_chinh' || normalized.includes('hành chính') || normalized.includes('hanh chinh');
}

function str(v: unknown): string {
  return v === null || v === undefined ? '' : String(v).trim();
}

function timeHHMM(v: unknown): string {
  const s = str(v);
  return s ? s.slice(0, 5) : '';
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  return d && m && y ? `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}` : dateStr;
}

const todayISO = () => new Date().toISOString().slice(0, 10);

function normalizeRows(data: unknown): SchedRow[] {
  const items = data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)
    ? (data as { items: unknown[] }).items
    : [];
  return items
    .map((raw): SchedRow | null => {
      if (!raw || typeof raw !== 'object') return null;
      const r = raw as Record<string, unknown>;
      const id = str(r.id);
      if (!id) return null;
      if (str(r.ma_nhan_su) === SCHEDULE_NOTE_MARKER) return null;
      return {
        id,
        ma_lenh_sx: str(r.ma_lenh_sx),
        ngay_lam_viec: str(r.ngay_lam_viec).slice(0, 10),
        ca_lam_viec: str(r.ca_lam_viec ?? r.ca),
        vai_tro: str(r.vai_tro),
        ma_nhan_su: str(r.ma_nhan_su),
        ma_may: str(r.ma_may),
        may: str(r.may ?? r.ten_may),
        ghi_chu_may_ca: normalizeWorkDescription(r.ghi_chu_may_ca),
        thoi_gian_bat_dau: timeHHMM(r.thoi_gian_bat_dau),
        thoi_gian_ket_thuc: timeHHMM(r.thoi_gian_ket_thuc),
        ghi_chu: normalizeWorkDescription(r.ghi_chu),
        removable: Boolean(r.removable)
      };
    })
    .filter((r): r is SchedRow => Boolean(r && r.ma_may && r.ngay_lam_viec && r.ca_lam_viec));
}

function buildGroups(rows: SchedRow[], machineName: (code: string, fallback?: string) => string): SchedGroup[] {
  const map = new Map<string, SchedGroup>();
  for (const row of rows) {
    const key = groupKey(row.ma_may, row.ngay_lam_viec, row.ca_lam_viec);
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        ma_may: row.ma_may,
        ten_may: machineName(row.ma_may, row.may),
        ma_lenh_sx: row.ma_lenh_sx,
        ngay_lam_viec: row.ngay_lam_viec,
        ca_lam_viec: row.ca_lam_viec,
        ghi_chu_may_ca: row.ghi_chu_may_ca || '',
        rows: []
      };
      map.set(key, group);
    }
    group.rows.push(row);
    if (!group.ghi_chu_may_ca && row.ghi_chu_may_ca) group.ghi_chu_may_ca = row.ghi_chu_may_ca;
    if (!group.ma_lenh_sx && row.ma_lenh_sx) group.ma_lenh_sx = row.ma_lenh_sx;
  }
  for (const group of map.values()) {
    const staffed = group.rows.filter(r => r.ma_nhan_su);
    const notes = staffed.map(r => r.ghi_chu.trim());
    if (notes.length > 0 && notes[0] && notes.every(n => n === notes[0])) {
      group.ghi_chu = notes[0];
    }
  }
  return [...map.values()].sort((a, b) => {
    if (a.ngay_lam_viec !== b.ngay_lam_viec) return b.ngay_lam_viec.localeCompare(a.ngay_lam_viec);
    if (a.ten_may !== b.ten_may) return a.ten_may.localeCompare(b.ten_may, 'vi');
    return a.ca_lam_viec.localeCompare(b.ca_lam_viec, 'vi');
  });
}

function normalizeMachines(data: unknown): MachineOpt[] {
  const list = data && typeof data === 'object' && Array.isArray((data as { machines?: unknown }).machines)
    ? (data as { machines: unknown[] }).machines
    : [];
  const byCode = new Map<string, MachineOpt>();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const code = str(r.ma_may ?? r.code);
    const name = str(r.ten_may ?? r.name ?? code);
    if (!code && !name) continue;
    const key = code || name;
    if (!byCode.has(key)) byCode.set(key, { code: code || name, name: name || code });
  }
  // Bổ sung máy: Công việc khác, Không chạy.
  for (const extra of EXTRA_MACHINE_OPTS) {
    if (!byCode.has(extra.code)) byCode.set(extra.code, { code: extra.code, name: extra.name });
  }
  return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Danh bạ đầy đủ để tra tên nhân sự trong lịch, kể cả người đã nghỉ hoặc đổi phòng ban. */
function normalizeStaff(data: unknown): StaffOpt[] {
  const branches = data && typeof data === 'object' && Array.isArray((data as { branches?: unknown }).branches)
    ? (data as { branches: unknown[] }).branches
    : [];
  const byCode = new Map<string, StaffOpt>();
  for (const branch of branches) {
    const depts = branch && typeof branch === 'object' && Array.isArray((branch as { departments?: unknown }).departments)
      ? (branch as { departments: unknown[] }).departments
      : [];
    for (const dept of depts) {
      const deptName = str((dept as { name?: unknown })?.name);
      const members = dept && typeof dept === 'object' && Array.isArray((dept as { members?: unknown }).members)
        ? (dept as { members: unknown[] }).members
        : [];
      for (const m of members) {
        if (!m || typeof m !== 'object') continue;
        const mr = m as Record<string, unknown>;
        const code = str(mr.code ?? mr.ma_nhan_su ?? mr.id);
        const name = str(mr.name);
        if (!code || !name) continue;
        const status = str((mr as { status?: unknown }).status ?? (mr as { trang_thai?: unknown }).trang_thai) || 'Đang làm';
        if (!byCode.has(code)) byCode.set(code, { code, name, department: deptName, role: str(mr.role), status });
      }
    }
  }
  return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

const emptyPerson = (
  vaiTro: string,
  removable: boolean,
  times: { start?: string; end?: string; congViec?: string } = {},
  thueNgoai = false
): PersonForm => ({
  key: uid(),
  vaiTro,
  maNhanSu: '',
  congViec: times.congViec || '',
  thoiGianBatDau: times.start || '',
  thoiGianKetThuc: times.end || '',
  removable,
  thueNgoai
});

function personFromStoredCode(
  code: string,
  fields: Omit<PersonForm, 'maNhanSu' | 'thueNgoai'>
): PersonForm {
  const external = isExternalStaffCode(code);
  return {
    ...fields,
    maNhanSu: external
      ? externalStaffDisplayName(code).startsWith('AUTO:')
        ? externalStaffDisplayName(code)
        : resolveScheduleStaffName(code)
      : code,
    thueNgoai: external
  };
}

function storedStaffCode(person: Pick<PersonForm, 'maNhanSu' | 'thueNgoai'>): string {
  const name = person.maNhanSu.trim().replace(/\s+/g, ' ');
  return person.thueNgoai ? encodeExternalStaffCode(name) : name;
}

function rolePriority(role: string): number {
  const text = normalizeMachineText(role);
  if (text.includes('truong ca')) return 0;
  if (text.includes('tron')) return 1;
  if (text.includes('ra tam')) return 2;
  return 3;
}

function sortPeopleForPreview(people: PersonForm[]): PersonForm[] {
  return people
    .map((person, index) => ({ person, index, priority: rolePriority(person.vaiTro) }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map(item => item.person);
}

/** Sắp xếp dòng lịch theo vai trò: Trưởng ca → Trộn → Ra Tấm → ... (giữ ổn định thứ tự cũ khi cùng vai trò). */
function sortRowsByRole(rows: SchedRow[]): SchedRow[] {
  return rows
    .map((row, index) => ({ row, index, priority: rolePriority(row.vai_tro) }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map(item => item.row);
}

/**
 * Chia nhân sự 1 ca thành từng ô theo vai trò để hiển thị panel scroll ngang:
 * ô đầu chỉ Trưởng ca, ô tiếp chỉ Trộn, ô tiếp là Ra Tấm, vai trò khác xếp sau.
 * Kể cả khi vai trò bị đổi tên, ô Trưởng ca vẫn luôn đứng đầu.
 */
function groupRolePanels(rows: SchedRow[]): Array<{ label: string; rows: SchedRow[] }> {
  const bucketKeyFor = (role: string): string => {
    const key = normalizeMachineText(role);
    if (key.includes('truong ca')) return 'truong ca';
    if (key.includes('tron')) return 'tron';
    if (key.includes('ra tam')) return 'ra tam';
    return key || '(khac)';
  };
  const buckets = new Map<string, { label: string; priority: number; firstIndex: number; rows: SchedRow[] }>();
  rows.forEach((row, index) => {
    const bucketKey = bucketKeyFor(row.vai_tro || '');
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        label: row.vai_tro || '—',
        priority: rolePriority(row.vai_tro),
        firstIndex: index,
        rows: []
      };
      buckets.set(bucketKey, bucket);
    }
    bucket.rows.push(row);
  });
  return [...buckets.values()]
    .sort((a, b) => a.priority - b.priority || a.firstIndex - b.firstIndex)
    .map(bucket => ({ label: bucket.label, rows: sortRowsByRole(bucket.rows) }));
}

/**
 * Gắn vai trò theo máy, giữ nguyên nhân sự theo thứ tự ô.
 * Luôn có thêm 1 ô trống (removable) ngay sau các vai trò cố định.
 * Mỗi ô chỉ 1 người (yêu cầu #3).
 */
function buildPeopleForMachineRoles(
  machineName: string,
  machineCode: string,
  existing: PersonForm[] = [],
  times: { start?: string; end?: string } = {}
): PersonForm[] {
  const fixedRoles = resolveFixedRolesForMachine(machineName, machineCode);
  const next: PersonForm[] = fixedRoles.map((role, index) => {
    const prev = existing[index];
    return {
      key: prev?.key || uid(),
      vaiTro: role,
      maNhanSu: prev?.maNhanSu || '',
      congViec: prev?.congViec || '',
      thoiGianBatDau: prev?.thoiGianBatDau || times.start || '',
      thoiGianKetThuc: prev?.thoiGianKetThuc || times.end || '',
      removable: false,
      thueNgoai: prev?.thueNgoai || false
    };
  });

  const emptySlotIndex = fixedRoles.length;
  const prevEmpty = existing[emptySlotIndex];
  next.push({
    key: prevEmpty?.key || uid(),
    vaiTro: prevEmpty?.vaiTro || '',
    maNhanSu: prevEmpty?.maNhanSu || '',
    congViec: prevEmpty?.congViec || '',
    thoiGianBatDau: prevEmpty?.thoiGianBatDau || times.start || '',
    thoiGianKetThuc: prevEmpty?.thoiGianKetThuc || times.end || '',
    removable: true,
    thueNgoai: prevEmpty?.thueNgoai || false
  });

  for (let i = emptySlotIndex + 1; i < existing.length; i++) {
    const prev = existing[i];
    next.push({
      key: prev.key,
      vaiTro: prev.vaiTro,
      maNhanSu: prev.maNhanSu,
      congViec: prev.congViec || '',
      thoiGianBatDau: prev.thoiGianBatDau,
      thoiGianKetThuc: prev.thoiGianKetThuc,
      removable: true,
      thueNgoai: prev.thueNgoai
    });
  }

  return next;
}

const emptyBlock = (
  overrides: Partial<Omit<ScheduleBlock, 'key' | 'people'>> & { people?: PersonForm[] } = {}
): ScheduleBlock => ({
  key: uid(),
  maMay: overrides.maMay ?? '',
  caLamViec: overrides.caLamViec ?? '',
  congViec: overrides.congViec ?? '',
  thoiGianBatDau: overrides.thoiGianBatDau ?? '',
  thoiGianKetThuc: overrides.thoiGianKetThuc ?? '',
  people: overrides.people
    ? overrides.people.map(p => ({
        key: uid(),
        vaiTro: p.vaiTro,
        maNhanSu: p.maNhanSu,
        congViec: p.congViec || '',
        thoiGianBatDau: p.thoiGianBatDau || '',
        thoiGianKetThuc: p.thoiGianKetThuc || '',
        removable: p.removable,
        thueNgoai: p.thueNgoai
      }))
    : [emptyPerson('', true)]
});

/**
 * Ghép các dòng đã lưu của 1 nhóm thành từng người (mỗi ô 1 người),
 * giữ nguyên thứ tự đã xếp (Trưởng ca → Trộn → Ra tấm...).
 * Không còn ép 4 vai trò mặc định cũ (bỏ "Nhân sự chính/Thợ phụ/Học việc").
 */
function groupToBlock(group: SchedGroup): ScheduleBlock {
  const people: PersonForm[] = sortRowsByRole(group.rows.filter(row => row.ma_nhan_su))
    .map(row =>
      personFromStoredCode(row.ma_nhan_su, {
        key: uid(),
        vaiTro: row.vai_tro || '',
        congViec: normalizeWorkDescription(row.ghi_chu),
        thoiGianBatDau: row.thoi_gian_bat_dau || '',
        thoiGianKetThuc: row.thoi_gian_ket_thuc || '',
        removable: true
      })
    );

  const congViecTong = group.ghi_chu_may_ca || '';
  const thoiGianBatDau = people.find(p => p.thoiGianBatDau)?.thoiGianBatDau || '';
  const thoiGianKetThuc = people.find(p => p.thoiGianKetThuc)?.thoiGianKetThuc || '';

  if (people.length === 0) {
    const label = group.ten_may || group.ma_may || '';
    return {
      key: uid(),
      maMay: group.ma_may,
      caLamViec: group.ca_lam_viec,
      congViec: congViecTong,
      thoiGianBatDau: '',
      thoiGianKetThuc: '',
      people: buildPeopleForMachineRoles(label, group.ma_may, [])
    };
  }

  return {
    key: uid(),
    maMay: group.ma_may,
    caLamViec: group.ca_lam_viec,
    congViec: congViecTong,
    thoiGianBatDau,
    thoiGianKetThuc,
    people
  };
}

// ── Single-select cho nhân sự (mỗi ô 1 người) ────────────────────────────────
interface SingleStaffSelectProps {
  value: string;
  onChange: (value: string) => void;
  /** Danh sách chọn mới: chỉ nhân sự đang làm. */
  staff: StaffOpt[];
  /** Tra cứu tên cho người đã xếp trước đó (kể cả đã nghỉ). */
  directory?: Map<string, StaffOpt>;
}

function SingleStaffSelect({ value, onChange, staff, directory }: SingleStaffSelectProps) {
  return (
    <SearchableSelect
      value={value}
      onChange={onChange}
      options={staff}
      placeholder="Chọn nhân sự..."
      getValue={item => (item as StaffOpt).code}
      getLabel={item => (item as StaffOpt).name || (item as StaffOpt).code}
      getSearchText={item => `${(item as StaffOpt).name} ${(item as StaffOpt).code}`}
      maxResults={80}
      resolveSelectedItem={(options, val) => {
        const found = (options as StaffOpt[]).find(o => o.code === val);
        if (found) return found;
        return directory?.get(val) ?? null;
      }}
    />
  );
}

// ── Single-select cho ca làm việc (mỗi block 1 ca) ────────────────────────────
interface SingleShiftSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ShiftOpt[];
  disabled?: boolean;
}

function SingleShiftSelect({ value, onChange, options, disabled }: SingleShiftSelectProps) {
  return (
    <SearchableSelect value={value} onChange={onChange} disabled={disabled}
      options={!options.some(o => o.value === value) && value ? [...options, { value, label: value }] : options}
      placeholder="Chọn ca làm việc..." searchPlaceholder="Tìm ca làm việc..."
      getValue={item => (item as ShiftOpt).value} getLabel={item => (item as ShiftOpt).label}
      maxResults={80} />
  );
}

function PersonEditorRow({
  person,
  activeStaff,
  directory,
  roleOptions,
  onTransfer,
  onPatch,
  onRemove
}: {
  person: PersonForm;
  activeStaff: StaffOpt[];
  directory: Map<string, StaffOpt>;
  roleOptions: string[];
  onTransfer?: () => void;
  onPatch: (patch: Partial<PersonForm>) => void;
  onRemove: () => void;
}) {
  const roleListId = useId();
  const timeClass =
    'h-9 w-[58px] rounded-md border border-zinc-200 bg-white px-1 text-center text-xs font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]';
  return (
    <tr className="border-t border-zinc-100 hover:bg-zinc-50/80">
      <td className="px-2 py-1.5 align-middle">
        <input
          value={person.vaiTro}
          onChange={event => onPatch({ vaiTro: event.target.value })}
          list={roleListId}
          placeholder="Chọn hoặc gõ vai trò mới"
          aria-label="Vai trò"
          className={`${inputClass} h-9 min-w-[12rem]`}
        />
        <datalist id={roleListId}>
          {roleOptions.map(role => <option key={role} value={role} />)}
        </datalist>
      </td>
      <td className="min-w-[11rem] px-2 py-1.5 align-middle">
        {person.thueNgoai ? (
          <div className="flex h-9 min-w-0 items-center">
            <span className="rounded bg-amber-100 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-amber-800">
              Thuê ngoài
            </span>
          </div>
        ) : (
          <SingleStaffSelect
            value={person.maNhanSu}
            onChange={val => onPatch({ maNhanSu: val })}
            staff={activeStaff}
            directory={directory}
          />
        )}
      </td>
      <td className="min-w-[9rem] px-2 py-1.5 align-middle">
        <input
          value={person.congViec}
          onChange={event => onPatch({ congViec: event.target.value })}
          placeholder="Nhập ghi chú"
          aria-label="Ghi chú nhân sự"
          className={`${inputClass} h-9 min-w-[12rem]`}
        />
      </td>
      <td className="whitespace-nowrap px-2 py-1.5 align-middle">
        <TimePicker24h
          value={person.thoiGianBatDau}
          onChange={v => onPatch({ thoiGianBatDau: v })}
          aria-label="Từ giờ"
          className={timeClass}
        />
      </td>
      <td className="whitespace-nowrap px-2 py-1.5 align-middle">
        <TimePicker24h
          value={person.thoiGianKetThuc}
          onChange={v => onPatch({ thoiGianKetThuc: v })}
          aria-label="Đến giờ"
          className={timeClass}
        />
      </td>
      <td className="px-2 py-1.5 text-center align-middle">
        <div className="flex items-center justify-center gap-1.5">
          {onTransfer && person.maNhanSu.trim() ? (
            <button
              type="button"
              onClick={onTransfer}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 text-[10px] font-extrabold text-sky-800 hover:bg-sky-100"
              title="Điều chuyển nhân sự"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Điều chuyển
            </button>
          ) : null}
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50"
            title="Xóa dòng"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
}

function PeopleEditorTable({
  people,
  activeStaff,
  directory,
  roleOptions,
  onTransfer,
  onPatch,
  onRemove,
  emptyLabel = 'Chưa có nhân sự — bấm Thêm người.'
}: {
  people: PersonForm[];
  activeStaff: StaffOpt[];
  directory: Map<string, StaffOpt>;
  roleOptions: string[];
  onTransfer?: (personKey: string) => void;
  onPatch: (personKey: string, patch: Partial<PersonForm>) => void;
  onRemove: (personKey: string) => void;
  emptyLabel?: string;
}) {
  const sorted = sortPeopleForPreview(people);
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem] border-collapse text-left text-sm">
          <thead className="bg-zinc-950 text-[11px] uppercase tracking-wider text-white">
            <tr>
              <th className="px-2 py-2 font-black">Vai trò</th>
              <th className="px-2 py-2 font-black">Nhân sự</th>
              <th className="px-2 py-2 font-black">Ghi chú</th>
              <th className="w-[4.5rem] px-2 py-2 font-black">Từ</th>
              <th className="w-[4.5rem] px-2 py-2 font-black">Đến</th>
              <th className="min-w-[8.5rem] px-2 py-2 text-center font-black">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-xs font-bold text-zinc-400">
                  {emptyLabel}
                </td>
              </tr>
            ) : (
              sorted.map(person => (
                <PersonEditorRow
                  key={person.key}
                  person={person}
                  activeStaff={activeStaff.filter(staff => !people.some(other =>
                    other.key !== person.key && !other.thueNgoai && other.maNhanSu.trim() === staff.code
                  ))}
                  directory={directory}
                  roleOptions={roleOptions}
                  onTransfer={onTransfer ? () => onTransfer(person.key) : undefined}
                  onPatch={patch => onPatch(person.key, patch)}
                  onRemove={() => onRemove(person.key)}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Component ───────────────────────────────────────────────────────────────
interface Props {
  onBack?: () => void;
  embedded?: boolean;
  initialDate?: string;
  reloadToken?: number;
  onScheduleChanged?: (date: string, machine: string, shift: string, rows: Array<{ ma_nhan_su: string; vai_tro: string; thoi_gian_bat_dau: string; thoi_gian_ket_thuc: string; ghi_chu: string }>) => void;
  onScheduleSaved?: (date: string) => Promise<void>;
}

function normalizeIsoDateProp(value?: string): string {
  const trimmed = String(value ?? '').trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

interface DateShiftItem {
  group: SchedGroup;
  lines: Array<SchedRow | null>;
}

interface DateShiftBlock {
  date: string;
  rowCount: number;
  shifts: Array<{ ca: string; rowCount: number; peopleCount: number; items: DateShiftItem[] }>;
}

/** Nhóm các ca-máy theo Ngày → Ca để bảng gộp ô (rowSpan) theo ngày và ca. */
function groupByDateShift(groups: SchedGroup[]): DateShiftBlock[] {
  const dates = new Map<string, Map<string, SchedGroup[]>>();
  for (const group of groups) {
    const byShift = dates.get(group.ngay_lam_viec) || new Map<string, SchedGroup[]>();
    const list = byShift.get(group.ca_lam_viec) || [];
    list.push(group);
    byShift.set(group.ca_lam_viec, list);
    dates.set(group.ngay_lam_viec, byShift);
  }
  return [...dates.entries()].map(([date, byShift]) => {
    const shifts = [...byShift.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true }))
      .map(([ca, list]) => {
        const items: DateShiftItem[] = list.map(group => {
          const crew = sortRowsByRole(group.rows.filter(r => r.ma_nhan_su));
          const lines: Array<SchedRow | null> = crew.length ? crew : [null];
          return { group, lines };
        });
        return {
          ca,
          items,
          rowCount: items.reduce((sum, item) => sum + item.lines.length, 0),
          peopleCount: items.reduce((sum, item) => sum + item.lines.filter(Boolean).length, 0)
        };
      });
    return { date, shifts, rowCount: shifts.reduce((sum, shift) => sum + shift.rowCount, 0) };
  });
}

export default function SapXepLichLamViecPanel({ onBack, embedded = false, initialDate, reloadToken, onScheduleChanged, onScheduleSaved }: Props) {
  const { canCreate, canEdit } = useTabAccess('production-plan-history');
  // Nút xóa lịch/phân công: không phân quyền — ai vào mục cũng xóa được.

  const [rows, setRows] = useState<SchedRow[]>([]);
  const [machines, setMachines] = useState<MachineOpt[]>([]);
  const [staff, setStaff] = useState<StaffOpt[]>([]);
  const [shiftOptions, setShiftOptions] = useState<ShiftOpt[]>([]);
  const [shiftTimeMap, setShiftTimeMap] = useState<Map<string, ShiftTimeRange>>(() => new Map());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const filterDate = normalizeIsoDateProp(initialDate);
  const [filterShift, setFilterShift] = useState('');
  const [filterMachine, setFilterMachine] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingKey, setEditingKey] = useState('');
  const [formNgayLamViec, setFormNgayLamViec] = useState('');
  const [formBlocks, setFormBlocks] = useState<ScheduleBlock[]>(() => [emptyBlock()]);
  const [pendingTransfers, setPendingTransfers] = useState<PendingScheduleDispatch[]>([]);
  const [savedTransfers, setSavedTransfers] = useState<PendingScheduleDispatch[]>([]);
  const [transferSource, setTransferSource] = useState<{ blockKey: string; personKey: string } | null>(null);
  /** Điều chuyển đang sửa (đã lưu hoặc chưa lưu); null = đang thêm mới. */
  const [editingTransfer, setEditingTransfer] = useState<PendingScheduleDispatch | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferMachine, setTransferMachine] = useState('');
  const [transferCa, setTransferCa] = useState('');
  const [transferStart, setTransferStart] = useState('');
  const [transferEnd, setTransferEnd] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferError, setTransferError] = useState('');

  const [detailGroup, setDetailGroup] = useState<SchedGroup | null>(null);

  const [printOpen, setPrintOpen] = useState(false);
  const [printDate, setPrintDate] = useState(() => normalizeIsoDateProp(initialDate) || todayISO());

  // ── Batch edit (sửa lịch theo ngày & máy, mỗi lần 1 máy + 1 ca) ────────────
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchDate, setBatchDate] = useState('');
  const [batchMachine, setBatchMachine] = useState('');
  const [batchCa, setBatchCa] = useState('');
  const [batchCongViec, setBatchCongViec] = useState('');
  const [batchThoiGianBatDau, setBatchThoiGianBatDau] = useState('');
  const [batchThoiGianKetThuc, setBatchThoiGianKetThuc] = useState('');
  const [batchPeople, setBatchPeople] = useState<PersonForm[]>([]);
  const [batchSaving, setBatchSaving] = useState(false);
  const [batchError, setBatchError] = useState('');
  const [batchMessage, setBatchMessage] = useState('');

  const staffByCode = useMemo(() => {
    const map = new Map<string, StaffOpt>();
    for (const s of staff) map.set(s.code, s);
    return map;
  }, [staff]);

  /** Dropdown chọn mới chỉ hiện người đang làm thuộc Phân xưởng sản xuất; lịch cũ vẫn tra tên qua staffByCode. */
  // Danh sách người đang làm; bộ lọc theo máy/vai trò được áp dụng khi mở từng dropdown.
  const activeStaff = useMemo(
    () => staff.filter(s => isActiveStaffStatus(s.status) && isScheduleStaff(s.department, s.role)),
    [staff]
  );

  const availableStaffForShift = (
    date: string,
    shift: string,
    excludedGroupKey: string,
    otherPeople: PersonForm[] = []
  ) => {
    const assigned = new Set(otherPeople.filter(person => !person.thueNgoai).map(person => person.maNhanSu.trim()));
    if (date && shift) {
      for (const group of groups) {
        if (group.key === excludedGroupKey || group.ngay_lam_viec !== date || !scheduleShiftsConflict(group.ca_lam_viec, shift)) continue;
        for (const row of group.rows) assigned.add(row.ma_nhan_su.trim());
      }
    }
    return activeStaff.filter(person => !assigned.has(person.code));
  };

  const machineByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of machines) if (m.code) map.set(m.code, m.name);
    return map;
  }, [machines]);

  const staffName = useCallback(
    (code: string) => resolveScheduleStaffName(code, { get: key => staffByCode.get(key)?.name }) || '—',
    [staffByCode]
  );
  const machineName = useCallback(
    (code: string, fallback = '') =>
      machineByCode.get(code) ||
      fallback ||
      (code === HANH_CHINH_MACHINE_CODE
        ? 'Hành chính'
        : code === 'CONG_VIEC_KHAC'
          ? 'Công việc khác'
          : code === 'KHONG_CHAY'
            ? 'Không chạy'
            : code) ||
      '',
    [machineByCode]
  );
  const displayGroupMachineName = (group: Pick<SchedGroup, 'ma_may' | 'ten_may' | 'ca_lam_viec'>) =>
    isAdministrativeShift(group.ca_lam_viec) ? 'Hành chính' : group.ten_may || machineName(group.ma_may);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [schedRes, mayRes, staffRes, settingRes] = await Promise.all([
        fetch('/api/phan-cong-nhan-su'),
        fetch('/api/danh-sach-may'),
        fetch('/api/nhan-su?format=groups&scope=all'),
        fetch('/api/cai-dat')
      ]);
      const [schedData, mayData, staffData, settingData] = await Promise.all([
        schedRes.json().catch(() => ({})),
        mayRes.json().catch(() => ({})),
        staffRes.json().catch(() => ({})),
        settingRes.json().catch(() => ({}))
      ]);
      const settings = normalizeShiftSettings(settingData);
      setMachines(normalizeMachines(mayData));
      setStaff(normalizeStaff(staffData));
      setShiftOptions(getProductionShiftOptions(settings));
      setShiftTimeMap(buildShiftTimeMap(settings));
      setRows(normalizeRows(schedData));
    } catch (err: any) {
      setError(err?.message || 'Không tải được dữ liệu lịch làm việc.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, reloadToken]);

  useEffect(() => {
    let active = true;
    if (!showForm || !formNgayLamViec) {
      setSavedTransfers([]);
      return () => { active = false; };
    }
    fetch(`/api/dieu-dong-nhan-su?ngay_lam_viec=${encodeURIComponent(formNgayLamViec)}`)
      .then(response => response.json())
      .then(data => {
        if (!active) return;
        const records = Array.isArray(data?.items) ? data.items : [];
        setSavedTransfers(records.map((record: Record<string, unknown>, index: number) => toScheduleDispatch(record, index, formNgayLamViec)));
      })
      .catch(() => { if (active) setSavedTransfers([]); });
    return () => { active = false; };
  }, [showForm, formNgayLamViec]);

  useEffect(() => {
    const iso = normalizeIsoDateProp(initialDate);
    if (!iso) return;
    setPrintDate(iso);
  }, [initialDate]);

  const groups = useMemo(() => buildGroups(rows, machineName), [rows, machineName]);

  const groupsForFilterDate = useMemo(
    () => (filterDate ? groups.filter(g => g.ngay_lam_viec === filterDate) : groups),
    [groups, filterDate]
  );
  const filterShifts = useMemo(
    () => uniq(groupsForFilterDate.map(g => g.ca_lam_viec)).sort((a, b) => a.localeCompare(b, 'vi')),
    [groupsForFilterDate]
  );
  const filterMachines = useMemo(
    () =>
      uniq(groupsForFilterDate.map(g => g.ma_may)).sort((a, b) =>
        machineName(a).localeCompare(machineName(b), 'vi')
      ),
    [groupsForFilterDate, machineName]
  );

  useEffect(() => {
    if (filterShift && !filterShifts.includes(filterShift)) setFilterShift('');
  }, [filterShift, filterShifts]);
  useEffect(() => {
    if (filterMachine && !filterMachines.includes(filterMachine)) setFilterMachine('');
  }, [filterMachine, filterMachines]);

  const filteredGroups = useMemo(
    () =>
      groups.filter(g => {
        if (filterDate && g.ngay_lam_viec !== filterDate) return false;
        if (filterShift && g.ca_lam_viec !== filterShift) return false;
        if (filterMachine && g.ma_may !== filterMachine) return false;
        return true;
      }),
    [groups, filterDate, filterShift, filterMachine]
  );

  const formDateGroups = useMemo(
    () => formNgayLamViec ? groups.filter(group => group.ngay_lam_viec === formNgayLamViec) : [],
    [groups, formNgayLamViec]
  );
  const formRosterGroups = useMemo(() => {
    const selectedBlocks = formBlocks.filter(block => block.maMay && block.caLamViec && formNgayLamViec);
    const selectedByKey = new Map(
      selectedBlocks.map(block => [groupKey(block.maMay, formNgayLamViec, block.caLamViec), block])
    );
    const toRosterRows = (block: ScheduleBlock, groupKeyValue: string): SchedRow[] => block.people
      .filter(person => person.maNhanSu.trim())
      .map((person, index) => ({
        id: `form-${groupKeyValue}-${index}`,
        ma_lenh_sx: '',
        ngay_lam_viec: formNgayLamViec,
        ca_lam_viec: block.caLamViec,
        vai_tro: person.vaiTro,
        ma_nhan_su: storedStaffCode(person),
        ma_may: block.maMay,
        may: machineName(block.maMay),
        thoi_gian_bat_dau: person.thoiGianBatDau,
        thoi_gian_ket_thuc: person.thoiGianKetThuc,
        ghi_chu_may_ca: '',
        ghi_chu: person.congViec,
        removable: person.removable
      }));

    const result = formDateGroups.map(group => {
      const block = selectedByKey.get(group.key);
      if (!block) return group;
      return {
        ...group,
        ten_may: machineName(block.maMay),
        ghi_chu_may_ca: block.congViec,
        rows: toRosterRows(block, group.key)
      };
    });
    const existingKeys = new Set(formDateGroups.map(group => group.key));
    for (const block of selectedBlocks) {
      const key = groupKey(block.maMay, formNgayLamViec, block.caLamViec);
      if (existingKeys.has(key)) continue;
      result.push({
        key,
        ma_may: block.maMay,
        ten_may: machineName(block.maMay),
        ma_lenh_sx: '',
        ngay_lam_viec: formNgayLamViec,
        ca_lam_viec: block.caLamViec,
        ghi_chu_may_ca: block.congViec,
        rows: toRosterRows(block, key)
      });
    }
    return result.sort((a, b) =>
      machineName(a.ma_may).localeCompare(machineName(b.ma_may), 'vi') || a.ca_lam_viec.localeCompare(b.ca_lam_viec, 'vi')
    );
  }, [formBlocks, formDateGroups, formNgayLamViec, machineName]);

  /** Máy nhận cũ có thể không còn trong danh mục (vd. "Việc khác") — vẫn cho giữ nguyên khi sửa. */
  const transferMachineOptions = useMemo(
    () => transferMachine && !machines.some(machine => machine.code === transferMachine)
      ? [...machines, { code: transferMachine, name: machineName(transferMachine) }]
      : machines,
    [machines, transferMachine, machineName]
  );

  const transferShiftOptions = useMemo(() => {
    if (editingTransfer) return shiftOptions;
    if (!transferSource || !transferMachine || !formNgayLamViec) return [];
    const sourceBlock = formBlocks.find(block => block.key === transferSource.blockKey);
    const sourcePerson = sourceBlock?.people.find(person => person.key === transferSource.personKey);
    if (!sourceBlock || !sourcePerson) return [];
    return shiftOptions;
  }, [editingTransfer, transferSource, transferMachine, formNgayLamViec, formBlocks, groups, shiftOptions]);

  /**
   * Ca options cho từng tổ hợp (chỉ 1 ca):
   * - Chỉ hiển thị khi đã chọn máy VÀ ngày (ngày dùng chung ở đầu form)
   * - Loại ca đã có lịch + ca đã chọn ở tổ hợp khác cùng máy/ngày
   */
  const getBlockShiftOptions = useCallback(
    (block: ScheduleBlock): ShiftOpt[] => {
      if (!formNgayLamViec) return [];
      const out = shiftOptions.filter(option => {
        const isAdmin = isAdministrativeShift(option.value) || isAdministrativeShift(option.label);
        const machineCode = isAdmin ? HANH_CHINH_MACHINE_CODE : block.maMay;
        if (!machineCode) return false;
        const takenInGroups = groups.some(group =>
          group.ma_may === machineCode &&
          group.ngay_lam_viec === formNgayLamViec &&
          group.key !== editingKey &&
          group.ca_lam_viec === option.value
        );
        const takenInForm = formBlocks.some(other => {
          if (other.key === block.key || !other.caLamViec) return false;
          const otherMachine = isAdministrativeShift(other.caLamViec) ? HANH_CHINH_MACHINE_CODE : other.maMay;
          return otherMachine === machineCode && other.caLamViec === option.value;
        });
        return !takenInGroups && !takenInForm;
      });
      if (block.caLamViec && !out.some(option => option.value === block.caLamViec)) {
        out.push({ value: block.caLamViec, label: block.caLamViec });
      }
      return out;
    },
    [shiftOptions, groups, formBlocks, editingKey, formNgayLamViec]
  );

  const duplicateGroup = useMemo(() => {
    return formBlocks.some(block => {
      if (!block.maMay || !formNgayLamViec || !block.caLamViec) return false;
      const key = groupKey(block.maMay, formNgayLamViec, block.caLamViec);
      return key !== editingKey && groups.some(g => g.key === key);
    });
  }, [formBlocks, editingKey, groups, formNgayLamViec]);

  const updateBlock = (blockKey: string, patch: Partial<ScheduleBlock>) => {
    setFormBlocks(prev => prev.map(b => (b.key === blockKey ? { ...b, ...patch } : b)));
  };

  /** Đổi ca → luôn nhảy giờ bắt đầu/kết thúc (và từng dòng nhân sự) theo giờ ca đã chọn. */
  const applyShiftTimesToBlock = useCallback((blockKey: string, ca: string) => {
    setFormBlocks(prev => prev.map(block => {
      if (block.key !== blockKey) return block;
      const isAdmin = isAdministrativeShift(ca);
      const maMay = isAdmin
        ? HANH_CHINH_MACHINE_CODE
        : block.maMay === HANH_CHINH_MACHINE_CODE
          ? ''
          : block.maMay;
      if (!ca) return { ...block, caLamViec: ca, maMay };
      const times = lookupShiftTimes(ca, shiftTimeMap);
      return {
        ...block,
        maMay,
        caLamViec: ca,
        thoiGianBatDau: times.start,
        thoiGianKetThuc: times.end,
        people: block.people.map(p => ({
          ...p,
          thoiGianBatDau: times.start,
          thoiGianKetThuc: times.end
        }))
      };
    }));
  }, [shiftTimeMap]);

  /** Đổi ghi chú / giờ tổng → đồng bộ xuống dòng trống hoặc dòng đang kế thừa giá trị tổng trước đó. */
  const applyBlockWorkTotals = (
    blockKey: string,
    patch: Partial<Pick<ScheduleBlock, 'congViec' | 'thoiGianBatDau' | 'thoiGianKetThuc'>>
  ) => {
    setFormBlocks(prev =>
      prev.map(block => {
        if (block.key !== blockKey) return block;
        const next = { ...block, ...patch };
        return {
          ...next,
          people: block.people.map(p => ({
            ...p,
            // Ghi chú máy/ca và ghi chú từng nhân sự là hai trường riêng; không tự sao chép.
            thoiGianBatDau: p.thoiGianBatDau || next.thoiGianBatDau || '',
            thoiGianKetThuc: p.thoiGianKetThuc || next.thoiGianKetThuc || ''
          }))
        };
      })
    );
  };

  // ── Sửa lịch theo ngày & máy (1 máy + 1 ca) ────────────────────────────────
  const batchMatchingGroups = useMemo(() => {
    if (!batchMachine || !batchDate) return [];
    return groups.filter(g => g.ngay_lam_viec === batchDate && (
      g.ma_may === batchMachine ||
      (batchMachine === HANH_CHINH_MACHINE_CODE && g.ma_may === LEGACY_ADMIN_MACHINE_CODE && isAdministrativeShift(g.ca_lam_viec))
    ));
  }, [groups, batchMachine, batchDate]);

  const batchShiftOptions = useMemo<ShiftOpt[]>(() => {
    const seen = new Set<string>();
    const out: ShiftOpt[] = [];
    const push = (value: string, label: string) => {
      if (value && !seen.has(value)) {
        seen.add(value);
        out.push({ value, label: label || value });
      }
    };
    for (const s of shiftOptions) {
      if (batchMachine || isAdministrativeShift(s.value) || isAdministrativeShift(s.label)) push(s.value, s.label);
    }
    for (const g of groups) {
      if (batchMachine || g.ma_may === HANH_CHINH_MACHINE_CODE) push(g.ca_lam_viec, g.ca_lam_viec);
    }
    if (batchCa) push(batchCa, batchCa);
    return out;
  }, [shiftOptions, groups, batchCa, batchMachine]);

  // Nạp dữ liệu khi đổi máy hoặc ngày — giữ đúng thứ tự đã xếp, không ép vai trò mặc định cũ
  const loadBatchDataForMachineAndDate = useCallback((date: string, machineCode: string, caValue = '') => {
    if (!date || !machineCode) {
      setBatchCa('');
      setBatchCongViec('');
      setBatchThoiGianBatDau('');
      setBatchThoiGianKetThuc('');
      setBatchPeople([emptyPerson('', true)]);
      return;
    }
    const label = machineName(machineCode);
    const matching = groups
      .filter(g => g.ngay_lam_viec === date && (
        g.ma_may === machineCode ||
        (machineCode === HANH_CHINH_MACHINE_CODE && g.ma_may === LEGACY_ADMIN_MACHINE_CODE && isAdministrativeShift(g.ca_lam_viec))
      ))
      .sort((a, b) => a.ca_lam_viec.localeCompare(b.ca_lam_viec, 'vi'));

    if (matching.length === 0) {
      const times = caValue ? lookupShiftTimes(caValue, shiftTimeMap) : { start: '', end: '' };
      setBatchCa(caValue);
      setBatchCongViec('');
      setBatchThoiGianBatDau(times.start);
      setBatchThoiGianKetThuc(times.end);
      setBatchPeople(buildPeopleForMachineRoles(label, machineCode, [], times));
      return;
    }

    const target = (caValue && matching.find(g => g.ca_lam_viec === caValue)) || matching[0];
    const people: PersonForm[] = sortRowsByRole(target.rows.filter(row => row.ma_nhan_su))
      .map(row =>
        personFromStoredCode(row.ma_nhan_su, {
          key: uid(),
          vaiTro: row.vai_tro || '',
          congViec: normalizeWorkDescription(row.ghi_chu),
          thoiGianBatDau: row.thoi_gian_bat_dau || '',
          thoiGianKetThuc: row.thoi_gian_ket_thuc || '',
          removable: true
        })
      );
    const shiftTimes = lookupShiftTimes(target.ca_lam_viec, shiftTimeMap);
    setBatchCa(target.ca_lam_viec);
    setBatchCongViec(target.ghi_chu_may_ca || '');
    setBatchThoiGianBatDau(people.find(p => p.thoiGianBatDau)?.thoiGianBatDau || shiftTimes.start);
    setBatchThoiGianKetThuc(people.find(p => p.thoiGianKetThuc)?.thoiGianKetThuc || shiftTimes.end);
    setBatchPeople(
      people.length > 0
        ? people
        : buildPeopleForMachineRoles(label, machineCode, [], shiftTimes)
    );
  }, [groups, machineName, shiftTimeMap]);

  const openBatchModal = () => {
    const initDate = normalizeIsoDateProp(initialDate) || todayISO();
    const initCa = filterShift || '';
    const initMachine = isAdministrativeShift(initCa) ? HANH_CHINH_MACHINE_CODE : filterMachine || '';
    setBatchDate(initDate);
    setBatchMachine(initMachine);
    setBatchCa(initCa);
    setBatchCongViec('');
    setBatchThoiGianBatDau('');
    setBatchThoiGianKetThuc('');
    setBatchError('');
    setBatchMessage('');
    loadBatchDataForMachineAndDate(initDate, initMachine, initCa);
    setShowBatchModal(true);
  };

  const closeBatchModal = () => {
    setShowBatchModal(false);
    setBatchDate('');
    setBatchMachine('');
    setBatchCa('');
    setBatchCongViec('');
    setBatchThoiGianBatDau('');
    setBatchThoiGianKetThuc('');
    setBatchPeople([emptyPerson('', true)]);
    setBatchError('');
    setBatchMessage('');
  };

  const applyBatchWorkTotals = (
    patch: Partial<{ congViec: string; thoiGianBatDau: string; thoiGianKetThuc: string }>
  ) => {
    const prevCongViec = batchCongViec;
    const prevStart = batchThoiGianBatDau;
    const prevEnd = batchThoiGianKetThuc;
    if (patch.congViec !== undefined) setBatchCongViec(patch.congViec);
    if (patch.thoiGianBatDau !== undefined) setBatchThoiGianBatDau(patch.thoiGianBatDau);
    if (patch.thoiGianKetThuc !== undefined) setBatchThoiGianKetThuc(patch.thoiGianKetThuc);
    setBatchPeople(prev =>
      prev.map(p => ({
        ...p,
        thoiGianBatDau:
          patch.thoiGianBatDau !== undefined && (!p.thoiGianBatDau || p.thoiGianBatDau === prevStart)
            ? patch.thoiGianBatDau
            : p.thoiGianBatDau,
        thoiGianKetThuc:
          patch.thoiGianKetThuc !== undefined && (!p.thoiGianKetThuc || p.thoiGianKetThuc === prevEnd)
            ? patch.thoiGianKetThuc
            : p.thoiGianKetThuc
      }))
    );
  };

  const updateBatchPerson = (key: string, patch: Partial<PersonForm>) => {
    setBatchPeople(prev => prev.map(p => (p.key === key ? { ...p, ...patch } : p)));
  };

  const addBatchPerson = () => {
    const shiftTimes = batchCa ? lookupShiftTimes(batchCa, shiftTimeMap) : { start: '', end: '' };
    const times = {
      start: batchThoiGianBatDau || shiftTimes.start,
      end: batchThoiGianKetThuc || shiftTimes.end
    };
    setBatchPeople(prev => [...prev, emptyPerson('', true, times)]);
  };

  const addBatchExternalPerson = () => {
    const shiftTimes = batchCa ? lookupShiftTimes(batchCa, shiftTimeMap) : { start: '', end: '' };
    const times = {
      start: batchThoiGianBatDau || shiftTimes.start,
      end: batchThoiGianKetThuc || shiftTimes.end
    };
    setBatchPeople(prev => {
      const person = emptyPerson('', true, times, true);
      person.maNhanSu = `AUTO:${person.key}`;
      return [...prev, person];
    });
  };

  const removeBatchPerson = (key: string) => {
    setBatchPeople(prev => {
      const target = prev.find(p => p.key === key);
      if (!target?.removable) return prev;
      const next = prev.filter(p => p.key !== key);
      return next.length > 0 ? next : [emptyPerson('', true)];
    });
  };

  const handleSaveBatch = async () => {
    if (!batchDate.trim()) return setBatchError('Vui lòng chọn ngày làm việc.');
    if (!batchCa.trim()) return setBatchError('Vui lòng chọn ca làm việc.');
    const batchMachineCode = isAdministrativeShift(batchCa) ? HANH_CHINH_MACHINE_CODE : batchMachine.trim();
    if (!batchMachineCode) return setBatchError('Vui lòng chọn máy.');

    if (batchPeople.some(p => p.thueNgoai && !p.maNhanSu.trim())) {
      return setBatchError('Vui lòng nhập tên người thuê ngoài hoặc xóa dòng trống.');
    }

    const filledPeople = batchPeople.filter(p => p.maNhanSu.trim());
    if (filledPeople.length === 0) return setBatchError('Vui lòng chọn ít nhất 1 nhân sự.');

    // Kiểm tra trùng nhân sự trong cùng lịch (mỗi ô 1 người)
    const allCodes = filledPeople.map(p => storedStaffCode(p));
    const seenCodes = new Set<string>();
    for (const code of allCodes) {
      if (seenCodes.has(code)) {
        return setBatchError(`Nhân sự ${staffName(code)} bị chọn trùng trong cùng lịch.`);
      }
      seenCodes.add(code);
    }

    // Kiểm tra trùng nhân sự với các máy khác trong cùng ca
    const conflictingGroup = groups.find(group =>
      !(group.ngay_lam_viec === batchDate && (
        group.ma_may === batchMachineCode ||
        (batchMachineCode === HANH_CHINH_MACHINE_CODE && group.ma_may === LEGACY_ADMIN_MACHINE_CODE && isAdministrativeShift(group.ca_lam_viec))
      )) &&
      group.ngay_lam_viec === batchDate &&
      scheduleShiftsConflict(group.ca_lam_viec, batchCa) &&
      group.rows.some(row => allCodes.includes(row.ma_nhan_su))
    );
    if (conflictingGroup) {
      const dupCode = allCodes.find(code =>
        conflictingGroup.rows.some(row => row.ma_nhan_su === code)
      );
      return setBatchError(
        `Nhân sự ${dupCode ? staffName(dupCode) : ''} đã được xếp ở máy ${conflictingGroup.ten_may || conflictingGroup.ma_may}, ca ${conflictingGroup.ca_lam_viec} trong ngày.`
      );
    }

    setBatchSaving(true);
    setBatchError('');
    setBatchMessage('');
    try {
      // Lưu 1 ca — mỗi người có giờ riêng (có thể trống, không validate)
      const nhanSuList = filledPeople.map(p => ({
        vai_tro: p.vaiTro,
        ma_nhan_su: storedStaffCode(p),
        thoi_gian_bat_dau: p.thoiGianBatDau || '',
        thoi_gian_ket_thuc: p.thoiGianKetThuc || '',
        ghi_chu: p.congViec.trim(),
        removable: p.removable
      }));
      const payload = {
        ma_may: batchMachineCode,
        may: machineName(batchMachineCode),
        ngay_lam_viec: batchDate.trim(),
        ca_lam_viec: batchCa,
        ghi_chu: batchCongViec.trim(),
        nhan_su: nhanSuList
      };
      const res = await fetch('/api/phan-cong-nhan-su/nhom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Không lưu được lịch ca ${batchCa}.`);

      setMessage('Đã cập nhật lịch làm việc theo ngày và máy thành công.');
      closeBatchModal();
      await loadAll();
    } catch (err: any) {
      setBatchError(err?.message || 'Không lưu được lịch làm việc.');
    } finally {
      setBatchSaving(false);
    }
  };

  // ── Actions ───────────────────────────────────────────────────────────────

  const resolveTimesForCa = useCallback(
    (ca: string) => lookupShiftTimes(ca, shiftTimeMap),
    [shiftTimeMap]
  );

  const openCreate = () => {
    if (!canCreate) return;
    setEditingKey('');
    setFormNgayLamViec(filterDate || normalizeIsoDateProp(initialDate));
    setFormBlocks([emptyBlock()]);
    setPendingTransfers([]);
    setSavedTransfers([]);
    setError('');
    setMessage('');
    setShowForm(true);
  };

  const addScheduleBlock = () => {
    setFormBlocks(prev => [...prev, emptyBlock()]);
  };

  const removeScheduleBlock = (blockKey: string) => {
    setFormBlocks(prev => (prev.length <= 1 ? prev : prev.filter(b => b.key !== blockKey)));
  };

  const clearBlockPeople = (blockKey: string) => {
    setFormBlocks(prev =>
      prev.map(block => {
        if (block.key !== blockKey) return block;
        if (!block.maMay) {
          return { ...block, people: [emptyPerson('', true)] };
        }
        const label = machineName(block.maMay);
        const shiftTimes = block.caLamViec ? lookupShiftTimes(block.caLamViec, shiftTimeMap) : { start: '', end: '' };
        const times = {
          start: block.thoiGianBatDau || shiftTimes.start,
          end: block.thoiGianKetThuc || shiftTimes.end
        };
        return {
          ...block,
          people: buildPeopleForMachineRoles(label, block.maMay, [], times)
        };
      })
    );
  };

  const openEdit = (group: SchedGroup) => {
    if (!canEdit) return;
    setEditingKey(group.key);
    setFormNgayLamViec(group.ngay_lam_viec);
    setFormBlocks([groupToBlock(group)]);
    setPendingTransfers([]);
    setError('');
    setMessage('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingKey('');
    setFormNgayLamViec('');
    setFormBlocks([emptyBlock()]);
    setPendingTransfers([]);
    setSavedTransfers([]);
    setTransferSource(null);
    setEditingTransfer(null);
    setTransferMachine('');
    setTransferCa('');
    setTransferStart('');
    setTransferEnd('');
    setTransferNote('');
    setTransferError('');
  };

  const updatePerson = (blockKey: string, personKey: string, patch: Partial<PersonForm>) => {
    setFormBlocks(prev =>
      prev.map(block =>
        block.key !== blockKey
          ? block
          : {
              ...block,
              people: block.people.map(p => (p.key === personKey ? { ...p, ...patch } : p))
            }
      )
    );
  };

  const addPerson = (blockKey: string, thueNgoai = false) => {
    setFormBlocks(prev =>
      prev.map(block => {
        if (block.key !== blockKey) return block;
        const shiftTimes = block.caLamViec ? lookupShiftTimes(block.caLamViec, shiftTimeMap) : { start: '', end: '' };
        const times = {
          start: block.thoiGianBatDau || shiftTimes.start,
          end: block.thoiGianKetThuc || shiftTimes.end
        };
        const person = emptyPerson('', true, times, thueNgoai);
        if (thueNgoai) person.maNhanSu = `AUTO:${person.key}`;
        return { ...block, people: [...block.people, person] };
      })
    );
  };

  const removePerson = (blockKey: string, personKey: string) => {
    setFormBlocks(prev =>
      prev.map(block => {
        if (block.key !== blockKey) return block;
        const target = block.people.find(p => p.key === personKey);
        if (!target?.removable && block.people.length <= 1) return block;
        const next = block.people.filter(p => !(p.key === personKey && (p.removable || block.people.length > 1)));
        return { ...block, people: next.length > 0 ? next : [emptyPerson('', true)] };
      })
    );
  };

  const openTransferForPerson = (blockKey: string, personKey: string) => {
    if (!formNgayLamViec) return setError('Vui lòng chọn ngày làm việc trước khi điều chuyển.');
    const sourceBlock = formBlocks.find(block => block.key === blockKey);
    const sourcePerson = sourceBlock?.people.find(person => person.key === personKey);
    if (!sourceBlock || !sourcePerson?.maNhanSu.trim()) return;
    const sourceTimes = lookupShiftTimes(sourceBlock.caLamViec, shiftTimeMap);
    setEditingTransfer(null);
    setTransferSource({ blockKey, personKey });
    setTransferMachine(sourceBlock.maMay);
    setTransferCa(sourceBlock.caLamViec);
    setTransferStart(sourcePerson.thoiGianBatDau || sourceBlock.thoiGianBatDau || sourceTimes.start);
    setTransferEnd(sourcePerson.thoiGianKetThuc || sourceBlock.thoiGianKetThuc || sourceTimes.end);
    setTransferNote('');
    setTransferError('');
  };

  const closeTransferModal = () => {
    setTransferSource(null);
    setEditingTransfer(null);
    setTransferMachine('');
    setTransferCa('');
    setTransferStart('');
    setTransferEnd('');
    setTransferNote('');
    setTransferError('');
  };

  const addTransferredSchedule = () => {
    if (!transferSource) return;
    const sourceBlock = formBlocks.find(block => block.key === transferSource.blockKey);
    const sourcePerson = sourceBlock?.people.find(person => person.key === transferSource.personKey);
    if (!sourceBlock || !sourcePerson) return;
    if (!sourceBlock.maMay || !sourceBlock.caLamViec) return setTransferError('Vui lòng chọn máy và ca nguồn trước khi điều chuyển.');
    if (!transferMachine) return setTransferError('Vui lòng chọn máy nhận điều chuyển.');
    if (transferCa && !transferShiftOptions.some(option => option.value === transferCa)) {
      return setTransferError('Vui lòng chọn ca nhận điều chuyển hợp lệ.');
    }
    const sourceTimes = lookupShiftTimes(sourceBlock.caLamViec, shiftTimeMap);
    const start = transferStart || sourcePerson.thoiGianBatDau || sourceBlock.thoiGianBatDau || sourceTimes.start;
    const end = transferEnd || sourcePerson.thoiGianKetThuc || sourceBlock.thoiGianKetThuc || sourceTimes.end;
    setPendingTransfers(prev => [...prev, {
      key: uid(),
      ngay_lam_viec: formNgayLamViec,
      ca: sourceBlock.caLamViec,
      ca_dieu_dong: transferCa || '',
      ma_nhan_su: storedStaffCode(sourcePerson),
      vai_tro: sourcePerson.vaiTro,
      may_goc: machineName(sourceBlock.maMay),
      may_dieu_dong: machineName(transferMachine),
      thoi_gian_bat_dau: start,
      thoi_gian_ket_thuc: end,
      ghi_chu: transferNote.trim()
    }]);
    setError('');
    closeTransferModal();
  };

  const openTransferEdit = (transfer: PendingScheduleDispatch) => {
    const destination = machines.find(machine => machine.name === transfer.may_dieu_dong || machine.code === transfer.may_dieu_dong);
    setTransferSource(null);
    setEditingTransfer(transfer);
    setTransferMachine(destination?.code || transfer.may_dieu_dong);
    setTransferCa(transfer.ca_dieu_dong);
    setTransferStart(transfer.thoi_gian_bat_dau.slice(0, 5));
    setTransferEnd(transfer.thoi_gian_ket_thuc.slice(0, 5));
    setTransferNote(transfer.ghi_chu);
    setTransferError('');
  };

  const saveTransferEdit = async () => {
    if (!editingTransfer || transferBusy) return;
    if (!transferMachine) return setTransferError('Vui lòng chọn máy nhận điều chuyển.');
    if (transferCa && transferCa !== editingTransfer.ca_dieu_dong && !transferShiftOptions.some(option => option.value === transferCa)) {
      return setTransferError('Vui lòng chọn ca nhận điều chuyển hợp lệ.');
    }
    if (transferStart && transferEnd && transferStart === transferEnd) {
      return setTransferError('Giờ bắt đầu và giờ kết thúc không được trùng nhau.');
    }
    const updated: PendingScheduleDispatch = {
      ...editingTransfer,
      ca_dieu_dong: transferCa || '',
      may_dieu_dong: machineName(transferMachine),
      thoi_gian_bat_dau: transferStart,
      thoi_gian_ket_thuc: transferEnd,
      ghi_chu: transferNote.trim()
    };
    // Khung bên phải ẩn điều chuyển không khác lịch gốc — chặn để bản ghi không "biến mất" mà vẫn còn lưu.
    if (!pendingTransferDescription(updated)) {
      return setTransferError('Điều chuyển không còn khác lịch gốc. Nếu không cần nữa, hãy đóng hộp này và bấm Xóa.');
    }
    if (!editingTransfer.id) {
      setPendingTransfers(prev => prev.map(item => (item.key === updated.key ? updated : item)));
      closeTransferModal();
      return;
    }
    setTransferBusy(true);
    setTransferError('');
    try {
      const res = await fetch(`/api/dieu-dong-nhan-su/${encodeURIComponent(editingTransfer.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không cập nhật được điều chuyển.');
      const saved = data.item ? toScheduleDispatch(data.item, 0, updated.ngay_lam_viec) : updated;
      setSavedTransfers(prev => prev.map(item => (item.id === updated.id ? saved : item)));
      closeTransferModal();
    } catch (err: any) {
      setTransferError(err?.message || 'Không cập nhật được điều chuyển.');
    } finally {
      setTransferBusy(false);
    }
  };

  const deleteTransfer = async (transfer: PendingScheduleDispatch) => {
    if (transferBusy) return;
    if (!transfer.id) {
      setPendingTransfers(prev => prev.filter(item => item.key !== transfer.key));
      return;
    }
    if (!window.confirm(`Xóa điều chuyển đã lưu: ${pendingTransferDescription(transfer)}?\nĐiều chuyển bị xóa ngay, không cần bấm Cập nhật.`)) return;
    setTransferBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/dieu-dong-nhan-su/${encodeURIComponent(transfer.id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không xóa được điều chuyển.');
      setSavedTransfers(prev => prev.filter(item => item.id !== transfer.id));
    } catch (err: any) {
      setError(err?.message || 'Không xóa được điều chuyển.');
    } finally {
      setTransferBusy(false);
    }
  };

  const pendingTransferDescription = (transfer: PendingScheduleDispatch) => {
    const sourceBlock = formBlocks.find(block =>
      machineName(block.maMay) === transfer.may_goc && block.caLamViec === transfer.ca
    );
    const sourcePerson = sourceBlock?.people.find(person => storedStaffCode(person) === transfer.ma_nhan_su);
    const shiftTimes = lookupShiftTimes(transfer.ca, shiftTimeMap);
    const sameMachine = transfer.may_dieu_dong === transfer.may_goc;
    const timeNotes = dispatchTimeDifferenceLabels(
      transfer.thoi_gian_bat_dau,
      transfer.thoi_gian_ket_thuc,
      sourcePerson?.thoiGianBatDau || sourceBlock?.thoiGianBatDau || shiftTimes.start,
      sourcePerson?.thoiGianKetThuc || sourceBlock?.thoiGianKetThuc || shiftTimes.end,
      !sameMachine
    );
    const suffix = [...timeNotes, transfer.ghi_chu.trim()].filter(Boolean).join(' · ');
    if (sameMachine && !suffix) return '';
    const destination = sameMachine
      ? ''
      : `→ ${transfer.may_dieu_dong}${transfer.ca_dieu_dong ? ` · ${transfer.ca_dieu_dong}` : ''}`;
    return `${staffName(transfer.ma_nhan_su)}${destination ? ` ${destination}` : ''}${suffix ? ` · ${suffix}` : ''}`;
  };

  const handleSave = async () => {
    if (!formNgayLamViec.trim()) return setError('Vui lòng chọn ngày làm việc.');
    if (formBlocks.length === 0) return setError('Chưa có tổ hợp ca làm việc.');

    for (const transfer of pendingTransfers) {
      const sourceBlock = formBlocks.find(block =>
        machineName(block.maMay) === transfer.may_goc && block.caLamViec === transfer.ca
      );
      const sourcePerson = sourceBlock?.people.find(person => storedStaffCode(person) === transfer.ma_nhan_su);
      if (!sourcePerson) return setError(`Điều chuyển của ${staffName(transfer.ma_nhan_su)} không còn khớp với lịch nguồn. Vui lòng tạo lại điều chuyển.`);
    }

    for (let i = 0; i < formBlocks.length; i++) {
      const block = formBlocks[i];
      const label = formBlocks.length > 1 ? `Tổ hợp ${i + 1}: ` : '';
      if (!block.caLamViec.trim()) return setError(`${label}Vui lòng chọn ca làm việc.`);
      if (!block.maMay.trim() && !isAdministrativeShift(block.caLamViec)) {
        return setError(`${label}Vui lòng chọn máy.`);
      }

      if (block.people.some(p => p.thueNgoai && !p.maNhanSu.trim())) {
        return setError(`${label}Vui lòng nhập tên người thuê ngoài hoặc xóa dòng trống.`);
      }

      const filledPeople = block.people.filter(p => p.maNhanSu.trim());
      if (filledPeople.length === 0) return setError(`${label}Vui lòng chọn ít nhất 1 nhân sự.`);

      // Mỗi ô 1 người — kiểm tra trùng trong cùng lịch (không validate giờ)
      const allCodes = filledPeople.map(p => storedStaffCode(p));
      const seenCodes = new Set<string>();
      for (const code of allCodes) {
        if (seenCodes.has(code)) {
          return setError(`${label}Nhân sự ${staffName(code)} bị chọn trùng trong cùng lịch.`);
        }
        seenCodes.add(code);
      }

      const ca = block.caLamViec;
      const conflictingGroup = groups.find(
        group =>
          group.key !== editingKey &&
          group.ngay_lam_viec === formNgayLamViec.trim() &&
          scheduleShiftsConflict(group.ca_lam_viec, ca) &&
          group.rows.some(row => allCodes.includes(row.ma_nhan_su))
      );
      if (conflictingGroup) {
        const dupCode = allCodes.find(code =>
          conflictingGroup.rows.some(row => row.ma_nhan_su === code)
        );
        return setError(
          `${label}Nhân sự ${dupCode ? staffName(dupCode) : ''} đã được xếp ở máy ${conflictingGroup.ten_may || conflictingGroup.ma_may}, ca ${conflictingGroup.ca_lam_viec} trong ngày.`
        );
      }
    }

    // Trùng máy/ca giữa các tổ hợp trong cùng form
    for (let i = 0; i < formBlocks.length; i++) {
      for (let j = 0; j < i; j++) {
        if (!scheduleShiftsConflict(formBlocks[i].caLamViec, formBlocks[j].caLamViec)) continue;
        const previous = new Set(formBlocks[j].people.filter(p => p.maNhanSu.trim()).map(storedStaffCode));
        const duplicate = formBlocks[i].people.filter(p => p.maNhanSu.trim()).map(storedStaffCode).find(code => previous.has(code));
        if (duplicate) return setError(`Nhân sự ${staffName(duplicate)} đã được xếp ở ca ${formBlocks[j].caLamViec} trong ngày.`);
      }
    }
    const seenCombos = new Set<string>();
    for (let i = 0; i < formBlocks.length; i++) {
      const block = formBlocks[i];
      const machineCode = isAdministrativeShift(block.caLamViec)
        ? HANH_CHINH_MACHINE_CODE
        : block.maMay.trim();
      const combo = groupKey(machineCode, formNgayLamViec.trim(), block.caLamViec);
      if (seenCombos.has(combo)) {
        return setError(`Tổ hợp ${i + 1}: trùng máy / ca với tổ hợp khác trong form.`);
      }
      seenCombos.add(combo);
    }

    for (let i = 0; i < formBlocks.length; i++) {
      for (let j = 0; j < i; j++) {
        if (!scheduleShiftsConflict(formBlocks[i].caLamViec, formBlocks[j].caLamViec)) continue;
        const previous = new Set(formBlocks[j].people.filter(p => p.maNhanSu.trim()).map(storedStaffCode));
        const duplicate = formBlocks[i].people.filter(p => p.maNhanSu.trim()).map(storedStaffCode).find(code => previous.has(code));
        if (duplicate) return setError(`Nh?n s? ${staffName(duplicate)} ?? ???c x?p ? ca ${formBlocks[j].caLamViec} trong ng?y.`);
      }
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      for (const block of formBlocks) {
        const filledPeople = block.people.filter(p => p.maNhanSu.trim());
        const ca = block.caLamViec;
        // Mỗi người có giờ riêng (có thể trống, không validate)
        const nhanSuList = filledPeople.map(p => ({
          vai_tro: p.vaiTro,
          ma_nhan_su: storedStaffCode(p),
          thoi_gian_bat_dau: p.thoiGianBatDau || '',
          thoi_gian_ket_thuc: p.thoiGianKetThuc || '',
          ghi_chu: p.congViec.trim(),
          removable: p.removable
        }));
        const payload = {
          ma_may: isAdministrativeShift(ca) ? HANH_CHINH_MACHINE_CODE : block.maMay.trim(),
          may: machineName(isAdministrativeShift(ca) ? HANH_CHINH_MACHINE_CODE : block.maMay.trim()),
          ngay_lam_viec: formNgayLamViec.trim(),
          ca_lam_viec: ca,
          ghi_chu: block.congViec.trim(),
          nhan_su: nhanSuList
        };
        const res = await fetch('/api/phan-cong-nhan-su/nhom', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Không lưu được lịch ca ${ca}.`);
        onScheduleChanged?.(formNgayLamViec.trim(), isAdministrativeShift(ca) ? HANH_CHINH_MACHINE_CODE : block.maMay.trim(), ca, nhanSuList.map(person => ({
          ma_nhan_su: person.ma_nhan_su,
          vai_tro: person.vai_tro,
          thoi_gian_bat_dau: person.thoi_gian_bat_dau,
          thoi_gian_ket_thuc: person.thoi_gian_ket_thuc,
          ghi_chu: person.ghi_chu
        })));
      }

      for (let i = 0; i < pendingTransfers.length; i++) {
        const transfer = pendingTransfers[i];
        const res = await fetch('/api/dieu-dong-nhan-su', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(transfer)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setPendingTransfers(pendingTransfers.slice(i));
          throw new Error(data.error || `Không lưu được điều chuyển ${staffName(transfer.ma_nhan_su)}.`);
        }
      }

      if (!editingKey) await onScheduleSaved?.(formNgayLamViec.trim());
      setMessage(
        editingKey
          ? 'Đã cập nhật ca làm việc.'
          : formBlocks.length > 1
            ? `Đã thêm ${formBlocks.length} tổ hợp ca làm việc.`
            : 'Đã thêm ca làm việc.'
      );
      closeForm();
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Không lưu được lịch làm việc.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGroup = async (group: SchedGroup) => {
    if (!window.confirm(`Xóa toàn bộ lịch làm việc của ${displayGroupMachineName(group)} · ${formatDate(group.ngay_lam_viec)} · ${group.ca_lam_viec}?`)) return;
    setError('');
    setMessage('');
    try {
      const params = new URLSearchParams({
        ma_may: group.ma_may,
        ngay_lam_viec: group.ngay_lam_viec,
        ca_lam_viec: group.ca_lam_viec
      });
      const res = await fetch(`/api/phan-cong-nhan-su/nhom?${params}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không xóa được lịch làm việc.');
      // Cập nhật ngay giao diện sau khi server xác nhận xóa để không phải chờ tải lại danh sách.
      setRows(current => current.filter(item =>
        item.ma_may !== group.ma_may ||
        item.ngay_lam_viec !== group.ngay_lam_viec ||
        item.ca_lam_viec !== group.ca_lam_viec
      ));
      setMessage('Đã xóa lịch làm việc.');
      if (!editingKey) await onScheduleSaved?.(group.ngay_lam_viec);
      if (detailGroup?.key === group.key) setDetailGroup(null);
      onScheduleChanged?.(group.ngay_lam_viec, group.ma_may, group.ca_lam_viec, []);
    } catch (err: any) {
      setError(err?.message || 'Không xóa được lịch làm việc.');
    }
  };

  const handleDeleteRow = async (row: SchedRow) => {
    if (!window.confirm(`Xóa ${staffName(row.ma_nhan_su)} (${row.vai_tro || '—'}) khỏi lịch này?`)) return;
    try {
      const res = await fetch(`/api/phan-cong-nhan-su/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không xóa được dòng phân công.');
      const remaining = rows
        .filter(
          item =>
            item.id !== row.id &&
            item.ma_may === row.ma_may &&
            item.ngay_lam_viec === row.ngay_lam_viec &&
            item.ca_lam_viec === row.ca_lam_viec &&
            item.ma_nhan_su
        )
        .map(item => ({
          ma_nhan_su: item.ma_nhan_su,
          vai_tro: item.vai_tro,
          thoi_gian_bat_dau: item.thoi_gian_bat_dau,
          thoi_gian_ket_thuc: item.thoi_gian_ket_thuc,
          ghi_chu: item.ghi_chu
        }));
      onScheduleChanged?.(row.ngay_lam_viec, row.ma_may, row.ca_lam_viec, remaining);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Không xóa được dòng phân công.');
    }
  };

  // Đồng bộ detailGroup với dữ liệu mới sau reload.
  useEffect(() => {
    if (!detailGroup) return;
    const fresh = groups.find(g => g.key === detailGroup.key) || null;
    setDetailGroup(fresh);
  }, [groups]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Render ────────────────────────────────────────────────────────────────
  const renderModal = (node: React.ReactNode) =>
    typeof document !== 'undefined' ? createPortal(node, document.body) : node;

  return (
    <div className={embedded ? 'w-full min-w-0' : 'min-h-full bg-zinc-50'}>
      <div className={embedded ? 'w-full space-y-3' : 'mx-auto w-full max-w-none space-y-4 p-4'}>
        {!embedded ? (
          <div className="flex items-center gap-3">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
              >
                <ChevronLeft className="h-4 w-4" />
                Quay lại
              </button>
            ) : null}
            <h1 className="text-lg font-black text-zinc-950">Sắp xếp lịch làm việc nhân viên</h1>
          </div>
        ) : null}

        {error && !showForm ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>
        ) : null}
        {message ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
            {message}
          </p>
        ) : null}

        {/* Filter bar */}
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-sm ring-1 ring-zinc-950/5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Ngày in lịch</span>
                <DateInputVi value={printDate} onChange={setPrintDate} className="w-44" />
              </label>
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                disabled={!printDate}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-4 text-xs font-extrabold text-zinc-800 shadow-sm transition hover:border-zinc-400 hover:bg-zinc-50 disabled:opacity-50"
              >
                <Printer className="h-4 w-4 shrink-0" />
                Xem trước &amp; in lịch làm việc
              </button>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              {canCreate ? (
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#b30d1c]"
                  title="Thêm ca làm việc"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  Thêm ca làm việc
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* List */}
        <section className="space-y-3">
          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-zinc-200 bg-white py-16">
              <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-12 text-center text-sm font-bold text-zinc-500">
              {filterDate
                ? `Không có lịch làm việc ngày ${formatDate(filterDate)}.`
                : 'Chưa có lịch làm việc. Bấm "Thêm ca làm việc".'}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm ring-1 ring-zinc-950/5">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-zinc-950 text-[11px] font-black uppercase tracking-[0.08em] text-white">
                    <tr>
                      <th className="px-4 py-3">Ngày</th>
                      <th className="px-4 py-3">Ca</th>
                      <th className="px-4 py-3">Máy</th>
                      <th className="px-4 py-3">Lệnh SX</th>
                      <th className="min-w-[180px] px-4 py-3">Tên nhân sự</th>
                      <th className="min-w-[140px] px-4 py-3">Vị trí / Vai trò</th>
                      <th className="min-w-[220px] px-4 py-3">Ghi chú</th>
                      <th className="px-4 py-3">Thời gian</th>
                      <th className="w-[72px] whitespace-nowrap px-3 py-3 text-center">Thao tác</th>
                    </tr>
                  </thead>
                  {groupByDateShift(filteredGroups).map(dateBlock => (
                    <tbody key={dateBlock.date} className="text-sm">
                      {dateBlock.shifts.flatMap((shift, shiftIndex) =>
                        shift.items.flatMap((item, itemIndex) =>
                          item.lines.map((row, lineIndex) => {
                            const { group } = item;
                            const isDateStart = shiftIndex === 0 && itemIndex === 0 && lineIndex === 0;
                            const isShiftStart = itemIndex === 0 && lineIndex === 0;
                            const isGroupStart = lineIndex === 0;
                            const level = isDateStart
                              ? 'border-t-2 border-zinc-300'
                              : isShiftStart
                                ? 'border-t border-zinc-200'
                                : isGroupStart
                                  ? 'border-t border-zinc-100'
                                  : 'border-t border-zinc-50';
                            const spanCell = `${level} px-4 py-3 align-top`;
                            const rowCell = `${level} px-4 py-3.5 align-top`;
                            const external = row ? isExternalStaffCode(row.ma_nhan_su) : false;
                            const timeLabel =
                              row && (row.thoi_gian_bat_dau || row.thoi_gian_ket_thuc)
                                ? `${row.thoi_gian_bat_dau || '--:--'} – ${row.thoi_gian_ket_thuc || '--:--'}`
                                : '';
                            return (
                              <tr
                                key={row ? row.id : `${group.key}-empty`}
                                className="transition-colors hover:bg-red-50/30"
                              >
                                {isDateStart ? (
                                  <td
                                    rowSpan={dateBlock.rowCount}
                                    className={`${spanCell} whitespace-nowrap bg-zinc-50/90`}
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <span className="h-7 w-1 shrink-0 rounded-full bg-[#ef1b2d]" aria-hidden />
                                      <span className="text-[13px] font-black tracking-tight text-zinc-950">
                                        {formatDate(dateBlock.date)}
                                      </span>
                                    </div>
                                  </td>
                                ) : null}
                                {isShiftStart ? (
                                  <td
                                    rowSpan={shift.rowCount}
                                    className={`${spanCell} whitespace-nowrap bg-zinc-50/50`}
                                  >
                                    <span className="inline-flex rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs font-black text-zinc-800 shadow-sm">
                                      {shift.ca}
                                    </span>
                                    <div className="mt-1.5 text-xs font-bold text-zinc-800">
                                      {shift.peopleCount} nhân sự
                                    </div>
                                  </td>
                                ) : null}
                                {isGroupStart ? (
                                  <>
                                    <td rowSpan={item.lines.length} className={spanCell}>
                                      <span className="inline-flex max-w-[12rem] items-center rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-bold leading-snug text-zinc-800">
                                      {isAdministrativeShift(group.ca_lam_viec) ? null : group.ten_may || machineName(group.ma_may)}
                                      </span>
                                    </td>
                                    <td
                                      rowSpan={item.lines.length}
                                      className={`${spanCell} font-mono text-xs font-semibold text-zinc-500`}
                                    >
                                      {group.ma_lenh_sx || (
                                        <span className="font-sans font-medium text-zinc-300">—</span>
                                      )}
                                    </td>
                                  </>
                                ) : null}
                                <td className={`${rowCell} whitespace-normal break-words`}>
                                  {row ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-bold leading-6 text-zinc-950">
                                        {staffName(row.ma_nhan_su)}
                                      </span>
                                      {external ? (
                                        <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                                          Thuê ngoài
                                        </span>
                                      ) : null}
                                    </div>
                                  ) : (
                                    <span className="font-medium text-zinc-400">Chưa có nhân sự</span>
                                  )}
                                </td>
                                <td className={`${rowCell} whitespace-normal break-words leading-6`}>
                                  {row?.vai_tro?.trim() ? (
                                    <span className="font-semibold text-zinc-800">{row.vai_tro.trim()}</span>
                                  ) : (
                                    <span className="text-zinc-400">Chưa phân vị trí</span>
                                  )}
                                </td>
                                <td className={`${rowCell} whitespace-pre-wrap break-words leading-6 text-zinc-700`}>
                                  {row?.ghi_chu?.trim() || (
                                    <span className="text-zinc-400">Chưa nhập công việc</span>
                                  )}
                                </td>
                                <td className={`${rowCell} whitespace-nowrap`}>
                                  {timeLabel ? (
                                    <span className="inline-flex rounded-md bg-zinc-100 px-2 py-1 font-mono text-xs font-semibold tabular-nums text-zinc-700">
                                      {timeLabel}
                                    </span>
                                  ) : (
                                    <span className="text-zinc-300">—</span>
                                  )}
                                </td>

                                {isGroupStart ? (
                                  <td rowSpan={item.lines.length} className={`${spanCell} text-center`}>
                                    <RowActionsMenu label={`Thao tác ${displayGroupMachineName(group)} · ${group.ca_lam_viec}`}>
                                      <button
                                        type="button"
                                        onClick={() => setDetailGroup(group)}
                                        title="Chi tiết"
                                        className="text-sky-700"
                                      >
                                        <Eye className="h-4 w-4" />
                                      </button>
                                      {canEdit ? (
                                        <button
                                          type="button"
                                          onClick={() => openEdit(group)}
                                          title="Sửa"
                                          className="text-amber-700"
                                        >
                                          <Pencil className="h-4 w-4" />
                                        </button>
                                      ) : null}
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteGroup(group)}
                                        title="Xóa"
                                        className="text-rose-700"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </RowActionsMenu>
                                  </td>
                                ) : null}
                              </tr>
                            );
                          })
                        )
                      )}
                    </tbody>
                  ))}
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Form thêm / sửa ca làm việc */}
      {showForm && (canCreate || canEdit)
        ? renderModal(
            <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-zinc-950/40 p-0 backdrop-blur-sm">
          <div className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col overflow-hidden border-0 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                {editingKey ? 'Sửa ca làm việc' : 'Thêm ca làm việc'}
              </h3>
              <button
                type="button"
                onClick={closeForm}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)]">
              <div className="space-y-5 overflow-y-auto bg-zinc-50/50 p-4 sm:p-5">
              {error ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>
              ) : null}
              {duplicateGroup ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">
                  Một hoặc nhiều ca đã có lịch tồn tại — lưu sẽ ghi đè lịch cũ.
                </p>
              ) : null}

              <label className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                  Ngày làm việc <span className="text-[#ef1b2d]">*</span>
                  <span className="ml-1 font-normal normal-case text-zinc-400">(chọn 1 lần cho toàn bộ máy / ca)</span>
                </span>
                <div className="w-56 max-w-full">
                <DateInputVi
                  value={formNgayLamViec}
                  onChange={val => {
                    setFormNgayLamViec(val);
                    setFormBlocks(prev => prev.map(block => ({
                      ...block,
                      maMay: block.maMay === HANH_CHINH_MACHINE_CODE ? '' : block.maMay,
                      caLamViec: ''
                    })));
                    setPendingTransfers([]);
                  }}
                />
                </div>
              </label>

              {pendingTransfers.length > 0 ? (
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">
                  <p className="font-black">Điều chuyển sẽ lưu cùng lịch và chỉ in ghi chú tại máy/ca nguồn:</p>
                  <ul className="mt-1 space-y-1">
                    {pendingTransfers.map(transfer => (
                      <li key={transfer.key} className="flex items-center justify-between gap-2">
                        <span>{staffName(transfer.ma_nhan_su)} · {transfer.may_goc} / {transfer.ca} → {transfer.may_dieu_dong} / {transfer.ca_dieu_dong}</span>
                        <button type="button" onClick={() => setPendingTransfers(prev => prev.filter(item => item.key !== transfer.key))} className="font-black text-rose-700">Bỏ</button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {formBlocks.map((block, blockIndex) => {
                const blockShiftOptions = getBlockShiftOptions(block);
                const filledCount = block.people.filter(p => p.maNhanSu.trim()).length;
                return (
                  <div
                    key={block.key}
                    className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2">
                      <p className="text-xs font-black uppercase tracking-wider text-zinc-700">
                        Máy / ca {blockIndex + 1}
                        {formBlocks.length > 1 ? (
                          <span className="ml-2 font-semibold normal-case text-zinc-400">
                            / {formBlocks.length}
                          </span>
                        ) : null}
                        <span className="ml-2 font-semibold normal-case text-zinc-400">
                          · {filledCount} người
                        </span>
                      </p>
                      {formBlocks.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeScheduleBlock(block.key)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                          title="Xóa tổ hợp này"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 items-start gap-4 border-b border-zinc-100 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_156px_156px]">
                        {isAdministrativeShift(block.caLamViec) ? (
                          <div className="min-w-0 space-y-1">
                            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Máy</span>
                            <div className="flex h-10 items-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-500">
                              Không áp dụng cho ca hành chính
                            </div>
                          </div>
                        ) : (
                          <label className="block min-w-0 space-y-1">
                            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                              Máy <span className="text-[#ef1b2d]">*</span>
                            </span>
                            <SearchableSelect
                              value={block.maMay}
                              onChange={value => {
                                const label =
                                  machines.find(item => item.code === value)?.name ||
                                  machineName(value) ||
                                  value;
                                setFormBlocks(prev =>
                                  prev.map(item =>
                                    item.key !== block.key
                                      ? item
                                      : {
                                          ...item,
                                          maMay: value,
                                          caLamViec: '',
                                          congViec: '',
                                          thoiGianBatDau: '',
                                          thoiGianKetThuc: '',
                                          people: buildPeopleForMachineRoles(label, value, [], { start: '', end: '' })
                                        }
                                  )
                                );
                              }}
                              options={machines}
                              placeholder="Chọn máy..."
                              getValue={item => (item as MachineOpt).code}
                              getLabel={item => (item as MachineOpt).name}
                              getSearchText={item => `${(item as MachineOpt).code} ${(item as MachineOpt).name}`}
                              maxResults={80}
                            />
                          </label>
                        )}

                        <div className="min-w-0 space-y-1">
                          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                            Ca làm việc <span className="text-[#ef1b2d]">*</span>
                            {(!block.maMay || !formNgayLamViec) && (
                              <span className="ml-1 font-normal normal-case text-zinc-400">— chọn ngày & máy trước</span>
                            )}
                          </span>
                          <SingleShiftSelect
                            value={block.caLamViec}
                            onChange={val => applyShiftTimesToBlock(block.key, val)}
                            options={blockShiftOptions}
                            disabled={!formNgayLamViec}
                          />
                          {block.caLamViec && shiftTimeMap.size > 0 ? (
                            <p className="text-[11px] font-semibold text-zinc-400">
                              Giờ ca: {lookupShiftTimes(block.caLamViec, shiftTimeMap).start || '--:--'} →{' '}
                              {lookupShiftTimes(block.caLamViec, shiftTimeMap).end || '--:--'}
                            </p>
                          ) : null}
                        </div>
                        <label className="block min-w-0 space-y-1">
                          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                            Ghi chú
                          </span>
                          <input
                            value={block.congViec}
                            onChange={e => applyBlockWorkTotals(block.key, { congViec: e.target.value })}
                            className={inputClass}
                            placeholder="Nhập ghi chú cho máy / ca..."
                          />
                        </label>
                        <div className="space-y-1">
                          <span className="block text-[11px] font-black uppercase tracking-wider text-zinc-500">Bắt đầu</span>
                          <TimePicker24h
                            value={block.thoiGianBatDau}
                            onChange={v => applyBlockWorkTotals(block.key, { thoiGianBatDau: v })}
                            aria-label="Giờ bắt đầu công việc tổng"
                            className="h-10 w-[72px] rounded-lg border border-zinc-200 bg-white px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="block text-[11px] font-black uppercase tracking-wider text-zinc-500">Kết thúc</span>
                          <TimePicker24h
                            value={block.thoiGianKetThuc}
                            onChange={v => applyBlockWorkTotals(block.key, { thoiGianKetThuc: v })}
                            aria-label="Giờ kết thúc công việc tổng"
                            className="h-10 w-[72px] rounded-lg border border-zinc-200 bg-white px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
                          />
                        </div>
                      </div>

                    <div className="space-y-2 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                          Nhân sự theo vai trò
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {block.people.some(p => p.maNhanSu.trim()) && (
                            <button
                              type="button"
                              onClick={() => clearBlockPeople(block.key)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-bold text-zinc-600 hover:bg-zinc-50"
                              title="Xóa trắng danh sách nhân sự đang chọn"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Xóa trắng
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => addPerson(block.key)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#ef1b2d]/20 bg-red-50 px-2.5 text-[11px] font-extrabold text-[#ef1b2d] hover:bg-red-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Thêm người
                          </button>
                          <button
                            type="button"
                            onClick={() => addPerson(block.key, true)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-extrabold text-amber-800 hover:bg-amber-100"
                            title="Nhập tên người thuê ngoài, không chọn trong danh sách nhân viên"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Thêm thuê ngoài
                          </button>
                        </div>
                      </div>

                      <PeopleEditorTable
                        people={block.people}
                        activeStaff={availableStaffForShift(
                          formNgayLamViec,
                          block.caLamViec,
                          editingKey,
                          formBlocks.filter(other => other.key !== block.key && other.caLamViec === block.caLamViec).flatMap(other => other.people)
                        )}
                        directory={staffByCode}
                        roleOptions={roleOptionsForMachine(machines.find(m => m.code === block.maMay)?.name || '', block.maMay)}
                        onTransfer={personKey => openTransferForPerson(block.key, personKey)}
                        onPatch={(personKey, patch) => updatePerson(block.key, personKey, patch)}
                        onRemove={personKey => removePerson(block.key, personKey)}
                      />
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={addScheduleBlock}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#ef1b2d]/40 bg-red-50/50 px-3 text-xs font-extrabold text-[#ef1b2d] hover:bg-red-50"
              >
                <Plus className="h-4 w-4" />
                Thêm máy / ca
              </button>
              </div>
              <aside className="min-h-0 overflow-y-auto border-t border-zinc-200 bg-white p-4 xl:border-l xl:border-t-0">
                <div className="mb-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-zinc-800">
                    Nhân sự theo máy / ca
                  </h4>
                  <p className="mt-1 text-[11px] font-medium text-zinc-500">
                    {formNgayLamViec ? `Ngày ${formatDate(formNgayLamViec)} · Lịch hiện có và đang chọn` : 'Chọn ngày để xem lịch nhân sự.'}
                  </p>
                </div>
                {!formNgayLamViec ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-5 text-center text-xs font-semibold text-zinc-500">
                    Chọn ngày làm việc ở khung bên trái.
                  </div>
                ) : formRosterGroups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-5 text-center text-xs font-semibold text-zinc-500">
                    Chưa có nhân sự được xếp trong ngày này.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {formRosterGroups.map(group => (
                      <section key={group.key} className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/70">
                        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-100 px-3 py-2">
                          <span className="min-w-0 truncate text-xs font-extrabold text-zinc-800">
                            {displayGroupMachineName(group)}
                          </span>
                          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-zinc-600 ring-1 ring-zinc-200">
                            {group.ca_lam_viec}
                          </span>
                        </div>
                        <div className="space-y-1.5 p-2.5">
                          {normalizeWorkDescription(group.ghi_chu_may_ca) ? (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
                              <p className="text-[10px] font-black uppercase tracking-wide text-amber-800">Ghi chú máy / ca</p>
                              <p className="mt-0.5 break-words text-[10px] text-amber-950">{normalizeWorkDescription(group.ghi_chu_may_ca)}</p>
                            </div>
                          ) : null}
                          {group.rows.filter(row => row.ma_nhan_su).map((row, index) => (
                            <div key={`${group.key}-${row.ma_nhan_su}-${index}`} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2">
                              <p className="text-xs font-bold text-zinc-800">{staffName(row.ma_nhan_su)}</p>
                              {row.vai_tro ? <p className="mt-0.5 text-[10px] font-semibold text-zinc-500">{row.vai_tro}</p> : null}
                              {normalizeWorkDescription(row.ghi_chu) ? (
                                <p className="mt-1 break-words text-[10px] text-zinc-600">{normalizeWorkDescription(row.ghi_chu)}</p>
                              ) : null}
                            </div>
                          ))}
                          {group.rows.every(row => !row.ma_nhan_su) ? (
                            <p className="px-1 py-2 text-[11px] text-zinc-500">Chưa có nhân sự được xếp.</p>
                          ) : null}
                          {[...savedTransfers, ...pendingTransfers]
                            .filter(transfer =>
                              transfer.ngay_lam_viec === group.ngay_lam_viec &&
                              transfer.ca === group.ca_lam_viec &&
                              (transfer.may_goc === group.ten_may || transfer.may_goc === group.ma_may)
                            )
                            .filter(transfer => pendingTransferDescription(transfer))
                            .map(transfer => (
                              <div key={transfer.key} className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2">
                                <p className="text-[10px] font-black uppercase tracking-wide text-sky-800">Điều chuyển</p>
                                <p className="mt-0.5 text-xs font-bold text-sky-950">
                                  {pendingTransferDescription(transfer)}
                                </p>
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                  {canEdit || !transfer.id ? (
                                    <button
                                      type="button"
                                      onClick={() => openTransferEdit(transfer)}
                                      disabled={transferBusy || saving}
                                      className="inline-flex h-7 items-center gap-1 rounded-md border border-sky-200 bg-white px-2 text-[11px] font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                                    >
                                      <Pencil className="h-3 w-3" />
                                      Sửa
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => void deleteTransfer(transfer)}
                                    disabled={transferBusy || saving}
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-rose-200 bg-white px-2 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Xóa
                                  </button>
                                  <span className="text-[10px] font-medium text-sky-700">
                                    {transfer.id ? 'Đã lưu · sửa/xóa có hiệu lực ngay' : 'Chưa lưu · lưu cùng lịch'}
                                  </span>
                                </div>
                              </div>
                            ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </aside>

            </div>

            <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
              <button
                type="button"
                onClick={closeForm}
                className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#b30d1c] disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {editingKey ? 'Cập nhật' : 'Lưu ca'}
              </button>
            </div>
          </div>
        </div>
          )
        : null}

      {/* Detail modal */}
      {detailGroup
        ? renderModal(
            <div className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[94vh] w-full max-w-6xl overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết lịch làm việc</h3>
              <button
                type="button"
                onClick={() => setDetailGroup(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[260px_minmax(0,1fr)]">
              <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">Máy</p>
                  <p className="font-black text-zinc-800">{displayGroupMachineName(detailGroup)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">Ngày làm việc</p>
                  <p className="font-bold text-zinc-800">{formatDate(detailGroup.ngay_lam_viec)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">Ca làm việc</p>
                  <p className="font-bold text-zinc-800">{detailGroup.ca_lam_viec}</p>
                </div>
                {detailGroup.ma_lenh_sx ? (
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">Lệnh sản xuất</p>
                    <p className="font-mono font-bold text-zinc-700">{detailGroup.ma_lenh_sx}</p>
                  </div>
                ) : null}
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">Số nhân sự</p>
                  <p className="font-bold text-zinc-800">{detailGroup.rows.filter(r => r.ma_nhan_su).length}</p>
                </div>
                <div className="flex gap-2 pt-1">
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => {
                        const g = detailGroup;
                        setDetailGroup(null);
                        openEdit(g);
                      }}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-amber-200 bg-amber-50 text-[11px] font-bold text-amber-700 hover:bg-amber-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Sửa
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleDeleteGroup(detailGroup)}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-zinc-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-zinc-950 text-xs uppercase tracking-wider text-white">
                    <tr>
                      <th className="px-3 py-2 font-black">Vai trò</th>
                      <th className="px-3 py-2 font-black">Nhân sự</th>
                      <th className="px-3 py-2 font-black">Ghi chú</th>
                      <th className="px-3 py-2 font-black">Giờ</th>

                      <th className="px-3 py-2 text-center font-black">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {sortRowsByRole(detailGroup.rows.filter(r => r.ma_nhan_su)).map(row => (
                      <tr key={row.id} className="hover:bg-zinc-50">
                        <td className="px-3 py-2 font-bold text-zinc-500">{row.vai_tro || '—'}</td>
                        <td className="px-3 py-2 font-black text-zinc-800">
                          <span className="inline-flex flex-wrap items-center gap-1">
                            {staffName(row.ma_nhan_su)}
                            {isExternalStaffCode(row.ma_nhan_su) ? (
                              <span className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-black uppercase text-amber-800">
                                Thuê ngoài
                              </span>
                            ) : null}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-semibold text-zinc-700">{row.ghi_chu || '—'}</td>
                        <td className="px-3 py-2 font-bold text-zinc-600">
                          {(row.thoi_gian_bat_dau || row.thoi_gian_ket_thuc)
                            ? `${row.thoi_gian_bat_dau || '--:--'} → ${row.thoi_gian_ket_thuc || '--:--'}`
                            : '—'}
                        </td>

                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => void handleDeleteRow(row)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {detailGroup.rows.filter(r => r.ma_nhan_su).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center font-bold text-zinc-400">
                          Chưa có nhân sự.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
          )
        : null}

      {(transferSource || editingTransfer) && showForm
        ? renderModal(
            <div className="fixed inset-0 z-[90] flex items-end justify-center bg-zinc-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-4">
              <div className="w-full max-w-xl overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
                <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">{editingTransfer ? 'Sửa điều chuyển nhân sự' : 'Điều chuyển nhân sự'}</h3>
                    <p className="mt-0.5 text-xs font-medium text-zinc-500">
                      Lịch máy/ca gốc được giữ nguyên. Khi in, chỉ ghi chú điều chuyển dưới ô nguồn; không thêm nhân sự vào ô máy/ca nhận.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeTransferModal}
                    disabled={transferBusy}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
                    aria-label="Đóng điều chuyển"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-4 p-4">
                  {transferError ? (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{transferError}</p>
                  ) : null}
                  <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">
                    Nhân sự: <strong>{(() => {
                      if (editingTransfer) return staffName(editingTransfer.ma_nhan_su);
                      const sourceBlock = formBlocks.find(block => block.key === transferSource?.blockKey);
                      const sourcePerson = sourceBlock?.people.find(person => person.key === transferSource?.personKey);
                      return sourcePerson ? staffName(storedStaffCode(sourcePerson)) : '—';
                    })()}</strong>
                    {' · '}Ngày: <strong>{formatDate(formNgayLamViec)}</strong>
                    {editingTransfer ? (
                      <>{' · '}Máy/ca gốc: <strong>{editingTransfer.may_goc} / {editingTransfer.ca}</strong></>
                    ) : null}
                  </div>
                  {editingTransfer?.id ? (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                      Điều chuyển này đã lưu. Bấm Lưu thay đổi là áp dụng ngay, không cần bấm Cập nhật ở lịch.
                    </p>
                  ) : null}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="space-y-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Máy nhận *</span>
                      <SearchableSelect
                        value={transferMachine}
                        onChange={value => {
                          setTransferMachine(value);
                          setTransferError('');
                        }}
                        options={transferMachineOptions}
                        placeholder="Chọn máy..."
                        getValue={item => (item as MachineOpt).code}
                        getLabel={item => (item as MachineOpt).name}
                        getSearchText={item => `${(item as MachineOpt).code} ${(item as MachineOpt).name}`}
                        maxResults={80}
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Ca nhận (không bắt buộc)</span>
                      <SingleShiftSelect
                        value={transferCa}
                        onChange={value => {
                          setTransferCa(value);
                          setTransferError('');
                        }}
                        options={transferShiftOptions}
                        disabled={!transferMachine}
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Bắt đầu</span>
                      <TimePicker24h
                        value={transferStart}
                        onChange={setTransferStart}
                        aria-label="Giờ bắt đầu lịch điều chuyển"
                        className="h-10 w-[84px] rounded-lg border border-zinc-200 bg-white px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Kết thúc</span>
                      <TimePicker24h
                        value={transferEnd}
                        onChange={setTransferEnd}
                        aria-label="Giờ kết thúc lịch điều chuyển"
                        className="h-10 w-[84px] rounded-lg border border-zinc-200 bg-white px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Ghi chú (không bắt buộc)</span>
                    <textarea
                      value={transferNote}
                      onChange={event => setTransferNote(event.target.value)}
                      rows={2}
                      placeholder="Nhập ghi chú điều chuyển nếu cần..."
                      className="w-full resize-y rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-800 outline-none focus:border-[#ef1b2d]"
                    />
                  </label>
                  {transferMachine && transferShiftOptions.length === 0 ? (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                      Không có ca nhận hợp lệ cho máy đã chọn.
                    </p>
                  ) : null}
                </div>
                <div className="flex justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
                  <button
                    type="button"
                    onClick={closeTransferModal}
                    disabled={transferBusy}
                    className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={editingTransfer ? () => void saveTransferEdit() : addTransferredSchedule}
                    disabled={!transferMachine || transferBusy}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#b30d1c] disabled:opacity-50"
                  >
                    {transferBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
                    {editingTransfer ? 'Lưu thay đổi' : 'Thêm điều chuyển'}
                  </button>
                </div>
              </div>
            </div>
          )
        : null}

      {/* Modal: Sửa lịch làm việc theo ngày và máy */}
      {showBatchModal && canEdit
        ? renderModal(
            <div className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[94vh] w-full max-w-6xl overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-amber-600" />
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                  Sửa lịch làm việc theo ngày và máy
                </h3>
              </div>
              <button
                type="button"
                onClick={closeBatchModal}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4">
              {batchError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{batchError}</p>
              ) : null}
              {batchMessage ? (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">{batchMessage}</p>
              ) : null}

              {/* 1. Chọn ngày và chọn máy */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                    Ngày làm việc <span className="text-[#ef1b2d]">*</span>
                  </span>
                  <DateInputVi
                    value={batchDate}
                    onChange={val => {
                      setBatchDate(val);
                      loadBatchDataForMachineAndDate(val, batchMachine, batchCa);
                    }}
                  />
                </label>
                {isAdministrativeShift(batchCa) ? (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Máy</span>
                    <div className="flex h-10 items-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-500">
                      Không áp dụng cho ca hành chính
                    </div>
                  </div>
                ) : (
                  <label className="space-y-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                      Máy <span className="text-[#ef1b2d]">*</span>
                    </span>
                    <SearchableSelect
                      value={batchMachine}
                      onChange={value => {
                        setBatchMachine(value);
                        loadBatchDataForMachineAndDate(batchDate, value, batchCa);
                      }}
                      options={machines}
                      placeholder="Chọn máy..."
                      getValue={item => (item as MachineOpt).code}
                      getLabel={item => (item as MachineOpt).name}
                      getSearchText={item => `${(item as MachineOpt).code} ${(item as MachineOpt).name}`}
                      maxResults={80}
                    />
                  </label>
                )}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                    Ca làm việc <span className="text-[#ef1b2d]">*</span>
                    <span className="ml-1 font-normal normal-case text-zinc-400">(chỉ 1 ca)</span>
                  </span>
                  <SingleShiftSelect
                    value={batchCa}
                    onChange={val => {
                      setBatchCa(val);
                      const nextMachine = isAdministrativeShift(val)
                        ? HANH_CHINH_MACHINE_CODE
                        : batchMachine === HANH_CHINH_MACHINE_CODE
                          ? ''
                          : batchMachine;
                      setBatchMachine(nextMachine);
                      if (batchDate) {
                        const times = val ? lookupShiftTimes(val, shiftTimeMap) : { start: '', end: '' };
                        setBatchThoiGianBatDau(times.start);
                        setBatchThoiGianKetThuc(times.end);
                        setBatchPeople(prev => prev.map(p => ({
                          ...p,
                          thoiGianBatDau: times.start,
                          thoiGianKetThuc: times.end
                        })));
                        if (val && nextMachine) {
                          const target = groups.find(g =>
                            g.ma_may === nextMachine && g.ngay_lam_viec === batchDate && g.ca_lam_viec === val
                          );
                          if (target) loadBatchDataForMachineAndDate(batchDate, nextMachine, val);
                        }
                      }
                    }}
                    options={batchShiftOptions}
                  />
                </div>
              </div>

              {/* Thông báo trạng thái lịch hiện có */}
              {!batchDate || (!batchMachine && !isAdministrativeShift(batchCa)) ? (
                <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-8 text-center text-xs font-bold text-zinc-500">
                  Vui lòng chọn Ngày làm việc và Máy để tải thông tin ca và danh sách nhân sự.
                </div>
              ) : (
                <>
                  {batchMatchingGroups.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">
                      Chưa có lịch làm việc cho máy <strong className="font-extrabold">{machineName(batchMachine)}</strong> vào ngày <strong className="font-extrabold">{formatDate(batchDate)}</strong>. Bạn có thể chọn ca và thêm nhân sự để lưu mới ngay tại đây.
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                    <label className="space-y-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
                      <input
                        value={batchCongViec}
                        onChange={e => applyBatchWorkTotals({ congViec: e.target.value })}
                        className={inputClass}
                        placeholder="Nhập ghi chú cho máy / ca..."
                      />
                    </label>
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Từ</span>
                      <TimePicker24h
                        value={batchThoiGianBatDau}
                        onChange={v => applyBatchWorkTotals({ thoiGianBatDau: v })}
                        aria-label="Giờ bắt đầu công việc tổng"
                        className="h-10 w-[72px] rounded-lg border border-zinc-200 bg-white px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Đến</span>
                      <TimePicker24h
                        value={batchThoiGianKetThuc}
                        onChange={v => applyBatchWorkTotals({ thoiGianKetThuc: v })}
                        aria-label="Giờ kết thúc công việc tổng"
                        className="h-10 w-[72px] rounded-lg border border-zinc-200 bg-white px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
                      />
                    </div>
                  </div>

                  {/* 3. Danh sách nhân viên theo vai trò — bảng Vai trò | Nhân sự | Ghi chú | Từ | Đến */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-black uppercase tracking-wider text-zinc-500">
                        Nhân sự theo vai trò ({batchPeople.filter(p => p.maNhanSu.trim()).length} người)
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={addBatchPerson}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#ef1b2d]/20 bg-red-50 px-2.5 text-[11px] font-extrabold text-[#ef1b2d] hover:bg-red-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Thêm người
                        </button>
                        <button
                          type="button"
                          onClick={addBatchExternalPerson}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-extrabold text-amber-800 hover:bg-amber-100"
                          title="Nhập tên người thuê ngoài, không chọn trong danh sách nhân viên"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Thêm thuê ngoài
                        </button>
                      </div>
                    </div>

                    <PeopleEditorTable
                      people={batchPeople}
                      activeStaff={availableStaffForShift(
                        batchDate,
                        batchCa,
                        groupKey(batchMachine, batchDate, batchCa)
                      )}
                      directory={staffByCode}
                      roleOptions={roleOptionsForMachine(machines.find(m => m.code === batchMachine)?.name || '', batchMachine)}
                      onPatch={updateBatchPerson}
                      onRemove={removeBatchPerson}
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
              <button
                type="button"
                onClick={closeBatchModal}
                className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleSaveBatch()}
                disabled={batchSaving || !batchDate || !batchMachine}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#b30d1c] disabled:opacity-60"
              >
                {batchSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Cập nhật lịch làm việc
              </button>
            </div>
          </div>
        </div>
          )
        : null}

      <LichLamViecPrintModal ngay={printDate} isOpen={printOpen} onClose={() => setPrintOpen(false)} />
    </div>
  );
}
