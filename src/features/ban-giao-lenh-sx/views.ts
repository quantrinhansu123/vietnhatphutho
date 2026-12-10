import { truncateTo3Decimals, truncateTo4Decimals } from '../../utils/weightTruncate';

export type LenhSxGuideView =
  | 'list'
  | 'create'
  | 'autofill'
  | 'edit'
  | 'detail'
  | 'print-preview';

export interface LenhSxGuideViewMeta {
  id: LenhSxGuideView;
  index: number;
  label: string;
  shortLabel: string;
  description: string;
  realFile: string;
  triggerHint: string;
}

export const LENH_SX_GUIDE_VIEWS: LenhSxGuideViewMeta[] = [
  {
    id: 'list',
    index: 1,
    label: '1. Danh sách lệnh SX',
    shortLabel: 'Danh sách',
    description:
      'Màn hình chính `/lenh-san-xuat`: thống kê, lọc ngày/máy/trạng thái, nhóm theo ngày và menu Thao tác từng lệnh.',
    realFile: 'src/features/lenh-sx/index.tsx',
    triggerHint: 'Màn hình mặc định khi vào trang Lệnh sản xuất'
  },
  {
    id: 'create',
    index: 2,
    label: '2. Thêm mới lệnh SX',
    shortLabel: 'Thêm mới',
    description:
      'Form `AddProductionOrderModal`: tự điền từ đơn hàng, chép ghi chú đơn, đổi SL cập nhật KG/M2/M dài và chọn nhiều ca.',
    realFile: 'src/features/ke-hoach-san-xuat/index.tsx',
    triggerHint: 'Bấm nút "+ Thêm mới" ở góc trên phải Danh sách'
  },
  {
    id: 'autofill',
    index: 3,
    label: '3. Tự điền từ đơn hàng',
    shortLabel: 'Tự điền ĐH',
    description:
      'Modal lồng cấp 2: hiện mọi đơn còn SL (không lọc theo ngày, chặn Đơn cắt lẻ), tick nhiều SP kể cả trùng mã.',
    realFile: 'src/features/ke-hoach-san-xuat/index.tsx',
    triggerHint: 'Bấm "Tự điền từ đơn hàng" bên trong form Thêm mới'
  },
  {
    id: 'edit',
    index: 4,
    label: '4. Chỉnh sửa lệnh SX',
    shortLabel: 'Chỉnh sửa',
    description:
      'Form `EditProductionOrderModal`: cập nhật lệnh đã tạo, chỉnh trực tiếp Ngày giờ BĐ/KT, máy, trạng thái và dòng hàng.',
    realFile: 'src/features/ke-hoach-san-xuat/index.tsx',
    triggerHint: 'Bấm "Sửa lệnh SX" trong menu Thao tác (...) của từng dòng lệnh'
  },
  {
    id: 'detail',
    index: 5,
    label: '5. Xem chi tiết',
    shortLabel: 'Chi tiết',
    description:
      'Modal `ProductionOrderViewModal`: thông tin tổng hợp, lịch phân công nhân sự (chỉ đọc từ lịch làm việc), ghi chú ĐH và bảng SP.',
    realFile: 'src/features/ke-hoach-san-xuat/index.tsx',
    triggerHint: 'Bấm "Xem chi tiết" trong menu Thao tác (...) của từng dòng lệnh'
  },
  {
    id: 'print-preview',
    index: 6,
    label: '6. Xem trước & In lệnh SX',
    shortLabel: 'In lệnh SX',
    description:
      'Modal `ProductionOrderPrintPreviewModal`: sửa thông tin biểu mẫu, phân bổ SLSX Bắc/Trung/Nam, chỉnh ghi chú trước khi Lưu & In.',
    realFile: 'src/features/lenh-sx/PrintPreviewModal.tsx',
    triggerHint: 'Bấm "In lệnh SX" trong menu Thao tác (...) của từng dòng lệnh'
  }
];

export interface DemoOrderProductLine {
  key: string;
  orderRef: string;
  customer: string;
  orderNote: string;
  orderProductStt: number;
  productId: string;
  productCode: string;
  productName: string;
  productionName: string;
  quyCachMDai: number | null;
  unit: string;
  orderQty: number;
  remainingQty: number;
  slBac: number;
  slTrung: number;
  slNam: number;
  rateKgPerUnit: number;
  rateM2PerUnit: number;
  rateMDaiPerUnit: number;
  lineNote: string;
}

export interface DemoSourceOrder {
  id: string;
  orderCode: string;
  orderType: string;
  customer: string;
  note: string;
  products: DemoOrderProductLine[];
}

export interface DemoEntryLine {
  key: string;
  orderRef: string;
  orderProductStt?: number;
  productId: string;
  productCode: string;
  productName: string;
  productionName: string;
  quyCachMDai: number | null;
  unit: string;
  slBac: string;
  slTrung: string;
  slNam: string;
  quantity: string;
  tongKg: string;
  m2: string;
  mDai: string;
  rateKgPerUnit: number;
  rateM2PerUnit: number;
  rateMDaiPerUnit: number;
  manualKg: boolean;
  manualM2: boolean;
  manualMDai: boolean;
  lineNote: string;
}

export interface DemoProductionOrderRow {
  id: string;
  code: string;
  name: string;
  orderRef: string;
  customer: string;
  shift: string;
  machine: string;
  startDate: string; // ISO YYYY-MM-DD
  startTime: string; // HH:mm
  endDate: string; // ISO YYYY-MM-DD
  endTime: string; // HH:mm
  status: string;
  staff: string;
  note: string;
  createdAt: string; // ISO YYYY-MM-DDTHH:mm
  lines: DemoEntryLine[];
  progress: Array<{
    productCode: string;
    productionName: string;
    plannedQty: number;
    actualQty: number;
    status: 'done' | 'in_progress' | 'pending';
  }>;
}

export interface DemoScheduleGroup {
  day: string; // ISO YYYY-MM-DD
  shift: string;
  machine: string;
  members: Array<{ id: string; role: string; name: string }>;
}

export interface DemoPrintPreviewMeta {
  ma_so: string;
  ngay_lien_lac: string; // ISO YYYY-MM-DD
  dac_ta: string;
  lan_ban_hanh: string;
}

export interface DemoPrintPreviewRow {
  key: string;
  stt: number;
  ma_don_hang: string;
  ma_sp: string;
  productionName: string;
  ghi_chu: string;
  don_vi: string;
  so_luong: number;
  slsx_bac: string;
  slsx_trung: string;
  slsx_nam: string;
  kg_cuon: number | null;
  tl_tam: number | null;
  thuc_te_sx: number;
}

export const DEMO_SHIFTS = [
  { code: '12C1', label: '12C1 (06:00 - 18:00)', start: '06:00', end: '18:00' },
  { code: '12C2', label: '12C2 (18:00 - 06:00)', start: '18:00', end: '06:00' },
  { code: '8C1', label: '8C1 (06:00 - 14:00)', start: '06:00', end: '14:00' },
  { code: '8C2', label: '8C2 (14:00 - 22:00)', start: '14:00', end: '22:00' },
  { code: '8C3', label: '8C3 (22:00 - 06:00)', start: '22:00', end: '06:00' }
];

export const DEMO_MACHINES = [
  'MAY01 · Máy Đặc 1',
  'MAY02 · Máy Đặc 2',
  'MAY03 · Máy Sóng 1',
  'MAY04 · Máy Rỗng 1'
];

export const DEMO_STATUSES = [
  'Chờ sx',
  'Đang sx',
  'Tạm dừng',
  'Hoàn thành',
  'Hủy'
];

export const DEMO_TIME_OPTIONS = [
  '06:00',
  '08:00',
  '10:00',
  '14:00',
  '17:00',
  '18:00',
  '22:00'
];

export const DEMO_ORDERS: DemoSourceOrder[] = [
  {
    id: 'dh-001',
    orderCode: 'DH001',
    orderType: 'Đơn bán',
    customer: 'Công ty TNHH Minh Phát',
    note: 'Giao buổi sáng · ưu tiên kiểm tra bề mặt bóng',
    products: [
      {
        key: 'dh001-line1',
        orderRef: 'DH001',
        customer: 'Công ty TNHH Minh Phát',
        orderNote: 'Giao buổi sáng · ưu tiên kiểm tra bề mặt bóng',
        orderProductStt: 1,
        productId: 'sp-cat-tam-pe-25-bac',
        productCode: 'SP-PE-01',
        productName: 'Tấm nhựa PE Trắng sữa',
        productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
        quyCachMDai: 2.44,
        unit: 'Tấm',
        orderQty: 120,
        remainingQty: 80,
        slBac: 80,
        slTrung: 0,
        slNam: 0,
        rateKgPerUnit: 7.45,
        rateM2PerUnit: 2.9768,
        rateMDaiPerUnit: 2.44,
        lineNote: 'Đóng pallet gỗ 40 tấm/kiện'
      },
      {
        key: 'dh001-line2',
        orderRef: 'DH001',
        customer: 'Công ty TNHH Minh Phát',
        orderNote: 'Giao buổi sáng · ưu tiên kiểm tra bề mặt bóng',
        orderProductStt: 2,
        productId: 'sp-cat-tam-pe-25-nam',
        productCode: 'SP-PE-01',
        productName: 'Tấm nhựa PE Trắng sữa',
        productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 3000 (Miền Nam)',
        quyCachMDai: 3,
        unit: 'Tấm',
        orderQty: 40,
        remainingQty: 40,
        slBac: 0,
        slTrung: 0,
        slNam: 40,
        rateKgPerUnit: 9.16,
        rateM2PerUnit: 3.66,
        rateMDaiPerUnit: 3,
        lineNote: 'Giữ riêng san_pham_id dù cùng mã SP-PE-01'
      }
    ]
  },
  {
    id: 'dh-002',
    orderCode: 'DH002',
    orderType: 'Đơn đặt sản xuất theo quy cách của khách',
    customer: 'Xây dựng Thăng Long',
    note: 'Cán màng PE bảo vệ 2 mặt',
    products: [
      {
        key: 'dh002-line1',
        orderRef: 'DH002',
        customer: 'Xây dựng Thăng Long',
        orderNote: 'Cán màng PE bảo vệ 2 mặt',
        orderProductStt: 1,
        productId: 'sp-cuon-pp-duc',
        productCode: 'SP-PP-04',
        productName: 'Cuộn màng PP Đục',
        productionName: 'Cuộn màng PP Đục 1.2mm x 1000mm x 50m',
        quyCachMDai: 50,
        unit: 'Cuộn',
        orderQty: 60,
        remainingQty: 60,
        slBac: 40,
        slTrung: 20,
        slNam: 0,
        rateKgPerUnit: 54.2,
        rateM2PerUnit: 50,
        rateMDaiPerUnit: 50,
        lineNote: 'Quấn lõi 76 dày'
      }
    ]
  },
  {
    id: 'dh-003',
    orderCode: 'DH003',
    orderType: 'Đơn sản xuất',
    customer: 'Kho Thành phẩm Phú Thọ',
    note: 'Hàng dự phòng kho miền Bắc',
    products: [
      {
        key: 'dh003-line1',
        orderRef: 'DH003',
        customer: 'Kho Thành phẩm Phú Thọ',
        orderNote: 'Hàng dự phòng kho miền Bắc',
        orderProductStt: 1,
        productId: 'sp-hdpe-den',
        productCode: 'SP-HD-02',
        productName: 'Tấm nhựa HDPE Đen',
        productionName: 'Tấm nhựa HDPE Đen 3.0mm x 1220 x 2440',
        quyCachMDai: 2.44,
        unit: 'Tấm',
        orderQty: 50,
        remainingQty: 50,
        slBac: 50,
        slTrung: 0,
        slNam: 0,
        rateKgPerUnit: 8.93,
        rateM2PerUnit: 2.9768,
        rateMDaiPerUnit: 2.44,
        lineNote: 'Mép cắt phẳng không bavia'
      }
    ]
  },
  {
    id: 'dh-cut-01',
    orderCode: 'DH-CL-09',
    orderType: 'Đơn cắt lẻ miền Bắc',
    customer: 'Cửa hàng Hùng Vương',
    note: 'Đơn cắt lẻ bị chặn ở Lệnh SX — đi qua Lệnh cắt lẻ (/lenh-cat-le)',
    products: []
  }
];

export function isDemoRetailCutOrderType(orderType: string): boolean {
  const normalized = String(orderType || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  return normalized.includes('cat le');
}

export function getEligibleDemoOrders(orders: DemoSourceOrder[] = DEMO_ORDERS): DemoSourceOrder[] {
  return orders.filter(
    order =>
      !isDemoRetailCutOrderType(order.orderType) &&
      order.products.some(line => line.remainingQty > 0)
  );
}

export function formatIsoDateToVn(isoDate: string): string {
  const raw = String(isoDate || '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return raw || '—';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDemoOrderProductsSummary(products: DemoOrderProductLine[]): string {
  return products
    .map(line => `${line.productCode} × ${line.remainingQty > 0 ? line.remainingQty : line.orderQty} ${line.unit}`.trim())
    .join(' · ');
}

export function computeScaledValues(rate: number, qtyNum: number): string {
  if (!Number.isFinite(qtyNum) || qtyNum <= 0 || !Number.isFinite(rate) || rate <= 0) {
    return '';
  }
  return String(truncateTo3Decimals(rate * qtyNum));
}

export function scaleDemoEntryLineQty(line: DemoEntryLine, nextQty: string): DemoEntryLine {
  const parsedQty = Number(nextQty);
  const validQty = nextQty.trim() !== '' && Number.isFinite(parsedQty) && parsedQty >= 0;
  return {
    ...line,
    quantity: nextQty,
    tongKg: line.manualKg ? line.tongKg : validQty ? computeScaledValues(line.rateKgPerUnit, parsedQty) : '',
    m2: line.manualM2 ? line.m2 : validQty ? computeScaledValues(line.rateM2PerUnit, parsedQty) : '',
    mDai: line.manualMDai ? line.mDai : validQty ? computeScaledValues(line.rateMDaiPerUnit, parsedQty) : ''
  };
}

export function createEntryLineFromProduct(product: DemoOrderProductLine, uniqueSuffix: string): DemoEntryLine {
  const qty = product.remainingQty > 0 ? product.remainingQty : product.orderQty;
  return scaleDemoEntryLineQty(
    {
      key: `${product.key}-${uniqueSuffix}`,
      orderRef: product.orderRef,
      orderProductStt: product.orderProductStt,
      productId: product.productId,
      productCode: product.productCode,
      productName: product.productName,
      productionName: product.productionName,
      quyCachMDai: product.quyCachMDai,
      unit: product.unit,
      slBac: product.slBac ? String(product.slBac) : '',
      slTrung: product.slTrung ? String(product.slTrung) : '',
      slNam: product.slNam ? String(product.slNam) : '',
      quantity: String(qty),
      tongKg: '',
      m2: '',
      mDai: '',
      rateKgPerUnit: product.rateKgPerUnit,
      rateM2PerUnit: product.rateM2PerUnit,
      rateMDaiPerUnit: product.rateMDaiPerUnit,
      manualKg: false,
      manualM2: false,
      manualMDai: false,
      lineNote: product.lineNote
    },
    String(qty)
  );
}

export function applyDemoAutofillLines(
  existingLines: DemoEntryLine[],
  selectedProducts: DemoOrderProductLine[],
  appendMode: boolean
): DemoEntryLine[] {
  const mapped = selectedProducts.map((product, idx) =>
    createEntryLineFromProduct(product, `af-${idx + 1}-${Date.now().toString(36)}`)
  );
  if (!appendMode) return mapped;
  const nonEmptyExisting = existingLines.filter(
    line => line.orderRef.trim() || line.productCode.trim() || Number(line.quantity) > 0
  );
  return [...nonEmptyExisting, ...mapped];
}

export function mergeDemoOrderNotes(existingNote: string, orderNotesText: string): string {
  const incoming = String(orderNotesText || '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
  if (incoming.length === 0) return existingNote;
  const existingLines = String(existingNote || '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
  const seen = new Set(existingLines);
  const merged = [...existingLines];
  for (const line of incoming) {
    if (!seen.has(line)) {
      seen.add(line);
      merged.push(line);
    }
  }
  return merged.join('\n');
}

export function buildOrderNotesForEntryLines(
  entryLines: Pick<DemoEntryLine, 'orderRef'>[],
  orders: DemoSourceOrder[] = DEMO_ORDERS
): string {
  const seen = new Set<string>();
  const refs = entryLines
    .map(line => line.orderRef.trim())
    .filter(ref => {
      if (!ref || seen.has(ref)) return false;
      seen.add(ref);
      return true;
    });
  const byCode = new Map(orders.map(order => [order.orderCode, order]));
  return refs
    .map(code => {
      const note = byCode.get(code)?.note?.trim();
      return note ? `${code} - ${note}` : '';
    })
    .filter(Boolean)
    .join('\n');
}

export function computeDemoPrintRow(row: DemoPrintPreviewRow) {
  const bac = Math.max(0, Number(row.slsx_bac) || 0);
  const trung = Math.max(0, Number(row.slsx_trung) || 0);
  const nam = Math.max(0, Number(row.slsx_nam) || 0);
  const sumRegions = truncateTo4Decimals(bac + trung + nam);
  const overLimit = sumRegions > row.so_luong;
  const normalizedUnit = row.don_vi
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  const qty = Math.max(0, Number(row.so_luong) || 0);
  let tongTl = 0;
  if (normalizedUnit === 'cuon') {
    tongTl = truncateTo4Decimals(qty * truncateTo4Decimals(row.kg_cuon ?? 0));
  } else if (normalizedUnit === 'tam') {
    tongTl = truncateTo4Decimals(qty * truncateTo4Decimals(row.tl_tam ?? 0));
  } else if (normalizedUnit === 'kg') {
    tongTl = truncateTo4Decimals(qty);
  }
  return {
    ...row,
    sumRegions,
    overLimit,
    tongTl
  };
}

export interface DemoListFilterState {
  searchText: string;
  selectedStatus: string;
  selectedMachines: string[];
  dateFrom: string;
  dateTo: string;
  sortOrder: 'newest' | 'oldest';
  onlyAssignedToEmployee?: string;
}

export function filterDemoProductionOrders(
  rows: DemoProductionOrderRow[],
  filters: DemoListFilterState
): DemoProductionOrderRow[] {
  const q = filters.searchText.trim().toLowerCase();
  return [...rows]
    .filter(row => {
      if (filters.onlyAssignedToEmployee) {
        const needle = filters.onlyAssignedToEmployee.trim().toLowerCase();
        if (!row.staff.toLowerCase().includes(needle)) return false;
      }
      if (filters.selectedStatus !== 'all' && row.status !== filters.selectedStatus) {
        return false;
      }
      if (
        filters.selectedMachines.length > 0 &&
        !filters.selectedMachines.some(m => m === row.machine)
      ) {
        return false;
      }
      if (filters.dateFrom && row.startDate < filters.dateFrom) return false;
      if (filters.dateTo && row.startDate > filters.dateTo) return false;
      if (!q) return true;
      const productText = row.lines
        .map(line => `${line.productCode} ${line.productionName}`)
        .join(' ');
      const haystack = `${row.code} ${row.name} ${row.customer} ${row.orderRef} ${row.machine} ${row.status} ${row.note} ${row.staff} ${productText}`.toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) =>
      filters.sortOrder === 'newest'
        ? b.createdAt.localeCompare(a.createdAt)
        : a.createdAt.localeCompare(b.createdAt)
    );
}

export function createEmptyDemoLine(suffix: string): DemoEntryLine {
  return {
    key: `line-${suffix}`,
    orderRef: '',
    productId: '',
    productCode: '',
    productName: '',
    productionName: '',
    quyCachMDai: null,
    unit: 'Tấm',
    slBac: '',
    slTrung: '',
    slNam: '',
    quantity: '',
    tongKg: '',
    m2: '',
    mDai: '',
    rateKgPerUnit: 7.45,
    rateM2PerUnit: 2.9768,
    rateMDaiPerUnit: 2.44,
    manualKg: false,
    manualM2: false,
    manualMDai: false,
    lineNote: ''
  };
}

export const INITIAL_DEMO_PRODUCTION_ORDERS: DemoProductionOrderRow[] = [
  {
    id: 'lsx-001',
    code: 'LSX-DH001-DH002',
    name: 'Lệnh sản xuất đơn DH001 & DH002',
    orderRef: 'DH001, DH002',
    customer: 'Công ty TNHH Minh Phát, Xây dựng Thăng Long',
    shift: '12C1, 12C2',
    machine: 'MAY01 · Máy Đặc 1',
    startDate: '2026-12-01',
    startTime: '06:00',
    endDate: '2026-12-01',
    endTime: '18:00',
    status: 'Đang sx',
    staff: 'Nguyễn Văn Toàn, Lê Văn Hưng',
    note: 'DH001 - Giao buổi sáng · ưu tiên kiểm tra bề mặt bóng\nDH002 - Cán màng PE bảo vệ 2 mặt',
    createdAt: '2026-12-01T06:00',
    lines: [
      createEntryLineFromProduct(DEMO_ORDERS[0].products[0], 'init1'),
      createEntryLineFromProduct(DEMO_ORDERS[1].products[0], 'init2')
    ],
    progress: [
      {
        productCode: 'SP-PE-01',
        productionName: 'Tấm nhựa PE Trắng sữa 2.5mm x 1220 x 2440',
        plannedQty: 80,
        actualQty: 45,
        status: 'in_progress'
      },
      {
        productCode: 'SP-PP-04',
        productionName: 'Cuộn màng PP Đục 1.2mm x 1000mm x 50m',
        plannedQty: 60,
        actualQty: 0,
        status: 'pending'
      }
    ]
  },
  {
    id: 'lsx-002',
    code: 'LSX-DH003',
    name: 'Lệnh sản xuất dự phòng kho DH003',
    orderRef: 'DH003',
    customer: 'Kho Thành phẩm Phú Thọ',
    shift: '8C1',
    machine: 'MAY02 · Máy Đặc 2',
    startDate: '2026-11-30',
    startTime: '06:00',
    endDate: '2026-11-30',
    endTime: '14:00',
    status: 'Hoàn thành',
    staff: 'Chưa phân công',
    note: 'DH003 - Hàng dự phòng kho miền Bắc',
    createdAt: '2026-11-30T06:00',
    lines: [createEntryLineFromProduct(DEMO_ORDERS[2].products[0], 'init3')],
    progress: [
      {
        productCode: 'SP-HD-02',
        productionName: 'Tấm nhựa HDPE Đen 3.0mm x 1220 x 2440',
        plannedQty: 50,
        actualQty: 50,
        status: 'done'
      }
    ]
  }
];

export const DEMO_SCHEDULE_BY_CODE: Record<string, DemoScheduleGroup[]> = {
  'LSX-DH001-DH002': [
    {
      day: '2026-12-01',
      shift: '12C1',
      machine: 'MAY01 · Máy Đặc 1',
      members: [
        { id: 'ns-1', role: 'Trưởng ca', name: 'Nguyễn Văn Toàn' },
        { id: 'ns-2', role: 'Nhân sự chính', name: 'Lê Văn Hưng' }
      ]
    },
    {
      day: '2026-12-01',
      shift: '12C2',
      machine: 'MAY01 · Máy Đặc 1',
      members: [
        { id: 'ns-3', role: 'Trưởng ca', name: 'Hoàng Văn Long' },
        { id: 'ns-4', role: 'Thợ phụ', name: 'Đặng Tuấn Anh' }
      ]
    }
  ]
};

export const INITIAL_PRINT_PREVIEW_META: DemoPrintPreviewMeta = {
  ma_so: 'BM-SX-02',
  ngay_lien_lac: '2026-12-01',
  dac_ta: 'Ví dụ Số 1: 01 / 12 / 2026 / ĐẶC1',
  lan_ban_hanh: '01'
};

export function createPrintPreviewRowsFromOrder(order: DemoProductionOrderRow): DemoPrintPreviewRow[] {
  return order.lines.map((line, index) => ({
    key: line.key,
    stt: index + 1,
    ma_don_hang: line.orderRef,
    ma_sp: line.productCode,
    productionName: line.productionName || line.productName,
    ghi_chu: line.lineNote,
    don_vi: line.unit,
    so_luong: Math.max(0, Number(line.quantity) || 0),
    slsx_bac: line.slBac || '0',
    slsx_trung: line.slTrung || '0',
    slsx_nam: line.slNam || '0',
    kg_cuon: line.unit.toLowerCase().includes('cuộn') ? line.rateKgPerUnit : null,
    tl_tam: line.unit.toLowerCase().includes('tấm') ? line.rateKgPerUnit : null,
    thuc_te_sx: order.progress[index]?.actualQty ?? 0
  }));
}
