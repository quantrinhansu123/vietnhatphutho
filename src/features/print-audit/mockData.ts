import type { OrderRow } from '../_shared/orderRecordHelpers';
import type { AcceptancePrintSlip } from '../../components/AcceptanceReportPrintSheet';
import type { AcceptanceReport } from '../../components/AcceptanceReportForm';
import type { MachineDowntimePrintSlip } from '../../components/MachineDowntimePrintSheet';
import type { MachineNvlPrintReport } from '../../components/MachineNvlPrintSheet';
import type { MachineRunLogPrintSlip } from '../../components/MachineRunLogPrintSheet';
import type { MixingNormRatioPrintDoc } from '../../components/MixingNormRatioPrintSheet';
import type { MixingReport } from '../../components/MixingReportForm';
import type { MixingReportPrintContext } from '../../lib/mixingReportModel';
import type { WarehouseSlipPrintData } from '../../components/WarehouseSlipPrintModal';
import type { WeighingSlipPrintData } from '../../components/WeighingSlipPrintSheet';
import type { ProductionPlanNvlPrintShiftGroup } from '../../components/ProductionPlanNvlPrintSheet';
import type { ProductQrPrintLabel } from '../../components/ProductQrPrintModal';
import type { ShiftSummaryPrintFilters } from '../../components/ControlBoardShiftSummaryPrintSheet';
import type { ControlBoardShiftSummaryRow, ShiftSummaryWarehouseMovement } from '../../utils/controlBoardShiftSummary';
import type { ShiftSetting } from '../../utils/shiftSettings';
import type { WeighingRecord } from '../../utils/weighingRecords';
import type {
  BbCuoiCaGroup,
  BbDamagedGoodsGroup,
  BbDanhGiaHaoHutGroup,
  BbDauCaGroup,
  BbInboundReportRow,
  BbMixingRatioGroup,
  BbProductionOrderGroup,
  BbWarehouseExportGroup
} from '../../utils/controlBoardBbMachineReport';
import type { StaffAssignmentRow } from '../ke-hoach-san-xuat/staffAssignmentMatrixHelpers';
import type { ProductionPlanMatrixLine } from '../ke-hoach-san-xuat/ProductionPlanMatrixPrintSheet';
import type { ProductionOrderRow, ProductionPlanQrLabel } from '../ke-hoach-san-xuat';
import type { ChiPhiBaoDuongRecord } from '../chi-phi-bao-duong/types';
import type { DotSanXuatPrintData } from '../dot-san-xuat/PrintPreviewModal';
import type { BaoCaoThangPrintData } from '../bao-cao-thang/types';
import type { ChuyenKhoPhieu } from '../chuyen-kho';
import type { DinhGiaMachineRow } from '../chi-phi-nhan-cong/DinhGiaNhanCongModal';
import type { ProductRow } from '../san-pham/types';
import type { MaterialRow } from '../kho-nvl';
import type { BaoCaoNgayHaoHutMayGroup } from '../bao-cao-ngay';
import type { BaoCaoTuanPrintInput } from '../bao-cao-tuan';
import type { SoCheDoMayPrintSheet } from '../so-che-do-may/print';
import type { SoGiaoCaMmtbRecord } from '../so-giao-ca-mmtb/types';
import type { PlasticTestRow } from '../so-test-mau-nhua/model';
import type { PhieuGiaoCaInput } from '../so-tron/printPhieuGiaoCa';

export const mockStandardOrder: OrderRow & { deliveryAddress?: string } = {
  id: 'dh-001',
  orderCode: 'DH-202611-0089',
  orderType: 'Đơn sản xuất',
  status: 'Đã duyệt',
  staffName: 'Nguyễn Văn Hùng',
  customer: 'Công ty TNHH Nhựa & Bao Bì Thăng Long',
  deliveryAddress: 'Lô B4 KCN Thụy Vân, TP. Việt Trì, Phú Thọ',
  orderDate: '2026-11-28',
  deliveryDate: '2026-12-05',
  createdAt: '2026-11-28T08:15:00Z',
  productCode: 'SP-PE-01',
  productName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
  unit: 'Tấm',
  quantity: '1850',
  note: 'Giao giờ hành chính; bọc màng co và chèn xốp pallet cẩn thận.',
  products: [
    {
      stt: 1,
      productId: 'p-01',
      productCode: 'SP-PE-01',
      productName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
      productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
      unit: 'Tấm',
      quantity: '1500',
      doLi: '2.5',
      kho: '1220',
      daiM: '2.44',
      note: 'Dán tem kiểm định QC mặt trước'
    },
    {
      stt: 2,
      productId: 'p-02',
      productCode: 'SP-PP-04',
      productName: 'Cuộn màng PP Đục 1.2mm x 1000mm x 50m',
      productionName: 'Cuộn màng PP Đục 1.2mm x 1000mm x 50m',
      unit: 'Cuộn',
      quantity: '350',
      doLi: '1.2',
      kho: '1000',
      daiM: '50',
      note: 'Lõi giấy phi 76mm'
    }
  ]
};

export const mockCutOrder: OrderRow & { deliveryAddress?: string } = {
  id: 'dh-cut-002',
  orderCode: 'DHCL-202611-0042',
  orderType: 'Đơn cắt lẻ miền Bắc',
  status: 'Đang thực hiện',
  staffName: 'Trần Thị Mai',
  customer: 'Cơ sở Bao bì Minh Phát',
  deliveryAddress: 'Cụm CN Sóc Đăng, Đoan Hùng, Phú Thọ',
  orderDate: '2026-11-29',
  deliveryDate: '2026-12-02',
  createdAt: '2026-11-29T09:00:00Z',
  productCode: 'TP-CAT-01',
  productName: 'Tấm nhựa PE Trắng 0.8mm x 600mm x 800mm',
  unit: 'Tấm',
  quantity: '3600',
  note: 'Cắt chuẩn mép không bavia; đóng gói 50 tấm/kiện.',
  products: [
    {
      stt: 1,
      productId: 'p-cut-01',
      productCode: 'TP-CAT-01',
      maAmis: 'PE-TRANG-0.8-CAT',
      productName: 'Tấm nhựa PE Trắng 0.8mm x 600mm x 800mm',
      productionName: 'Tấm nhựa PE Trắng 0.8mm x 600mm x 800mm',
      unit: 'Tấm',
      quantity: '2400',
      doLi: '0.8',
      kho: '600',
      daiM: '0.8',
      note: 'Cắt từ cuộn nguồn khổ 1250mm'
    },
    {
      stt: 2,
      productId: 'p-cut-02',
      productCode: 'TP-CAT-02',
      maAmis: 'PE-XANH-1.0-CAT',
      productName: 'Tấm nhựa PE Xanh 1.0mm x 500mm x 1000mm',
      productionName: 'Tấm nhựa PE Xanh 1.0mm x 500mm x 1000mm',
      unit: 'Tấm',
      quantity: '1200',
      doLi: '1.0',
      kho: '500',
      daiM: '1.0',
      note: 'Khách nhận tại nhà máy'
    }
  ]
};

export const mockProductCatalog: ProductRow[] = [
  {
    id: 'p-01',
    code: 'SP-PE-01',
    newCode: 'SP-PE-01',
    amisCode: 'SP-PE-01',
    name: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
    productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
    nature: 'Thành phẩm',
    group: 'Đặc',
    unit: 'Tấm',
    warehouse: 'Kho Thành Phẩm',
    totalWeight: '7.45',
    rollWidth: '1220',
    rollLength: '2.44',
    coreWeight: '0',
    bagWeight: '0',
    plasticWeight: '7.45',
    openingStock: '500',
    inbound: '620',
    outbound: '300',
    stock: '820',
    minStock: '100',
    origin: 'Việt Nam',
    description: 'Tấm PE đặc tiêu chuẩn',
    nplItems: [
      { code: 'HDPE-5502', name: 'Hạt nhựa HDPE Yuzhou 5502', amountType: 'percent', percent: 75, quantity: null, unit: '%' },
      { code: 'LLDPE-218W', name: 'Hạt nhựa LLDPE Sabic 218W', amountType: 'percent', percent: 20, quantity: null, unit: '%' },
      { code: 'MB-WHITE', name: 'Hạt màu Masterbatch Trắng 70%', amountType: 'percent', percent: 5, quantity: null, unit: '%' }
    ]
  },
  {
    id: 'p-02',
    code: 'SP-BB-01',
    newCode: 'SP-BB-01',
    amisCode: 'SP-BB-01',
    name: 'Cuộn màng PE Co 50cm x 2.2kg',
    productionName: 'Cuộn màng PE Co 50cm x 2.2kg',
    nature: 'Thành phẩm',
    group: 'BB',
    unit: 'Cuộn',
    warehouse: 'Kho Thành Phẩm',
    totalWeight: '2.20',
    rollWidth: '500',
    rollLength: '250',
    coreWeight: '0.25',
    bagWeight: '0.05',
    plasticWeight: '1.90',
    openingStock: '100',
    inbound: '420',
    outbound: '200',
    stock: '320',
    minStock: '50',
    origin: 'Việt Nam',
    description: 'Cuộn màng co máy BB',
    nplItems: [
      { code: 'LLDPE-218W', name: 'Hạt nhựa LLDPE Sabic 218W', amountType: 'percent', percent: 95, quantity: null, unit: '%' },
      { code: 'PHU-GIA-TRC', name: 'Phụ gia tăng dai', amountType: 'percent', percent: 5, quantity: null, unit: '%' },
      { code: 'LOI-76-50', name: 'Lõi giấy phi 76 x 50cm', amountType: 'quantity', percent: null, quantity: 1, unit: 'Cái' }
    ]
  }
];

export const mockMaterialCatalog: MaterialRow[] = [
  {
    id: 'm-01',
    code: 'HDPE-5502',
    name: 'Hạt nhựa HDPE Yuzhou 5502',
    productionName: 'HDPE Yuzhou 5502',
    unit: 'kg',
    warehouse: 'Kho NVL Chính',
    loaiKho: 'nvl_chinh',
    totalWeight: '25',
    plasticWeight: '25',
    bagWeight: '0',
    coreWeight: '0'
  } as MaterialRow,
  {
    id: 'm-02',
    code: 'LLDPE-218W',
    name: 'Hạt nhựa LLDPE Sabic 218W',
    productionName: 'LLDPE Sabic 218W',
    unit: 'kg',
    warehouse: 'Kho NVL Chính',
    loaiKho: 'nvl_chinh',
    totalWeight: '25',
    plasticWeight: '25',
    bagWeight: '0',
    coreWeight: '0'
  } as MaterialRow,
  {
    id: 'm-03',
    code: 'LOI-76-50',
    name: 'Lõi giấy phi 76 x 50cm',
    productionName: 'Lõi giấy 76',
    unit: 'Cái',
    warehouse: 'Kho NVL Phụ',
    loaiKho: 'nvl_phu',
    totalWeight: '0.25',
    plasticWeight: '0',
    bagWeight: '0',
    coreWeight: '0.25'
  } as MaterialRow
];

export const mockProductionOrder: ProductionOrderRow = {
  id: 'po-101',
  code: 'LSX-202611-0035',
  name: 'LSX-202611-0035',
  productCode: 'SP-PE-01',
  productName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
  productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
  quantity: '500',
  unit: 'Tấm',
  products: [
    {
      stt: 1,
      productId: 'p-01',
      productCode: 'SP-PE-01',
      productName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
      productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
      quantity: '500',
      unit: 'Tấm',
      soLuongBac: '300',
      soLuongTrung: '120',
      soLuongNam: '80',
      note: 'Kiểm tra độ phẳng mép tấm'
    }
  ],
  status: 'Đang chạy',
  customer: 'Công ty TNHH Nhựa & Bao Bì Thăng Long',
  orderRef: 'DH-202611-0089',
  startDate: '2026-11-30',
  endDate: '2026-12-02',
  createdAt: '2026-11-29T10:00:00Z',
  machine: 'MAY01',
  shift: '12C1',
  staff: 'Nguyễn Văn Toàn, Lê Văn Hưng',
  shiftLead: 'Nguyễn Văn Toàn',
  mainStaff: 'Lê Văn Hưng',
  assistantStaff: 'Vũ Đức Thịnh',
  traineeStaff: '',
  note: 'Kiểm soát chặt chẽ nhiệt độ đùn vùng 3; không để gợn sóng mép.',
  position: 'MAY01',
  priority: 1,
  personnel: []
};

export const mockProductionMaterials = [
  { code: 'HDPE-5502', name: 'Hạt nhựa HDPE Yuzhou 5502', unit: 'kg', normLabel: '75%', percent: 75, weightKg: 2793.75, proposedQuantity: 2793.75, actualQuantity: 2800 },
  { code: 'LLDPE-218W', name: 'Hạt nhựa LLDPE Sabic 218W', unit: 'kg', normLabel: '20%', percent: 20, weightKg: 745, proposedQuantity: 745, actualQuantity: 740 },
  { code: 'MB-WHITE', name: 'Hạt màu Masterbatch Trắng 70%', unit: 'kg', normLabel: '5%', percent: 5, weightKg: 186.25, proposedQuantity: 186.25, actualQuantity: 185 }
];

export const mockPlanLines: ProductionPlanMatrixLine[] = [
  {
    id: 'line-01',
    nguon: 'lenh_sx',
    code: 'LSX-202611-0035',
    name: 'LSX-202611-0035',
    position: 'MAY01',
    shift: '12C1',
    staff: 'Nguyễn Văn Toàn, Lê Văn Hưng',
    products: [
      {
        productCode: 'SP-PE-01',
        productName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
        quantity: 300,
        unit: 'Tấm',
        tongKg: 2235,
        bac: 180,
        trung: 80,
        nam: 40,
        note: 'Ưu tiên đơn Thăng Long'
      }
    ],
    danhSachPtdm: [{ ten_phieu: 'PTĐM-PE-TRANG-01' }],
    note: 'Kiểm tra nhiệt độ đùn 185°C'
  },
  {
    id: 'line-02',
    nguon: 'lenh_sx',
    code: 'LSX-202611-0036',
    name: 'LSX-202611-0036',
    position: 'MAY02',
    shift: '12C1',
    staff: 'Phạm Văn Nam',
    products: [
      {
        productCode: 'SP-PP-04',
        productName: 'Cuộn màng PP Đục 1.2mm x 1000mm',
        quantity: 180,
        unit: 'Cuộn',
        tongKg: 1620,
        bac: 180,
        trung: 0,
        nam: 0
      }
    ],
    danhSachPtdm: [{ ten_phieu: 'PTĐM-PP-DUC-02' }]
  },
  {
    id: 'line-03',
    nguon: 'ke_hoach_cv',
    congViec: 'Bảo dưỡng định kỳ trục đùn & thay lưới lọc',
    position: 'MAY03',
    shift: '12C1',
    staff: 'Vũ Đức Thịnh',
    workTasks: [
      {
        id: 'task-01',
        staff: 'Vũ Đức Thịnh',
        description: 'Vệ sinh đầu đùn và thay lưới lọc 80 mesh',
        startTime: '08:00',
        endTime: '11:30',
        note: 'Kiểm tra áp suất sau khi thay'
      }
    ],
    products: []
  }
];

export const mockStaffAssignmentRows: StaffAssignmentRow[] = [
  { key: 'sa-1', staff: 'Nguyễn Văn Toàn', shift: '12C1', machine: 'MAY01 · Máy Đặc 1', order: 'LSX-202611-0035' },
  { key: 'sa-2', staff: 'Lê Văn Hưng', shift: '12C1', machine: 'MAY01 · Máy Đặc 1', order: 'LSX-202611-0035' },
  { key: 'sa-3', staff: 'Phạm Văn Nam', shift: '12C1', machine: 'MAY02 · Máy Sóng 1', order: 'LSX-202611-0036' },
  { key: 'sa-4', staff: 'Vũ Đức Thịnh', shift: '12C1', machine: 'MAY03 · Máy Thi 1', order: 'Thay lưới lọc & bảo dưỡng trục' },
  { key: 'sa-5', staff: 'Hoàng Văn Long', shift: '12C2', machine: 'MAY01 · Máy Đặc 1', order: 'LSX-202611-0035' },
  { key: 'sa-6', staff: 'Đặng Tuấn Anh', shift: '12C2', machine: 'MAY01 · Máy Đặc 1', order: 'LSX-202611-0035' }
];

export const mockAcceptanceSlip: AcceptancePrintSlip = {
  ngay: '2026-11-30',
  ca: 'Ca 12C1',
  lan: 'Lần 1',
  gio: '17:30',
  machineLabel: 'MAY01 · Máy Đặc 1',
  lines: [
    { mat_hang: 'SP-PE-01', ten_sp: 'Tấm nhựa PE Trắng 2.5mm x 1220 x 2440', don_vi: 'Tấm', so_luong: 620 },
    { mat_hang: 'SP-PE-01', ten_sp: 'Tấm nhựa PE Trắng 2.5mm x 1220 x 2440 (Kg)', don_vi: 'kg', so_luong: 1488 }
  ]
};

export const mockDowntimeSlip: MachineDowntimePrintSlip = {
  slipCode: 'PBDM-202611-0012',
  date: '2026-11-30',
  shift: '12C1',
  machineLabel: 'MAY01 · Máy Đặc 1',
  preparedBy: 'Nguyễn Văn Toàn',
  productionOrder: 'LSX-202611-0035',
  note: 'Đã xử lý xong nhiệt độ đùn, máy hoạt động bình thường.',
  totalDowntimeMinutes: 45,
  totalRollsAffected: 2,
  lines: [
    {
      stt: 1,
      startTime: '09:15',
      restartTime: '10:00',
      downtimeMinutes: 45,
      reason: 'Cảm biến nhiệt vùng đùn số 3 chập chờn gây ngắt biến tần',
      rollsAffected: 2,
      confirmedBy: 'KTV Trần Văn Hùng',
      note: 'Thay sensor nhiệt mới'
    }
  ]
};

export const mockMachineNvlReport: MachineNvlPrintReport = {
  ngay: '2026-11-30',
  ca: '12C1',
  maMay: 'MAY01',
  tenMay: 'Máy Đặc 1',
  nhanSu: 'Nguyễn Văn Toàn, Lê Văn Hưng',
  note: 'Lượng tồn cuối ca đã kiểm đếm và ghi nhận chính xác.',
  reportKind: 'cuoi_ca',
  lines: [
    {
      stt: 1,
      maNvl: 'HDPE-5502',
      tenNvl: 'Hạt nhựa HDPE Yuzhou 5502',
      donVi: 'kg',
      loaiVatTu: 'nhua',
      trongLuongQuyDoiKg: 1,
      soLuongTonCaTruoc: 450,
      soLuongTrongMay: 120,
      soLuongTrongBonTron: 300,
      soLuongNlChuaTron: 800,
      soLuongTonNgoai: 0,
      soLuongTonDinhMuc: 1220,
      soLuongTon: 1220,
      ghiChu: 'Tồn sạch sẽ trong bao'
    },
    {
      stt: 2,
      maNvl: 'LLDPE-218W',
      tenNvl: 'Hạt nhựa LLDPE Sabic 218W',
      donVi: 'kg',
      loaiVatTu: 'nhua',
      trongLuongQuyDoiKg: 1,
      soLuongTonCaTruoc: 150,
      soLuongTrongMay: 40,
      soLuongTrongBonTron: 100,
      soLuongNlChuaTron: 250,
      soLuongTonNgoai: 0,
      soLuongTonDinhMuc: 390,
      soLuongTon: 390,
      ghiChu: 'Kiểm đếm cuối ca'
    }
  ]
};

export const mockRunLogSlip: MachineRunLogPrintSlip = {
  slipCode: 'NKCM-202611-0028',
  date: '2026-11-30',
  shift: '12C1',
  machineLabel: 'MAY01 · Máy Đặc 1',
  productionOrder: 'LSX-202611-0035',
  productCode: 'SP-PE-01',
  mainOperator: 'Nguyễn Văn Toàn',
  assistantOperator: 'Lê Văn Hưng',
  plannedRunHours: 12,
  note: 'Tốc độ duy trì ổn định; thành phẩm đạt độ bóng tiêu chuẩn.',
  totalRollsProduced: 226,
  totalDowntimeMinutes: 45,
  actualRunMinutes: 675,
  timeEfficiencyPct: 93.75,
  speedAttainmentPct: 98.5,
  productivityRollsPerHour: 20.1,
  lines: [
    { stt: 1, logTime: '07:30', temperature: 185, actualSpeed: 14.5, standardSpeed: 15.0, rollsProduced: 52, downtimeMinutes: 0, reason: '', recordedBy: 'Nguyễn Văn Toàn' },
    { stt: 2, logTime: '09:30', temperature: 184, actualSpeed: 0, standardSpeed: 15.0, rollsProduced: 0, downtimeMinutes: 45, reason: 'Chỉnh sensor nhiệt', recordedBy: 'Nguyễn Văn Toàn' },
    { stt: 3, logTime: '11:30', temperature: 186, actualSpeed: 15.2, standardSpeed: 15.0, rollsProduced: 60, downtimeMinutes: 0, reason: '', recordedBy: 'Lê Văn Hưng' },
    { stt: 4, logTime: '14:00', temperature: 185, actualSpeed: 15.0, standardSpeed: 15.0, rollsProduced: 58, downtimeMinutes: 0, reason: '', recordedBy: 'Lê Văn Hưng' },
    { stt: 5, logTime: '16:30', temperature: 185, actualSpeed: 14.8, standardSpeed: 15.0, rollsProduced: 56, downtimeMinutes: 0, reason: '', recordedBy: 'Nguyễn Văn Toàn' }
  ]
};

export const mockWarehouseExport: WarehouseSlipPrintData = {
  slipCode: 'PX-202611-0158',
  slipType: 'xuat',
  warehouseKind: 'nvl',
  slipDate: '2026-11-30',
  machine: 'MAY01 · Máy Đặc 1',
  shift: '12C1',
  recipient: 'Nguyễn Văn Toàn (Tổ Máy Đặc 1)',
  createdBy: 'Trần Văn Cường',
  warehouseLocation: 'Kho Nguyên Vật Liệu Nhà Máy Phú Thọ',
  warehouseName: 'Kho Nguyên Vật Liệu',
  reason: 'Xuất cấp NVL chạy Lệnh sản xuất LSX-202611-0035',
  productionOrderRef: 'LSX-202611-0035',
  totalAmount: 68500000,
  note: 'Xuất đúng theo định mức trộn mẻ 1.',
  lines: [
    {
      code: 'HDPE-5502',
      name: 'Hạt nhựa HDPE Yuzhou 5502',
      unit: 'kg',
      quantity: 1875,
      weightKg: 1875,
      quotaQuantity: 1875,
      unitPrice: 28000,
      lineAmount: 52500000,
      lineNote: 'Bao nguyên seal 25kg'
    },
    {
      code: 'LLDPE-218W',
      name: 'Hạt nhựa LLDPE Sabic 218W',
      unit: 'kg',
      quantity: 500,
      weightKg: 500,
      quotaQuantity: 500,
      unitPrice: 26000,
      lineAmount: 13000000,
      lineNote: 'Bao Sabic nhập khẩu'
    },
    {
      code: 'MB-WHITE',
      name: 'Hạt màu Masterbatch Trắng 70%',
      unit: 'kg',
      quantity: 125,
      weightKg: 125,
      quotaQuantity: 125,
      unitPrice: 24000,
      lineAmount: 3000000,
      lineNote: 'Cân đủ theo phiếu PTĐM'
    }
  ]
};

export const mockWarehouseImport: WarehouseSlipPrintData = {
  slipCode: 'PN-202611-0204',
  slipType: 'nhap',
  warehouseKind: 'san_pham',
  slipDate: '2026-11-30',
  deliverer: 'Nguyễn Văn Toàn (Tổ Máy Đặc 1)',
  createdBy: 'Lê Thị Mai',
  warehouseLocation: 'Kho Thành Phẩm Nhà Máy Phú Thọ',
  warehouseName: 'Kho Thành Phẩm',
  reason: 'Nhập kho thành phẩm theo ca sản xuất 12C1',
  productionOrderRef: 'LSX-202611-0035',
  totalAmount: 111600000,
  note: 'Hàng đạt chuẩn QC, pallet đóng gói nguyên vẹn.',
  lines: [
    {
      code: 'SP-PE-01',
      name: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
      unit: 'Tấm',
      quantity: 620,
      documentQuantity: 620,
      unitPrice: 180000,
      lineAmount: 111600000,
      weightKg: 4619
    }
  ]
};

const mockWeighingRows: WeighingRecord[] = [
  {
    id: 1,
    documentNo: 'PC-202611-0312',
    reportDate: '2026-11-30',
    productionDate: '2026-11-30',
    shiftName: 'Ca 12C1',
    worker1: 'Nguyễn Văn Toàn',
    worker2: 'Lê Văn Hưng',
    weigherName: 'Đỗ Thị Hạnh',
    machineName: 'MAY01 · Máy Đặc 1',
    weighNo: '1',
    weighTime: '08:15',
    productCode: 'SP-PE-01',
    productName: 'Tấm PE Trắng sữa 2.5mm',
    coreWeight: '2.40',
    shellWeight: '0.25',
    weight: '77.15',
    acceptanceStatus: 'Đạt',
    note: 'Kiện 1 (10 tấm) đạt chuẩn'
  },
  {
    id: 2,
    documentNo: 'PC-202611-0312',
    reportDate: '2026-11-30',
    productionDate: '2026-11-30',
    shiftName: 'Ca 12C1',
    worker1: 'Nguyễn Văn Toàn',
    worker2: 'Lê Văn Hưng',
    weigherName: 'Đỗ Thị Hạnh',
    machineName: 'MAY01 · Máy Đặc 1',
    weighNo: '2',
    weighTime: '09:45',
    productCode: 'SP-PE-01',
    productName: 'Tấm PE Trắng sữa 2.5mm',
    coreWeight: '2.40',
    shellWeight: '0.25',
    weight: '76.95',
    acceptanceStatus: 'Đạt',
    note: 'Kiện 2 (10 tấm) đạt chuẩn'
  }
];

export const mockWeighingData: WeighingSlipPrintData = {
  documentNo: 'PC-202611-0312',
  reportDate: '2026-11-30',
  productionDate: '2026-11-30',
  shiftName: 'Ca 12C1',
  worker1: 'Nguyễn Văn Toàn',
  worker2: 'Lê Văn Hưng',
  machineName: 'MAY01 · Máy Đặc 1',
  rows: mockWeighingRows
};

export const mockMixingNormDoc: MixingNormRatioPrintDoc = {
  tenPhieu: 'PHIẾU TỶ LỆ TRỘN VẬT TƯ ĐỊNH MỨC',
  maLenhSx: 'LSX-202611-0035',
  may: 'MAY01 · Máy Đặc 1',
  ngay: '2026-11-30',
  ca: 'Ca 12C1',
  ghiChu: 'Trộn đều trong bồn ít nhất 15 phút trước khi cấp liệu vào phễu chính.',
  products: [
    {
      ma_sp: 'SP-PE-01',
      ten_sp: 'Tấm nhựa PE Trắng 2.5mm',
      ten_san_xuat: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
      tong_trong_luong: 2500,
      dinh_luong_coi: 250,
      ghi_chu: 'Mẻ trộn chuẩn cối 250kg',
      so_lan_tron: 10,
      chi_tiet: [
        {
          ma_nvl: 'HDPE-5502',
          ten_nvl: 'Hạt nhựa HDPE Yuzhou 5502',
          ten_nvl_san_xuat: 'HDPE Yuzhou 5502',
          don_vi: 'kg',
          gia_tri: 187.5,
          khoi_luong: 187.5,
          ty_le_coi: 75,
          ty_le_tong: 75,
          tong_khoi_luong: 1875
        },
        {
          ma_nvl: 'LLDPE-218W',
          ten_nvl: 'Hạt nhựa LLDPE Sabic 218W',
          ten_nvl_san_xuat: 'LLDPE Sabic 218W',
          don_vi: 'kg',
          gia_tri: 50,
          khoi_luong: 50,
          ty_le_coi: 20,
          ty_le_tong: 20,
          tong_khoi_luong: 500
        },
        {
          ma_nvl: 'MB-WHITE',
          ten_nvl: 'Hạt màu Masterbatch Trắng 70%',
          ten_nvl_san_xuat: 'Bột màu trắng 70%',
          don_vi: 'kg',
          gia_tri: 12.5,
          khoi_luong: 12.5,
          ty_le_coi: 5,
          ty_le_tong: 5,
          tong_khoi_luong: 125
        }
      ]
    }
  ]
};

export const mockMixingReport: MixingReport = {
  id: 'mr-001',
  ca: 'Ca 12C1',
  ngay: '2026-11-30',
  gio: '06:30',
  chi_nhanh: 'Nhà máy Phú Thọ',
  ma_may: 'MAY01',
  ten_may: 'Máy Đặc 1',
  nhan_su: 'Nguyễn Văn Toàn',
  ten_bai: 'PTĐM-PE-TRANG-01',
  so_phieu: 'PT-202611-0044',
  ky_hieu: 'PT-MAY01',
  lan_thu: 1,
  so_lan: 2,
  thuc_te_su_dung: 500,
  ghi_chu: 'Mẻ trộn đều màu, độ phân tán tốt.',
  chi_tiet: [
    {
      stt: 1,
      ma_nvl: 'HDPE-5502',
      ten_vat_tu: 'Hạt nhựa HDPE Yuzhou 5502',
      don_vi: 'kg',
      lan_su_dung: {
        lan_1: [
          { id: 'r1-1', ma_nvl: 'HDPE-5502', ten_vat_tu: 'Hạt nhựa HDPE Yuzhou 5502', so_luong: 187.5, kl_thuc_te: 187.5 }
        ],
        lan_2: [
          { id: 'r1-2', ma_nvl: 'HDPE-5502', ten_vat_tu: 'Hạt nhựa HDPE Yuzhou 5502', so_luong: 187.5, kl_thuc_te: 187.5 }
        ],
        khoi_luong_me: { lan_1: 250, lan_2: 250 }
      },
      tong_nhua_tron: 375,
      kl_thuc_te: 375
    },
    {
      stt: 2,
      ma_nvl: 'LLDPE-218W',
      ten_vat_tu: 'Hạt nhựa LLDPE Sabic 218W',
      don_vi: 'kg',
      lan_su_dung: {
        lan_1: [
          { id: 'r2-1', ma_nvl: 'LLDPE-218W', ten_vat_tu: 'Hạt nhựa LLDPE Sabic 218W', so_luong: 50, kl_thuc_te: 50 }
        ],
        lan_2: [
          { id: 'r2-2', ma_nvl: 'LLDPE-218W', ten_vat_tu: 'Hạt nhựa LLDPE Sabic 218W', so_luong: 50, kl_thuc_te: 50 }
        ],
        khoi_luong_me: { lan_1: 250, lan_2: 250 }
      },
      tong_nhua_tron: 100,
      kl_thuc_te: 100
    },
    {
      stt: 3,
      ma_nvl: 'MB-WHITE',
      ten_vat_tu: 'Hạt màu Masterbatch Trắng',
      don_vi: 'kg',
      lan_su_dung: {
        lan_1: [
          { id: 'r3-1', ma_nvl: 'MB-WHITE', ten_vat_tu: 'Hạt màu Masterbatch Trắng', so_luong: 12.5, kl_thuc_te: 12.5 }
        ],
        lan_2: [
          { id: 'r3-2', ma_nvl: 'MB-WHITE', ten_vat_tu: 'Hạt màu Masterbatch Trắng', so_luong: 12.5, kl_thuc_te: 12.5 }
        ],
        khoi_luong_me: { lan_1: 250, lan_2: 250 }
      },
      tong_nhua_tron: 25,
      kl_thuc_te: 25
    }
  ]
} as any;

export const mockMixingContext: MixingReportPrintContext = {
  ngay: '2026-11-30',
  ca: 'Ca 12C1',
  maMay: 'MAY01',
  tenMay: 'Máy Đặc 1',
  nhanSu: 'Nguyễn Văn Toàn, Lê Văn Hưng'
};

export const mockPlanNvlGroups: ProductionPlanNvlPrintShiftGroup[] = [
  {
    shift: 'Ca 12C1',
    orderCount: 1,
    orderCodes: ['LSX-202611-0035'],
    lines: [
      { code: 'HDPE-5502', name: 'Hạt nhựa HDPE Yuzhou 5502', unit: 'kg', totalQuantity: 1875 },
      { code: 'LLDPE-218W', name: 'Hạt nhựa LLDPE Sabic 218W', unit: 'kg', totalQuantity: 500 },
      { code: 'MB-WHITE', name: 'Hạt màu Masterbatch Trắng 70%', unit: 'kg', totalQuantity: 125 }
    ]
  }
];

export const mockChiPhiBaoDuongRows: ChiPhiBaoDuongRecord[] = [
  {
    id: 'cp-01',
    ngay: '2026-11-15',
    thang: 11,
    nam: 2026,
    ma_may: 'MAY01',
    ten_may: 'Máy Đặc 1',
    chi_phi_sua_chua: 4500000,
    sua_chua_ghi_chu: 'Sửa cảm biến nhiệt vùng 3 & cân chỉnh biến tần',
    chi_phi_vat_tu: 8200000,
    vat_tu_ghi_chu: 'Thay cảm biến K-type và vòng bi SKF 6312',
    nguoi_lap: 'KTV Trần Văn Hùng'
  },
  {
    id: 'cp-02',
    ngay: '2026-11-22',
    thang: 11,
    nam: 2026,
    ma_may: 'MAY02',
    ten_may: 'Máy Sóng 1',
    chi_phi_sua_chua: 1500000,
    sua_chua_ghi_chu: 'Bảo dưỡng định kỳ hộp số giảm tốc',
    chi_phi_vat_tu: 3400000,
    vat_tu_ghi_chu: 'Dầu hộp số Castrol Alpha SP 220 (20 lít)',
    nguoi_lap: 'KTV Trần Văn Hùng'
  }
];

export const mockDotSanXuatData: DotSanXuatPrintData = {
  ten_dot: 'Đợt sản xuất Tấm PE tháng 11/2026',
  tu_ngay: '2026-11-01',
  den_ngay: '2026-11-30',
  ma_may: 'MAY01',
  ten_may: 'Máy Đặc 1',
  lenh_sx: [{ ma_lenh_sx: 'LSX-202611-0035', ngay_bat_dau: '2026-11-15' }],
  phieu_xuat_codes: ['PX-202611-0158'],
  tong_tl_nvl_chinh: 48500,
  tong_tien_nvl_chinh: 1358000000,
  tong_tl_nvl_phu: 2425,
  tong_tien_nvl_phu: 58200000,
  thu_hoi_phe_tl: 950,
  thu_hoi_phe_tien: 14250000,
  hao_hut_kg: 485,
  tl_chinh_thuc_te_override: null,
  so_cong_truc: 26,
  so_cong_dau_may: 52,
  so_cong_cuoi_may: 52,
  tong_chi_phi_nhan_cong: 65000000,
  ghi_chu: 'Đợt chạy đạt hiệu suất cao, tỷ lệ phế thấp hơn định mức cho phép (1.95%).',
  prev_ten_dot: 'Đợt 2 tháng 10/2026',
  prev_don_gia_chinh: 27900,
  prev_don_gia_phu: 1210,
  prev_don_gia_chinh_thuc_te: 28600,
  prev_don_gia_tong: 31200,
  prev_don_gia_nhan_cong: 1390
};

export const mockBaoCaoThangData: BaoCaoThangPrintData = {
  ten_bao_cao: 'Báo cáo tổng hợp sản xuất tháng 11/2026',
  thang: 11,
  nam: 2026,
  ma_may: 'MAY01',
  ten_may: 'Máy Đặc 1',
  so_dot: 2,
  dot_snapshot: [
    {
      id: 'dot-1',
      ten_dot: 'Đợt 1/11',
      dot_so: 1,
      tu_ngay: '2026-11-01',
      den_ngay: '2026-11-15',
      ma_may: 'MAY01',
      ten_may: 'Máy Đặc 1',
      tl_chinh: 24000,
      tien_chinh: 672000000,
      tl_phu: 1200,
      tien_phu: 28800000,
      thu_hoi_tl: 450,
      thu_hoi_tien: 6750000,
      hao_hut_kg: 240,
      tl_thuc_te: 23310,
      so_cong: 64,
      tong_chi_phi_nhan_cong: 32000000,
      don_gia_tong: 31150,
      bq_vt_nhan_cong: 30200
    },
    {
      id: 'dot-2',
      ten_dot: 'Đợt 2/11',
      dot_so: 2,
      tu_ngay: '2026-11-16',
      den_ngay: '2026-11-30',
      ma_may: 'MAY01',
      ten_may: 'Máy Đặc 1',
      tl_chinh: 24500,
      tien_chinh: 686000000,
      tl_phu: 1225,
      tien_phu: 29400000,
      thu_hoi_tl: 500,
      thu_hoi_tien: 7500000,
      hao_hut_kg: 245,
      tl_thuc_te: 23755,
      so_cong: 66,
      tong_chi_phi_nhan_cong: 33000000,
      don_gia_tong: 31210,
      bq_vt_nhan_cong: 30250
    }
  ],
  tong_tl_nvl_chinh: 48500,
  tong_tien_nvl_chinh: 1358000000,
  tong_tl_nvl_phu: 2425,
  tong_tien_nvl_phu: 58200000,
  thu_hoi_phe_tl: 950,
  thu_hoi_phe_tien: 14250000,
  hao_hut_kg: 485,
  tl_chinh_thuc_te: 47065,
  gia_vt_tt_hao_hut: null,
  chenh_lech_hao_hut: null,
  ti_le_hao_hut: null,
  so_cong_truc: 26,
  so_cong_dau_may: 52,
  so_cong_cuoi_may: 52,
  tong_chi_phi_nhan_cong: 65000000,
  ghi_chu: 'Báo cáo tổng hợp số liệu vận hành và tiêu hao vật tư tháng 11.',
  nguoi_lap: 'Kế toán Nguyễn Thị Hằng',
  prev_ten: 'Tháng 10/2026',
  prev_don_gia_chinh: 27900,
  prev_don_gia_phu: 1210,
  prev_don_gia_chinh_thuc_te: 28600,
  prev_don_gia_tong: 31200,
  prev_don_gia_nhan_cong: 1390
};

export const mockQrLabels: ProductQrPrintLabel[] = [
  {
    key: 'qr-01',
    payload: 'VNPT|SP-PE-01|20261130|0001',
    productCode: 'SP-PE-01',
    productName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
    itemLabel: 'Mã thành phẩm',
    quantity: 10,
    unit: 'Tấm'
  },
  {
    key: 'qr-02',
    payload: 'VNPT|SP-PP-04|20261130|0002',
    productCode: 'SP-PP-04',
    productName: 'Cuộn màng PP Đục 1.2mm x 1000mm x 50m',
    itemLabel: 'Mã thành phẩm',
    quantity: 1,
    unit: 'Cuộn'
  },
  {
    key: 'qr-03',
    payload: 'VNPT|HDPE-5502|20261130|0003',
    productCode: 'HDPE-5502',
    productName: 'Hạt nhựa HDPE Yuzhou 5502 (Bao 25kg)',
    itemLabel: 'Mã NVL',
    quantity: 25,
    unit: 'kg'
  },
  {
    key: 'qr-04',
    payload: 'VNPT|LLDPE-218W|20261130|0004',
    productCode: 'LLDPE-218W',
    productName: 'Hạt nhựa LLDPE Sabic 218W (Bao 25kg)',
    itemLabel: 'Mã NVL',
    quantity: 25,
    unit: 'kg'
  }
];

export const mockPlanQrLabels: ProductionPlanQrLabel[] = [
  {
    id: 'pqr-1',
    qrPayload: 'SP-PE-01_3011260001',
    displayCode: 'SP-PE-01',
    displayName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
    orderCode: 'LSX-202611-0035',
    quantity: 1,
    shift: 'Ca 12C1',
    staff: 'Nguyễn Văn Toàn',
    productionDate: '30/11/2026'
  },
  {
    id: 'pqr-2',
    qrPayload: 'SP-PE-01_3011260002',
    displayCode: 'SP-PE-01',
    displayName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
    orderCode: 'LSX-202611-0035',
    quantity: 1,
    shift: 'Ca 12C1',
    staff: 'Lê Văn Hưng',
    productionDate: '30/11/2026'
  },
  {
    id: 'pqr-3',
    qrPayload: 'SP-PP-04_3011260001',
    displayCode: 'SP-PP-04',
    displayName: 'Cuộn màng PP Đục 1.2mm x 1000mm x 50m',
    orderCode: 'LSX-202611-0036',
    quantity: 1,
    shift: 'Ca 12C1',
    staff: 'Phạm Văn Nam',
    productionDate: '30/11/2026'
  }
];

export const mockChuyenKhoPhieu: ChuyenKhoPhieu = {
  id: 'ck-01',
  ma_phieu: 'CK-202611-0019',
  ngay: '2026-11-30',
  trang_thai: 'hoan_thanh',
  kho_nguon: 'Kho NVL Chính',
  kho_dich: 'Kho NVL Sản Xuất (Xưởng 1)',
  ma_phieu_xuat: 'PX-CK-0019',
  ma_phieu_nhap: 'PN-CK-0019',
  ma_phieu_xuat_huy: null,
  ma_phieu_nhap_huy: null,
  nguoi_thuc_hien: 'Trần Văn Cường',
  nguoi_lap: 'Lê Thị Mai',
  ghi_chu: 'Chuyển hạt nhựa phục vụ ca chạy đêm 12C2 Máy Đặc 1.',
  chi_tiet: [
    {
      ma_sp: 'HDPE-5502',
      ten_sp: 'Hạt nhựa HDPE Yuzhou 5502',
      don_vi: 'Bao (25kg)',
      nhom_vthh: 'NVL Chính',
      so_luong: 40,
      kg_mot_sp: 25,
      m2_mot_sp: null,
      m_dai_mot_sp: null
    },
    {
      ma_sp: 'LLDPE-218W',
      ten_sp: 'Hạt nhựa LLDPE Sabic 218W',
      don_vi: 'Bao (25kg)',
      nhom_vthh: 'NVL Chính',
      so_luong: 16,
      kg_mot_sp: 25,
      m2_mot_sp: null,
      m_dai_mot_sp: null
    }
  ]
};

export const mockDinhGiaNhanCongProps = {
  title: 'BÁO CÁO ĐỊNH GIÁ NHÂN CÔNG THÁNG 11/2026',
  colCur: 'Tháng 11/2026',
  colPrev: 'Tháng 10/2026',
  scopeCur: 'tháng 11/2026',
  scopePrev: 'tháng 10/2026',
  projectLine: 'DỰ ÁN: SẢN XUẤT NHỰA NHÀ MÁY PHÚ THỌ',
  meta: [
    { label: 'Kỳ so sánh', value: 'Tháng 11/2026 vs Tháng 10/2026' },
    { label: 'Đơn vị lập', value: 'Phòng Kế toán & Sản xuất' }
  ],
  rows: [
    {
      code: 'MAY01',
      name: 'Máy Đặc 1',
      costCur: 65000000,
      costPrev: 62000000,
      qtyCur: 47065,
      donGiaCur: 1381,
      donGiaPrev: 1410,
      diff: -29,
      impact: -1364885
    },
    {
      code: 'MAY02',
      name: 'Máy Sóng 1',
      costCur: 54000000,
      costPrev: 49500000,
      qtyCur: 36000,
      donGiaCur: 1500,
      donGiaPrev: 1450,
      diff: 50,
      impact: 1800000
    }
  ] satisfies DinhGiaMachineRow[]
};

export const mockShiftSummaryProps: {
  rows: ControlBoardShiftSummaryRow[];
  filters: ShiftSummaryPrintFilters;
  phanTichDanhGiaMap: Record<string, string>;
  warehouseMovements: ShiftSummaryWarehouseMovement[];
  shiftSettings: ShiftSetting[];
} = {
  filters: {
    dateFrom: '2026-11-30',
    dateTo: '2026-11-30',
    shiftLabel: 'Ca 12C1',
    staffLabel: 'Nguyễn Văn Toàn, Lê Văn Hưng',
    machineLabel: 'MAYBB1 · Máy Bao Bì 1'
  },
  phanTichDanhGiaMap: {
    '2026-11-30|12C1': 'Nhựa thực dùng đạt 99.1% so với định mức; hao hụt màng nằm trong giới hạn cho phép.'
  },
  shiftSettings: [],
  warehouseMovements: [
    {
      id: 'wm-1',
      slipCode: 'PX-202611-0160',
      slipDate: '2026-11-30',
      shift: '12C1',
      slipType: 'xuat',
      warehouseKind: 'nvl',
      itemCode: 'LLDPE-218W',
      itemName: 'Hạt nhựa LLDPE Sabic 218W',
      unit: 'kg',
      quantity: 920,
      unitPrice: 26000,
      createdBy: 'Trần Văn Cường',
      reason: 'LSX-BB-012'
    }
  ],
  rows: [
    {
      key: '2026-11-30|12C1',
      ngay: '2026-11-30',
      ca: '12C1',
      slHang: 420,
      khoiLuongHang: 924,
      slHangThucTe: 420,
      khoiLuongHangThucTe: 924,
      khoiLuongNhuaTp: 798,
      hangHong: 18.5,
      hangHongNhua: 15.2,
      hangHongMang: 3.3,
      khoiLuongNpl: 920,
      khoiLuongMangXuat: 45,
      khoiLuongLoiXuatKho: 105,
      khoiLuongTuiXuatKho: 21,
      khoiLuongLoi: 105,
      khoiLuongMang: 45,
      tonDauCa: 240,
      tonDauCaNhua: 200,
      tonDauCaMang: 20,
      tonDauCaLoi: 15,
      tonDauCaTui: 5,
      tonCuoiCa: 310,
      tonCuoiCaNhua: 270,
      tonCuoiCaMang: 22,
      tonCuoiCaLoi: 14,
      tonCuoiCaTui: 4,
      tongNhuaThucDung: 850,
      tongMangThucDung: 43,
      loiThucDung: 106,
      tuiThucDung: 22,
      tongThucDung: 1021,
      tongVatLieu: 1091,
      chenhLech: 52,
      tongTrongLuongXuatKho: 1091,
      tongTrongLuongTonDauCa: 240,
      tongTrongLuongTonCuoiCa: 310,
      slDatThucTeNhapKho: 420,
      tlNhuaTpNhapKho: 798,
      tlMangTpNhapKho: 38,
      tlTuiBaoBiNhapKho: 21,
      tlLoiTpNhapKho: 105,
      tongTpNhapKho: 962,
      tlNhuaKhongMangLoiHong: 8.4,
      tlNhuaCucDauNongLoiHong: 3.8,
      tlNhuaDinhMangLoiHong: 3.0,
      tlMangLoiHong: 3.3,
      soCuonLoiDinhHangHong: 4,
      tongTrongLuongLoiHong: 18.5,
      tongTrongLuongNhapKho: 980.5,
      chenhLechTrongLuongNhapXuat: -40.5,
      tiLeChenhLechTrongLuong: -4.13,
      tiLeLoiHongDinhMuc: 2.5,
      tiLeLoiHong: 1.89,
      lechLoiHongVsDinhMuc: -0.61,
      giaTriLoLaiNhua: -52,
      giaTriLoLaiMang: 5
    }
  ]
};

const mockBbOrderGroup: BbProductionOrderGroup = {
  groupKey: 'LSX-BB-012|2026-11-30|12C1',
  orderCode: 'LSX-BB-012',
  ngay: '2026-11-30',
  startDate: '2026-11-30',
  machine: 'MAYBB1 · Máy Bao Bì 1',
  shift: '12C1',
  shiftLabel: 'Ca 12C1',
  staffMain: 'Nguyễn Văn Toàn',
  staffAssistant: 'Lê Văn Hưng',
  staffSupport: 'Vũ Đức Thịnh',
  lineCount: 1,
  quantity: 420,
  totalNormKg: 924,
  unit: 'Cuộn',
  normKgPerUnit: 2.2,
  lines: [
    {
      key: 'bb-line-1',
      ngay: '2026-11-30',
      orderCode: 'LSX-BB-012',
      machine: 'MAYBB1 · Máy Bao Bì 1',
      startDate: '2026-11-30',
      shift: '12C1',
      shiftLabel: 'Ca 12C1',
      staffMain: 'Nguyễn Văn Toàn',
      staffAssistant: 'Lê Văn Hưng',
      staffSupport: 'Vũ Đức Thịnh',
      productCode: 'SP-BB-01',
      productName: 'Cuộn màng PE Co 50cm x 2.2kg',
      unit: 'Cuộn',
      quantity: 420,
      normKgPerUnit: 2.2,
      totalNormKg: 924
    }
  ]
};

const mockBbExportGroups: BbWarehouseExportGroup[] = [
  {
    groupKey: mockBbOrderGroup.groupKey,
    orderCode: 'LSX-BB-012',
    ngay: '2026-11-30',
    shift: '12C1',
    shiftLabel: 'Ca 12C1',
    machine: 'MAYBB1 · Máy Bao Bì 1',
    lineCount: 2,
    quantity: 1025,
    totalNormWeightKg: 903,
    totalWeightKg: 1025,
    unmatchedCount: 0,
    productGroups: [],
    lines: [
      {
        key: 'exp-1',
        slipLineKey: 'PX-0160|1',
        ngay: '2026-11-30',
        shift: '12C1',
        shiftLabel: 'Ca 12C1',
        orderCode: 'LSX-BB-012',
        machine: 'MAYBB1 · Máy Bao Bì 1',
        slipCode: 'PX-202611-0160',
        itemCode: 'LLDPE-218W',
        itemName: 'Hạt nhựa LLDPE Sabic 218W',
        unit: 'kg',
        quantity: 920,
        normQuantity: 798,
        normWeightKg: 798,
        materialNorm: null,
        weightKg: 920,
        weightFormula: null,
        matchedByOrder: true,
        balanceDetail: null
      },
      {
        key: 'exp-2',
        slipLineKey: 'PX-0160|2',
        ngay: '2026-11-30',
        shift: '12C1',
        shiftLabel: 'Ca 12C1',
        orderCode: 'LSX-BB-012',
        machine: 'MAYBB1 · Máy Bao Bì 1',
        slipCode: 'PX-202611-0160',
        itemCode: 'LOI-76-50',
        itemName: 'Lõi giấy phi 76 x 50cm',
        unit: 'Cái',
        quantity: 420,
        normQuantity: 420,
        normWeightKg: 105,
        materialNorm: null,
        weightKg: 105,
        weightFormula: null,
        matchedByOrder: true,
        balanceDetail: null
      }
    ]
  }
];

const mockBbDauCaGroups: BbDauCaGroup[] = [
  {
    groupKey: mockBbOrderGroup.groupKey,
    orderCode: 'LSX-BB-012',
    ngay: '2026-11-30',
    shift: '12C1',
    shiftLabel: 'Ca 12C1',
    machine: 'MAYBB1 · Máy Bao Bì 1',
    lineCount: 1,
    productCount: 1,
    totalWeightKg: 200,
    materialLines: [],
    lines: [
      {
        key: 'dc-1',
        ngay: '2026-11-30',
        shift: '12C1',
        shiftLabel: 'Ca 12C1',
        orderCode: 'LSX-BB-012',
        machine: 'MAYBB1 · Máy Bao Bì 1',
        reportId: 'dau-1',
        itemCode: 'LLDPE-218W',
        itemName: 'Hạt nhựa LLDPE Sabic 218W',
        unit: 'kg',
        quantity: 200,
        weightKg: 200
      }
    ]
  }
];

const mockBbCuoiCaGroups: BbCuoiCaGroup[] = [
  {
    groupKey: mockBbOrderGroup.groupKey,
    orderCode: 'LSX-BB-012',
    ngay: '2026-11-30',
    shift: '12C1',
    shiftLabel: 'Ca 12C1',
    machine: 'MAYBB1 · Máy Bao Bì 1',
    lineCount: 1,
    totalWeightKg: 270,
    lines: [
      {
        key: 'cc-1',
        ngay: '2026-11-30',
        shift: '12C1',
        shiftLabel: 'Ca 12C1',
        orderCode: 'LSX-BB-012',
        machine: 'MAYBB1 · Máy Bao Bì 1',
        reportId: 'cuoi-1',
        itemCode: 'LLDPE-218W',
        itemName: 'Hạt nhựa LLDPE Sabic 218W',
        unit: 'kg',
        quantity: 270,
        weightKg: 270
      }
    ]
  }
];

const mockBbDamagedGroups: BbDamagedGoodsGroup[] = [
  {
    groupKey: mockBbOrderGroup.groupKey,
    orderCode: 'LSX-BB-012',
    ngay: '2026-11-30',
    shift: '12C1',
    shiftLabel: 'Ca 12C1',
    machine: 'MAYBB1 · Máy Bao Bì 1',
    lineCount: 1,
    totalWeightKg: 15.2,
    lines: [
      {
        key: 'dmg-1',
        ngay: '2026-11-30',
        shift: '12C1',
        shiftLabel: 'Ca 12C1',
        orderCode: 'LSX-BB-012',
        machine: 'MAYBB1 · Máy Bao Bì 1',
        documentNo: 'HH-001',
        productCode: 'SP-BB-01',
        productName: 'Cuộn màng PE Co 50cm x 2.2kg',
        materialCode: 'LLDPE-218W',
        materialName: 'Hạt nhựa LLDPE Sabic 218W',
        unit: 'kg',
        weightKg: 15.2,
        matchedByOrder: true
      }
    ]
  }
];

const mockBbMixingGroups: BbMixingRatioGroup[] = [
  {
    groupKey: mockBbOrderGroup.groupKey,
    orderCode: 'LSX-BB-012',
    ngay: '2026-11-30',
    shift: '12C1',
    shiftLabel: 'Ca 12C1',
    machine: 'MAYBB1 · Máy Bao Bì 1',
    lineCount: 1,
    lines: [
      {
        key: 'mix-1',
        ngay: '2026-11-30',
        shift: '12C1',
        shiftLabel: 'Ca 12C1',
        orderCode: 'LSX-BB-012',
        machine: 'MAYBB1 · Máy Bao Bì 1',
        materialCode: 'LLDPE-218W',
        materialName: 'Hạt nhựa LLDPE Sabic 218W',
        tiLeDinhMucPercent: 95,
        tiLeThucTeTbPercent: 94.8,
        batchCount: 4,
        totalKlThucTe: 850
      }
    ]
  }
];

const mockBbDanhGiaGroups: BbDanhGiaHaoHutGroup[] = [
  {
    groupKey: mockBbOrderGroup.groupKey,
    orderCode: 'LSX-BB-012',
    ngay: '2026-11-30',
    shift: '12C1',
    shiftLabel: 'Ca 12C1',
    machine: 'MAYBB1 · Máy Bao Bì 1',
    tongNhuaThucXuat: 850,
    tongNhuaDinhMuc: 798,
    tiLeNhuaThucXuatVsDinhMuc: 106.52,
    giaTriHaoHutNhuaKg: 52,
    giaTriHaoHutNhua: 1352000,
    tongMangThucXuat: 43,
    tongMangDinhMuc: 38,
    tiLeMangThucXuatVsDinhMuc: 113.16,
    giaTriHaoHutMangKg: 5,
    giaTriHaoHutMang: 210000,
    tiLeLoiHong: 1.89,
    tiLeLoiHongDinhMuc: 2.5,
    lechLoiHongVsDinhMuc: -0.61,
    soLuongNhuaLoiHong: 15.2,
    giaTriNhuaLoiHong: 395200,
    soLuongMangLoiHong: 3.3,
    giaTriMangLoiHong: 138600,
    soLuongLoiLoiHong: 0,
    giaTriLoiLoiHong: 0,
    tongGiaTriHaoHutLoiHong: 2095800
  }
];

const mockBbInboundRows: BbInboundReportRow[] = [
  {
    key: 'inb-1',
    ngay: '2026-11-30',
    shift: '12C1',
    shiftLabel: 'Ca 12C1',
    orderCode: 'LSX-BB-012',
    machine: 'MAYBB1 · Máy Bao Bì 1',
    acceptedRolls: 420,
    mixedPlasticKg: 850,
    finishedGoodsInboundKg: 924
  }
];

const mockBbAcceptanceReports: AcceptanceReport[] = [
  {
    id: 'acc-bb-1',
    ngay: '2026-11-30',
    ca: '12C1',
    lan: '1',
    gio: '17:30',
    ma_may: 'MAYBB1',
    ten_may: 'Máy Bao Bì 1',
    mat_hang: 'SP-BB-01',
    ten_sp: 'Cuộn màng PE Co 50cm x 2.2kg',
    don_vi: 'Cuộn',
    so_luong: 420,
    hinh_anh: ''
  }
];

export const mockControlBoardBbMachineProps = {
  orderGroups: [mockBbOrderGroup],
  exportGroups: mockBbExportGroups,
  dauCaGroups: mockBbDauCaGroups,
  cuoiCaGroups: mockBbCuoiCaGroups,
  damagedGroups: mockBbDamagedGroups,
  mixingGroups: mockBbMixingGroups,
  danhGiaGroups: mockBbDanhGiaGroups,
  inboundRows: mockBbInboundRows,
  acceptanceReports: mockBbAcceptanceReports,
  products: mockProductCatalog,
  materials: mockMaterialCatalog,
  phanTichMap: {
    [mockBbOrderGroup.groupKey]: 'Sản lượng cuộn đạt 100% kế hoạch; hao hụt nhựa phát sinh do chạy khởi động lại đầu ca.'
  },
  noteByOrder: {
    [mockBbOrderGroup.groupKey]: 'Đã đối soát số liệu cân nhập kho và báo cáo kiểm tồn cuối ca ngày 30/11/2026.'
  }
};

export const mockLichLamViecSchedule = {
  ngay: '2026-11-30',
  ca_list: [
    { ten_cai_dat: 'Ca 12C1', ma_cai_dat: '12C1', khung_gio: '06:00 - 18:00' },
    { ten_cai_dat: 'Ca 12C2', ma_cai_dat: '12C2', khung_gio: '18:00 - 06:00' }
  ],
  may_list: [
    { id: '1', ma_may: 'MAY01', ten_may: 'Máy Đặc 1' },
    { id: '2', ma_may: 'MAY02', ten_may: 'Máy Sóng 1' },
    { id: '3', ma_may: 'MAY03', ten_may: 'Máy Thi 1' }
  ],
  may_list_hien_thi: [
    { id: '1', ma_may: 'MAY01', ten_may: 'Máy Đặc 1' },
    { id: '2', ma_may: 'MAY02', ten_may: 'Máy Sóng 1' },
    { id: '3', ma_may: 'MAY03', ten_may: 'Máy Thi 1' }
  ],
  lich: [
    {
      khungGio: '06:00 - 18:00',
      tenCa: 'Ca 12C1',
      maCa: '12C1',
      machines: [
        {
          maMay: 'MAY01',
          tenMay: 'Máy Đặc 1',
          nhanSu: [
            { name: 'Nguyễn Văn Toàn', maNhanSu: 'NV01', vaiTro: 'Trưởng ca', batDau: '06:00', ketThuc: '18:00' },
            { name: 'Lê Văn Hưng', maNhanSu: 'NV02', vaiTro: 'Chính máy', batDau: '06:00', ketThuc: '18:00' }
          ]
        },
        {
          maMay: 'MAY02',
          tenMay: 'Máy Sóng 1',
          nhanSu: [{ name: 'Phạm Văn Nam', maNhanSu: 'NV03', vaiTro: 'Chính máy', batDau: '06:00', ketThuc: '18:00' }]
        },
        {
          maMay: 'MAY03',
          tenMay: 'Máy Thi 1',
          nhanSu: [{ name: 'Vũ Đức Thịnh', maNhanSu: 'NV04', vaiTro: 'Kỹ thuật', batDau: '08:00', ketThuc: '17:00' }]
        }
      ]
    },
    {
      khungGio: '18:00 - 06:00',
      tenCa: 'Ca 12C2',
      maCa: '12C2',
      machines: [
        {
          maMay: 'MAY01',
          tenMay: 'Máy Đặc 1',
          nhanSu: [
            { name: 'Hoàng Văn Long', maNhanSu: 'NV05', vaiTro: 'Trưởng ca', batDau: '18:00', ketThuc: '06:00' },
            { name: 'Đặng Tuấn Anh', maNhanSu: 'NV06', vaiTro: 'Phụ máy', batDau: '18:00', ketThuc: '06:00' }
          ]
        },
        { maMay: 'MAY02', tenMay: 'Máy Sóng 1', nhanSu: [] },
        { maMay: 'MAY03', tenMay: 'Máy Thi 1', nhanSu: [] }
      ]
    }
  ],
  ghi_chu_chi_tiet: [
    {
      id: 'gcn-1',
      ngay_lam_viec: '2026-11-30',
      ma_may: 'MAY01',
      may: 'Máy Đặc 1',
      ca_lam_viec: 'Ca 12C1',
      ghi_chu: 'Ưu tiên chạy xong đơn Thăng Long trước 16:00'
    }
  ],
  ghi_chu_chung: {
    id: 'gcc-1',
    ngay_lam_viec: '2026-11-30',
    ghi_chu: 'Toàn bộ công nhân mặc đầy đủ BHLĐ; bàn giao máy và kiểm tra nhiệt độ đầu ca trước khi vận hành.'
  }
};

export const mockBaoCaoNgayData = {
  ngay: '2026-11-30',
  tpRows: [
    { ma_hang: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440', so_luong: 620, trong_luong: 4619 },
    { ma_hang: 'Cuộn màng PP Đục 1.2mm x 1000mm', so_luong: 180, trong_luong: 1620 }
  ],
  pheRows: [
    { loai_phe: 'Phế đầu nòng + bavia mép', so_luong: 42.5, dot: 'Đợt 2/11' },
    { loai_phe: 'Tấm lỗi xước bề mặt', so_luong: 18.0, dot: 'Đợt 2/11' }
  ],
  vtRows: [
    { ten_nvl: 'Hạt nhựa HDPE Yuzhou 5502', ton_dau_ngay: 1450, nhap_vt: 3500, ton_trong_ngay: 1220, hao_hut: 12.5 },
    { ten_nvl: 'Hạt nhựa LLDPE Sabic 218W', ton_dau_ngay: 620, nhap_vt: 1200, ton_trong_ngay: 480, hao_hut: 6.2 }
  ],
  ghiChu: 'Sản lượng ca ngày ổn định; phế đã gom đóng bao về khu tái chế.'
};

export const mockBaoCaoNgayHaoHutData: {
  ngay: string;
  groups: BaoCaoNgayHaoHutMayGroup[];
  haoHutGhiChu: string;
} = {
  ngay: '2026-11-30',
  groups: [
    {
      ma_may: 'MAY01',
      ten_may: 'Máy Đặc 1',
      muc_tieu: '600 tấm (~4.470 kg)/ca',
      rows: [
        {
          ca: '12C1',
          truong_ca: 'Nguyễn Văn Toàn',
          truong_ca_options: ['Nguyễn Văn Toàn'],
          hao_hut_am: '12.5',
          tp_dat: '4619',
          phe_kg: '42.5',
          ghi_chep: ['Dừng 45 phút xử lý cảm biến nhiệt vùng 3'],
          danh_gia: 'Đạt'
        },
        {
          ca: '12C2',
          truong_ca: 'Hoàng Văn Long',
          truong_ca_options: ['Hoàng Văn Long'],
          hao_hut_am: '9.8',
          tp_dat: '4580',
          phe_kg: '35.0',
          ghi_chep: ['Máy chạy ổn định cả ca'],
          danh_gia: 'Đạt'
        }
      ]
    }
  ],
  haoHutGhiChu: 'Hao hụt âm toàn xưởng nằm trong định mức cho phép (< 0.5%).'
};

export const mockBaoCaoTuanInput: BaoCaoTuanPrintInput = {
  tuan: '48',
  tuNgayVN: '24/11/2026',
  denNgayVN: '30/11/2026',
  thang: '11/2026',
  tenMayHienThi: 'Xưởng Đùn Nhựa Phú Thọ',
  maMay: 'XUONG1',
  nguoiThucHien: 'Nguyễn Văn Toàn',
  tongVatTu: '42.580 kg',
  thanhPhamMang: '18.420 kg',
  thanhPhamKhongMang: '22.890 kg',
  chiTieuTb: '6.885 kg/ngày',
  munCua: '145 kg',
  soNgaySx: '6 ngày',
  nxSanLuong: 'Đạt 102% kế hoạch tuần; đơn Thăng Long và Minh Phát giao đúng tiến độ.',
  pheBatBuoc: '410 kg',
  tiLePheBatBuoc: '0,96%',
  pheTrongSx: '285 kg',
  tiLePheTrongSx: '0,67%',
  haoHut: '180 kg',
  nxHangHong: 'Giảm 0,2% so với tuần 47 nhờ hiệu chỉnh bộ điều nhiệt.',
  soCongNhan: '18 người',
  tongNgayCong: '108 công',
  gioTangCa: '42 giờ',
  nxNhanSu: 'Nhân sự đi làm đầy đủ, kỷ luật bàn giao ca nghiêm túc.',
  mayRows: [
    { key: 'may-1', may: 'Máy Đặc 1', soNgayHoatDong: '6', soNgayKhongHoatDong: '0', lyDo: '—', luuY: 'Theo dõi sensor vùng 3' },
    { key: 'may-2', may: 'Máy Sóng 1', soNgayHoatDong: '5', soNgayKhongHoatDong: '1', lyDo: 'Bảo dưỡng hộp số ngày CN', luuY: 'Vận hành bình thường' }
  ],
  suCoRows: [
    { key: 'sc-1', suCo: 'Chập chờn cảm biến nhiệt vùng 3 (Máy Đặc 1)', giaiPhap: 'Thay mới cảm biến K-type và kiểm tra dây dẫn' }
  ],
  soCbDuocDaoTao: 3,
  daoTaoRows: [
    { key: 'dt-1', tenNhanVien: 'Đặng Tuấn Anh', noiDung: 'Vận hành máy đùn tấm & kiểm soát dung sai độ dày' }
  ],
  daoTaoTuHoc: 'Đọc quy trình an toàn vận hành cầu trục nâng khuôn.',
  phoiHopRows: [
    { key: 'ph-1', matXich: 'Kho NVL', thuanLoi: 'Cấp hạt nhựa HDPE đúng tiến độ đầu ca', khoKhan: 'Không' },
    { key: 'ph-2', matXich: 'Phòng QC', thuanLoi: 'Nghiệm thu từng lô nhanh, phản hồi kịp thời', khoKhan: 'Không' }
  ],
  diemRows: [
    { key: 'd-1', donVi: 'Tổ Máy Đặc 1', hdcv: '9.5', tuanThu5S: '9.0', ghiChep: '9.5', noiQuy: '10', hieuSuat: '9.5' },
    { key: 'd-2', donVi: 'Tổ Máy Sóng 1', hdcv: '9.0', tuanThu5S: '9.0', ghiChep: '9.0', noiQuy: '9.5', hieuSuat: '9.0' }
  ],
  caiTien: 'Lắp bổ sung khay hứng bavia tại đầu cắt giúp giảm 15% thời gian vệ sinh cuối ca.',
  ngayKy: '30',
  thangKy: '11',
  namKy: '2026',
  nguoiKy: 'Nguyễn Văn Toàn'
};

export const mockVehicleExpensesProps = {
  filters: {
    fromDate: '2026-11-01',
    toDate: '2026-11-30',
    vehicle: '19C-145.68',
    staff: 'Nguyễn Văn Bính'
  },
  rows: [
    {
      id: 've-1',
      ngay_gio: '2026-11-28T07:30:00',
      loai_chi_phi: 'Nhiên liệu',
      ten_chi_phi: 'Đổ dầu Diesel 0.05S (Cây xăng Việt Trì)',
      so_luong: 120,
      so_tien: 21500,
      xe_id: 'xe-1',
      bien_so_xe: '19C-145.68',
      ma_nhan_su: 'LX01',
      nhan_vien_phu_trach: 'Nguyễn Văn Bính',
      hoa_don_url: '',
      hoa_don_public_id: '',
      ghi_chu: 'Chuyến giao KCN Quế Võ'
    },
    {
      id: 've-2',
      ngay_gio: '2026-11-29T13:15:00',
      loai_chi_phi: 'Cầu đường',
      ten_chi_phi: 'Vé cao tốc Nội Bài - Lào Cai + QL18',
      so_luong: 2,
      so_tien: 185000,
      xe_id: 'xe-1',
      bien_so_xe: '19C-145.68',
      ma_nhan_su: 'LX01',
      nhan_vien_phu_trach: 'Nguyễn Văn Bính',
      hoa_don_url: '',
      hoa_don_public_id: '',
      ghi_chu: 'Lượt đi & về đơn Thăng Long'
    }
  ]
};

export const mockVehicleKmProps = {
  filters: {
    fromDate: '2026-11-25',
    toDate: '2026-11-30',
    vehicle: '19C-145.68',
    driver: 'Nguyễn Văn Bính'
  },
  rows: [
    {
      id: 'km-1',
      ten_lai_xe: 'Nguyễn Văn Bính',
      ma_nhan_su: 'LX01',
      xe_id: 'xe-1',
      bien_so_xe: '19C-145.68',
      ngay_gio_di: '2026-11-28T06:45:00',
      ngay_gio_ve: '2026-11-28T16:20:00',
      loai_km: 'Giao hàng Bắc Ninh',
      so_km_di: 124580,
      so_km_ve: 124815,
      tong_km: 235,
      anh_url: '',
      anh_public_id: '',
      ghi_chu: 'Giao đủ 450 tấm PE đúng giờ'
    },
    {
      id: 'km-2',
      ten_lai_xe: 'Nguyễn Văn Bính',
      ma_nhan_su: 'LX01',
      xe_id: 'xe-1',
      bien_so_xe: '19C-145.68',
      ngay_gio_di: '2026-11-30T07:10:00',
      ngay_gio_ve: '2026-11-30T11:40:00',
      loai_km: 'Giao nội tỉnh Phú Thọ',
      so_km_di: 124815,
      so_km_ve: 124872,
      tong_km: 57,
      anh_url: '',
      anh_public_id: '',
      ghi_chu: 'Đơn Minh Phát - Đoan Hùng'
    }
  ]
};

export const mockSoCheDoMaySheet: SoCheDoMayPrintSheet = {
  thang: 11,
  nam: 2026,
  mayLabel: 'Máy Đặc 1 (MAY01)',
  days: 30,
  cells: {
    '0_Ca 1_1': 'v',
    '0_Ca 2_1': 'v',
    '0_Ca 3_1': 'v',
    '1_Ca 1_1': 'v',
    '1_Ca 2_2': 'x',
    '2_Ca 1_5': 'v',
    '3_Ca 1_10': 'v',
    '4_Ca 2_15': 'v'
  },
  handover: {
    '1': { ban_giao: 'Nguyễn Văn Toàn', nhan: 'Lê Văn Hưng' },
    '5': { ban_giao: 'Hoàng Văn Long', nhan: 'Phạm Văn Nam' },
    '15': { ban_giao: 'Nguyễn Văn Toàn', nhan: 'Đặng Tuấn Anh' }
  },
  notes: [
    {
      tu: '2026-11-05',
      den: '2026-11-06',
      mayText: 'Máy Đặc 1',
      noi_dung: 'Bảo dưỡng hộp số và kiểm tra cảm biến nhiệt vùng 3',
      span: { tu: 5, den: 6 }
    }
  ],
  areas: [
    'Phễu cấp liệu & vít đùn',
    'Gia nhiệt & đầu khuôn',
    'Cụm cán & làm nguội',
    'Máy kéo & dao cắt tấm'
  ],
  cas: ['Ca 1', 'Ca 2', 'Ca 3']
};

export const mockSoGiaoCaMmtbRecord: SoGiaoCaMmtbRecord = {
  id: 'sgc-01',
  chi_nhanh: 'Nhà máy Phú Thọ',
  ngay: '2026-11-30',
  ma_may: 'MAY01',
  ten_may: 'Máy Đặc 1',
  ca: 'Ca 12C1',
  ma_lenh_sx: 'LSX-202611-0035',
  ten_san_pham: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
  quy_cach: '2.5mm x 1220mm x 2440mm',
  truong_ca: 'Nguyễn Văn Toàn',
  nguoi_kiem_tra: 'KTV Trần Văn Hùng',
  dong_tieu_chuan: {
    noi_dung: 'Tiêu chuẩn chuẩn PE 2.5mm',
    toc_do_bom: '45 Hz',
    toc_do_lo: '15.0 m/ph',
    do_day: '2.50',
    chieu_rong: '1220',
    chieu_dai: '2440',
    thay_mang: { '9': '180', '10': '185', '11': '190', '12': '185', '13': '182', '14': '180', '15': '178', '16': '175', '17': '175' },
    khu_khuon: { '18': '185', '19': '185', '20': '185', '21': '188', '22': '188', '23': '185', '24': '185', '25': '185' },
    lo_ep_quang: { tren: '85', giua: '90', duoi: '88' },
    ghi_chu: 'Chạy theo thông số chuẩn'
  },
  bang_che_do_chay: [
    {
      key: 'row-1',
      stt: 1,
      thoi_gian_kiem_tra: '07:30',
      toc_do_bom: '45',
      toc_do_lo: '15.2',
      do_day: '2.50',
      chieu_rong: '1220',
      chieu_dai: '2440',
      thay_mang_note: 'Đạt chuẩn',
      thay_mang: { '9': '180', '10': '185', '11': '190', '12': '185', '13': '182' },
      khu_khuon: { '18': '185', '19': '185', '20': '186', '21': '188' },
      lo_ep_quang: { tren: '85', giua: '90', duoi: '88' },
      ghi_chu: 'Nhiệt ổn định'
    },
    {
      key: 'row-2',
      stt: 2,
      thoi_gian_kiem_tra: '13:30',
      toc_do_bom: '46',
      toc_do_lo: '15.0',
      do_day: '2.48',
      chieu_rong: '1220',
      chieu_dai: '2440',
      thay_mang_note: 'Đạt chuẩn',
      thay_mang: { '9': '181', '10': '186', '11': '190', '12': '185', '13': '183' },
      khu_khuon: { '18': '185', '19': '186', '20': '186', '21': '188' },
      lo_ep_quang: { tren: '86', giua: '90', duoi: '88' },
      ghi_chu: 'Bề mặt phẳng mịn'
    }
  ],
  bang_san_pham: [
    {
      key: 'sp-1',
      stt: 1,
      gio_kiem_tra: '08:00',
      mau_sac: 'Trắng sữa đạt',
      do_day: '2.50',
      chieu_rong: '1220',
      chieu_dai: '2440',
      trong_luong: '7.45',
      so_seri: '001 - 150',
      ket_qua: 'Đạt'
    },
    {
      key: 'sp-2',
      stt: 2,
      gio_kiem_tra: '14:00',
      mau_sac: 'Trắng sữa đạt',
      do_day: '2.49',
      chieu_rong: '1220',
      chieu_dai: '2440',
      trong_luong: '7.44',
      so_seri: '151 - 300',
      ket_qua: 'Đạt'
    }
  ],
  ghi_chu_tieu_chuan_sp: 'Bàn giao ca 12C2 tiếp tục chạy hết đơn Thăng Long.',
  chu_ky: {
    truong_ca: 'Nguyễn Văn Toàn',
    nguoi_kiem_tra: 'KTV Trần Văn Hùng'
  }
};

export const mockSoTestMauNhuaRows: PlasticTestRow[] = [
  {
    material_id: 'm-01',
    ma_npl: 'HDPE-5502',
    ten_npl: 'Hạt nhựa HDPE Yuzhou 5502',
    may_ep_mau: 'Đạt (bóng, không bọt)',
    may_va_dap: '18.5 kJ/m2',
    chi_so_mi: '0.35 g/10min',
    ket_luan: 'Đạt tiêu chuẩn nhập kho',
    nguoi_thuc_hien: 'KTV Hoàng Lan'
  },
  {
    material_id: 'm-02',
    ma_npl: 'LLDPE-218W',
    ten_npl: 'Hạt nhựa LLDPE Sabic 218W',
    may_ep_mau: 'Đạt (trong, dẻo đều)',
    may_va_dap: '21.0 kJ/m2',
    chi_so_mi: '2.00 g/10min',
    ket_luan: 'Đạt tiêu chuẩn sản xuất',
    nguoi_thuc_hien: 'KTV Hoàng Lan'
  }
];

export const mockPhieuGiaoCaSoTronInput: PhieuGiaoCaInput = {
  header: {
    tieuDeMay: 'MÁY ĐẶC 1',
    kyHieu: 'BM-SX-08',
    lanBanHanh: '02',
    ngayHieuLuc: '01/01/2026',
    gioTu: '06:00',
    gioDen: '18:00',
    ngay: '2026-11-30',
    soPhieu: 'PGC-202611-0088',
    nguoiThucHien: 'Nguyễn Văn Toàn',
    tenMay: 'Máy Đặc 1 (MAY01)'
  },
  vatTu: [
    {
      key: 'vt-1',
      ma_nvl: 'HDPE-5502',
      ten_nvl: 'Hạt nhựa HDPE Yuzhou 5502',
      ten_nvl_sx: 'HDPE Yuzhou 5502',
      dvt: 'kg',
      dinh_muc: '75%',
      ton_dau_ca: 450,
      lay_trong_kho: 1500,
      lan: ['187.5', '187.5', '187.5', '187.5', '187.5', '', '', '', '', ''],
      tong_su_dung: 937.5,
      ton_cuoi_ca: 1012.5
    },
    {
      key: 'vt-2',
      ma_nvl: 'LLDPE-218W',
      ten_nvl: 'Hạt nhựa LLDPE Sabic 218W',
      ten_nvl_sx: 'LLDPE Sabic 218W',
      dvt: 'kg',
      dinh_muc: '20%',
      ton_dau_ca: 150,
      lay_trong_kho: 400,
      lan: ['50', '50', '50', '50', '50', '', '', '', '', ''],
      tong_su_dung: 250,
      ton_cuoi_ca: 300
    }
  ],
  giaoCaNote: 'Đã bàn giao đủ nguyên liệu còn trong phễu và bồn trộn cho ca 12C2.',
  thanhPham: [
    {
      key: 'tp-1',
      ma_sp: 'SP-PE-01',
      ten_sp: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
      dinh_muc: '7.45 kg/tấm',
      lan_1: '200',
      lan_2: '210',
      lan_3: '210',
      so_luong: 620,
      trong_luong: 4619,
      ghi_chu: 'Đạt chuẩn QC'
    }
  ],
  hangLoi: [
    { key: 'hl-1', ten_loi: 'Bavia đầu tấm & nhựa khởi động', dvt: 'kg', so_luong: 42.5 }
  ],
  suCoLuuY: 'Dừng máy 45 phút lúc 09:15 - 10:00 để thay cảm biến nhiệt vùng 3; phế phát sinh 12kg.',
  chuKy: {
    thuKhoVatTu: 'Trần Văn Cường',
    truongCa: 'Nguyễn Văn Toàn',
    thuKhoThanhPham: 'Lê Thị Mai',
    keHoachSanXuat: 'Phạm Minh Đức'
  }
};
