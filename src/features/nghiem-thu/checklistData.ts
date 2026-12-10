import type {
  FishboneDiagramData,
  FishboneMainBone,
  FishboneSubBranch,
  NghiemThuChecklistFormState,
  NghiemThuChecklistItem,
  NghiemThuChecklistSummary,
  NghiemThuChecklistTemplateItem,
  NghiemThuDepartmentCode,
  NghiemThuDepartmentConfig
} from './types';

export const DEFAULT_SUB_BRANCH_LABEL = 'Chung';

export const NGHIEM_THU_NOTICE_INFO = {
  soVanBan: '131126/TB-VN',
  tieuDe: 'V/v giao chỉ tiêu hoàn thành triển khai phần mềm QLSX',
  ngayBanHanh: '2026-11-13',
  hanHoanThanh: '2026-11-30',
  canCu: [
    'Chỉ đạo của Chủ tịch HĐQT Công ty về việc đốc thúc triển khai dự án số hóa quản trị tại Nhà máy Phú Thọ',
    'Biên bản làm việc ngày 12/11/2026 giữa bộ phận IT và Nhà máy Phú Thọ'
  ],
  thuongBoPhanNhaMay: '1.000.000đ/bộ phận và được khen thưởng cuối năm (khi hoàn thiện 100% chỉ tiêu giao)',
  thuongBoPhanIT: '2.000.000đ/người (tính theo số người tham gia trực tiếp tại Nhà máy Phú Thọ)',
  hinhThucChiThuong: 'Thanh toán vào bảng lương tháng 11/2026'
} as const;

export const NGHIEM_THU_DEPARTMENTS: readonly NghiemThuDepartmentConfig[] = [
  {
    code: 'kinh-doanh',
    order: 1,
    name: 'Bộ phận Kinh doanh',
    target: 'Hoàn thiện dữ liệu mã hàng các loại sản phẩm'
  },
  {
    code: 'quan-doc',
    order: 2,
    name: 'Quản đốc',
    target: 'Hoàn thiện Lệnh sản xuất, Kế hoạch Sản xuất'
  },
  {
    code: 'qc-thong-ke',
    order: 3,
    name: 'QC, Thống kê',
    target: 'Hoàn thiện dữ liệu MASTER DATA'
  },
  {
    code: 'kho-vat-tu',
    order: 4,
    name: 'Bộ phận kho Vật tư',
    target: 'Hoàn thiện dữ liệu mã vật tư đầu vào'
  },
  {
    code: 'kiem-soat-noi-bo',
    order: 5,
    name: 'Kiểm soát nội bộ',
    target: 'Kết hợp dữ liệu mã hàng, rà soát đối chiếu dữ liệu của các bộ phận.'
  },
  {
    code: 'nhan-su',
    order: 6,
    name: 'Nhân sự',
    target: 'Cập nhật đầy đủ dữ liệu PM Nhân sự'
  },
  {
    code: 'it',
    order: 7,
    name: 'Bộ phận IT',
    target: 'Lập trình theo dữ liệu Nhà máy cung cấp, phối hợp chi tiết từng bộ phận để hoàn thiện hệ thống.'
  }
] as const;

const DEPARTMENT_BY_CODE = new Map<string, NghiemThuDepartmentConfig>(
  NGHIEM_THU_DEPARTMENTS.map(dept => [dept.code, dept])
);

export const DEFAULT_NGHIEM_THU_CHECKLIST_ITEMS: readonly NghiemThuChecklistTemplateItem[] = [
  {
    ma_mau: 'kd-01',
    ma_bo_phan: 'kinh-doanh',
    thu_tu: 101,
    phan_phu: '',
    tieu_de: 'Hoàn thiện dữ liệu mã hàng các loại sản phẩm',
    mo_ta: '',
    han_hoan_thanh: NGHIEM_THU_NOTICE_INFO.hanHoanThanh
  },
  {
    ma_mau: 'qd-01',
    ma_bo_phan: 'quan-doc',
    thu_tu: 201,
    phan_phu: '',
    tieu_de: 'Hoàn thiện Lệnh sản xuất, Kế hoạch Sản xuất',
    mo_ta: '',
    han_hoan_thanh: NGHIEM_THU_NOTICE_INFO.hanHoanThanh
  },
  {
    ma_mau: 'qc-01',
    ma_bo_phan: 'qc-thong-ke',
    thu_tu: 301,
    phan_phu: '',
    tieu_de: 'Hoàn thiện dữ liệu MASTER DATA',
    mo_ta: '',
    han_hoan_thanh: NGHIEM_THU_NOTICE_INFO.hanHoanThanh
  },
  {
    ma_mau: 'kvt-01',
    ma_bo_phan: 'kho-vat-tu',
    thu_tu: 401,
    phan_phu: '',
    tieu_de: 'Hoàn thiện dữ liệu mã vật tư đầu vào',
    mo_ta: '',
    han_hoan_thanh: NGHIEM_THU_NOTICE_INFO.hanHoanThanh
  },
  {
    ma_mau: 'ksnb-01',
    ma_bo_phan: 'kiem-soat-noi-bo',
    thu_tu: 501,
    phan_phu: '',
    tieu_de: 'Kết hợp dữ liệu mã hàng, rà soát đối chiếu dữ liệu của các bộ phận.',
    mo_ta: '',
    han_hoan_thanh: NGHIEM_THU_NOTICE_INFO.hanHoanThanh
  },
  {
    ma_mau: 'ns-01',
    ma_bo_phan: 'nhan-su',
    thu_tu: 601,
    phan_phu: '',
    tieu_de: 'Cập nhật đầy đủ dữ liệu PM Nhân sự',
    mo_ta: '',
    han_hoan_thanh: NGHIEM_THU_NOTICE_INFO.hanHoanThanh
  },
  {
    ma_mau: 'it-01',
    ma_bo_phan: 'it',
    thu_tu: 701,
    phan_phu: '',
    tieu_de: 'Lập trình theo dữ liệu Nhà máy cung cấp, phối hợp chi tiết từng bộ phận để hoàn thiện hệ thống.',
    mo_ta: '',
    han_hoan_thanh: NGHIEM_THU_NOTICE_INFO.hanHoanThanh
  }
];

export function isValidIsoDate(value: string): boolean {
  const raw = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [year, month, day] = raw.split('-').map(Number);
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  return probe.getUTCFullYear() === year && probe.getUTCMonth() + 1 === month && probe.getUTCDate() === day;
}

export function todayIsoVN(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
}

export function getDepartmentConfig(code: string): NghiemThuDepartmentConfig | undefined {
  return DEPARTMENT_BY_CODE.get(String(code || '').trim());
}

export function buildSeedRecordFromTemplate(template: NghiemThuChecklistTemplateItem) {
  const dept = getDepartmentConfig(template.ma_bo_phan);
  const now = new Date().toISOString();
  return {
    ma_bo_phan: template.ma_bo_phan,
    ten_bo_phan: dept?.name || template.ma_bo_phan,
    chi_tieu_chinh: dept?.target || '',
    phan_phu: String(template.phan_phu || '').trim(),
    tieu_de: template.tieu_de,
    mo_ta: template.mo_ta,
    thu_tu: template.thu_tu,
    da_hoan_thanh: false,
    ngay_hoan_thanh: null,
    nguoi_hoan_thanh: '',
    han_hoan_thanh: template.han_hoan_thanh,
    ghi_chu: '',
    ma_mau: template.ma_mau,
    updated_at: now
  };
}

export function findMissingTemplateItems(
  existing: Array<{ ma_mau?: string | null }>
): NghiemThuChecklistTemplateItem[] {
  const existingCodes = new Set(
    existing
      .map(row => String(row?.ma_mau || '').trim())
      .filter(Boolean)
  );
  return DEFAULT_NGHIEM_THU_CHECKLIST_ITEMS.filter(item => !existingCodes.has(item.ma_mau));
}

export function normalizeChecklistItem(raw: unknown): NghiemThuChecklistItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = String(row.id || '').trim();
  const maBoPhan = String(row.ma_bo_phan || '').trim();
  const tieuDe = String(row.tieu_de || '').trim();
  if (!id || !maBoPhan || !tieuDe) return null;
  const dept = getDepartmentConfig(maBoPhan);
  const ngayHoanThanhRaw = String(row.ngay_hoan_thanh || '').slice(0, 10);
  const hanHoanThanhRaw = String(row.han_hoan_thanh || '').slice(0, 10);
  const thuTuNum = Number(row.thu_tu);
  return {
    id,
    ma_bo_phan: maBoPhan,
    ten_bo_phan: String(row.ten_bo_phan || dept?.name || maBoPhan).trim(),
    chi_tieu_chinh: String(row.chi_tieu_chinh || dept?.target || '').trim(),
    phan_phu: String(row.phan_phu || '').trim(),
    tieu_de: tieuDe,
    mo_ta: String(row.mo_ta || '').trim(),
    thu_tu: Number.isFinite(thuTuNum) ? thuTuNum : 0,
    da_hoan_thanh: Boolean(row.da_hoan_thanh),
    ngay_hoan_thanh: isValidIsoDate(ngayHoanThanhRaw) ? ngayHoanThanhRaw : '',
    nguoi_hoan_thanh: String(row.nguoi_hoan_thanh || '').trim(),
    han_hoan_thanh: isValidIsoDate(hanHoanThanhRaw) ? hanHoanThanhRaw : '',
    ghi_chu: String(row.ghi_chu || '').trim(),
    ma_mau: String(row.ma_mau || '').trim(),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || '')
  };
}

export function emptyChecklistForm(
  maBoPhan: NghiemThuDepartmentCode = 'kinh-doanh',
  phanPhu = ''
): NghiemThuChecklistFormState {
  return {
    ma_bo_phan: maBoPhan,
    phan_phu: phanPhu,
    tieu_de: '',
    mo_ta: '',
    da_hoan_thanh: false,
    ngay_hoan_thanh: '',
    nguoi_hoan_thanh: '',
    han_hoan_thanh: NGHIEM_THU_NOTICE_INFO.hanHoanThanh,
    ghi_chu: ''
  };
}

export function checklistItemToForm(item: NghiemThuChecklistItem): NghiemThuChecklistFormState {
  const dept = getDepartmentConfig(item.ma_bo_phan);
  return {
    ma_bo_phan: dept ? dept.code : 'kinh-doanh',
    phan_phu: String(item.phan_phu || '').trim(),
    tieu_de: item.tieu_de,
    mo_ta: item.mo_ta,
    da_hoan_thanh: item.da_hoan_thanh,
    ngay_hoan_thanh: item.ngay_hoan_thanh,
    nguoi_hoan_thanh: item.nguoi_hoan_thanh,
    han_hoan_thanh: item.han_hoan_thanh || NGHIEM_THU_NOTICE_INFO.hanHoanThanh,
    ghi_chu: item.ghi_chu
  };
}

export function sortChecklistItems(items: NghiemThuChecklistItem[]): NghiemThuChecklistItem[] {
  return [...items].sort((a, b) => {
    if (a.thu_tu !== b.thu_tu) return a.thu_tu - b.thu_tu;
    return String(a.created_at || '').localeCompare(String(b.created_at || ''));
  });
}

export function summarizeChecklist(items: NghiemThuChecklistItem[]): NghiemThuChecklistSummary {
  const countsByDept = new Map<NghiemThuDepartmentCode, { total: number; done: number }>();
  for (const dept of NGHIEM_THU_DEPARTMENTS) {
    countsByDept.set(dept.code, { total: 0, done: 0 });
  }

  let total = 0;
  let done = 0;
  for (const item of items) {
    total += 1;
    if (item.da_hoan_thanh) done += 1;
    const dept = getDepartmentConfig(item.ma_bo_phan);
    if (dept) {
      const bucket = countsByDept.get(dept.code)!;
      bucket.total += 1;
      if (item.da_hoan_thanh) bucket.done += 1;
    }
  }

  const departments = NGHIEM_THU_DEPARTMENTS.map(dept => {
    const bucket = countsByDept.get(dept.code) || { total: 0, done: 0 };
    const percent = bucket.total > 0 ? Math.round((bucket.done / bucket.total) * 100) : 0;
    const isComplete = bucket.total > 0 && bucket.done === bucket.total;
    return {
      code: dept.code,
      order: dept.order,
      name: dept.name,
      target: dept.target,
      total: bucket.total,
      done: bucket.done,
      percent,
      isComplete
    };
  });

  const completedDepartments = departments.filter(d => d.isComplete).length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  return {
    total,
    done,
    remaining: Math.max(0, total - done),
    percent,
    completedDepartments,
    totalDepartments: NGHIEM_THU_DEPARTMENTS.length,
    departments
  };
}

export function filterChecklistItems(
  items: NghiemThuChecklistItem[],
  filter: {
    query?: string;
    department?: string;
    departments?: readonly string[];
    status?: 'all' | 'done' | 'pending';
  }
): NghiemThuChecklistItem[] {
  const q = String(filter.query || '').trim().toLowerCase();
  const department = String(filter.department || 'all').trim();
  const selectedDeptSet = Array.isArray(filter.departments) ? new Set(filter.departments) : null;
  const status = filter.status || 'all';

  return sortChecklistItems(items).filter(item => {
    if (selectedDeptSet !== null) {
      if (!selectedDeptSet.has(item.ma_bo_phan)) return false;
    } else if (department && department !== 'all' && item.ma_bo_phan !== department) {
      return false;
    }
    if (status === 'done' && !item.da_hoan_thanh) return false;
    if (status === 'pending' && item.da_hoan_thanh) return false;
    if (!q) return true;

    const deptName = getDepartmentConfig(item.ma_bo_phan)?.name || '';
    const hay = [
      item.ten_bo_phan,
      deptName,
      item.chi_tieu_chinh,
      item.phan_phu || '',
      item.tieu_de,
      item.mo_ta,
      item.nguoi_hoan_thanh,
      item.ghi_chu,
      item.ngay_hoan_thanh,
      item.han_hoan_thanh
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

export function collectSubBranchNames(
  items: NghiemThuChecklistItem[],
  maBoPhan?: string
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of sortChecklistItems(items)) {
    if (maBoPhan && maBoPhan !== 'all' && item.ma_bo_phan !== maBoPhan) continue;
    const label = String(item.phan_phu || '').trim();
    if (!label) continue;
    const normalizedKey = label.toLocaleLowerCase('vi');
    if (seen.has(normalizedKey)) continue;
    seen.add(normalizedKey);
    result.push(label);
  }
  return result;
}

export function buildFishboneDiagramData(
  items: NghiemThuChecklistItem[],
  options?: {
    departmentFilter?: string;
    selectedDepartments?: readonly string[];
    hideEmptyBones?: boolean;
  }
): FishboneDiagramData {
  const departmentFilter = String(options?.departmentFilter || 'all').trim();
  const selectedDeptSet = Array.isArray(options?.selectedDepartments)
    ? new Set(options.selectedDepartments)
    : null;
  const hideEmptyBones = Boolean(options?.hideEmptyBones);
  const sorted = sortChecklistItems(items);

  const selectedDepts =
    selectedDeptSet !== null
      ? NGHIEM_THU_DEPARTMENTS.filter(dept => selectedDeptSet.has(dept.code))
      : departmentFilter && departmentFilter !== 'all'
        ? NGHIEM_THU_DEPARTMENTS.filter(dept => dept.code === departmentFilter)
        : NGHIEM_THU_DEPARTMENTS;

  const rawBones: Omit<FishboneMainBone, 'side'>[] = [];

  for (const dept of selectedDepts) {
    const deptItems = sorted.filter(item => item.ma_bo_phan === dept.code);
    if (hideEmptyBones && deptItems.length === 0 && (selectedDeptSet !== null || departmentFilter === 'all')) {
      continue;
    }

    const subMap = new Map<string, { label: string; isDefault: boolean; items: NghiemThuChecklistItem[] }>();
    for (const item of deptItems) {
      const rawSub = String(item.phan_phu || '').trim();
      const mapKey = rawSub ? rawSub.toLocaleLowerCase('vi') : '__default__';
      const existing = subMap.get(mapKey);
      if (existing) {
        existing.items.push(item);
      } else {
        subMap.set(mapKey, {
          label: rawSub || DEFAULT_SUB_BRANCH_LABEL,
          isDefault: !rawSub,
          items: [item]
        });
      }
    }

    const subBranches: FishboneSubBranch[] = Array.from(subMap.entries()).map(([key, group]) => {
      const total = group.items.length;
      const done = group.items.filter(item => item.da_hoan_thanh).length;
      const percent = total > 0 ? Math.round((done / total) * 100) : 0;
      return {
        key,
        label: group.label,
        isDefault: group.isDefault,
        total,
        done,
        percent,
        isComplete: total > 0 && done === total,
        items: group.items
      };
    });

    const total = deptItems.length;
    const done = deptItems.filter(item => item.da_hoan_thanh).length;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;

    rawBones.push({
      dept,
      total,
      done,
      percent,
      isComplete: total > 0 && done === total,
      subBranches
    });
  }

  const bones: FishboneMainBone[] = rawBones.map((bone, index) => ({
    ...bone,
    side: index % 2 === 0 ? 'top' : 'bottom'
  }));

  return {
    bones,
    topBones: bones.filter(bone => bone.side === 'top'),
    bottomBones: bones.filter(bone => bone.side === 'bottom')
  };
}
