import type { AppTab } from '../routes';
import { STAFF_MENU_VIEW_TREE, permissionScopeKey } from '../features/nhan-su/menuViews';

/**
 * Form/create tabs map → list tab trong ma trận Phân quyền.
 * Tránh lọt quyền vì tab form không có trong STAFF_MENU_VIEW_TREE.
 */
export const TAB_ACCESS_ALIASES: Record<string, string> = {
  'damaged-goods-report': 'damaged-goods-report-list',
  'mixing-report': 'mixing-report-list',
  'machine-nvl-report': 'machine-nvl-report-list',
  'so-tron': 'so-tron-list',
  /** Trả lại kho: ai dùng được sổ trộn thì gửi được yêu cầu. */
  'tra-lai-kho': 'so-tron-list',
  'so-giao-ca-mmtb': 'so-giao-ca-mmtb-list',
  'so-che-do-may': 'so-che-do-may-list',
  'machine-downtime-report': 'machine-downtime-list',
  'shift-handover-report': 'shift-handover-list',
  'acceptance-report': 'acceptance-report-list',
  'bao-cao-thang': 'bao-cao-thang-list',
  'bao-cao-ngay': 'bao-cao-ngay-list',
  'machine-run-log': 'machine-run-log-list',
  'damaged-goods-warehouse': 'warehouse-history',
  /** Trang chi tiết phiếu (mở tab mới) dùng chung quyền với lịch sử xuất nhập kho. */
  'warehouse-history-detail': 'warehouse-history',
  /** Cùng quyền «Báo cáo mới» /phan-tich-tu-dong (alias cũ dashboard). */
  'dashboard-auto': 'dashboard',
  /** Trang chi tiết lệnh SX (mở tab mới) dùng chung quyền với danh sách lệnh SX. */
  'production-order-detail': 'production-orders',
  'danh-sach-don-cat-le': 'orders',
  quy_trinh_cat_le: 'cat-le',
  /** Trang chi tiết đơn hàng (mở tab mới) dùng chung quyền với danh sách đơn hàng. */
  'orders-detail': 'orders',
  /** Sắp xếp lịch làm việc đã tích hợp vào tab 3 của Kế hoạch sản xuất. */
  'sap-xep-lich-lam-viec': 'production-plan-history'
};

/**
 * Hub trong cây Phân quyền (Công nhân / Quản Đốc) ≠ từng card bên trong.
 * Có quyền hub → được xem các tab card thuộc hub đó.
 */
export const HUB_IMPLIED_TABS: Record<string, readonly string[]> = {
  /** Có quyền hub Quản trị → luôn thấy Data (và các card quản trị khác). */
  'quan-tri': ['dashboard-auto', 'dashboard', 'bieu-do-th', 'settings', 'data', 'bao-cao-code', 'nghiem-thu'],
  /** Sổ trộn, sổ giao ca MMTB, sổ chế độ máy — menu riêng cho công nhân sản xuất. */
  'bao-cao-truong-ca-tron': [
    'so-tron',
    'so-giao-ca-mmtb',
    'so-che-do-may',
    'so-tron-list',
    'so-giao-ca-mmtb-list',
    'so-che-do-may-list'
  ],
  'report-forms': [
    'so-tron',
    'so-giao-ca-mmtb',
    'so-che-do-may',
    'machine-nvl-report',
    'mixing-report',
    'can-tu-dong',
    'can-kiem-kho',
    'machine-downtime-report',
    'shift-handover-report',
    'machine-run-log',
    'bao-cao-tuan',
    'bao-cao-thang',
    'bao-cao-ngay',
    'damaged-goods-report',
    'acceptance-report',
    'kiem-kho',
    'doi-soat',
    // form ↔ list (nút Danh sách / Sửa)
    'so-tron-list',
    'so-giao-ca-mmtb-list',
    'so-che-do-may-list',
    'machine-nvl-report-list',
    'mixing-report-list',
    'weighing-summary-list',
    'machine-downtime-list',
    'shift-handover-list',
    'machine-run-log-list',
    'bao-cao-thang-list',
    'bao-cao-ngay-list',
    'damaged-goods-report-list',
    'acceptance-report-list'
  ],
  'report-lists': [
    'so-tron-list',
    'so-giao-ca-mmtb-list',
    'so-che-do-may-list',
    'bao-cao-thang-list',
    'bao-cao-ngay-list',
    'machine-nvl-report-list',
    'mixing-report-list',
    'weighing-summary-list',
    'can-tu-dong',
    'can-tu-dong-pilot',
    'can-kiem-kho',
    'kiem-kho',
    'damaged-goods-report-list',
    'acceptance-report-list',
    'warehouse-history',
    'machine-downtime-list',
    'shift-handover-list',
    'machine-run-log-list'
  ],
  'production-reports': ['report-forms', 'report-lists']
};

export function resolveAccessTab(tab: AppTab | string): string {
  const raw = String(tab || '').trim();
  return TAB_ACCESS_ALIASES[raw] || raw;
}

/** Bổ sung tab card ẩn sau hub (report-forms / report-lists / …). */
export function expandImpliedHubTabs(tabs: Set<string>): Set<string> {
  const out = new Set(tabs);
  let changed = true;
  while (changed) {
    changed = false;
    for (const tab of [...out]) {
      const implied = HUB_IMPLIED_TABS[tab];
      if (!implied) continue;
      for (const next of implied) {
        if (!out.has(next)) {
          out.add(next);
          changed = true;
        }
      }
    }
  }
  return out;
}

/** Tập tab cha + con trong cây phân quyền + alias form. */
export function buildKnownPermissionTabSet(): Set<string> {
  const tabs = new Set<string>();
  for (const group of STAFF_MENU_VIEW_TREE) {
    if (group.menu) tabs.add(String(group.menu));
    for (const child of group.children) {
      if (child.tab) tabs.add(String(child.tab));
    }
  }
  for (const [from, to] of Object.entries(TAB_ACCESS_ALIASES)) {
    tabs.add(from);
    tabs.add(to);
  }
  for (const [hub, implied] of Object.entries(HUB_IMPLIED_TABS)) {
    tabs.add(hub);
    for (const tab of implied) tabs.add(tab);
  }
  // Hub phụ dùng trong App nhưng không nằm trong matrix
  tabs.add('factory');
  tabs.add('menu');
  tabs.add('form');
  tabs.add('inventory-catalog');
  return tabs;
}

/** Hub menu cha: được vào nếu có quyền cha hoặc bất kỳ menu con. */
export function hubHasAllowedChild(
  hubTab: string,
  allowed: Set<string>,
  scoped?: Set<string>
): boolean {
  if (allowed.has(hubTab)) return true;
  // Hub bàn giao: hiện nếu có quyền hướng dẫn lên đơn / lệnh SX (hoặc quyền đơn hàng cũ).
  if (hubTab === 'ban-giao') {
    return ['ban-giao-dh', 'ban-giao-lenh-sx', 'ban-giao-ke-hoach-cv', 'orders', 'production-orders'].some(tab =>
      allowed.has(tab)
    );
  }
  if (hubTab === 'inventory-catalog') {
    return ['materials', 'products'].some(tab => allowed.has(tab));
  }
  // Hai route kho dùng chung giao diện, nhưng quyền nghiệp vụ phải giữ riêng theo loại kho.
  // Chỉ dùng phép suy ngược này để mở route; không đưa vào expandImpliedHubTabs vì quyền
  // warehouse-slip cũ tuyệt đối không được tự biến thành quyền sửa/xóa cả hai kho mới.
  if (hubTab === 'warehouse-slip' || hubTab === 'warehouse-history') {
    return ['warehouse-slip-vat-tu', 'warehouse-slip-thanh-pham'].some(tab => allowed.has(tab));
  }
  const group = STAFF_MENU_VIEW_TREE.find(item => item.menu === hubTab);
  if (group) {
    if (scoped) {
      // Cùng một tab có thể nằm ở nhiều menu → chỉ tính khi được cấp đúng menu này.
      return group.children.some(child => scoped.has(permissionScopeKey(hubTab, String(child.tab))));
    }
    return group.children.some(child => allowed.has(child.tab));
  }
  if (hubTab === 'factory') {
    return [
      'factory-quan-doc',
      'factory-qc',
      'factory-cong-nhan',
      'factory-kho',
      'facility-management',
      'production-reports',
      'production-orders',
      'production-plan-history',
      'dot-san-xuat',
      'control-board'
    ].some(tab => allowed.has(tab) || hubHasAllowedChild(tab, allowed, scoped));
  }
  if (HUB_IMPLIED_TABS[hubTab]) {
    return HUB_IMPLIED_TABS[hubTab].some(tab => allowed.has(tab));
  }
  return false;
}

let duplicatedPermissionTabs: Set<string> | null = null;

/**
 * Tab xuất hiện ở nhiều menu cha (vd. `products` ở Kinh doanh / QC / Kho / CSVC)
 * → chỉ được hiển thị theo đúng menu đã cấp quyền, không dùng tập phẳng.
 */
export function getDuplicatedPermissionTabs(): Set<string> {
  if (!duplicatedPermissionTabs) {
    const seen = new Set<string>();
    const duplicated = new Set<string>();
    for (const group of STAFF_MENU_VIEW_TREE) {
      for (const child of group.children) {
        const tab = String(child.tab || '').trim();
        if (!tab) continue;
        if (seen.has(tab)) duplicated.add(tab);
        else seen.add(tab);
      }
    }
    duplicatedPermissionTabs = duplicated;
  }
  return duplicatedPermissionTabs;
}

export function isScopedPermissionTab(tab: string): boolean {
  return getDuplicatedPermissionTabs().has(String(tab || '').trim());
}
