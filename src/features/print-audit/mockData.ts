import type { OrderRow } from '../_shared/orderRecordHelpers';
import type { AcceptancePrintSlip } from '../../components/AcceptanceReportPrintSheet';
import type { MachineDowntimePrintSlip } from '../../components/MachineDowntimePrintSheet';
import type { MachineNvlPrintReport } from '../../components/MachineNvlPrintSheet';
import type { MachineRunLogPrintSlip } from '../../components/MachineRunLogPrintSheet';
import type { MixingNormRatioPrintDoc } from '../../components/MixingNormRatioPrintSheet';
import type { MixingReport } from '../../components/MixingReportForm';
import type { MixingReportPrintContext } from '../../lib/mixingReportModel';
import type { WarehouseSlipPrintData } from '../../components/WarehouseSlipPrintModal';
import type { WeighingSlipPrintData } from '../../components/WeighingSlipPrintSheet';
import type { ProductionPlanNvlPrintShiftGroup } from '../../components/ProductionPlanNvlPrintSheet';
import type { StaffAssignmentRow } from '../ke-hoach-san-xuat/staffAssignmentMatrixHelpers';
import type { ProductionPlanMatrixLine } from '../ke-hoach-san-xuat/ProductionPlanMatrixPrintSheet';
import type { ChiPhiBaoDuongRecord } from '../chi-phi-bao-duong/types';
import type { DotSanXuatPrintData } from '../dot-san-xuat/PrintPreviewModal';
import type { BaoCaoThangPrintData } from '../bao-cao-thang/types';
import type { ProductQrPrintLabel } from '../../components/ProductQrPrintModal';

export const mockStandardOrder: OrderRow = {
  id: 'dh-001',
  orderCode: 'DH-202611-0089',
  customerName: 'Công ty TNHH Nhựa & Bao Bì Thăng Long',
  deliveryAddress: 'Lô B4 KCN Thụy Vân, TP. Việt Trì, Phú Thọ',
  orderDate: '2026-11-28',
  deliveryDate: '2026-12-05',
  orderType: 'Đơn bán buôn',
  status: 'Đã duyệt',
  staffName: 'Nguyễn Văn Hùng',
  note: 'Giao giờ hành chính; bọc màng co và chèn xốp pallet cẩn thận.',
  products: [
    {
      productId: 'p-01',
      productCode: 'SP-PE-01',
      productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
      unit: 'Tấm',
      quantity: 1500,
      doLi: '2.5',
      kho: '1220',
      daiM: '2.44',
      note: 'Dán tem kiểm định QC mặt trước'
    },
    {
      productId: 'p-02',
      productCode: 'SP-PP-04',
      productionName: 'Cuộn màng PP Đục 1.2mm x 1000mm x 50m',
      unit: 'Cuộn',
      quantity: 350,
      doLi: '1.2',
      kho: '1000',
      daiM: '50',
      note: 'Lõi giấy phi 76mm'
    }
  ]
};

export const mockCutOrder: OrderRow = {
  id: 'dh-cut-002',
  orderCode: 'DHCL-202611-0042',
  customerName: 'Cơ sở Bao bì Minh Phát',
  deliveryAddress: 'Cụm CN Sóc Đăng, Đoan Hùng, Phú Thọ',
  orderDate: '2026-11-29',
  deliveryDate: '2026-12-02',
  orderType: 'Đơn cắt lẻ',
  status: 'Đang thực hiện',
  staffName: 'Trần Thị Mai',
  note: 'Cắt chuẩn mép không bavia; đóng gói 50 tấm/kiện.',
  products: [
    {
      productId: 'p-cut-01',
      productCode: 'TP-CAT-01',
      maAmis: 'PE-TRANG-0.8-CAT',
      productionName: 'Tấm nhựa PE Trắng 0.8mm x 600mm x 800mm',
      unit: 'Tấm',
      quantity: 2400,
      kho: '600',
      daiM: '0.8',
      note: 'Cắt từ cuộn nguồn khổ 1250mm'
    },
    {
      productId: 'p-cut-02',
      productCode: 'TP-CAT-02',
      maAmis: 'PE-XANH-1.0-CAT',
      productionName: 'Tấm nhựa PE Xanh 1.0mm x 500mm x 1000mm',
      unit: 'Tấm',
      quantity: 1200,
      kho: '500',
      daiM: '1.0',
      note: 'Khách nhận tại nhà máy'
    }
  ]
};

export const mockProductionOrder = {
  id: 'po-101',
  orderCode: 'LSX-202611-0035',
  startDate: '2026-11-30',
  endDate: '2026-12-02',
  machine: 'MAY01',
  shift: '12C1, 12C2',
  quantity: 2500,
  unit: 'Tấm',
  productCode: 'SP-PE-01',
  productName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
  productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
  status: 'Đang chạy',
  orderRef: 'DH-202611-0089',
  staff: 'Nguyễn Văn Toàn, Lê Văn Hưng',
  note: 'Kiểm soát chặt chẽ nhiệt độ đùn vùng 3; không để gợn sóng mép.',
  products: [
    {
      productId: 'p-01',
      productCode: 'SP-PE-01',
      productName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
      productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220mm x 2440mm',
      quantity: 2500,
      unit: 'Tấm',
      slsxBac: 1500,
      slsxTrung: 600,
      slsxNam: 400
    }
  ]
};

export const mockProductionMaterials = [
  { code: 'NVL-PE-HDPE', name: 'Hạt nhựa HDPE Yuzhou 5502', unit: 'kg', normLabel: '75%', percent: 75, weightKg: 1875, proposedQuantity: 1875 },
  { code: 'NVL-PE-LLDPE', name: 'Hạt nhựa LLDPE Sabic 218W', unit: 'kg', normLabel: '20%', percent: 20, weightKg: 500, proposedQuantity: 500 },
  { code: 'NVL-MB-WHITE', name: 'Hạt màu Masterbatch Trắng 70%', unit: 'kg', normLabel: '5%', percent: 5, weightKg: 125, proposedQuantity: 125 }
];

export const mockPlanLines: ProductionPlanMatrixLine[] = [
  {
    id: 'line-01',
    nguon: 'lenh_sx',
    code: 'LSX-0035',
    name: 'LSX-0035',
    position: 'MAY01',
    shift: '12C1',
    staff: 'Nguyễn Văn Toàn, Lê Văn Hưng',
    products: [
      {
        productCode: 'SP-PE-01',
        productName: 'Tấm nhựa PE 2.5mm x 1220 x 2440',
        quantity: 1200,
        unit: 'Tấm',
        tongKg: 2880,
        bac: 800,
        trung: 400,
        nam: 0,
        note: 'Ưu tiên đơn Thăng Long'
      }
    ],
    danhSachPtdm: [{ ten_phieu: 'PTĐM-PE-TRANG-01' }],
    note: 'Kiểm tra nhiệt độ đùn 185°C'
  },
  {
    id: 'line-02',
    nguon: 'lenh_sx',
    code: 'LSX-0036',
    name: 'LSX-0036',
    position: 'MAY02',
    shift: '12C1',
    staff: 'Phạm Văn Nam',
    products: [
      {
        productCode: 'SP-PP-04',
        productName: 'Màng PP Đục 1.2mm x 1000mm',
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
  {
    timeFrame: '06:00 - 18:00',
    shift: '12C1',
    mayCells: [
      {
        machineName: 'MAY01',
        isWorkPlan: false,
        workName: '',
        orderCode: 'LSX-0035',
        staffNames: ['Nguyễn Văn Toàn', 'Lê Văn Hưng'],
        products: [{ productCode: 'SP-PE-01', productName: 'Tấm PE 2.5mm', quantity: '1200', unit: 'Tấm' }]
      },
      {
        machineName: 'MAY02',
        isWorkPlan: false,
        workName: '',
        orderCode: 'LSX-0036',
        staffNames: ['Phạm Văn Nam'],
        products: [{ productCode: 'SP-PP-04', productName: 'Màng PP 1.2mm', quantity: '180', unit: 'Cuộn' }]
      },
      {
        machineName: 'MAY03',
        isWorkPlan: true,
        workName: 'Thay lưới lọc & bảo dưỡng trục',
        orderCode: '',
        workTime: '08:00 - 11:30',
        staffNames: ['Vũ Đức Thịnh'],
        products: []
      }
    ]
  },
  {
    timeFrame: '18:00 - 06:00',
    shift: '12C2',
    mayCells: [
      {
        machineName: 'MAY01',
        isWorkPlan: false,
        workName: '',
        orderCode: 'LSX-0035',
        staffNames: ['Hoàng Văn Long', 'Đặng Tuấn Anh'],
        products: [{ productCode: 'SP-PE-01', productName: 'Tấm PE 2.5mm', quantity: '1300', unit: 'Tấm' }]
      }
    ]
  }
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
  totalRollsAffected: 0,
  lines: [
    {
      stt: 1,
      startTime: '09:15',
      restartTime: '10:00',
      downtimeMinutes: 45,
      reason: 'Cảm biến nhiệt vùng đùn số 3 chập chờn gây ngắt biến tần',
      rollsAffected: 0,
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
      loaiVatTu: 'chinh',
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
      loaiVatTu: 'chinh',
      trongLuongQuyDoiKg: 1,
      soLuongTonCaTruoc: 150,
      soLuongTrongMay: 40,
      soLuongTrongBonTron: 100,
      soLuongNlChuaTron: 250,
      soLuongTonNgoai: 0,
      soLuongTonDinhMuc: 390,
      soLuongTon: 390,
      ghiChu: ''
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
  totalRollsProduced: 620,
  totalDowntimeMinutes: 45,
  actualRunMinutes: 675,
  timeEfficiencyPct: 93.75,
  speedAttainmentPct: 98.5,
  productivityRollsPerHour: 55.1,
  lines: [
    { stt: 1, logTime: '07:30', temperature: 185, actualSpeed: 14.5, standardSpeed: 15.0, rollsProduced: 52, downtimeMinutes: 0, reason: '', recordedBy: 'NVT' },
    { stt: 2, logTime: '09:30', temperature: 184, actualSpeed: 0, standardSpeed: 15.0, rollsProduced: 0, downtimeMinutes: 45, reason: 'Chỉnh sensor nhiệt', recordedBy: 'NVT' },
    { stt: 3, logTime: '11:30', temperature: 186, actualSpeed: 15.2, standardSpeed: 15.0, rollsProduced: 60, downtimeMinutes: 0, reason: '', recordedBy: 'NVT' },
    { stt: 4, logTime: '14:00', temperature: 185, actualSpeed: 15.0, standardSpeed: 15.0, rollsProduced: 58, downtimeMinutes: 0, reason: '', recordedBy: 'NVT' },
    { stt: 5, logTime: '16:30', temperature: 185, actualSpeed: 14.8, standardSpeed: 15.0, rollsProduced: 56, downtimeMinutes: 0, reason: '', recordedBy: 'NVT' }
  ]
};

export const mockWarehouseExport: WarehouseSlipPrintData = {
  slipCode: 'PX-202611-0158',
  slipType: 'xuat',
  warehouseKind: 'nvl',
  slipDate: '2026-11-30',
  receiver: 'Tổ sản xuất Máy Đặc 1',
  warehouseLocation: 'Kho Nguyên Vật Liệu Nhà Máy Phú Thọ',
  reason: 'Xuất cấp NVL chạy Lệnh sản xuất LSX-202611-0035',
  productionOrderRef: 'LSX-202611-0035',
  totalAmount: 68500000,
  note: 'Xuất đúng theo định mức trộn mẻ 1.',
  lines: [
    { code: 'HDPE-5502', name: 'Hạt nhựa HDPE Yuzhou 5502', unit: 'kg', quantity: 1875, unitPrice: 28000, lineAmount: 52500000 },
    { code: 'LLDPE-218W', name: 'Hạt nhựa LLDPE Sabic 218W', unit: 'kg', quantity: 500, unitPrice: 26000, lineAmount: 13000000 },
    { code: 'MB-WHITE', name: 'Hạt màu Masterbatch Trắng 70%', unit: 'kg', quantity: 125, unitPrice: 24000, lineAmount: 3000000 }
  ]
};

export const mockWarehouseImport: WarehouseSlipPrintData = {
  slipCode: 'PN-202611-0204',
  slipType: 'nhap',
  warehouseKind: 'san_pham',
  slipDate: '2026-11-30',
  deliverer: 'Tổ sản xuất Máy Đặc 1',
  warehouseLocation: 'Kho Thành Phẩm Nhà Máy Phú Thọ',
  reason: 'Nhập kho thành phẩm theo ca sản xuất 12C1',
  productionOrderRef: 'LSX-202611-0035',
  totalAmount: 111600000,
  note: 'Hàng đạt chuẩn QC, pallet đóng gói nguyên vẹn.',
  lines: [
    { code: 'SP-PE-01', name: 'Tấm nhựa PE Trắng 2.5mm x 1220 x 2440', unit: 'Tấm', quantity: 620, unitPrice: 180000, lineAmount: 111600000, weightKg: 1488 }
  ]
};

export const mockWeighingData: WeighingSlipPrintData = {
  documentNo: 'PC-202611-0312',
  reportDate: '2026-11-30',
  productionDate: '2026-11-30',
  shiftName: '12C1',
  worker1: 'Nguyễn Văn Toàn',
  worker2: 'Lê Văn Hưng',
  machineName: 'MAY01 · Máy Đặc 1',
  rows: [
    {
      id: 1,
      so_phieu: 'PC-0312-01',
      ma_sp: 'SP-PE-01',
      ten_sp: 'Tấm PE Trắng 2.5mm',
      tl_tru_bi: '2.40',
      tl_tong: '26.40',
      so_luong: '10',
      dvt: 'Tấm',
      tl_nhua: '24.00',
      tl_mang: '0',
      don_gia: 28000,
      thanh_tien: 672000,
      thoi_gian: '08:15',
      ghi_chu: 'Kiện 1 đạt chuẩn'
    },
    {
      id: 2,
      so_phieu: 'PC-0312-02',
      ma_sp: 'SP-PE-01',
      ten_sp: 'Tấm PE Trắng 2.5mm',
      tl_tru_bi: '2.40',
      tl_tong: '26.35',
      so_luong: '10',
      dvt: 'Tấm',
      tl_nhua: '23.95',
      tl_mang: '0',
      don_gia: 28000,
      thanh_tien: 670600,
      thoi_gian: '09:45',
      ghi_chu: 'Kiện 2'
    }
  ] as any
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
      chi_tiet: [
        { ma_nvl: 'HDPE-5502', ten_nvl: 'Hạt nhựa HDPE Yuzhou 5502', ty_le: 75, khoi_luong: 187.5, don_vi: 'kg' },
        { ma_nvl: 'LLDPE-218W', ten_nvl: 'Hạt nhựa LLDPE Sabic 218W', ty_le: 20, khoi_luong: 50.0, don_vi: 'kg' },
        { ma_nvl: 'MB-WHITE', ten_nvl: 'Hạt màu Masterbatch Trắng', ty_le: 5, khoi_luong: 12.5, don_vi: 'kg' }
      ]
    } as any
  ]
};

export const mockMixingReport: any = {
  id: 'mr-001',
  ca: '12C1',
  ngay: '2026-11-30',
  gio: '06:30',
  chi_nhanh: 'Nhà máy Phú Thọ',
  ma_may: 'MAY01',
  ten_may: 'Máy Đặc 1',
  nhan_su: 'Nguyễn Văn Toàn',
  so_phieu: 'PT-202611-0044',
  ky_hieu: 'PT-MAY01',
  lan_thu: 1,
  so_lan: 1,
  thuc_te_su_dung: 250,
  ghi_chu: 'Mẻ trộn đều màu, độ phân tán tốt.',
  chi_tiet: [
    {
      stt: 1,
      ma_nvl: 'HDPE-5502',
      ten_vat_tu: 'Hạt nhựa HDPE Yuzhou 5502',
      don_vi: 'kg',
      lan_su_dung: {
        lan_1: [
          { ma_nvl: 'HDPE-5502', ten_vat_tu: 'Hạt nhựa HDPE Yuzhou 5502', so_luong: 187.5, kl_thuc_te: 187.5 }
        ],
        khoi_luong_me: { lan_1: 250 }
      },
      tong_nhua_tron: 187.5,
      kl_thuc_te: 187.5
    },
    {
      stt: 2,
      ma_nvl: 'LLDPE-218W',
      ten_vat_tu: 'Hạt nhựa LLDPE Sabic 218W',
      don_vi: 'kg',
      lan_su_dung: {
        lan_1: [
          { ma_nvl: 'LLDPE-218W', ten_vat_tu: 'Hạt nhựa LLDPE Sabic 218W', so_luong: 50.0, kl_thuc_te: 50.0 }
        ],
        khoi_luong_me: { lan_1: 250 }
      },
      tong_nhua_tron: 50.0,
      kl_thuc_te: 50.0
    },
    {
      stt: 3,
      ma_nvl: 'MB-WHITE',
      ten_vat_tu: 'Hạt màu Masterbatch Trắng',
      don_vi: 'kg',
      lan_su_dung: {
        lan_1: [
          { ma_nvl: 'MB-WHITE', ten_vat_tu: 'Hạt màu Masterbatch Trắng', so_luong: 12.5, kl_thuc_te: 12.5 }
        ],
        khoi_luong_me: { lan_1: 250 }
      },
      tong_nhua_tron: 12.5,
      kl_thuc_te: 12.5
    }
  ]
};

export const mockMixingContext: MixingReportPrintContext = {
  ngay: '2026-11-30',
  ca: '12C1',
  maMay: 'MAY01',
  tenMay: 'Máy Đặc 1',
  nguoiThucHien: 'Nguyễn Văn Toàn',
  maLenhSx: 'LSX-202611-0035'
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
    thang: 11,
    nam: 2026,
    ma_may: 'MAY01',
    ten_may: 'Máy Đặc 1',
    chi_phi_sua_chua: 4500000,
    chi_phi_vat_tu: 8200000,
    tong_chi_phi: 12700000,
    ghi_chu: 'Thay cảm biến nhiệt vùng 3 và bạc đạn trục đùn'
  },
  {
    id: 'cp-02',
    thang: 11,
    nam: 2026,
    ma_may: 'MAY02',
    ten_may: 'Máy Sóng 1',
    chi_phi_sua_chua: 1500000,
    chi_phi_vat_tu: 3400000,
    tong_chi_phi: 4900000,
    ghi_chu: 'Bảo dưỡng định kỳ hộp số'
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
  ghi_chu: 'Đợt chạy đạt hiệu suất cao, tỷ lệ phế thấp hơn định mức cho phép (1.95%).'
};

export const mockBaoCaoThangData: BaoCaoThangPrintData = {
  thang: 11,
  nam: 2026,
  ma_may: 'MAY01',
  ten_may: 'Máy Đặc 1',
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
  ghi_chu: 'Báo cáo tổng hợp số liệu vận hành và tiêu hao vật tư tháng 11.'
} as any;

export const mockQrLabels: ProductQrPrintLabel[] = [
  {
    key: 'qr-01',
    payload: 'VNPT-SP-PE-01-20261130-001',
    productCode: 'SP-PE-01',
    productName: 'Tấm nhựa PE Trắng 2.5mm x 1220 x 2440',
    itemLabel: 'Mã thành phẩm',
    quantity: 10,
    unit: 'Tấm'
  },
  {
    key: 'qr-02',
    payload: 'VNPT-SP-PP-04-20261130-002',
    productCode: 'SP-PP-04',
    productName: 'Cuộn màng PP Đục 1.2mm x 1000mm',
    itemLabel: 'Mã thành phẩm',
    quantity: 1,
    unit: 'Cuộn'
  }
];
