import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LOAI_NHAP_OPTIONS,
  LOAI_XUAT_KHAC,
  LOAI_XUAT_MAY,
  LOAI_XUAT_MAY_PTDM,
  LOAI_XUAT_PHE_BAM,
  LOAI_XUAT_PHE_CAI,
  LOAI_XUAT_TRA_NCC,
  needsDotSo
} from '../../src/features/xuat-nhap-tong-hop/model';

test('phiếu nhập không bao giờ có đợt', () => {
  for (const loaiNhap of LOAI_NHAP_OPTIONS) {
    assert.equal(needsDotSo('nhap', loaiNhap), false, loaiNhap);
  }
  // Kể cả khi state cũ còn loại xuất của form xuất.
  assert.equal(needsDotSo('nhap', LOAI_XUAT_MAY), false);
});

test('chỉ xuất NVL cho sản xuất (xuất đến máy) theo dõi đợt', () => {
  assert.equal(needsDotSo('xuat', LOAI_XUAT_MAY), true);
  assert.equal(needsDotSo('xuat', LOAI_XUAT_MAY_PTDM), true);
  assert.equal(needsDotSo('xuat', LOAI_XUAT_PHE_BAM), false);
  assert.equal(needsDotSo('xuat', LOAI_XUAT_PHE_CAI), false);
  assert.equal(needsDotSo('xuat', LOAI_XUAT_TRA_NCC), false);
  assert.equal(needsDotSo('xuat', LOAI_XUAT_KHAC), false);
});
