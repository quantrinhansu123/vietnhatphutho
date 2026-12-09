import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_NGHIEM_THU_CHECKLIST_ITEMS,
  DEFAULT_SUB_BRANCH_LABEL,
  NGHIEM_THU_DEPARTMENTS,
  NGHIEM_THU_NOTICE_INFO,
  buildFishboneDiagramData,
  buildSeedRecordFromTemplate,
  collectSubBranchNames,
  filterChecklistItems,
  findMissingTemplateItems,
  isValidIsoDate,
  normalizeChecklistItem,
  summarizeChecklist
} from '../../src/features/nghiem-thu/checklistData';
import {
  parseChecklistCreateUpdateBody,
  parseChecklistPatchBody
} from '../../src/features/nghiem-thu/checklistRoutes';
import {
  buildNghiemThuPrintHtml,
  groupDepartmentPrintRows
} from '../../src/features/nghiem-thu/checklistPrint';
import type { NghiemThuChecklistItem } from '../../src/features/nghiem-thu/types';

test('Notice 131126/TB-VN template strictly matches 7 departments and 7 original targets with deadline 2026-11-30', () => {
  assert.equal(NGHIEM_THU_NOTICE_INFO.soVanBan, '131126/TB-VN');
  assert.equal(NGHIEM_THU_NOTICE_INFO.hanHoanThanh, '2026-11-30');
  assert.equal(NGHIEM_THU_DEPARTMENTS.length, 7);
  assert.equal(DEFAULT_NGHIEM_THU_CHECKLIST_ITEMS.length, 7);

  const codes = new Set(DEFAULT_NGHIEM_THU_CHECKLIST_ITEMS.map(item => item.ma_mau));
  assert.equal(codes.size, 7);

  for (const dept of NGHIEM_THU_DEPARTMENTS) {
    const deptItems = DEFAULT_NGHIEM_THU_CHECKLIST_ITEMS.filter(item => item.ma_bo_phan === dept.code);
    assert.equal(deptItems.length, 1, `Expected 1 original target item for ${dept.code}`);
    assert.equal(deptItems[0].tieu_de, dept.target);
    assert.equal(deptItems[0].mo_ta, '');
    assert.equal(deptItems[0].phan_phu, '');
  }

  for (const item of DEFAULT_NGHIEM_THU_CHECKLIST_ITEMS) {
    assert.equal(item.han_hoan_thanh, '2026-11-30');
    const row = buildSeedRecordFromTemplate(item);
    assert.equal(row.da_hoan_thanh, false);
    assert.equal(row.ngay_hoan_thanh, null);
    assert.ok(row.ten_bo_phan.length > 0);
  }
});

test('isValidIsoDate checks calendar validity including leap years', () => {
  assert.equal(isValidIsoDate('2026-11-30'), true);
  assert.equal(isValidIsoDate('2028-02-29'), true);
  assert.equal(isValidIsoDate('2026-02-29'), false);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidIsoDate('30/11/2026'), false);
});

test('findMissingTemplateItems is idempotent', () => {
  assert.equal(findMissingTemplateItems([]).length, 7);
  const partial = findMissingTemplateItems([{ ma_mau: 'kd-01' }, { ma_mau: 'it-01' }, { ma_mau: null }]);
  assert.equal(partial.length, 5);
  const full = findMissingTemplateItems(DEFAULT_NGHIEM_THU_CHECKLIST_ITEMS.map(item => ({ ma_mau: item.ma_mau })));
  assert.equal(full.length, 0);
});

test('summarizeChecklist and filterChecklistItems compute progress and filter accurately', () => {
  const sampleItems: NghiemThuChecklistItem[] = [
    {
      id: '1',
      ma_bo_phan: 'kinh-doanh',
      ten_bo_phan: 'Bộ phận Kinh doanh',
      chi_tieu_chinh: 'Hoàn thiện dữ liệu mã hàng',
      tieu_de: 'Chuẩn hóa mã AMIS',
      mo_ta: 'Đặc, rỗng, sóng',
      thu_tu: 101,
      da_hoan_thanh: true,
      ngay_hoan_thanh: '2026-11-25',
      nguoi_hoan_thanh: 'Minh',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: 'Đã duyệt',
      ma_mau: 'kd-01'
    },
    {
      id: '2',
      ma_bo_phan: 'quan-doc',
      ten_bo_phan: 'Quản đốc',
      chi_tieu_chinh: 'Hoàn thiện Lệnh sản xuất',
      tieu_de: 'Lập lệnh sản xuất chuẩn',
      mo_ta: 'Theo máy và đơn hàng',
      thu_tu: 201,
      da_hoan_thanh: true,
      ngay_hoan_thanh: '2026-11-26',
      nguoi_hoan_thanh: 'Hùng',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: '',
      ma_mau: 'qd-01'
    },
    {
      id: '3',
      ma_bo_phan: 'quan-doc',
      ten_bo_phan: 'Quản đốc',
      chi_tieu_chinh: 'Hoàn thiện Kế hoạch sản xuất',
      tieu_de: 'Kế hoạch ca theo tuần',
      mo_ta: '',
      thu_tu: 202,
      da_hoan_thanh: false,
      ngay_hoan_thanh: '',
      nguoi_hoan_thanh: '',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: 'Đang kiểm thử',
      ma_mau: 'qd-02'
    }
  ];

  const summary = summarizeChecklist(sampleItems);
  assert.equal(summary.total, 3);
  assert.equal(summary.done, 2);
  assert.equal(summary.remaining, 1);
  assert.equal(summary.percent, 67);
  // Only Kinh doanh (1/1) is complete; departments with 0 items must not count as complete
  assert.equal(summary.completedDepartments, 1);
  assert.equal(summary.departments.find(d => d.code === 'kinh-doanh')?.isComplete, true);
  assert.equal(summary.departments.find(d => d.code === 'it')?.isComplete, false);

  assert.equal(filterChecklistItems(sampleItems, { status: 'done' }).length, 2);
  assert.equal(filterChecklistItems(sampleItems, { status: 'pending' }).length, 1);
  assert.equal(filterChecklistItems(sampleItems, { department: 'quan-doc' }).length, 2);
  assert.equal(filterChecklistItems(sampleItems, { query: 'đặc, rỗng' }).length, 1);
  assert.equal(filterChecklistItems(sampleItems, { query: 'Hùng' }).length, 1);
});

test('normalizeChecklistItem rejects invalid rows and sanitizes dates', () => {
  assert.equal(normalizeChecklistItem(null), null);
  assert.equal(normalizeChecklistItem({ id: '1', ma_bo_phan: 'it', tieu_de: '' }), null);
  const normalized = normalizeChecklistItem({
    id: 'abc',
    ma_bo_phan: 'it',
    tieu_de: 'Kiểm thử hệ thống',
    da_hoan_thanh: true,
    ngay_hoan_thanh: '2026-11-28T00:00:00Z',
    han_hoan_thanh: 'invalid-date'
  });
  assert.ok(normalized);
  assert.equal(normalized!.ngay_hoan_thanh, '2026-11-28');
  assert.equal(normalized!.han_hoan_thanh, '');
  assert.equal(normalized!.ten_bo_phan, 'Bộ phận IT');
});

test('parseChecklistCreateUpdateBody and parseChecklistPatchBody validate payloads cleanly', () => {
  const missingTitle = parseChecklistCreateUpdateBody({ ma_bo_phan: 'it', tieu_de: '   ' });
  assert.ok('error' in missingTitle);

  const badDept = parseChecklistCreateUpdateBody({ ma_bo_phan: 'khong-ton-tai', tieu_de: 'Test' });
  assert.ok('error' in badDept);

  const badDate = parseChecklistCreateUpdateBody({
    ma_bo_phan: 'it',
    tieu_de: 'Test',
    da_hoan_thanh: true,
    ngay_hoan_thanh: '2026-02-30'
  });
  assert.ok('error' in badDate);

  const validCreate = parseChecklistCreateUpdateBody({
    ma_bo_phan: 'qc-thong-ke',
    tieu_de: 'Khóa MASTER DATA',
    da_hoan_thanh: false,
    ngay_hoan_thanh: '2026-11-20'
  });
  assert.ok(!('error' in validCreate));
  assert.equal(validCreate.record.ngay_hoan_thanh, null);
  assert.equal(validCreate.record.han_hoan_thanh, '2026-11-30');

  const emptyPatch = parseChecklistPatchBody({});
  assert.ok('error' in emptyPatch);

  const validPatch = parseChecklistPatchBody({
    da_hoan_thanh: true,
    ngay_hoan_thanh: '2026-11-29',
    nguoi_hoan_thanh: 'Lan'
  });
  assert.ok(!('error' in validPatch));
  assert.equal(validPatch.patch.da_hoan_thanh, true);
  assert.equal(validPatch.patch.ngay_hoan_thanh, '2026-11-29');

  const uncheckPatch = parseChecklistPatchBody({ da_hoan_thanh: false });
  assert.ok(!('error' in uncheckPatch));
  assert.equal(uncheckPatch.patch.da_hoan_thanh, false);
  assert.equal(uncheckPatch.patch.ngay_hoan_thanh, null);
});

test('buildNghiemThuPrintHtml renders logo, national motto, 7 departments and escapes HTML', () => {
  const sampleItems: NghiemThuChecklistItem[] = [
    {
      id: '1',
      ma_bo_phan: 'kinh-doanh',
      ten_bo_phan: 'Bộ phận Kinh doanh',
      chi_tieu_chinh: 'Hoàn thiện dữ liệu mã hàng các loại sản phẩm',
      phan_phu: 'Hoàn thiện dữ liệu',
      tieu_de: 'Kiểm tra <script>alert(1)</script> & mã "AMIS"',
      mo_ta: 'Đặc, rỗng, sóng',
      thu_tu: 101,
      da_hoan_thanh: true,
      ngay_hoan_thanh: '2026-11-28',
      nguoi_hoan_thanh: 'Quản trị viên',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: '',
      ma_mau: 'kd-01'
    },
    {
      id: '2',
      ma_bo_phan: 'kinh-doanh',
      ten_bo_phan: 'Bộ phận Kinh doanh',
      chi_tieu_chinh: 'Hoàn thiện dữ liệu mã hàng các loại sản phẩm',
      phan_phu: 'Lên được đơn hàng',
      tieu_de: 'Lên đơn hàng',
      mo_ta: '',
      thu_tu: 102,
      da_hoan_thanh: true,
      ngay_hoan_thanh: '2026-12-09',
      nguoi_hoan_thanh: 'Quản trị viên',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: '',
      ma_mau: ''
    },
    {
      id: '3',
      ma_bo_phan: 'kinh-doanh',
      ten_bo_phan: 'Bộ phận Kinh doanh',
      chi_tieu_chinh: 'Hoàn thiện dữ liệu mã hàng các loại sản phẩm',
      phan_phu: 'lên được đơn hàng',
      tieu_de: 'Lên được đơn cắt lẻ',
      mo_ta: '',
      thu_tu: 103,
      da_hoan_thanh: true,
      ngay_hoan_thanh: '2026-12-09',
      nguoi_hoan_thanh: 'Quản trị viên',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: '',
      ma_mau: ''
    }
  ];

  const grouped = groupDepartmentPrintRows(sampleItems);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].label, 'Hoàn thiện dữ liệu');
  assert.equal(grouped[0].items.length, 1);
  assert.equal(grouped[1].label, 'Lên được đơn hàng');
  assert.equal(grouped[1].items.length, 2);

  const logoUrl = 'http://127.0.0.1:3001/assets/logovietnhat_1.png';
  const minutesHtml = buildNghiemThuPrintHtml({
    mode: 'bien-ban',
    items: sampleItems,
    logoUrl,
    reportDateIso: '2026-11-30'
  });

  assert.ok(minutesHtml.includes(`src="${logoUrl}"`));
  assert.ok(minutesHtml.includes('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM'));
  assert.ok(minutesHtml.includes('Độc lập - Tự do - Hạnh phúc'));
  assert.ok(minutesHtml.includes('CÔNG TY CP SẢN XUẤT CN VÀ TM VIỆT NHẬT'));
  assert.ok(minutesHtml.includes('131126/BBNT-VN'));
  assert.ok(minutesHtml.includes('1.000.000đ/bộ phận'));
  assert.ok(minutesHtml.includes('2.000.000đ/người'));
  assert.ok(minutesHtml.includes('CHỦ TỊCH HĐQT'));
  assert.ok(minutesHtml.includes('Bộ phận Kinh doanh'));
  assert.ok(minutesHtml.includes('Bộ phận IT'));
  assert.ok(minutesHtml.includes('<tr class="sub-group-row">'));
  assert.equal(minutesHtml.match(/Lên được đơn hàng/g)?.length, 1);
  assert.ok(minutesHtml.includes('Lên đơn hàng'));
  assert.ok(minutesHtml.includes('Lên được đơn cắt lẻ'));
  assert.ok(!minutesHtml.includes('[Hoàn thiện dữ liệu]'));
  assert.ok(!minutesHtml.includes('Quản trị viên'));
  assert.ok(!minutesHtml.includes('<script>alert(1)</script>'));
  assert.ok(minutesHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const noticeHtml = buildNghiemThuPrintHtml({
    mode: 'thong-bao',
    items: sampleItems,
    logoUrl
  });
  assert.ok(noticeHtml.includes(`src="${logoUrl}"`));
  assert.ok(noticeHtml.includes('131126/TB-VN'));
  assert.ok(noticeHtml.includes('THÔNG BÁO'));
  assert.ok(noticeHtml.includes('Phú Thọ, ngày 13 tháng 11 năm 2026'));
  assert.ok(noticeHtml.includes('CHỦ TỊCH HĐQT'));
});

test('buildFishboneDiagramData groups Main -> Sub -> Requirement with balanced top/bottom ribs', () => {
  const items: NghiemThuChecklistItem[] = [
    {
      id: 'kd-1',
      ma_bo_phan: 'kinh-doanh',
      ten_bo_phan: 'Bộ phận Kinh doanh',
      chi_tieu_chinh: 'Hoàn thiện dữ liệu mã hàng các loại sản phẩm',
      phan_phu: 'Mã hàng sản phẩm',
      tieu_de: 'Chuẩn hóa mã đặc/rỗng/sóng',
      mo_ta: '',
      thu_tu: 101,
      da_hoan_thanh: true,
      ngay_hoan_thanh: '2026-11-20',
      nguoi_hoan_thanh: 'An',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: '',
      ma_mau: ''
    },
    {
      id: 'kd-2',
      ma_bo_phan: 'kinh-doanh',
      ten_bo_phan: 'Bộ phận Kinh doanh',
      chi_tieu_chinh: 'Hoàn thiện dữ liệu mã hàng các loại sản phẩm',
      phan_phu: 'mã hàng sản phẩm',
      tieu_de: 'Cập nhật định mức quy đổi',
      mo_ta: '',
      thu_tu: 102,
      da_hoan_thanh: false,
      ngay_hoan_thanh: '',
      nguoi_hoan_thanh: '',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: '',
      ma_mau: ''
    },
    {
      id: 'kd-3',
      ma_bo_phan: 'kinh-doanh',
      ten_bo_phan: 'Bộ phận Kinh doanh',
      chi_tieu_chinh: 'Hoàn thiện dữ liệu mã hàng các loại sản phẩm',
      phan_phu: 'Đơn hàng',
      tieu_de: 'Đồng bộ đơn bán hàng',
      mo_ta: '',
      thu_tu: 103,
      da_hoan_thanh: true,
      ngay_hoan_thanh: '2026-11-22',
      nguoi_hoan_thanh: 'Bình',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: '',
      ma_mau: ''
    },
    {
      id: 'qd-1',
      ma_bo_phan: 'quan-doc',
      ten_bo_phan: 'Quản đốc',
      chi_tieu_chinh: 'Hoàn thiện Lệnh sản xuất, Kế hoạch Sản xuất',
      phan_phu: '',
      tieu_de: 'Hoàn thiện Lệnh sản xuất, Kế hoạch Sản xuất',
      mo_ta: '',
      thu_tu: 201,
      da_hoan_thanh: false,
      ngay_hoan_thanh: '',
      nguoi_hoan_thanh: '',
      han_hoan_thanh: '2026-11-30',
      ghi_chu: '',
      ma_mau: 'qd-01'
    }
  ];

  const full = buildFishboneDiagramData(items);
  assert.equal(full.bones.length, 7);
  assert.equal(full.topBones.length, 4);
  assert.equal(full.bottomBones.length, 3);

  const kdBone = full.topBones[0];
  assert.equal(kdBone.dept.code, 'kinh-doanh');
  assert.equal(kdBone.done, 2);
  assert.equal(kdBone.total, 3);
  assert.equal(kdBone.subBranches.length, 2);
  assert.equal(kdBone.subBranches[0].label, 'Mã hàng sản phẩm');
  assert.equal(kdBone.subBranches[0].items.length, 2);
  assert.equal(kdBone.subBranches[0].done, 1);
  assert.equal(kdBone.subBranches[1].label, 'Đơn hàng');
  assert.equal(kdBone.subBranches[1].isComplete, true);

  const qdBone = full.bottomBones[0];
  assert.equal(qdBone.dept.code, 'quan-doc');
  assert.equal(qdBone.subBranches.length, 1);
  assert.equal(qdBone.subBranches[0].label, DEFAULT_SUB_BRANCH_LABEL);
  assert.equal(qdBone.subBranches[0].isDefault, true);

  const filtered = buildFishboneDiagramData(items, { hideEmptyBones: true });
  assert.equal(filtered.bones.length, 2);
  assert.equal(filtered.topBones.length, 1);
  assert.equal(filtered.bottomBones.length, 1);

  const multiSelected = buildFishboneDiagramData(items, {
    selectedDepartments: ['kinh-doanh', 'qc-thong-ke', 'it']
  });
  assert.deepEqual(
    multiSelected.bones.map(bone => bone.dept.code),
    ['kinh-doanh', 'qc-thong-ke', 'it']
  );
  assert.equal(multiSelected.topBones.length, 2);
  assert.equal(multiSelected.bottomBones.length, 1);

  const noneSelected = buildFishboneDiagramData(items, { selectedDepartments: [] });
  assert.equal(noneSelected.bones.length, 0);

  assert.equal(
    filterChecklistItems(items, { departments: ['kinh-doanh', 'quan-doc'] }).length,
    4
  );
  assert.equal(filterChecklistItems(items, { departments: ['quan-doc'] }).length, 1);
  assert.equal(filterChecklistItems(items, { departments: [] }).length, 0);

  assert.deepEqual(collectSubBranchNames(items, 'kinh-doanh'), ['Mã hàng sản phẩm', 'Đơn hàng']);
  assert.equal(filterChecklistItems(items, { query: 'đơn hàng' }).length, 1);

  const created = parseChecklistCreateUpdateBody({
    ma_bo_phan: 'quan-doc',
    phan_phu: '  Lệnh sản xuất  ',
    tieu_de: 'Kiểm tra tạo lệnh SX'
  });
  assert.ok(!('error' in created));
  assert.equal(created.record.phan_phu, 'Lệnh sản xuất');

  const patched = parseChecklistPatchBody({ phan_phu: 'Kế hoạch SX' });
  assert.ok(!('error' in patched));
  assert.equal(patched.patch.phan_phu, 'Kế hoạch SX');
});
