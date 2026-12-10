export type NghiemThuImage = {
  url: string;
  public_id: string;
};

export type NghiemThuRecord = {
  id: string;
  ngay_thoi_gian: string;
  mo_ta_van_de: string;
  phuong_an_giai_quyet: string;
  ngay_hoan_thanh: string;
  anh_minh_hoa: NghiemThuImage[];
  nguoi_lap: string;
  created_at?: string;
  updated_at?: string;
};

export type NghiemThuFormState = {
  ngay: string;
  gio: string;
  mo_ta_van_de: string;
  phuong_an_giai_quyet: string;
  ngay_hoan_thanh: string;
  anh_minh_hoa: NghiemThuImage[];
  nguoi_lap: string;
};

export type NghiemThuDepartmentCode =
  | 'kinh-doanh'
  | 'quan-doc'
  | 'qc-thong-ke'
  | 'kho-vat-tu'
  | 'kiem-soat-noi-bo'
  | 'nhan-su'
  | 'it';

export type NghiemThuDepartmentConfig = {
  code: NghiemThuDepartmentCode;
  order: number;
  name: string;
  target: string;
};

export type NghiemThuChecklistTemplateItem = {
  ma_mau: string;
  ma_bo_phan: NghiemThuDepartmentCode;
  thu_tu: number;
  phan_phu?: string;
  tieu_de: string;
  mo_ta: string;
  han_hoan_thanh: string;
};

export type NghiemThuChecklistItem = {
  id: string;
  ma_bo_phan: string;
  ten_bo_phan: string;
  chi_tieu_chinh: string;
  phan_phu?: string;
  tieu_de: string;
  mo_ta: string;
  thu_tu: number;
  da_hoan_thanh: boolean;
  ngay_hoan_thanh: string;
  nguoi_hoan_thanh: string;
  han_hoan_thanh: string;
  ghi_chu: string;
  ma_mau: string;
  created_at?: string;
  updated_at?: string;
};

export type NghiemThuChecklistFormState = {
  ma_bo_phan: NghiemThuDepartmentCode;
  phan_phu: string;
  tieu_de: string;
  mo_ta: string;
  da_hoan_thanh: boolean;
  ngay_hoan_thanh: string;
  nguoi_hoan_thanh: string;
  han_hoan_thanh: string;
  ghi_chu: string;
};

export type FishboneSubBranch = {
  key: string;
  label: string;
  isDefault: boolean;
  total: number;
  done: number;
  percent: number;
  isComplete: boolean;
  items: NghiemThuChecklistItem[];
};

export type FishboneMainBone = {
  dept: NghiemThuDepartmentConfig;
  side: 'top' | 'bottom';
  total: number;
  done: number;
  percent: number;
  isComplete: boolean;
  subBranches: FishboneSubBranch[];
};

export type FishboneDiagramData = {
  bones: FishboneMainBone[];
  topBones: FishboneMainBone[];
  bottomBones: FishboneMainBone[];
};

export type NghiemThuDepartmentProgress = {
  code: NghiemThuDepartmentCode;
  order: number;
  name: string;
  target: string;
  total: number;
  done: number;
  percent: number;
  isComplete: boolean;
};

export type NghiemThuChecklistSummary = {
  total: number;
  done: number;
  remaining: number;
  percent: number;
  completedDepartments: number;
  totalDepartments: number;
  departments: NghiemThuDepartmentProgress[];
};
