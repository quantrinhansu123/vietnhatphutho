export type AppTab = 'menu' | 'tra-lai-kho' | 'quan-tri' | 'production-reports' | 'report-forms' | 'report-lists' | 'bao-cao-truong-ca-tron' | 'facility-management' | 'hcns' | 'ke-toan' | 'business' | 'ban-giao' | 'ban-giao-dh' | 'ban-giao-lenh-sx' | 'ban-giao-ke-hoach-cv' | 'factory' | 'factory-quan-doc' | 'factory-qc' | 'so-test-mau-nhua' | 'hang-loi-khach-hang' | 'thong-ke-hang-loi' | 'chi-phi-bao-duong' | 'factory-cong-nhan' | 'factory-kho' | 'control-board' | 'form' | 'weighing-summary' | 'weighing-summary-list' | 'can-tu-dong' | 'can-kiem-kho' | 'kiem-kho' | 'kiem-kho-chenh-lech' | 'quan-ly-kho' | 'damaged-goods-report' | 'damaged-goods-report-list' | 'mixing-report' | 'mixing-report-list' | 'machine-nvl-report' | 'machine-nvl-report-list' | 'so-tron' | 'so-tron-list' | 'so-giao-ca-mmtb' | 'so-giao-ca-mmtb-list' | 'so-che-do-may' | 'so-che-do-may-list' | 'machine-downtime-report' | 'machine-downtime-list' | 'machine-run-log' | 'machine-run-log-list' | 'bao-cao-tuan' | 'bao-cao-thang' | 'bao-cao-thang-list' | 'bao-cao-ngay' | 'bao-cao-ngay-list' | 'acceptance-report' | 'acceptance-report-list' | 'hr' | 'chi-phi-nhan-cong' | 'chi-phi-dien' | 'co-cau-to-chuc' | 'vehicles' | 'inventory-catalog' | 'products' | 'inventory-limits' | 'machines' | 'materials' | 'warehouse-slip' | 'warehouse-history' | 'ton-kho' | 'orders' | 'customers' | 'suppliers' | 'shipping-orders' | 'production-orders' | 'production-plan-history' |   'dot-san-xuat'  | 'settings' | 'data' | 'dashboard' | 'canh-bao-ton-kho' | 'cat-le' | 'quy_trinh_cat_le' | 'danh-sach-don-cat-le' | 'lenh-cat-le' | 'bao-cao-don-cat-le' | 'theo-doi-cat-le' | 'chuyen-kho' | 'phieu-nhap-xuat-tong-hop' | 'phieu-nhap-xuat-tong-hop-list' | 'huong-dan-nhap-nvl' | 'nvl-theo-dot-may' | 'nvl-mo-phong' | 'tong-hop-ncc' | 'thong-ke-nvl' | 'bao-cao-code' | 'nghiem-thu' | 'so-nvl';

export const TAB_ROUTES: Record<AppTab, string> = {
  menu: '/',
  'quan-tri': '/quan-tri',
  'production-reports': '/bao-cao-san-xuat',
  'report-forms': '/phieu-bao-cao',
  'report-lists': '/danh-sach-bao-cao',
  'bao-cao-truong-ca-tron': '/bao-cao-truong-ca-tron',
  'facility-management': '/quan-ly-csvc',
  hcns: '/hcns',
  'ke-toan': '/ke-toan',
  business: '/kinh-doanh',
  'ban-giao': '/ban-giao',
  'ban-giao-dh': '/ban-giao-dh',
  'ban-giao-lenh-sx': '/ban-giao-lenh-sx',
  'ban-giao-ke-hoach-cv': '/ban-giao-ke-hoach-cv',
  factory: '/nha-may',
  'factory-quan-doc': '/nha-may/quan-doc',
  'factory-qc': '/nha-may/qc',
  'so-test-mau-nhua': '/so-test-mau-nhua',
  'hang-loi-khach-hang': '/bao-cao-hang-loi-khach-hang',
  'thong-ke-hang-loi': '/thong-ke-hang-loi-khach-hang',
  'factory-cong-nhan': '/nha-may/cong-nhan',
  'factory-kho': '/nha-may/kho',
  'control-board': '/bang-dieu-khien',
  form: '/nhap-bao-cao',
  'weighing-summary': '/tong-hop-ca',
  'weighing-summary-list': '/danh-sach-phieu-can-ca',
  'can-tu-dong': '/can-tu-dong',
  'can-kiem-kho': '/can-kiem-kho',
  'kiem-kho': '/kiem-kho',
  'kiem-kho-chenh-lech': '/xu-ly-chenh-lech',
  'quan-ly-kho': '/quan-ly-kho',
  'damaged-goods-report': '/bao-cao-hang-hong',
  'damaged-goods-report-list': '/danh-sach-bao-cao-hang-hong',
  'mixing-report': '/bao-cao-phoi-tron',
  'mixing-report-list': '/danh-sach-bao-cao-phoi-tron',
  'machine-nvl-report': '/bao-cao-may-nvl-ton',
  'machine-nvl-report-list': '/danh-sach-bao-cao-may-nvl-ton',
  'so-tron': '/so-tron',
  'so-tron-list': '/danh-sach-so-tron',
  'so-giao-ca-mmtb': '/so-giao-ca-mmtb',
  'so-giao-ca-mmtb-list': '/danh-sach-so-giao-ca-mmtb',
  'so-che-do-may': '/so-che-do-may',
  'so-che-do-may-list': '/danh-sach-so-che-do-may',
  'machine-downtime-report': '/phieu-bao-dung-may',
  'machine-downtime-list': '/danh-sach-bao-cao-dung-may',
  'machine-run-log': '/nhat-ky-chay-may',
  'machine-run-log-list': '/danh-sach-nhat-ky-chay-may',
  'bao-cao-tuan': '/bao-cao-tuan',
  'bao-cao-thang': '/bao-cao-thang',
  'bao-cao-thang-list': '/danh-sach-bao-cao-thang',
  'bao-cao-ngay': '/bao-cao-ngay',
  'bao-cao-ngay-list': '/danh-sach-bao-cao-ngay',
  'acceptance-report': '/bao-cao-san-luong',
  'acceptance-report-list': '/danh-sach-bao-cao-san-luong',
  hr: '/nhan-su',
  'chi-phi-nhan-cong': '/chi-phi-nhan-cong',
  'chi-phi-dien': '/chi-phi-dien',
  'co-cau-to-chuc': '/co-cau-to-chuc',
  'chi-phi-bao-duong': '/chi-phi-bao-duong',
  vehicles: '/danh-sach-xe',
  'inventory-catalog': '/kho-hang',
  products: '/san-pham',
  'inventory-limits': '/ton-kho-toi-thieu-toi-da',
  machines: '/danh-sach-may',
  materials: '/kho-nvl',
  'warehouse-slip': '/phieu-xuat-nhap-kho',
  'warehouse-history': '/lich-su-xuat-nhap-kho',
  'ton-kho': '/ton-kho',
  orders: '/don-hang',
  customers: '/khach-hang',
  suppliers: '/nha-cung-cap',
  'shipping-orders': '/lenh-xuat-hang',
  'production-orders': '/lenh-san-xuat',
  'production-plan-history': '/ke-hoach-san-xuat',
  'dot-san-xuat': '/dot-san-xuat',
  settings: '/cai-dat',
  data: '/data',
  dashboard: '/phan-tich',
  'canh-bao-ton-kho': '/canh-bao-ton-kho',
  'lenh-cat-le': '/lenh-cat-le',
  'cat-le': '/cat-le',
  quy_trinh_cat_le: '/quy_trinh_cat_le',
  'danh-sach-don-cat-le': '/danh-sach-don-cat-le',
  'bao-cao-don-cat-le': '/bao-cao-don-cat-le',
  'theo-doi-cat-le': '/theo-doi-cat-le',
  'chuyen-kho': '/chuyen-kho',
  'phieu-nhap-xuat-tong-hop': '/phieu-nhap-xuat-tong-hop',
  'phieu-nhap-xuat-tong-hop-list': '/danh-sach-phieu-nhap-xuat-tong-hop',
  'huong-dan-nhap-nvl': '/huong-dan-nhap-nvl',
  'nvl-theo-dot-may': '/nvl-theo-dot-may',
  'nvl-mo-phong': '/nvl-mo-phong',
  'tong-hop-ncc': '/tong-hop-ncc',
  'thong-ke-nvl': '/thong-ke-nvl',
  'tra-lai-kho': '/tra-lai-kho',
  'bao-cao-code': '/bao-cao-code',
  'nghiem-thu': '/nghiem-thu',
  'so-nvl': '/so-nvl'
};

const PATH_TO_TAB = new Map<string, AppTab>(
  Object.entries(TAB_ROUTES).map(([tab, path]) => [path, tab as AppTab])
);

PATH_TO_TAB.set('/bao-cao-nghiem-thu', 'acceptance-report');
PATH_TO_TAB.set('/menu', 'menu');
PATH_TO_TAB.set('/bang-dieu-khien', 'factory-quan-doc');
PATH_TO_TAB.set('/trien-khai', 'bao-cao-code');
PATH_TO_TAB.set('/quy-che-lai-xe', 'menu');
PATH_TO_TAB.set('/bao-cao-can', 'weighing-summary');
PATH_TO_TAB.set('/nguyen-phu-lieu', 'materials');
PATH_TO_TAB.set('/tong-hop-ca', 'weighing-summary');
PATH_TO_TAB.set('/danh-sach-phieu-can-ca', 'weighing-summary-list');
PATH_TO_TAB.set('/phieu-nhap-tong-hop', 'phieu-nhap-xuat-tong-hop');
PATH_TO_TAB.set('/phieu-xuat-tong-hop', 'phieu-nhap-xuat-tong-hop');
PATH_TO_TAB.set('/sap-xep-lich-lam-viec', 'production-plan-history');
PATH_TO_TAB.set('/lich-su-xuat-nhap-kho/phieu', 'warehouse-history');

export function tabFromPath(pathname: string): AppTab {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_TAB.get(normalized) ?? 'menu';
}

export function pathFromTab(tab: AppTab): string {
  return TAB_ROUTES[tab];
}

export function normalizeAppPath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

export function isWeighingFormPath(pathname: string): boolean {
  const path = normalizeAppPath(pathname);
  return path === '/tong-hop-ca' || path === '/bao-cao-can';
}

export function isWeighingListPath(pathname: string): boolean {
  return normalizeAppPath(pathname) === '/danh-sach-phieu-can-ca';
}
