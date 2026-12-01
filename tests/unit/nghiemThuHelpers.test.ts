import assert from 'node:assert/strict';
import test from 'node:test';
import {
  combineNgayGio,
  extractClipboardImageFiles,
  isValidTimeHm,
  matchesNghiemThuSearch,
  normalizeNghiemThuImages
} from '../../src/features/nghiem-thu/helpers';

test('normalizeNghiemThuImages keeps https URLs and drops data URLs', () => {
  const images = normalizeNghiemThuImages([
    { url: 'https://res.cloudinary.com/demo/image/upload/a.jpg', public_id: 'a' },
    { url: 'data:image/png;base64,AAAA', public_id: 'bad' },
    { url: '/relative.png' },
    null,
    { imageUrl: 'http://example.com/b.png', publicId: 'b' }
  ]);
  assert.deepEqual(images, [
    { url: 'https://res.cloudinary.com/demo/image/upload/a.jpg', public_id: 'a' },
    { url: 'http://example.com/b.png', public_id: 'b' }
  ]);
});

test('combineNgayGio and time validation', () => {
  assert.equal(isValidTimeHm('08:30'), true);
  assert.equal(isValidTimeHm('24:00'), false);
  const iso = combineNgayGio('2026-12-01', '09:15');
  assert.ok(iso);
  assert.ok(!Number.isNaN(new Date(iso!).getTime()));
  assert.equal(combineNgayGio('2026-02-30', '09:15'), null);
});

test('matchesNghiemThuSearch finds text fields', () => {
  const record = {
    id: '1',
    ngay_thoi_gian: '2026-12-01T02:15:00.000Z',
    mo_ta_van_de: 'Lỗi in tem',
    phuong_an_giai_quyet: 'Đổi ribbon',
    ngay_hoan_thanh: '2026-12-02',
    anh_minh_hoa: [],
    nguoi_lap: 'An'
  };
  assert.equal(matchesNghiemThuSearch(record, 'ribbon'), true);
  assert.equal(matchesNghiemThuSearch(record, 'không có'), false);
});

test('extractClipboardImageFiles reads image items', () => {
  const file = new File([new Uint8Array([1, 2, 3])], 'paste.png', { type: 'image/png' });
  const clipboardData = {
    items: [
      {
        kind: 'file',
        type: 'image/png',
        getAsFile: () => file
      }
    ],
    files: [] as File[]
  } as unknown as DataTransfer;
  assert.equal(extractClipboardImageFiles(clipboardData).length, 1);
  assert.deepEqual(extractClipboardImageFiles(null), []);
});
