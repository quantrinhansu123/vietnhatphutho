import type { StaffViewPermissions } from '../nhan-su/menuViews';
import { normalizeStaffViewPermissions } from '../nhan-su/menuViews';
import {
  normalizeAssignablePositions,
  type StaffAssignablePosition
} from '../cai-dat-thoi-gian/staffAssignments';

export interface HrFamilyContact {
  ho_ten: string;
  moi_quan_he: string;
  so_dien_thoai: string;
  dia_chi?: string;
  ghi_chu?: string;
}

export const HR_ATTACHMENT_CATEGORIES = [
  'Hợp đồng',
  'MTCV',
  'CCCD',
  'Sổ BHXH',
  'Đánh giá thử việc',
  'Phiếu yêu cầu đào tạo',
  'Khác'
] as const;

export const HR_PAPERWORK_ITEMS = [
  { key: 'don_xin_viec', label: 'Đơn xin việc' },
  { key: 'cam_ket_bao_mat', label: 'Cam kết bảo mật' },
  { key: 'xac_nhan_bao_lanh_gia_dinh', label: 'Xác nhận bảo lãnh gia đình' },
  { key: 'xac_nhan_hoc_noi_quy_so_tay', label: 'Xác nhận đã học nội quy và sổ tay' }
] as const;

export type HrPaperworkKey = (typeof HR_PAPERWORK_ITEMS)[number]['key'];
export type HrPaperworkChecklist = Record<HrPaperworkKey, boolean>;

export function normalizeHrPaperworkChecklist(value: unknown): HrPaperworkChecklist {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries(HR_PAPERWORK_ITEMS.map(item => [item.key, source[item.key] === true])) as HrPaperworkChecklist;
}

export interface HrAttachment {
  id: string;
  ten_file: string;
  loai_tai_lieu: string;
  url: string;
  public_id?: string;
  google_drive_file_id?: string;
  google_drive_folder_id?: string;
  google_drive_url?: string;
  mime_type?: string;
  kich_thuoc?: number;
  ngay_tai_len?: string;
}

export interface HrMember {
  id: string;
  code?: string;
  name: string;
  role: string;
  position?: string;
  shift: string;
  status: string;
  username?: string;
  password?: string;
  signatureUrl?: string;
  region?: string;
  /** Mã máy được phân công (ma_may). Trống/không có = không giới hạn. */
  machineCodes?: string[];
  /** Hồ sơ chi tiết nhân sự */
  insuranceBookNumber?: string;
  idCardNumber?: string;
  contract?: string;
  gender?: string;
  birthDate?: string;
  idCardIssueDate?: string;
  contractNumber?: string;
  /** Thời gian kết thúc hợp đồng lao động (chuẩn ISO YYYY-MM-DD). */
  contractEndDate?: string;
  address?: string;
  mtcv?: string;
  salaryRegime?: string;
  /** Ngày vào công ty (chuẩn ISO YYYY-MM-DD). */
  joinDate?: string;
  /** Thông tin người liên hệ trong gia đình. */
  familyContacts?: HrFamilyContact[];
  /** Danh sách file đính kèm (Hợp đồng, MTCV, CCCD, Sổ BHXH...). */
  attachments?: HrAttachment[];
  /** Trạng thái đã nhận các hồ sơ giấy. */
  paperworkChecklist?: HrPaperworkChecklist;
  /** Soft delete: true = đã xóa mềm (ẩn khỏi danh sách mặc định). */
  isDeleted?: boolean;
  deletedAt?: string | null;
  viewPermissions: StaffViewPermissions;
  assignedPositions?: StaffAssignablePosition[];
}

export interface HrDepartment {
  id: string;
  name: string;
  lead: string;
  members: HrMember[];
}

export interface HrBranch {
  id: string;
  name: string;
  shortName: string;
  departments: HrDepartment[];
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Chuẩn hóa ngày về ISO YYYY-MM-DD (kiểm tra ngày lịch hợp lệ kể cả năm nhuận).
 * Hỗ trợ YYYY-MM-DD, ISO timestamp YYYY-MM-DDTHH:mm:ss..., và DD/MM/YYYY.
 */
export function normalizeHrIsoDate(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return '';
  }

  const vnMatch = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(raw);
  if (vnMatch) {
    const day = Number(vnMatch[1]);
    const month = Number(vnMatch[2]);
    const year = Number(vnMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return '';
  }

  return '';
}

export function formatHrDateVN(iso?: string | null): string {
  const normalized = normalizeHrIsoDate(iso);
  if (!normalized) return '';
  const [y, m, d] = normalized.split('-');
  return `${d}/${m}/${y}`;
}

export function normalizeHrFamilyContacts(value: unknown): HrFamilyContact[] {
  let source: unknown = value;
  if (typeof source === 'string') {
    const trimmed = source.trim();
    if (!trimmed) return [];
    try {
      source = JSON.parse(trimmed);
    } catch {
      return [{ ho_ten: trimmed, moi_quan_he: '', so_dien_thoai: '' }];
    }
  }
  if (!Array.isArray(source)) return [];

  return source
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 30)
    .map(item => {
      const ho_ten = String(item.ho_ten ?? item.hoTen ?? item.name ?? '').trim();
      const moi_quan_he = String(item.moi_quan_he ?? item.moiQuanHe ?? item.relation ?? '').trim();
      const so_dien_thoai = String(item.so_dien_thoai ?? item.soDienThoai ?? item.phone ?? '').trim();
      const dia_chi = String(item.dia_chi ?? item.diaChi ?? item.address ?? '').trim();
      const ghi_chu = String(item.ghi_chu ?? item.ghiChu ?? item.note ?? '').trim();
      const contact: HrFamilyContact = { ho_ten, moi_quan_he, so_dien_thoai };
      if (dia_chi) contact.dia_chi = dia_chi;
      if (ghi_chu) contact.ghi_chu = ghi_chu;
      return contact;
    })
    .filter(c => Boolean(c.ho_ten || c.moi_quan_he || c.so_dien_thoai || c.dia_chi || c.ghi_chu));
}

export function normalizeHrAttachments(value: unknown): HrAttachment[] {
  let source: unknown = value;
  if (typeof source === 'string') {
    const trimmed = source.trim();
    if (!trimmed) return [];
    try {
      source = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(source)) return [];

  return source
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 50)
    .map((item, index) => {
      const url = String(item.url ?? item.file_url ?? item.link ?? '').trim();
      if (!url || /^data:/i.test(url)) return null;
      const ten_file = String(item.ten_file ?? item.tenFile ?? item.name ?? '').trim() || `Tài liệu ${index + 1}`;
      const loai_tai_lieu = String(item.loai_tai_lieu ?? item.loaiTaiLieu ?? item.category ?? 'Khác').trim() || 'Khác';
      const public_id = String(item.public_id ?? item.publicId ?? '').trim();
      const google_drive_file_id = String(item.google_drive_file_id ?? '').trim();
      const google_drive_folder_id = String(item.google_drive_folder_id ?? '').trim();
      const google_drive_url = String(item.google_drive_url ?? '').trim();
      const mime_type = String(item.mime_type ?? item.mimeType ?? '').trim();
      const rawSize = Number(item.kich_thuoc ?? item.size ?? 0);
      const ngay_tai_len = normalizeHrIsoDate(item.ngay_tai_len ?? item.uploadedAt ?? '');
      const id = String(item.id ?? '').trim() || `att-${index + 1}-${public_id || ten_file.slice(0, 12)}`;
      const attachment: HrAttachment = {
        id,
        ten_file,
        loai_tai_lieu,
        url
      };
      if (public_id) attachment.public_id = public_id;
      if (google_drive_file_id) attachment.google_drive_file_id = google_drive_file_id;
      if (google_drive_folder_id) attachment.google_drive_folder_id = google_drive_folder_id;
      if (google_drive_url) attachment.google_drive_url = google_drive_url;
      if (mime_type) attachment.mime_type = mime_type;
      if (Number.isFinite(rawSize) && rawSize > 0) attachment.kich_thuoc = Math.round(rawSize);
      if (ngay_tai_len) attachment.ngay_tai_len = ngay_tai_len;
      return attachment;
    })
    .filter((item): item is HrAttachment => Boolean(item));
}

/** Chuẩn hóa máy phân công của nhân sự → mảng mã máy. Trống = không giới hạn. */
export function normalizeHrMachineCodes(value: unknown): string[] {
  const list: string[] = [];
  const push = (raw: unknown): void => {
    if (raw === null || raw === undefined) return;
    if (typeof raw === 'string') {
      for (const part of raw.split(/[,;|/]+/)) {
        const code = part.trim();
        if (code && code !== '-' && !list.includes(code)) list.push(code);
      }
      return;
    }
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item && typeof item === 'object') {
          const record = item as Record<string, unknown>;
          push(record.ma_may ?? record.code ?? record.maMay ?? record.ten_may);
        } else {
          push(item);
        }
      }
    }
  };
  push(value);
  return list.slice(0, 50);
}

export function normalizeHrBranches(data: unknown): HrBranch[] {
  if (!data || typeof data !== 'object') return [];
  const branches = (data as { branches?: unknown }).branches;
  if (!Array.isArray(branches)) return [];

  return branches
    .map((branch): HrBranch | null => {
      if (!branch || typeof branch !== 'object') return null;
      const record = branch as Record<string, unknown>;
      const departments = Array.isArray(record.departments) ? record.departments : [];
      const normalizedDepartments = departments
        .map((department): HrDepartment | null => {
          if (!department || typeof department !== 'object') return null;
          const departmentRecord = department as Record<string, unknown>;
          const members = Array.isArray(departmentRecord.members) ? departmentRecord.members : [];

          return {
            id: String(departmentRecord.id ?? departmentRecord.name ?? ''),
            name: String(departmentRecord.name ?? 'Chưa phân phòng ban'),
            lead: String(departmentRecord.lead ?? 'Chưa phân công'),
            members: members
              .map((member): HrMember | null => {
                if (!member || typeof member !== 'object') return null;
                const memberRecord = member as Record<string, unknown>;
                const name = String(memberRecord.name ?? '').trim();
                if (!name) return null;

                return {
                  id: String(memberRecord.id ?? memberRecord.code ?? name),
                  code: String(memberRecord.code ?? '').trim() || undefined,
                  name,
                  role: String(memberRecord.role ?? 'Nhân sự'),
                  position: String(memberRecord.position ?? '').trim() || undefined,
                  shift: String(memberRecord.shift ?? 'Theo phân công'),
                  status: String(memberRecord.status ?? 'Đang làm'),
                  username: String(memberRecord.username ?? '').trim() || undefined,
                  password: String(memberRecord.password ?? '').trim() || undefined,
                  signatureUrl: String(
                    memberRecord.signatureUrl ??
                    memberRecord.link_chu_ky ??
                    memberRecord.chu_ky_url ??
                    ''
                  ).trim() || undefined,
                  region: String(memberRecord.region ?? memberRecord.khu_vuc ?? '').trim() || undefined,
                  machineCodes: normalizeHrMachineCodes(
                    memberRecord.machineCodes ?? memberRecord.may_phan_cong ?? memberRecord.ma_may_list
                  ),
                  insuranceBookNumber:
                    String(memberRecord.insuranceBookNumber ?? memberRecord.so_so_bao_hiem ?? '').trim() || undefined,
                  idCardNumber:
                    String(memberRecord.idCardNumber ?? memberRecord.so_cccd ?? '').trim() || undefined,
                  contract:
                    String(memberRecord.contract ?? memberRecord.hop_dong ?? '').trim() || undefined,
                  gender: String(memberRecord.gender ?? memberRecord.gioi_tinh ?? '').trim() || undefined,
                  birthDate:
                    normalizeHrIsoDate(memberRecord.birthDate ?? memberRecord.ngay_sinh) || undefined,
                  idCardIssueDate:
                    normalizeHrIsoDate(memberRecord.idCardIssueDate ?? memberRecord.ngay_cap_cccd) || undefined,
                  contractNumber:
                    String(memberRecord.contractNumber ?? memberRecord.so_hop_dong ?? '').trim() || undefined,
                  contractEndDate:
                    normalizeHrIsoDate(memberRecord.contractEndDate ?? memberRecord.ngay_ket_thuc_hop_dong) || undefined,
                  address: String(memberRecord.address ?? memberRecord.dia_chi ?? '').trim() || undefined,
                  mtcv:
                    String(memberRecord.mtcv ?? '').trim() || undefined,
                  salaryRegime:
                    String(memberRecord.salaryRegime ?? memberRecord.che_do_luong ?? '').trim() || undefined,
                  joinDate:
                    normalizeHrIsoDate(memberRecord.joinDate ?? memberRecord.ngay_vao_cong_ty) || undefined,
                  familyContacts: normalizeHrFamilyContacts(
                    memberRecord.familyContacts ?? memberRecord.nguoi_lien_he
                  ),
                  attachments: normalizeHrAttachments(
                    memberRecord.attachments ?? memberRecord.file_dinh_kem
                  ),
                  paperworkChecklist: normalizeHrPaperworkChecklist(
                    memberRecord.paperworkChecklist ?? memberRecord.ho_so_giay
                  ),
                  isDeleted: Boolean(
                    memberRecord.isDeleted ??
                    memberRecord.is_deleted ??
                    memberRecord.da_xoa ??
                    (memberRecord.deletedAt ?? memberRecord.deleted_at
                      ? true
                      : false)
                  ),
                  deletedAt:
                    memberRecord.deletedAt != null
                      ? String(memberRecord.deletedAt)
                      : memberRecord.deleted_at != null
                        ? String(memberRecord.deleted_at)
                        : null,
                  viewPermissions: normalizeStaffViewPermissions(
                    memberRecord.viewPermissions ?? memberRecord.quyen_xem
                  ),
                  assignedPositions: normalizeAssignablePositions(
                    memberRecord.assignedPositions ?? memberRecord.vi_tri_gan
                  )
                };
              })
              .filter((member): member is HrMember => Boolean(member))
          };
        })
        .filter((department): department is HrDepartment => Boolean(department));

      return {
        id: String(record.id ?? record.name ?? ''),
        name: String(record.name ?? 'Chưa phân chi nhánh'),
        shortName: String(record.shortName ?? record.name ?? 'Chi nhánh'),
        departments: normalizedDepartments
      };
    })
    .filter((branch): branch is HrBranch => Boolean(branch));
}
