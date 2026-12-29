/**
 * Sơ đồ tổ chức cố định theo bản công ty ban hành (29/12/2026).
 * Nhân sự được xếp vào ô theo phòng ban + chức vụ trên hồ sơ; chỉ là cách hiển thị,
 * không đổi dữ liệu và không liên quan phân quyền.
 */
export type OrgNode = {
  id: string;
  title: string;
  /** Phòng ban trên hồ sơ (so khớp không dấu). Trống = phòng nào cũng được. */
  department?: RegExp;
  /** Chức vụ trên hồ sơ (so khớp không dấu). Trống = ô chỉ làm tiêu đề. */
  role?: RegExp;
  /** 'list' = các ô con xếp dọc; 'row' = xếp ngang; 'pair' = hai ô đầu ngang hàng, còn lại xếp dọc. */
  layout?: 'list' | 'row' | 'pair';
  children?: OrgNode[];
};

export function foldOrgText(value: string) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const BGD = /ban giam doc/;
const KD = /kinh doanh/;
const NS = /nhan su/;
const IT = /(^| )it( |$)/;
const KT = /ke toan/;
const SX = /^san xuat$|bo phan san xuat/;

export const ORG_CHART: OrgNode = {
  id: 'tgd',
  title: 'Tổng Giám đốc kiêm Chủ tịch HĐQT',
  department: BGD,
  role: /chu tich hdqt|tong giam doc/,
  children: [{
    id: 'gddh',
    title: 'Giám đốc điều hành',
    department: BGD,
    role: /giam doc dieu hanh/,
    layout: 'row',
    children: [
      { id: 'kd', title: 'Phòng Kinh doanh', children: [
        { id: 'kd-truong', title: 'Trưởng phòng Kinh doanh', department: KD, role: /^truong phong/, layout: 'list', children: [
          { id: 'kd-vp', title: 'Nhân viên văn phòng', department: KD, role: /nhan vien (van phong|dieu phoi)/ },
          { id: 'kd-tt', title: 'Nhân viên thị trường', department: KD, role: /^nhan vien (thi truong|kinh doanh)$/ },
          { id: 'kd-online', title: 'Nhân viên KD online', department: KD, role: /online/ },
          { id: 'kd-xe', title: 'Lái xe tải', department: KD, role: /lai xe tai/ }
        ] }
      ] },
      { id: 'ns', title: 'Phòng Nhân sự', children: [
        { id: 'ns-hcns', title: 'Phụ trách HCNS', department: NS, role: /^nhan su$|hcns|phu trach nhan su/, layout: 'list', children: [
          { id: 'ns-bv', title: 'Bảo vệ', department: NS, role: /bao ve/ },
          { id: 'ns-cd', title: 'Cấp dưỡng', department: NS, role: /cap duong/ }
        ] }
      ] },
      { id: 'it', title: 'Phòng IT', children: [
        { id: 'it-nv', title: 'Nhân viên IT', department: IT, role: /./ }
      ] },
      { id: 'kt', title: 'Phòng Kế toán và Kho', children: [
        // Người đứng đầu phòng đang giữ chức vụ "Quản trị viên" để không mất quyền quản trị.
        { id: 'kt-truong', title: 'Trưởng bộ phận', department: KT, role: /truong bo phan|quan tri vien/, layout: 'row', children: [
          { id: 'kt-quy', title: 'Thủ quỹ', department: KT, role: /thu quy/ },
          { id: 'kt-nv', title: 'Nhân viên', department: KT, role: /nhan vien (ke toan|tong hop)|^ke toan/ },
          { id: 'kt-qc', title: 'Thống kê-QC', department: KT, role: /thong ke/ },
          { id: 'kt-vt', title: 'Kho vật tư', department: KT, role: /kho vat tu/ },
          { id: 'kt-tp', title: 'Kho thành phẩm', layout: 'list', children: [
            { id: 'kt-totruong', title: 'Tổ trưởng kho', department: KT, role: /to truong kho/, layout: 'list', children: [
              { id: 'kt-thukho', title: 'Thủ kho', department: KT, role: /^thu kho( thanh pham)?$/, layout: 'list', children: [
                { id: 'kt-phukho', title: 'Phụ kho', department: KT, role: /phu kho/ }
              ] }
            ] }
          ] }
        ] }
      ] },
      { id: 'sx', title: 'Bộ phận Sản xuất', layout: 'pair', children: [
        { id: 'sx-ql', title: 'Quản lý SX', department: SX, role: /quan ly san xuat|quan ly sx/ },
        { id: 'sx-qd', title: 'Quản đốc', department: SX, role: /^quan doc/ },
        { id: 'sx-codien', title: 'Cơ điện', department: SX, role: /co dien/ },
        // Hồ sơ chưa ghi công nhân thuộc PC hay PET; trưởng bộ phận hiện đều là PX PC nên xếp vào PC.
        { id: 'sx-pc', title: 'PC', department: SX, role: /px pc|cong nhan|ky thuat/ },
        { id: 'sx-pet', title: 'PET', department: SX, role: /(^| )pet( |$)/ },
        { id: 'sx-xenang', title: 'Lái xe nâng', department: SX, role: /xe nang/ }
      ] }
    ]
  }]
};

/** Xếp mỗi người vào đúng một ô (ô đầu tiên khớp). Ai không khớp trả về ở `unplaced`. */
export function placeInOrgChart<T extends { department: string; role: string }>(members: T[], root: OrgNode = ORG_CHART) {
  const nodes: OrgNode[] = [];
  const walk = (node: OrgNode) => {
    nodes.push(node);
    node.children?.forEach(walk);
  };
  walk(root);

  const placed = new Map<string, T[]>();
  const unplaced: T[] = [];
  for (const member of members) {
    const department = foldOrgText(member.department);
    const role = foldOrgText(member.role);
    const node = nodes.find(item => item.role?.test(role) && (!item.department || item.department.test(department)));
    if (!node) unplaced.push(member);
    else placed.set(node.id, [...(placed.get(node.id) || []), member]);
  }
  return { placed, unplaced };
}
