import * as XLSX from 'xlsx';
import { formatHrDateVN, normalizeHrIsoDate } from '../features/_shared/hr';

export type StaffExcelRow = {
  code: string;
  name: string;
  branch: string;
  department: string;
  role: string;
  shift: string;
  status: string;
  username: string;
  password: string;
  region?: string;
  /** Mã máy phân công, cách nhau bằng dấu phẩy. Trống = không giới hạn. */
  machines: string;
  insuranceBookNumber: string;
  idCardNumber: string;
  contract: string;
  mtcv: string;
  salaryRegime: string;
  joinDate: string;
  /** Đánh dấu cột nào có mặt trong file Excel để tránh ghi đè trống dữ liệu cũ. */
  presentFields: {
    insuranceBookNumber: boolean;
    idCardNumber: boolean;
    contract: boolean;
    mtcv: boolean;
    salaryRegime: boolean;
    joinDate: boolean;
  };
  rowNumber: number;
};

export type StaffExcelExportRow = {
  code: string;
  name: string;
  branch: string;
  department: string;
  role: string;
  shift: string;
  status: string;
  username: string;
  region?: string;
  machines: string;
  insuranceBookNumber?: string;
  idCardNumber?: string;
  contract?: string;
  mtcv?: string;
  salaryRegime?: string;
  joinDate?: string;
};

const CODE_HEADERS = ['ma nhan su', 'ma nv', 'ma nhan vien', 'ma_nhan_su', 'ma_nv', 'code'];
const NAME_HEADERS = ['ho ten', 'ten nhan su', 'nhan su', 'ten', 'name'];
const BRANCH_HEADERS = ['chi nhanh', 'chi_nhanh', 'branch'];
const DEPARTMENT_HEADERS = ['phong ban', 'phong_ban', 'department'];
const ROLE_HEADERS = ['chuc vu', 'cong viec', 'vi tri', 'role', 'chuc_vu', 'cong_viec'];
const SHIFT_HEADERS = ['ca lam', 'ca', 'ca_lam', 'shift'];
const STATUS_HEADERS = ['trang thai', 'trang_thai', 'status'];
const USERNAME_HEADERS = ['ten dang nhap', 'ten_dang_nhap', 'username', 'login'];
const PASSWORD_HEADERS = ['mat khau', 'mat_khau', 'password'];
const REGION_HEADERS = ['khu vuc', 'khu_vuc', 'region'];
const MACHINE_HEADERS = ['may phan cong', 'may duoc phan cong', 'may', 'machine', 'machines', 'ma may', 'may_phan_cong'];
const INSURANCE_HEADERS = ['so so bao hiem', 'so so bh', 'so so bhxh', 'so bhxh', 'so_so_bao_hiem', 'bhxh'];
const CCCD_HEADERS = ['so cccd', 'cccd', 'cmnd', 'so cmnd', 'so_cccd', 'cccd/cmnd'];
const CONTRACT_HEADERS = ['hop dong', 'hop_dong', 'loai hop dong', 'so hop dong', 'contract'];
const MTCV_HEADERS = ['mtcv', 'mo ta cong viec', 'mo_ta_cong_viec'];
const SALARY_HEADERS = ['che do luong', 'che_do_luong', 'luong', 'salary'];
const JOIN_DATE_HEADERS = ['thoi gian vao cty', 'thoi gian vao cong ty', 'ngay vao cong ty', 'ngay vao cty', 'ngay_vao_cong_ty', 'join date'];

function normalizeHeader(value: unknown) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function cellToText(value: unknown) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function findColumn(headers: string[], aliases: string[]) {
  return headers.findIndex(header => aliases.includes(header));
}

export async function parseStaffExcel(file: File): Promise<StaffExcelRow[]> {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return [];

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false
  }) as unknown[][];
  if (matrix.length === 0) return [];

  const headers = matrix[0].map(normalizeHeader);
  const nameIndex = findColumn(headers, NAME_HEADERS);
  if (nameIndex < 0) {
    throw new Error('Không tìm thấy cột "Họ tên" trong file Excel.');
  }

  const codeIndex = findColumn(headers, CODE_HEADERS);
  const branchIndex = findColumn(headers, BRANCH_HEADERS);
  const departmentIndex = findColumn(headers, DEPARTMENT_HEADERS);
  const roleIndex = findColumn(headers, ROLE_HEADERS);
  const shiftIndex = findColumn(headers, SHIFT_HEADERS);
  const statusIndex = findColumn(headers, STATUS_HEADERS);
  const usernameIndex = findColumn(headers, USERNAME_HEADERS);
  const passwordIndex = findColumn(headers, PASSWORD_HEADERS);
  const regionIndex = findColumn(headers, REGION_HEADERS);
  const machineIndex = findColumn(headers, MACHINE_HEADERS);
  const insuranceIndex = findColumn(headers, INSURANCE_HEADERS);
  const cccdIndex = findColumn(headers, CCCD_HEADERS);
  const contractIndex = findColumn(headers, CONTRACT_HEADERS);
  const mtcvIndex = findColumn(headers, MTCV_HEADERS);
  const salaryIndex = findColumn(headers, SALARY_HEADERS);
  const joinDateIndex = findColumn(headers, JOIN_DATE_HEADERS);

  return matrix
    .slice(1)
    .map((row, index) => ({
      code: codeIndex >= 0 ? cellToText(row[codeIndex]) : '',
      name: cellToText(row[nameIndex]),
      branch: branchIndex >= 0 ? cellToText(row[branchIndex]) : '',
      department: departmentIndex >= 0 ? cellToText(row[departmentIndex]) : '',
      role: roleIndex >= 0 ? cellToText(row[roleIndex]) : '',
      shift: shiftIndex >= 0 ? cellToText(row[shiftIndex]) : '',
      status: statusIndex >= 0 ? cellToText(row[statusIndex]) : '',
      username: usernameIndex >= 0 ? cellToText(row[usernameIndex]) : '',
      password: passwordIndex >= 0 ? cellToText(row[passwordIndex]) : '',
      region: regionIndex >= 0 ? cellToText(row[regionIndex]) : '',
      machines: machineIndex >= 0 ? cellToText(row[machineIndex]) : '',
      insuranceBookNumber: insuranceIndex >= 0 ? cellToText(row[insuranceIndex]) : '',
      idCardNumber: cccdIndex >= 0 ? cellToText(row[cccdIndex]) : '',
      contract: contractIndex >= 0 ? cellToText(row[contractIndex]) : '',
      mtcv: mtcvIndex >= 0 ? cellToText(row[mtcvIndex]) : '',
      salaryRegime: salaryIndex >= 0 ? cellToText(row[salaryIndex]) : '',
      joinDate: joinDateIndex >= 0 ? normalizeHrIsoDate(cellToText(row[joinDateIndex])) : '',
      presentFields: {
        insuranceBookNumber: insuranceIndex >= 0,
        idCardNumber: cccdIndex >= 0,
        contract: contractIndex >= 0,
        mtcv: mtcvIndex >= 0,
        salaryRegime: salaryIndex >= 0,
        joinDate: joinDateIndex >= 0
      },
      rowNumber: index + 2
    }))
    .filter(
      row =>
        row.code ||
        row.name ||
        row.branch ||
        row.department ||
        row.role ||
        row.shift ||
        row.status ||
        row.username ||
        row.password ||
        row.machines ||
        row.insuranceBookNumber ||
        row.idCardNumber ||
        row.contract ||
        row.mtcv ||
        row.salaryRegime ||
        row.joinDate
    );
}

export function downloadStaffExcelTemplate() {
  const worksheet = XLSX.utils.aoa_to_sheet([
    [
      'Mã nhân sự',
      'Họ tên',
      'Chi nhánh',
      'Phòng ban',
      'Chức vụ',
      'Ca làm',
      'Trạng thái',
      'Tên đăng nhập',
      'Mật khẩu',
      'Máy phân công',
      'Số sổ Bảo hiểm',
      'Số CCCD',
      'Hợp đồng',
      'MTCV',
      'Chế độ lương',
      'Thời gian vào cty'
    ],
    [
      'NV0001',
      'Nguyễn Văn A',
      'Phú Thọ',
      'Sản xuất',
      'Công nhân',
      'Ca 1',
      'Đang làm',
      'nv001',
      '123456',
      'MAY-01, MAY-02',
      '2512345678',
      '025090001234',
      'HĐ không xác định thời hạn',
      'Vận hành máy theo ca',
      'Lương cơ bản + phụ cấp ca',
      '01/03/2024'
    ]
  ]);
  worksheet['!cols'] = [
    { wch: 14 },
    { wch: 28 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 26 },
    { wch: 28 },
    { wch: 26 },
    { wch: 16 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Nhan_su');
  XLSX.writeFile(workbook, 'mau-nhap-nhan-su.xlsx');
}

export function downloadStaffExcel(rows: StaffExcelExportRow[]) {
  const data = rows.map(row => ({
    'Mã nhân sự': row.code,
    'Họ tên': row.name,
    'Chi nhánh': row.branch,
    'Phòng ban': row.department,
    'Chức vụ': row.role,
    'Ca làm': row.shift,
    'Trạng thái': row.status,
    'Tên đăng nhập': row.username,
    'Mật khẩu': '',
    'Máy phân công': row.machines,
    'Số sổ Bảo hiểm': row.insuranceBookNumber || '',
    'Số CCCD': row.idCardNumber || '',
    'Hợp đồng': row.contract || '',
    'MTCV': row.mtcv || '',
    'Chế độ lương': row.salaryRegime || '',
    'Thời gian vào cty': formatHrDateVN(row.joinDate) || ''
  }));
  const worksheet = XLSX.utils.json_to_sheet(data);
  worksheet['!cols'] = [
    { wch: 14 },
    { wch: 28 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 26 },
    { wch: 28 },
    { wch: 26 },
    { wch: 16 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Nhan_su');
  XLSX.writeFile(workbook, 'danh-sach-nhan-su.xlsx');
}
