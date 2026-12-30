import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Printer, Trash2, X } from 'lucide-react';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from '../../components/layout/constants';

interface MachineCell {
  maMay: string;
  tenMay: string;
  nhanSu: Array<{ name: string; maNhanSu?: string; vaiTro?: string; batDau?: string; ketThuc?: string; dispatch?: string; ghiChu?: string }>;
}

interface LichRow {
  khungGio: string;
  tenCa: string;
  maCa?: string;
  machines: MachineCell[];
}

interface PreviewLichRow extends LichRow {
  previewKhungGio: string;
  previewTenCa: string;
  khungGioRowSpan: number;
  showKhungGio: boolean;
}

const HANH_CHINH_MACHINE_CODE = 'HANH_CHINH';

function isAdministrativeMachine(machine: { ma_may?: string; ten_may?: string }) {
  const code = String(machine.ma_may || '').trim().toUpperCase();
  const name = String(machine.ten_may || '').trim().toLowerCase();
  return code === HANH_CHINH_MACHINE_CODE || name === 'hành chính' || name === 'hanh chinh';
}

function isAdministrativeShiftRow(row: LichRow) {
  return [row.maCa, row.tenCa].some(value => {
    const shift = String(value || '').trim().toUpperCase();
    return shift === 'HC' || /^HC\s*\(/.test(shift) || shift.includes('HÀNH CHÍNH') || shift.includes('HANH CHINH');
  });
}

function isLegacyAdministrativeCell(cell: MachineCell) {
  return isNoRunMachine({ ma_may: cell.maMay, ten_may: cell.tenMay });
}

function isNoRunMachine(machine: { ma_may?: string; ten_may?: string }) {
  const code = String(machine.ma_may || '').trim().toUpperCase();
  const name = String(machine.ten_may || '').trim().toLocaleLowerCase('vi');
  return code === 'KHONG_CHAY' || name === 'không chạy' || name === 'khong chay';
}

function orderedMachineCells(row: LichRow, includeAdministrativeColumn: boolean): MachineCell[] {
  const isAdminShift = isAdministrativeShiftRow(row);
  const administrativeCell = includeAdministrativeColumn
    ? row.machines.find(cell => isAdministrativeMachine({ ma_may: cell.maMay, ten_may: cell.tenMay })) ||
      (isAdminShift ? row.machines.find(isLegacyAdministrativeCell) : undefined) || {
    maMay: HANH_CHINH_MACHINE_CODE,
    tenMay: 'Hành chính',
    nhanSu: []
      }
    : null;
  const visibleMachineCells = row.machines.filter(cell =>
    !isAdministrativeMachine({ ma_may: cell.maMay, ten_may: cell.tenMay }) && !isLegacyAdministrativeCell(cell)
  );
  return includeAdministrativeColumn ? [administrativeCell!, ...visibleMachineCells] : visibleMachineCells;
}

interface ScheduleNote {
  id: string;
  ngay_lam_viec: string;
  ma_may: string;
  may: string;
  ca_lam_viec: string;
  ghi_chu: string;
  created_at?: string;
  updated_at?: string;
}

interface ScheduleData {
  ngay: string;
  ca_list: Array<{ ten_cai_dat?: string; ma_cai_dat?: string; khung_gio?: string }>;
  may_list: Array<{ id?: string | number; ma_may?: string; ten_may?: string }>;
  may_list_hien_thi?: Array<{ id?: string | number; ma_may?: string; ten_may?: string }>;
  lich: LichRow[];
  ghi_chu_chi_tiet?: ScheduleNote[];
  ghi_chu_chung?: {
    id: string;
    ngay_lam_viec: string;
    ghi_chu: string;
    created_at?: string;
    updated_at?: string;
  } | null;
}

interface Props {
  ngay: string;
  isOpen: boolean;
  onClose: () => void;
}

interface NoteDraft {
  key: string;
  /** Có khi dòng đã được lưu trên hệ thống (sửa tiếp thì cập nhật dòng đó). */
  noteId?: string;
  maMay: string;
  caLamViec: string;
  ghiChu: string;
}

const emptyNoteDraft = (): NoteDraft => ({
  key: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  maMay: '',
  caLamViec: '',
  ghiChu: ''
});

function formatDate(dateStr: string) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  return d && m && y ? `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}` : dateStr;
}

function normalizeScheduleNote(value: unknown): ScheduleNote | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const id = String(record.id ?? '').trim();
  const ngay_lam_viec = String(record.ngay_lam_viec ?? record.ngayLamViec ?? '').trim().slice(0, 10);
  const ma_may = String(record.ma_may ?? record.maMay ?? '').trim();
  const may = String(record.may ?? record.ten_may ?? record.tenMay ?? '').trim();
  const ca_lam_viec = String(record.ca_lam_viec ?? record.caLamViec ?? record.ca ?? '').trim();
  const ghi_chu = String(record.ghi_chu ?? record.ghiChu ?? record.note ?? '').trim();
  if (!id || !ngay_lam_viec || !ma_may || !ca_lam_viec || !ghi_chu) return null;
  return {
    id,
    ngay_lam_viec,
    ma_may,
    may,
    ca_lam_viec,
    ghi_chu,
    created_at: String(record.created_at ?? record.createdAt ?? '').trim() || undefined,
    updated_at: String(record.updated_at ?? record.updatedAt ?? '').trim() || undefined
  };
}

function noteCellKey(maMay: unknown, ca: unknown) {
  return `${String(maMay ?? '').trim().toUpperCase()}||${String(ca ?? '').trim().toUpperCase()}`;
}

function machineLabel(machine: { ma_may?: string; ten_may?: string }) {
  return String(machine.ten_may ?? machine.ma_may ?? '').trim();
}

function shiftValue(shift: { ten_cai_dat?: string; ma_cai_dat?: string }) {
  return String(shift.ten_cai_dat ?? shift.ma_cai_dat ?? '').trim();
}

function shiftAliases(shift: { ten_cai_dat?: string; ma_cai_dat?: string }) {
  return [shift.ten_cai_dat, shift.ma_cai_dat].map(value => String(value ?? '').trim()).filter(Boolean);
}

function shiftLabel(shift: { ten_cai_dat?: string; ma_cai_dat?: string; khung_gio?: string }) {
  const base = String(shift.ten_cai_dat ?? shift.ma_cai_dat ?? '').trim();
  const range = String(shift.khung_gio ?? '').trim();
  return range ? `${base} · ${range}` : base;
}

function normalizeTimeText(value: unknown) {
  const match = String(value || '').trim().match(/(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function parseShiftTimeRange(value: unknown): { start: string; end: string } {
  const matches = [...String(value || '').matchAll(/(\d{1,2}):(\d{2})/g)];
  return {
    start: matches[0] ? normalizeTimeText(matches[0][0]) : '',
    end: matches[1] ? normalizeTimeText(matches[1][0]) : ''
  };
}

function formatPersonTimeRange(startRaw: unknown, endRaw: unknown, shiftRangeRaw?: unknown) {
  const start = String(startRaw || '').trim().slice(0, 5);
  const end = String(endRaw || '').trim().slice(0, 5);
  const normalizedStart = normalizeTimeText(start);
  const normalizedEnd = normalizeTimeText(end);
  const shiftRange = parseShiftTimeRange(shiftRangeRaw);
  const toMinutes = (value: string) => {
    const match = value.match(/^(\d{2}):(\d{2})$/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const startMinutes = toMinutes(normalizedStart);
  const shiftStartMinutes = toMinutes(shiftRange.start);
  const endMinutes = toMinutes(normalizedEnd);
  const shiftEndMinutes = toMinutes(shiftRange.end);
  const parts: string[] = [];
  if (startMinutes !== null && shiftStartMinutes !== null && startMinutes < shiftStartMinutes) {
    parts.push(`làm lúc ${normalizedStart}`);
  }
  if (endMinutes !== null && shiftEndMinutes !== null && endMinutes > shiftEndMinutes) {
    parts.push(`về lúc ${normalizedEnd}`);
  }
  return parts.join(' ');
}

/** Thứ tự in cố định: Trưởng ca → Trộn → Ra Tấm → Ra Tấm 2 → khác. */
function normalizeScheduleRoleText(value: unknown) {
  return String(value || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function scheduleRolePriority(role: unknown): number {
  const text = normalizeScheduleRoleText(role);
  if (text.includes('truong ca')) return 0;
  if (text.includes('tron')) return 1;
  if (text.includes('ra tam')) return 2;
  return 3;
}

/**
 * Sắp xếp nhân sự trong 1 ô máy/ca theo vai trò cố định.
 * Không phụ thuộc giờ sớm/muộn (batDau/ketThuc) hay điều động (dispatch).
 * Giữ nguyên thứ tự cũ khi cùng vai trò (stable sort).
 */
function sortSchedulePeopleForPrint<T extends { vaiTro?: string }>(people: T[]): T[] {
  return people
    .map((person, index) => ({ person, index, priority: scheduleRolePriority(person.vaiTro) }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map(item => item.person);
}

function scheduleShiftCode(row: LichRow) {
  return String(row.maCa || row.tenCa || '').trim().toUpperCase();
}

function numberedShiftOrder(code: string, group: 'eight-hour' | 'twelve-hour') {
  const match = group === 'eight-hour'
    ? code.match(/^HC\s*(\d+)$/)
    : code.match(/12\D*(\d+)\D*$/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function buildPreviewRows(rows: LichRow[]): PreviewLichRow[] {
  const classified = rows.map((row, originalIndex) => {
    const code = scheduleShiftCode(row);
    const group = code === 'HC'
      ? 'office'
      : code.includes('12')
        ? 'twelve-hour'
        : /^HC\s*\d+$/.test(code)
          ? 'eight-hour'
          : 'other';
    const groupOrder = group === 'eight-hour' ? 0 : group === 'twelve-hour' ? 1 : group === 'other' ? 2 : 3;
    const shiftOrder = group === 'eight-hour' || group === 'twelve-hour'
      ? numberedShiftOrder(code, group)
      : originalIndex;
    return { row, originalIndex, group, groupOrder, shiftOrder };
  });

  classified.sort((a, b) =>
    a.groupOrder - b.groupOrder || a.shiftOrder - b.shiftOrder || a.originalIndex - b.originalIndex
  );

  const groupCounters = new Map<string, number>();
  const previewRows: PreviewLichRow[] = classified.map(item => {
    let previewKhungGio = item.row.khungGio;
    let previewTenCa = item.row.tenCa;

    if (item.group === 'eight-hour' || item.group === 'twelve-hour') {
      const sequence = (groupCounters.get(item.group) ?? 0) + 1;
      groupCounters.set(item.group, sequence);
      previewKhungGio = item.group === 'eight-hour' ? 'Ca 8H' : 'Ca12H';
      previewTenCa = `Ca${sequence}`;
    } else if (item.group === 'office') {
      previewKhungGio = 'HC';
      previewTenCa = 'HC';
    }

    return {
      ...item.row,
      previewKhungGio,
      previewTenCa,
      khungGioRowSpan: 1,
      showKhungGio: true
    };
  });

  for (let start = 0; start < previewRows.length;) {
    let end = start + 1;
    while (end < previewRows.length && previewRows[end].previewKhungGio === previewRows[start].previewKhungGio) {
      end += 1;
    }
    previewRows[start].khungGioRowSpan = end - start;
    for (let index = start + 1; index < end; index += 1) {
      previewRows[index].showKhungGio = false;
    }
    start = end;
  }

  return previewRows;
}

function escHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const LICH_LAM_VIEC_PRINT_STYLE = `
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: "Times New Roman", Times, serif; margin: 0; padding: 8mm; color: #111; }
  .print-header { border-bottom: 1px solid #18181b; padding-bottom: 8px; margin-bottom: 10px; }
  .print-header-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .print-brand { display: flex; align-items: center; gap: 10px; }
  .print-brand img { height: 40px; width: auto; object-fit: contain; }
  .print-company-name { margin: 0; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: #18181b; }
  .print-company-sub { margin: 2px 0 0; font-size: 9.5px; font-weight: 600; color: #52525b; }
  .print-meta { text-align: right; font-size: 10px; line-height: 1.4; color: #3f3f46; }
  .print-title-block { text-align: center; margin-top: 6px; }
  .print-title-block h1 { font-size: 16px; font-weight: 900; text-align: center; text-transform: uppercase; letter-spacing: 0.06em; margin: 0; color: #09090b; }
  .print-title-block h2 { font-size: 12px; font-weight: 700; text-align: center; margin: 4px 0 0; color: #27272a; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; table-layout: fixed; }
  th, td { border: 1px solid #333; padding: 5px 6px; text-align: left; vertical-align: top; word-wrap: break-word; overflow-wrap: break-word; word-break: normal; }
  th { background: #f0f0f0; font-weight: bold; text-align: center; vertical-align: middle; }
  .schedule-time-col { width: 11%; font-size: 12px; font-weight: 600; text-align: center; vertical-align: middle; white-space: nowrap; }
  .schedule-shift-col { width: 9%; font-size: 12px; font-weight: 600; text-align: center; vertical-align: middle; white-space: nowrap; }
  .schedule-admin-col { width: 11%; }
  .note-cell { white-space: pre-line; font-style: normal; color: inherit; }
  .footer-note { background: #ffeb3b; font-size: 18px; padding: 8px; font-weight: bold; text-align: center; vertical-align: middle; line-height: 1.4; }
  .schedule-note-item { white-space: pre-line; font-size: 14px; line-height: 1.25; margin-top: 2px; }
  .schedule-note-item:first-child { margin-top: 0; }
`;

function countScheduleStaff(schedule: ScheduleData): number {
  const staff = new Set<string>();
  for (const row of schedule.lich ?? []) {
    for (const cell of row.machines ?? []) {
      for (const person of cell.nhanSu ?? []) {
        const key = String(person.maNhanSu || person.name || '').trim().toLocaleLowerCase('vi');
        if (key) staff.add(key);
      }
    }
  }
  return staff.size;
}

function buildLichLamViecPrintHeaderHtml(schedule: ScheduleData): string {
  const machineCount = (schedule.may_list_hien_thi ?? schedule.may_list ?? []).filter(may =>
    !isAdministrativeMachine(may) && !isNoRunMachine(may)
  ).length;
  const staffCount = countScheduleStaff(schedule);
  const dateLabel = formatDate(schedule.ngay);
  return `<header class="print-header">
  <div class="print-header-top">
    <div class="print-brand">
      <img src="${escHtml(vietNhatLogoUrl)}" alt="${escHtml(PRINT_COMPANY_NAME)}" />
      <div>
        <p class="print-company-name">${escHtml(PRINT_COMPANY_NAME)}</p>
      </div>
    </div>
    <div class="print-meta">
      <div><strong>Biểu mẫu:</strong> BM-SX-02</div>
      <div><strong>Số máy/khu vực:</strong> ${machineCount}</div>
      <div><strong>Tổng nhân sự:</strong> ${staffCount} người</div>
    </div>
  </div>
  <div class="print-title-block">
    <h1>LỊCH LÀM VIỆC THEO NGÀY CÁC TỔ</h1>
    <h2>NGÀY ${escHtml(dateLabel)}</h2>
  </div>
</header>`;
}

export function buildLichLamViecPrintHtml(schedule: ScheduleData): string {
  const allDisplayMachines = schedule.may_list_hien_thi ?? schedule.may_list ?? [];
  const includeAdministrativeColumn = allDisplayMachines.some(isAdministrativeMachine) || (schedule.lich ?? []).some(isAdministrativeShiftRow);
  const displayMachineList = allDisplayMachines.filter(may => !isAdministrativeMachine(may) && !isNoRunMachine(may));
  const shiftList = schedule.ca_list ?? [];
  const notes = schedule.ghi_chu_chi_tiet ?? [];
  const generalNote = schedule.ghi_chu_chung?.ghi_chu || '';
  const previewRows = buildPreviewRows(schedule.lich ?? []);

  const canonical = (ca: string) => {
    const normalized = String(ca || '').trim();
    if (!normalized) return '';
    const upper = normalized.toUpperCase();
    const found = shiftList.find(
      s =>
        shiftValue(s).toUpperCase() === upper ||
        shiftAliases(s).some(alias => alias.toUpperCase() === upper)
    );
    return (found ? shiftValue(found) : '') || normalized;
  };

  const notesByCell = new Map<string, ScheduleNote[]>();
  for (const note of notes) {
    const key = noteCellKey(note.ma_may, canonical(note.ca_lam_viec));
    const list = notesByCell.get(key) ?? [];
    list.push(note);
    notesByCell.set(key, list);
  }

  const headerCells = `${includeAdministrativeColumn ? '<th class="schedule-admin-col"></th>' : ''}${displayMachineList
    .map(may => `<th>${escHtml(machineLabel(may))}</th>`)
    .join('')}`;

  const bodyRowsHtml = previewRows
    .map(row => {
      const timeTd = row.showKhungGio
        ? `<td rowspan="${row.khungGioRowSpan}" class="schedule-time-col">${escHtml(row.previewKhungGio)}</td>`
        : '';
      const shiftTd = `<td class="schedule-shift-col">${escHtml(row.previewTenCa)}</td>`;
      const machineTds = orderedMachineCells(row, includeAdministrativeColumn)
        .map((cell, cellIndex) => {
          const cellClass = includeAdministrativeColumn && cellIndex === 0 ? ' class="schedule-admin-col"' : '';
          const displayNameOf = (p: { name?: string; maNhanSu?: string }) =>
            String(p.name || p.maNhanSu || '').trim();
          const ordered = sortSchedulePeopleForPrint(cell.nhanSu);
          const cellNotes =
            notesByCell.get(noteCellKey(cell.maMay, canonical(row.tenCa))) ??
            notesByCell.get(noteCellKey(cell.maMay, canonical(row.maCa || ''))) ??
            (isAdministrativeShiftRow(row) && isAdministrativeMachine({ ma_may: cell.maMay, ten_may: cell.tenMay })
              ? notesByCell.get(noteCellKey('KHONG_CHAY', canonical(row.tenCa))) ??
                notesByCell.get(noteCellKey('KHONG_CHAY', canonical(row.maCa || '')))
              : undefined) ??
            [];
          const namesLine = ordered
            .map(p => {
              const d = displayNameOf(p);
              if (!d) return '';
              if (!String(p.vaiTro || '').trim()) return d;
              const sched = !p.dispatch ? formatPersonTimeRange(p.batDau, p.ketThuc, row.khungGio) : '';
              return sched ? `(${d} ${sched})` : d;
            })
            .filter(Boolean)
            .join(', ');
          const timeNotes = ordered
            .map(p => {
              const d = displayNameOf(p);
              if (!d || String(p.vaiTro || '').trim() || String(p.dispatch || '').trim()) return '';
              const sched = formatPersonTimeRange(p.batDau, p.ketThuc, row.khungGio);
              return sched ? `(${d} ${sched})` : '';
            })
            .filter(Boolean);
          const personNotes = ordered
            .map(p => {
              const d = displayNameOf(p);
              const note = String(p.ghiChu || '').trim();
              return d && note ? `(${d}: ${note})` : '';
            })
            .filter(Boolean);
          const dispatched = ordered.filter(p => String(p.dispatch || '').trim());
          const hasNhanSu = ordered.some(p => displayNameOf(p));
          if (!hasNhanSu && cellNotes.length === 0) return `<td${cellClass}><span>-</span></td>`;
          const parts: string[] = [];
          if (namesLine) parts.push(`<div>${escHtml(namesLine)}</div>`);
          for (const line of timeNotes) parts.push(`<div class="note-cell">${escHtml(line)}</div>`);
          for (const line of personNotes) parts.push(`<div class="schedule-note-item">${escHtml(line)}</div>`);
          for (const p of dispatched) {
            const dName = displayNameOf(p) || 'NV';
            const fixed = String(p.dispatch || '')
              .split('\n')
              .map(l => l.trim())
              .filter(Boolean)
              .map(l => (l.includes(dName) ? l : l.startsWith('(') ? `(${dName} ${l.slice(1).trimStart()}` : `(${dName} ${l})`));
            parts.push(`<div class="note-cell">${escHtml(fixed.join('\n'))}</div>`);
          }
          for (const n of cellNotes) {
            parts.push(`<div class="schedule-note-item">(${escHtml(n.ghi_chu)})</div>`);
          }
          return `<td${cellClass}>${parts.join('')}</td>`;
        })
        .join('');
      return `<tr>${timeTd}${shiftTd}${machineTds}</tr>`;
    })
    .join('');

  const footerRow = generalNote.trim()
    ? `<tr><td class="footer-note" colspan="${displayMachineList.length + 2 + (includeAdministrativeColumn ? 1 : 0)}">${escHtml(generalNote.trim())}</td></tr>`
    : '';

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Lịch làm việc ${escHtml(formatDate(schedule.ngay))}</title><style>${LICH_LAM_VIEC_PRINT_STYLE}</style></head><body>${buildLichLamViecPrintHeaderHtml(schedule)}<table><thead><tr><th class="schedule-time-col">Khung Giờ</th><th class="schedule-shift-col">Ca SX</th>${headerCells}</tr></thead><tbody>${bodyRowsHtml}${footerRow}</tbody></table></body></html>`;
}

export function LichLamViecPrintModal({ ngay, isOpen, onClose }: Props) {
  const [data, setData] = useState<ScheduleData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [generalNote, setGeneralNote] = useState('');
  const [generalNoteId, setGeneralNoteId] = useState('');
  const [generalNoteSaving, setGeneralNoteSaving] = useState(false);
  const [generalNoteMessage, setGeneralNoteMessage] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<NoteDraft[]>([emptyNoteDraft()]);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [scheduleLoadVersion, setScheduleLoadVersion] = useState(0);

  // Tự lưu: gõ xong ~0,8s tự ghi lên hệ thống (dùng ref để timer luôn đọc dữ liệu mới nhất).
  const noteDraftsRef = useRef<NoteDraft[]>(noteDrafts);
  noteDraftsRef.current = noteDrafts;
  const draftSavedRef = useRef<Map<string, string>>(new Map());
  const draftTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const draftInFlightRef = useRef<Set<string>>(new Set());
  const generalNoteRef = useRef(generalNote);
  generalNoteRef.current = generalNote;
  const generalNoteIdRef = useRef(generalNoteId);
  generalNoteIdRef.current = generalNoteId;
  const generalSavedRef = useRef('');
  const generalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generalInFlightRef = useRef(false);
  const generalPendingRef = useRef(false);

  const fetchSchedule = useCallback(async (): Promise<ScheduleData> => {
    const res = await fetch(`/api/lich-lam-viec?ngay=${encodeURIComponent(ngay)}`);
    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(result.error || 'Lỗi khi tải dữ liệu lịch làm việc.');
    }
    return {
      ...result,
      ghi_chu_chi_tiet: Array.isArray(result.ghi_chu_chi_tiet)
        ? result.ghi_chu_chi_tiet.map(normalizeScheduleNote).filter((item): item is ScheduleNote => Boolean(item))
        : []
    } as ScheduleData;
  }, [ngay]);

  useEffect(() => {
    if (!isOpen) {
      setData(null);
      setError('');
      setNoteError('');
      setGeneralNote('');
      setGeneralNoteId('');
      setGeneralNoteMessage('');
      draftTimersRef.current.forEach(timer => clearTimeout(timer));
      draftTimersRef.current.clear();
      draftSavedRef.current.clear();
      if (generalTimerRef.current) {
        clearTimeout(generalTimerRef.current);
        generalTimerRef.current = null;
      }
      generalSavedRef.current = '';
      setNoteDrafts([emptyNoteDraft()]);
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const result = await fetchSchedule();
        if (!cancelled) {
          setData(result);
          setGeneralNote(result.ghi_chu_chung?.ghi_chu || '');
          setGeneralNoteId(result.ghi_chu_chung?.id || '');
          generalSavedRef.current = String(result.ghi_chu_chung?.ghi_chu || '').trim();
          setScheduleLoadVersion(v => v + 1);
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Lỗi khi tải dữ liệu lịch làm việc.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [fetchSchedule, isOpen]);

  const machineList = data?.may_list ?? [];
  const allDisplayMachines = data?.may_list_hien_thi ?? machineList;
  const includeAdministrativeColumn = allDisplayMachines.some(isAdministrativeMachine) || (data?.lich ?? []).some(isAdministrativeShiftRow);
  const displayMachineList = allDisplayMachines.filter(may => !isAdministrativeMachine(may) && !isNoRunMachine(may));
  const shiftList = data?.ca_list ?? [];
  const notes = data?.ghi_chu_chi_tiet ?? [];
  const hasSchedule = Boolean(data && allDisplayMachines.length > 0 && data.ca_list && data.ca_list.length > 0);
  const previewRows = useMemo(() => buildPreviewRows(data?.lich ?? []), [data?.lich]);

  const allMachinesForNotes = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ id?: string | number; ma_may?: string; ten_may?: string }> = [];
    for (const machine of [...displayMachineList, ...machineList]) {
      const code = String(machine.ma_may ?? '').trim();
      if (!code) continue;
      const key = code.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(machine);
    }
    return out;
  }, [displayMachineList, machineList]);

  const machineOptions = useMemo(() => {
    return allMachinesForNotes
      .map(machine => ({
        value: String(machine.ma_may ?? '').trim(),
        label: machineLabel(machine)
      }))
      .filter(option => Boolean(option.value));
  }, [allMachinesForNotes]);

  const shiftOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ value: string; label: string; aliases: string[] }> = [];
    for (const shift of shiftList) {
      const value = shiftValue(shift);
      if (!value || seen.has(value)) continue;
      seen.add(value);
      out.push({ value, label: shiftLabel(shift), aliases: shiftAliases(shift) });
    }
    return out;
  }, [shiftList]);

  const canonicalShift = useCallback(
    (ca: string) => {
      const normalized = String(ca || '').trim();
      if (!normalized) return '';
      const upper = normalized.toUpperCase();
      const match = shiftOptions.find(
        shift =>
          shift.value.toUpperCase() === upper ||
          shift.aliases.some(alias => alias.toUpperCase() === upper)
      );
      return match?.value || normalized;
    },
    [shiftOptions]
  );

  const machineNameByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const machine of machineList) {
      const code = String(machine.ma_may ?? '').trim();
      if (!code) continue;
      map.set(code, machineLabel(machine) || code);
    }
    return map;
  }, [machineList]);

  const shiftNameByValue = useMemo(() => {
    const map = new Map<string, string>();
    for (const shift of shiftOptions) {
      map.set(shift.value, shift.label);
      for (const alias of shift.aliases) map.set(alias, shift.label);
    }
    return map;
  }, [shiftOptions]);

  const notesByCell = useMemo(() => {
    const map = new Map<string, ScheduleNote[]>();
    for (const note of notes) {
      const key = noteCellKey(note.ma_may, canonicalShift(note.ca_lam_viec));
      const list = map.get(key) ?? [];
      list.push(note);
      map.set(key, list);
    }
    return map;
  }, [canonicalShift, notes]);

  // ── Ghi chú máy / ca: bảng nhập, gõ xong tự lưu (không còn nút Lưu) ───────────
  const draftSignature = (draft: NoteDraft) => `${draft.maMay}|${draft.caLamViec}|${draft.ghiChu.trim()}`;

  const newBlankDraft = useCallback((last?: NoteDraft): NoteDraft => ({
    ...emptyNoteDraft(),
    maMay: last?.maMay || machineOptions[0]?.value || '',
    caLamViec: last?.caLamViec || shiftOptions[0]?.value || ''
  }), [machineOptions, shiftOptions]);

  // Mỗi lần tải lịch: dựng bảng từ ghi chú đã lưu + 1 dòng trống cuối để thêm mới.
  useEffect(() => {
    if (!data) return;
    draftTimersRef.current.forEach(timer => clearTimeout(timer));
    draftTimersRef.current.clear();
    draftSavedRef.current.clear();
    const saved: NoteDraft[] = (data.ghi_chu_chi_tiet ?? []).map(note => ({
      key: `saved-${note.id}`,
      noteId: note.id,
      maMay: note.ma_may,
      caLamViec: canonicalShift(note.ca_lam_viec) || note.ca_lam_viec,
      ghiChu: note.ghi_chu || ''
    }));
    saved.forEach(draft => draftSavedRef.current.set(draft.key, draftSignature(draft)));
    setNoteDrafts([...saved, newBlankDraft(saved[saved.length - 1])]);
  }, [scheduleLoadVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateNoteDraft = (key: string, patch: Partial<NoteDraft>) => {
    setNoteDrafts(prev => prev.map(draft => (draft.key === key ? { ...draft, ...patch } : draft)));
  };

  const saveDraft = useCallback(async (key: string) => {
    const draft = noteDraftsRef.current.find(item => item.key === key);
    if (!draft) return;
    const content = draft.ghiChu.trim();
    if (!content) return;
    const signature = draftSignature(draft);
    if (draftSavedRef.current.get(key) === signature) return;
    if (draftInFlightRef.current.has(key)) {
      draftTimersRef.current.set(key, setTimeout(() => {
        draftTimersRef.current.delete(key);
        void saveDraft(key);
      }, 400));
      return;
    }
    const selectedShift = canonicalShift(draft.caLamViec).trim();
    const selectedMachine = allMachinesForNotes.find(
      machine => String(machine.ma_may ?? '').trim().toUpperCase() === draft.maMay.trim().toUpperCase()
    );
    if (!draft.maMay || !selectedShift || !selectedMachine) {
      setNoteError('Chọn máy và ca để ghi chú được tự lưu.');
      return;
    }

    draftInFlightRef.current.add(key);
    setNoteSaving(true);
    setNoteError('');
    try {
      const res = await fetch(
        draft.noteId
          ? `/api/phan-cong-nhan-su/ghi-chu/${encodeURIComponent(draft.noteId)}`
          : '/api/phan-cong-nhan-su/ghi-chu',
        {
          method: draft.noteId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ngay_lam_viec: data?.ngay || ngay,
            ma_may: draft.maMay,
            may: machineLabel(selectedMachine),
            ca_lam_viec: selectedShift,
            ghi_chu: content
          })
        }
      );
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'Không lưu được ghi chú.');
      const saved = normalizeScheduleNote(result.note) || {
        id: draft.noteId || `local-${Date.now()}`,
        ngay_lam_viec: data?.ngay || ngay,
        ma_may: draft.maMay,
        may: machineLabel(selectedMachine),
        ca_lam_viec: selectedShift,
        ghi_chu: content
      };
      draftSavedRef.current.set(key, signature);
      setData(prev => {
        if (!prev) return prev;
        const current = prev.ghi_chu_chi_tiet ?? [];
        const exists = current.some(item => item.id === saved.id);
        const currentDisplay = prev.may_list_hien_thi ?? prev.may_list ?? [];
        const hasMachineCol = currentDisplay.some(
          m => String(m.ma_may ?? '').trim().toUpperCase() === saved.ma_may.trim().toUpperCase()
        );
        const nextDisplay = hasMachineCol ? currentDisplay : [...currentDisplay, selectedMachine];
        const nextLich = hasMachineCol
          ? prev.lich
          : prev.lich.map(row => ({
              ...row,
              machines: [
                ...row.machines,
                { maMay: saved.ma_may, tenMay: machineLabel(selectedMachine), nhanSu: [] }
              ]
            }));
        return {
          ...prev,
          may_list_hien_thi: nextDisplay,
          lich: nextLich,
          ghi_chu_chi_tiet: exists
            ? current.map(item => (item.id === saved.id ? saved : item))
            : [...current, saved]
        };
      });
      if (!draft.noteId) {
        setNoteDrafts(prev => {
          const next = prev.map(item => (item.key === key ? { ...item, noteId: saved.id } : item));
          return next.some(item => !item.noteId) ? next : [...next, newBlankDraft(next[next.length - 1])];
        });
      }
    } catch (err: any) {
      setNoteError(err?.message || 'Không lưu được ghi chú.');
    } finally {
      draftInFlightRef.current.delete(key);
      setNoteSaving(draftInFlightRef.current.size > 0);
    }
  }, [allMachinesForNotes, canonicalShift, data?.ngay, ngay, newBlankDraft]);

  // Gõ xong ~0,8s thì tự lưu từng dòng đã đổi.
  useEffect(() => {
    noteDrafts.forEach(draft => {
      if (!draft.ghiChu.trim()) return;
      if (draftSavedRef.current.get(draft.key) === draftSignature(draft)) return;
      const existing = draftTimersRef.current.get(draft.key);
      if (existing) clearTimeout(existing);
      draftTimersRef.current.set(draft.key, setTimeout(() => {
        draftTimersRef.current.delete(draft.key);
        void saveDraft(draft.key);
      }, 800));
    });
  }, [noteDrafts, saveDraft]);

  const handleDeleteDraft = async (draft: NoteDraft) => {
    if (draft.noteId) {
      if (!window.confirm('Xóa ghi chú này?')) return;
      try {
        const res = await fetch(`/api/phan-cong-nhan-su/ghi-chu/${encodeURIComponent(draft.noteId)}`, {
          method: 'DELETE'
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(result.error || 'Không xóa được ghi chú.');
        setData(prev =>
          prev
            ? {
                ...prev,
                ghi_chu_chi_tiet: (prev.ghi_chu_chi_tiet ?? []).filter(item => item.id !== draft.noteId)
              }
            : prev
        );
      } catch (err: any) {
        setNoteError(err?.message || 'Không xóa được ghi chú.');
        return;
      }
    }
    const timer = draftTimersRef.current.get(draft.key);
    if (timer) {
      clearTimeout(timer);
      draftTimersRef.current.delete(draft.key);
    }
    draftSavedRef.current.delete(draft.key);
    setNoteDrafts(prev => {
      const next = prev.filter(item => item.key !== draft.key);
      return next.some(item => !item.noteId) ? next : [...next, newBlankDraft(next[next.length - 1])];
    });
  };

  // ── Ghi chú chung: gõ xong tự lưu; xóa hết chữ thì tự xóa ghi chú ─────────────
  const saveGeneralNote = useCallback(async () => {
    if (generalInFlightRef.current) {
      generalPendingRef.current = true;
      return;
    }
    const value = generalNoteRef.current.trim();
    if (value === generalSavedRef.current) return;
    const currentId = generalNoteIdRef.current;
    if (!value && !currentId) {
      generalSavedRef.current = '';
      return;
    }
    generalInFlightRef.current = true;
    setGeneralNoteSaving(true);
    setGeneralNoteMessage('');
    try {
      if (!value) {
        const res = await fetch(`/api/phan-cong-nhan-su/ghi-chu-chung/${encodeURIComponent(currentId)}`, {
          method: 'DELETE'
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(result.error || 'Không lưu được ghi chú chung.');
        generalNoteIdRef.current = '';
        setGeneralNoteId('');
        setData(prev => (prev ? { ...prev, ghi_chu_chung: null } : prev));
      } else {
        const res = await fetch('/api/phan-cong-nhan-su/ghi-chu-chung', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ngay_lam_viec: data?.ngay || ngay, ghi_chu: value })
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(result.error || 'Không lưu được ghi chú chung.');
        const newId = String(result.note?.id || '');
        generalNoteIdRef.current = newId;
        setGeneralNoteId(newId);
        setData(prev =>
          prev
            ? {
                ...prev,
                ghi_chu_chung: {
                  id: newId || 'saved',
                  ngay_lam_viec: prev.ngay || ngay,
                  ghi_chu: value
                }
              }
            : prev
        );
      }
      generalSavedRef.current = value;
      setGeneralNoteMessage('Đã tự lưu.');
    } catch (err: any) {
      setGeneralNoteMessage(err?.message || 'Không lưu được ghi chú chung.');
    } finally {
      generalInFlightRef.current = false;
      setGeneralNoteSaving(false);
      if (generalPendingRef.current) {
        generalPendingRef.current = false;
        void saveGeneralNote();
      }
    }
  }, [data?.ngay, ngay]);

  useEffect(() => {
    if (!isOpen || !data) return;
    if (generalNote.trim() === generalSavedRef.current) return;
    if (generalTimerRef.current) clearTimeout(generalTimerRef.current);
    generalTimerRef.current = setTimeout(() => {
      generalTimerRef.current = null;
      void saveGeneralNote();
    }, 800);
  }, [generalNote]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDeleteGeneralNote = async () => {
    if (!generalNoteId) {
      if (generalTimerRef.current) {
        clearTimeout(generalTimerRef.current);
        generalTimerRef.current = null;
      }
      generalSavedRef.current = '';
      setGeneralNote('');
      return;
    }
    if (!window.confirm('Xóa ghi chú chung của ngày này?')) return;
    if (generalTimerRef.current) {
      clearTimeout(generalTimerRef.current);
      generalTimerRef.current = null;
    }
    setGeneralNoteSaving(true);
    setGeneralNoteMessage('');
    try {
      const res = await fetch(`/api/phan-cong-nhan-su/ghi-chu-chung/${encodeURIComponent(generalNoteId)}`, {
        method: 'DELETE'
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'Không xóa được ghi chú chung.');
      generalSavedRef.current = '';
      generalNoteIdRef.current = '';
      setGeneralNote('');
      setGeneralNoteId('');
      setData(prev => (prev ? { ...prev, ghi_chu_chung: null } : prev));
      setGeneralNoteMessage('Đã xóa ghi chú chung.');
    } catch (err: any) {
      setGeneralNoteMessage(err?.message || 'Không xóa được ghi chú chung.');
    } finally {
      setGeneralNoteSaving(false);
    }
  };

  // Đóng cửa sổ: ghi ngay những chỗ đang chờ tự lưu để không mất chữ vừa gõ.
  const handleClose = () => {
    Array.from(draftTimersRef.current.entries()).forEach(([key, timer]) => {
      clearTimeout(timer);
      void saveDraft(key);
    });
    draftTimersRef.current.clear();
    if (generalTimerRef.current) {
      clearTimeout(generalTimerRef.current);
      generalTimerRef.current = null;
      void saveGeneralNote();
    }
    onClose();
  };

  const handlePrint = () => {
    if (!data) return;
    Array.from(draftTimersRef.current.entries()).forEach(([key, timer]) => {
      clearTimeout(timer);
      void saveDraft(key);
    });
    draftTimersRef.current.clear();
    if (generalTimerRef.current) {
      clearTimeout(generalTimerRef.current);
      generalTimerRef.current = null;
      void saveGeneralNote();
    }

    const liveNotes: ScheduleNote[] = noteDraftsRef.current
      .filter(d => d.maMay.trim() && d.caLamViec.trim() && d.ghiChu.trim())
      .map(d => {
        const matchedMachine = allMachinesForNotes.find(
          m => String(m.ma_may ?? '').trim().toUpperCase() === d.maMay.trim().toUpperCase()
        );
        return {
          id: d.noteId || d.key,
          ngay_lam_viec: data.ngay || ngay,
          ma_may: d.maMay.trim(),
          may: matchedMachine ? machineLabel(matchedMachine) : d.maMay.trim(),
          ca_lam_viec: canonicalShift(d.caLamViec) || d.caLamViec.trim(),
          ghi_chu: d.ghiChu.trim()
        };
      });

    let nextDisplay = [...(data.may_list_hien_thi ?? data.may_list ?? [])];
    let nextLich = data.lich;
    for (const note of liveNotes) {
      const exists = nextDisplay.some(
        m => String(m.ma_may ?? '').trim().toUpperCase() === note.ma_may.toUpperCase()
      );
      if (!exists) {
        const matchedMachine = allMachinesForNotes.find(
          m => String(m.ma_may ?? '').trim().toUpperCase() === note.ma_may.toUpperCase()
        );
        nextDisplay = [...nextDisplay, matchedMachine || { ma_may: note.ma_may, ten_may: note.may }];
        nextLich = nextLich.map(row => ({
          ...row,
          machines: [...row.machines, { maMay: note.ma_may, tenMay: note.may, nhanSu: [] }]
        }));
      }
    }

    const liveGeneral = generalNoteRef.current.trim();
    const printPayload: ScheduleData = {
      ...data,
      may_list_hien_thi: nextDisplay,
      lich: nextLich,
      ghi_chu_chi_tiet: liveNotes.length > 0 ? liveNotes : data.ghi_chu_chi_tiet ?? [],
      ghi_chu_chung: liveGeneral
        ? {
            id: generalNoteIdRef.current || 'draft',
            ngay_lam_viec: data.ngay || ngay,
            ghi_chu: liveGeneral
          }
        : null
    };

    const win = window.open('', '', 'width=1200,height=800');
    if (!win) return;
    win.document.write(buildLichLamViecPrintHtml(printPayload));
    win.document.close();
    win.focus();
    win.print();
    win.close();
  };

  if (!isOpen) return null;

  const modalContent = (
    <div className="fixed inset-0 z-[75] flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-[96vw] flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
            Xem trước &amp; in lịch làm việc - {formatDate(ngay)}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <label className="mb-4 block space-y-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
              Ghi chú chung cho ngày hôm đó
            </span>
            <textarea
              value={generalNote}
              onChange={e => setGeneralNote(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10"
              placeholder="VD: Đổi ca đầu giờ, ưu tiên xử lý lô A"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDeleteGeneralNote()}
                  disabled={generalNoteSaving || (!generalNoteId && !generalNote)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Xóa
                </button>
              </div>
              {generalNoteSaving ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Đang tự lưu…
                </span>
              ) : generalNoteMessage ? (
                <span className="text-xs font-bold text-zinc-600">{generalNoteMessage}</span>
              ) : null}
            </div>
          </label>

          <div className="mb-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">Ghi chú theo máy / ca</p>
                <p className="text-xs font-semibold text-zinc-500">
                  Chọn máy và ca rồi gõ nội dung — hệ thống tự lưu. Dòng trống cuối bảng dùng để thêm ghi chú mới.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500">
                {noteSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Đang tự lưu…
                  </>
                ) : (
                  `${notes.length} ghi chú đã lưu`
                )}
              </span>
            </div>

            <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead className="bg-zinc-950 text-[11px] uppercase tracking-wider text-white">
                  <tr>
                    <th className="w-[22%] px-3 py-2.5">Máy</th>
                    <th className="w-[18%] px-3 py-2.5">Ca</th>
                    <th className="px-3 py-2.5">Nội dung ghi chú</th>
                    <th className="w-[1%] px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {noteDrafts.map(draft => (
                    <tr key={draft.key} className="border-t border-zinc-100 align-top">
                      <td className="px-3 py-2">
                        <select
                          value={draft.maMay}
                          onChange={e => updateNoteDraft(draft.key, { maMay: e.target.value })}
                          className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10"
                        >
                          {machineOptions.length === 0 ? (
                            <option value="">Không có máy</option>
                          ) : (
                            machineOptions.map(option => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))
                          )}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={draft.caLamViec}
                          onChange={e => updateNoteDraft(draft.key, { caLamViec: e.target.value })}
                          className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10"
                        >
                          {shiftOptions.length === 0 ? (
                            <option value="">Không có ca</option>
                          ) : (
                            shiftOptions.map(option => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))
                          )}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <textarea
                          value={draft.ghiChu}
                          onChange={e => updateNoteDraft(draft.key, { ghiChu: e.target.value })}
                          rows={2}
                          className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10"
                          placeholder="Ví dụ: kiểm tra dầu, đổi người hỗ trợ, ưu tiên lô X"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {draft.noteId || draft.ghiChu.trim() ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteDraft(draft)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            title="Xóa ghi chú này"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {noteError ? <p className="border-t border-zinc-100 px-3 py-2 text-xs font-bold text-rose-600">{noteError}</p> : null}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
            </div>
          ) : error ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700">{error}</p>
          ) : !hasSchedule ? (
            <p className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-center text-sm font-bold text-zinc-500">
              Không có dữ liệu lịch làm việc cho ngày {formatDate(data?.ngay || ngay)}.
            </p>
          ) : (
            <div id="lich-lam-viec-print-area" style={{ fontFamily: '"Times New Roman", Times, serif' }}>
              <header className="mb-2.5 border-b border-zinc-900 pb-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <img src={vietNhatLogoUrl} alt={PRINT_COMPANY_NAME} className="h-10 w-auto object-contain" />
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-zinc-900">{PRINT_COMPANY_NAME}</p>
                    </div>
                  </div>
                  <div className="text-right text-[10px] leading-tight text-zinc-700">
                    <p><strong>Biểu mẫu:</strong> BM-SX-02</p>
                    <p><strong>Số máy/khu vực:</strong> {displayMachineList.length}</p>
                    <p><strong>Tổng nhân sự:</strong> {data ? countScheduleStaff(data) : 0} người</p>
                  </div>
                </div>
                <div className="mt-1.5 text-center">
                  <h1 className="text-base font-black uppercase tracking-wider text-zinc-950">LỊCH LÀM VIỆC THEO NGÀY CÁC TỔ</h1>
                  <p className="mt-0.5 text-xs font-bold text-zinc-800">NGÀY {formatDate(data?.ngay || ngay)}</p>
                </div>
              </header>
              <div className="overflow-x-auto border border-zinc-300">
                <table className="w-full border-collapse" style={{ fontSize: 16 }}>
                  <thead>
                    <tr className="bg-zinc-100">
                      <th className="schedule-time-col border border-zinc-300 px-2 py-2 text-left font-bold">Khung Giờ</th>
                      <th className="schedule-shift-col border border-zinc-300 px-2 py-2 text-left font-bold">Ca SX</th>
                      {includeAdministrativeColumn ? <th className="schedule-admin-col border border-zinc-300 px-2 py-2" /> : null}
                      {displayMachineList.map((may, i) => (
                        <th key={may.ma_may || may.id || i} className="border border-zinc-300 px-2 py-2 text-left font-bold">
                          {machineLabel(may)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, idx) => (
                      <tr key={`${row.maCa || row.tenCa}-${idx}`}>
                        {row.showKhungGio ? (
                          <td
                            rowSpan={row.khungGioRowSpan}
                            className="schedule-time-col border border-zinc-300 px-2 py-2 align-middle font-medium"
                          >
                            {row.previewKhungGio}
                          </td>
                        ) : null}
                        <td className="schedule-shift-col border border-zinc-300 px-2 py-2">{row.previewTenCa}</td>
                        {orderedMachineCells(row, includeAdministrativeColumn).map((cell, midx) => {
                          // Luôn in theo thứ tự vai trò cố định (Trưởng ca → Trộn → Ra Tấm → Ra Tấm 2),
                          // kể cả khi có điều động hay giờ làm sớm/muộn khác giờ ca.
                          // Luôn hiển thị tên kể cả khi chưa có chức vụ (vaiTro trống): fallback về mã NV.
                          const displayNameOf = (p: { name?: string; maNhanSu?: string }) =>
                            String(p.name || p.maNhanSu || '').trim();
                          const orderedNhanSu = sortSchedulePeopleForPrint(cell.nhanSu);
                          const cellNotes =
                            notesByCell.get(noteCellKey(cell.maMay, canonicalShift(row.tenCa))) ??
                            notesByCell.get(noteCellKey(cell.maMay, canonicalShift(row.maCa || ''))) ??
                            (isAdministrativeShiftRow(row) && isAdministrativeMachine({ ma_may: cell.maMay, ten_may: cell.tenMay })
                              ? notesByCell.get(noteCellKey('KHONG_CHAY', canonicalShift(row.tenCa))) ??
                                notesByCell.get(noteCellKey('KHONG_CHAY', canonicalShift(row.maCa || '')))
                              : undefined) ??
                            [];
                          // Dòng 1: tên NV cách nhau bằng dấu phẩy (kèm giờ riêng nếu khác giờ ca).
                          // NV chưa có chức vụ (vaiTro trống — VD máy Công việc khác / Hành chính):
                          // luôn hiện tên plain để không bị "mất tên" khi giờ riêng lệch khung giờ ca.
                          // Các điều động + ghi chú gom xuống dưới cùng, mỗi dòng kèm tên NV.
                          const namesLine = orderedNhanSu
                            .map(p => {
                              const displayName = displayNameOf(p);
                              if (!displayName) return '';
                              if (!String(p.vaiTro || '').trim()) return displayName;
                              const schedPhrase = !p.dispatch
                                ? formatPersonTimeRange(p.batDau, p.ketThuc, row.khungGio)
                                : '';
                              return schedPhrase ? `(${displayName} ${schedPhrase})` : displayName;
                            })
                            .filter(Boolean)
                            .join(', ');
                          const dispatched = orderedNhanSu.filter(p => String(p.dispatch || '').trim());
                          // Giờ riêng (làm lúc / về lúc) của NV chưa có chức vụ: đã hiện tên plain
                          // ở dòng 1 nên đưa phần giờ xuống dòng phụ bên dưới (kiểu dòng điều động)
                          // để không mất thông tin. NV có chức vụ giữ nguyên logic ngoặc inline cũ.
                          const timeNotes = orderedNhanSu
                            .map(p => {
                              const displayName = displayNameOf(p);
                              if (!displayName) return '';
                              if (String(p.vaiTro || '').trim()) return '';
                              if (String(p.dispatch || '').trim()) return '';
                              const schedPhrase = formatPersonTimeRange(p.batDau, p.ketThuc, row.khungGio);
                              return schedPhrase ? `(${displayName} ${schedPhrase})` : '';
                            })
                            .filter(Boolean);
                          const hasNhanSu = orderedNhanSu.some(p => displayNameOf(p));
                          return (
                            <td
                              key={midx}
                              className={`border border-zinc-300 px-2 py-2 align-top ${includeAdministrativeColumn && midx === 0 ? 'schedule-admin-col' : ''}`}
                            >
                              {!hasNhanSu && cellNotes.length === 0 ? (
                                <span className="text-zinc-400">-</span>
                              ) : (
                                <div className="space-y-1">
                                  {namesLine ? <div>{namesLine}</div> : null}
                                  {timeNotes.map((line, tidx) => (
                                    <div
                                      key={`time-${tidx}`}
                                      className="note-cell italic text-zinc-600"
                                      style={{ whiteSpace: 'pre-line' }}
                                    >
                                      {line}
                                    </div>
                                  ))}
                                  {orderedNhanSu.map((p, pidx) => {
                                    const personNote = String(p.ghiChu || '').trim();
                                    if (!personNote) return null;
                                    return (
                                      <div key={`person-note-${pidx}`} className="schedule-note-item">
                                        ({displayNameOf(p)}: {personNote})
                                      </div>
                                    );
                                  })}
                                  {dispatched.map((p, pidx) => {
                                    const displayName = displayNameOf(p) || 'NV';
                                    const rawLines = String(p.dispatch || '')
                                      .split('\n')
                                      .map(line => line.trim())
                                      .filter(Boolean);
                                    const fixedLines = rawLines.map(line => {
                                      if (line.includes(displayName)) return line;
                                      // Dữ liệu cũ thiếu tên: chèn tên vào trong ngoặc.
                                      if (line.startsWith('(')) return `(${displayName} ${line.slice(1).trimStart()}`;
                                      return `(${displayName} ${line})`;
                                    });
                                    return (
                                      <div
                                        key={`dispatch-${pidx}`}
                                        className="note-cell italic text-zinc-600"
                                        style={{ whiteSpace: 'pre-line' }}
                                      >
                                        {fixedLines.join('\n')}
                                      </div>
                                    );
                                  })}
                                  {cellNotes.map(note => (
                                    <div key={note.id} className="schedule-note-item">
                                      ({note.ghi_chu})
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {generalNote.trim() ? (
                      <tr>
                        <td className="footer-note border border-zinc-300 px-3 py-2 text-center font-bold" style={{ backgroundColor: '#ffeb3b', fontSize: 18, textAlign: 'center', lineHeight: 1.4 }} colSpan={displayMachineList.length + 2 + (includeAdministrativeColumn ? 1 : 0)}>
                          {generalNote.trim()}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <button
            type="button"
            onClick={handleClose}
            className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={!hasSchedule}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#b30d1c] disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            In lịch làm việc
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
