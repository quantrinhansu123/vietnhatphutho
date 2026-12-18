import * as XLSX from 'xlsx';
import { formatHrDateVN, normalizeHrIsoDate } from '../features/_shared/hr';

export type StaffExcelRow = {
  code: string;
  name: string;
  branch: string;
  department: string;
  role: string;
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
  gender: string;
  birthDate: string;
  idCardIssueDate: string;
  contractNumber: string;
  address: string;
  /** Đánh dấu cột nào có mặt trong file Excel để tránh ghi đè trống dữ liệu cũ. */
  presentFields: {
    insuranceBookNumber: boolean;
    idCardNumber: boolean;
    contract: boolean;
    mtcv: boolean;
    salaryRegime: boolean;
    joinDate: boolean;
    gender: boolean;
    birthDate: boolean;
    idCardIssueDate: boolean;
    contractNumber: boolean;
    address: boolean;
  };
  rowNumber: number;
};

export type StaffExcelExportRow = {
  code: string;
  name: string;
  branch: string;
  department: string;
  role: string;
  status: string;
  region?: string;
  insuranceBookNumber?: string;
  idCardNumber?: string;
  contract?: string;
  mtcv?: string;
  salaryRegime?: string;
  joinDate?: string;
  gender?: string;
  birthDate?: string;
  idCardIssueDate?: string;
  contractNumber?: string;
  address?: string;
};

const CODE_HEADERS = ['ma nhan su', 'ma nv', 'ma nhan vien', 'ma_nhan_su', 'ma_nv', 'code'];
const NAME_HEADERS = ['ho ten', 'ten nhan su', 'nhan su', 'ten', 'name'];
const BRANCH_HEADERS = ['chi nhanh', 'chi_nhanh', 'branch', 'dia diem lam viec', 'location'];
const DEPARTMENT_HEADERS = ['phong ban', 'phong_ban', 'department'];
const ROLE_HEADERS = ['ma chuc vu', 'ma_chuc_vu', 'chuc vu', 'cong viec', 'vi tri', 'role', 'chuc_vu', 'cong_viec'];
const STATUS_HEADERS = ['trang thai', 'trang_thai', 'status'];
const USERNAME_HEADERS = ['ten dang nhap', 'ten_dang_nhap', 'username', 'login'];
const PASSWORD_HEADERS = ['mat khau', 'mat_khau', 'password'];
const REGION_HEADERS = ['khu vuc', 'khu_vuc', 'region', 'nvkd mien'];
const MACHINE_HEADERS = ['may phan cong', 'may duoc phan cong', 'may', 'machine', 'machines', 'ma may', 'may_phan_cong'];
const INSURANCE_HEADERS = ['so so bao hiem', 'so so bh', 'so so bhxh', 'so bhxh', 'so_so_bao_hiem', 'bhxh'];
const CCCD_HEADERS = ['so cccd', 'cccd', 'cmnd', 'so cmnd', 'so_cccd', 'cccd/cmnd'];
const CONTRACT_HEADERS = ['hop dong', 'hop_dong', 'loai hop dong', 'so hop dong', 'contract'];
const MTCV_HEADERS = ['mtcv', 'mo ta cong viec', 'mo_ta_cong_viec'];
const SALARY_HEADERS = ['che do luong', 'che_do_luong', 'luong', 'salary'];
const JOIN_DATE_HEADERS = ['thoi gian vao cty', 'thoi gian vao cong ty', 'ngay vao cong ty', 'ngay vao cty', 'ngay_vao_cong_ty', 'join date'];
const GENDER_HEADERS = ['gioi tinh', 'gender'];
const BIRTH_DATE_HEADERS = ['ngay sinh', 'birth date', 'birthdate'];
const ID_CARD_ISSUE_DATE_HEADERS = ['ngay cap', 'ngay cap cccd', 'ngay cap cmnd', 'id card issue date'];
const CONTRACT_NUMBER_HEADERS = ['so hdld', 'so hop dong lao dong', 'so hop dong', 'contract number'];
const ADDRESS_HEADERS = ['dia chi', 'address'];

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

/** Read the text Excel displays, then interpret slash-formatted dates as DD/MM/YYYY. */
function displayedCellText(sheet: XLSX.WorkSheet, rowIndex: number, columnIndex: number, fallback: unknown) {
  const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
  const cell = sheet[address];
  return cellToText(cell?.w ?? (cell ? XLSX.utils.format_cell(cell) : fallback));
}

function normalizeStaffExcelDate(value: string) {
  const dmy = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/.exec(value.trim());
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += year < 50 ? 2000 : 1900;
    const explicitDmy = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${String(year).padStart(4, '0')}`;
    return normalizeHrIsoDate(explicitDmy);
  }
  return normalizeHrIsoDate(value);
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

  const headerRowIndex = matrix
    .slice(0, 10)
    .findIndex(row => findColumn(row.map(normalizeHeader), NAME_HEADERS) >= 0);
  if (headerRowIndex < 0) {
    throw new Error('Không tìm thấy dòng tiêu đề có cột "Họ tên" trong file Excel.');
  }

  const headers = matrix[headerRowIndex].map(normalizeHeader);
  const nameIndex = findColumn(headers, NAME_HEADERS);

  const codeIndex = findColumn(headers, CODE_HEADERS);
  const branchIndex = findColumn(headers, BRANCH_HEADERS);
  const departmentIndex = findColumn(headers, DEPARTMENT_HEADERS);
  const roleIndex = findColumn(headers, ROLE_HEADERS);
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
  const genderIndex = findColumn(headers, GENDER_HEADERS);
  const birthDateIndex = findColumn(headers, BIRTH_DATE_HEADERS);
  const idCardIssueDateIndex = findColumn(headers, ID_CARD_ISSUE_DATE_HEADERS);
  const contractNumberIndex = findColumn(headers, CONTRACT_NUMBER_HEADERS);
  const addressIndex = findColumn(headers, ADDRESS_HEADERS);

  return matrix
    .slice(headerRowIndex + 1)
    .map((row, index) => ({
      code: codeIndex >= 0 ? cellToText(row[codeIndex]) : '',
      name: cellToText(row[nameIndex]),
      branch: branchIndex >= 0 ? cellToText(row[branchIndex]) : '',
      department: departmentIndex >= 0 ? cellToText(row[departmentIndex]) : '',
      role: roleIndex >= 0 ? cellToText(row[roleIndex]) : '',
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
      joinDate:
        joinDateIndex >= 0
          ? normalizeStaffExcelDate(displayedCellText(sheet, index + headerRowIndex + 1, joinDateIndex, row[joinDateIndex]))
          : '',
      gender: genderIndex >= 0 ? cellToText(row[genderIndex]) : '',
      birthDate:
        birthDateIndex >= 0
          ? normalizeStaffExcelDate(displayedCellText(sheet, index + headerRowIndex + 1, birthDateIndex, row[birthDateIndex]))
          : '',
      idCardIssueDate:
        idCardIssueDateIndex >= 0
          ? normalizeStaffExcelDate(displayedCellText(sheet, index + headerRowIndex + 1, idCardIssueDateIndex, row[idCardIssueDateIndex]))
          : '',
      contractNumber: contractNumberIndex >= 0 ? cellToText(row[contractNumberIndex]) : '',
      address: addressIndex >= 0 ? cellToText(row[addressIndex]) : '',
      presentFields: {
        insuranceBookNumber: insuranceIndex >= 0 && Boolean(cellToText(row[insuranceIndex])),
        idCardNumber: cccdIndex >= 0 && Boolean(cellToText(row[cccdIndex])),
        contract: contractIndex >= 0 && Boolean(cellToText(row[contractIndex])),
        mtcv: mtcvIndex >= 0 && Boolean(cellToText(row[mtcvIndex])),
        salaryRegime: salaryIndex >= 0 && Boolean(cellToText(row[salaryIndex])),
        joinDate: joinDateIndex >= 0 && Boolean(cellToText(row[joinDateIndex])),
        gender: genderIndex >= 0 && Boolean(cellToText(row[genderIndex])),
        birthDate: birthDateIndex >= 0 && Boolean(cellToText(row[birthDateIndex])),
        idCardIssueDate: idCardIssueDateIndex >= 0 && Boolean(cellToText(row[idCardIssueDateIndex])),
        contractNumber: contractNumberIndex >= 0 && Boolean(cellToText(row[contractNumberIndex])),
        address: addressIndex >= 0 && Boolean(cellToText(row[addressIndex]))
      },
      rowNumber: index + headerRowIndex + 2
    }))
    .filter(
      row =>
        row.code ||
        row.name ||
        row.branch ||
        row.department ||
        row.role ||
        row.status ||
        row.username ||
        row.password ||
        row.machines ||
        row.insuranceBookNumber ||
        row.idCardNumber ||
        row.contract ||
        row.mtcv ||
        row.salaryRegime ||
        row.joinDate ||
        row.gender ||
        row.birthDate ||
        row.idCardIssueDate ||
        row.contractNumber ||
        row.address
    );
}

export function downloadStaffExcelTemplate() {
  const worksheet = XLSX.utils.aoa_to_sheet([
    [
      'Mã NV', 'Họ tên', 'Phòng ban', 'Mã chức vụ', 'Địa Điểm làm việc', 'Ngày vào làm',
      'Giới tính', 'Ngày sinh', 'CCCD', 'Ngày cấp', 'Số BHXH', 'Số HĐLĐ', 'Địa chỉ',
      'Trạng Thái', 'NVKD miền'
    ],
    [
      'NV0001', 'Nguyễn Văn A', 'Sản xuất', 'Công nhân', 'Nhà Máy Phú Thọ', '01/03/2024',
      '', '', '', '', '', '', '', 'Đang làm', ''
    ]
  ]);
  worksheet['!cols'] = [
    { wch: 14 }, { wch: 26 }, { wch: 20 }, { wch: 22 }, { wch: 24 }, { wch: 16 },
    { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 20 },
    { wch: 30 }, { wch: 14 }, { wch: 16 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Nhan_su');
  XLSX.writeFile(workbook, 'mau-nhap-nhan-su.xlsx');
}

export function downloadStaffExcel(rows: StaffExcelExportRow[]) {
  const data = rows.map(row => ({
    'Mã NV': row.code,
    'Họ tên': row.name,
    'Phòng ban': row.department,
    'Mã chức vụ': row.role,
    'Địa Điểm làm việc': row.branch,
    'Ngày vào làm': formatHrDateVN(row.joinDate) || '',
    'Giới tính': row.gender || '',
    'Ngày sinh': formatHrDateVN(row.birthDate) || '',
    'CCCD': row.idCardNumber || '',
    'Ngày cấp': formatHrDateVN(row.idCardIssueDate) || '',
    'Số BHXH': row.insuranceBookNumber || '',
    'Số HĐLĐ': row.contractNumber || '',
    'Địa chỉ': row.address || '',
    'Trạng Thái': row.status,
    'NVKD miền': row.region || ''
  }));
  const worksheet = XLSX.utils.json_to_sheet(data);
  worksheet['!cols'] = [
    { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 20 },
    { wch: 30 }, { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 26 }, { wch: 20 },
    { wch: 22 }, { wch: 24 }, { wch: 16 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Nhan_su');
  XLSX.writeFile(workbook, 'danh-sach-nhan-su.xlsx');
}
