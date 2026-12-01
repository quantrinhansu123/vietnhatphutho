import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  foldSearchText,
  matchesSearch,
  splitCommaSearchTerms,
  withinOneEdit
} from '../../src/utils/searchNormalize';

const yes = (hay: string, q: string) => assert.equal(matchesSearch(hay, q), true, `"${q}" phải khớp "${hay}"`);
const no = (hay: string, q: string, mode: 'strict' | 'fuzzy' = 'strict') =>
  assert.equal(matchesSearch(hay, q, mode), false, `"${q}" KHÔNG được khớp "${hay}"`);

const DAC = 'Tấm nhựa đặc XDT - 2,5LI - (đm 2.3 li) - 1.22m - 30m - STD';
const SONG = 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG 6ZEM - ( ĐM 4.8KG/6M ) - DÀI 2,5m';

describe('foldSearchText', () => {
  it('bỏ dấu, hoa thường, đ, NFD/NFC, full-width, nbsp', () => {
    assert.equal(foldSearchText('TRẮNG SỨ Đặc'), 'trang su dac');
    assert.equal(foldSearchText('Trắng'), 'trang');
    assert.equal(foldSearchText('２．５ＬＩ'), '2.5li');
    assert.equal(foldSearchText('a b'), 'a b');
    assert.equal(foldSearchText('1.22×30'), '1.22x30');
    assert.equal(foldSearchText('a–b'), 'a-b');
  });
});

describe('số thập phân', () => {
  it('2.5 / 2,5 / 2.50 / 2,50 cùng khớp 2,5LI và 2,5m', () => {
    for (const q of ['2.5', '2,5', '2.50', '2,50', '2.500']) {
      yes(DAC, q);
      yes(SONG, q);
    }
  });
  it('không khớp nhầm số khác', () => {
    for (const q of ['2.55', '12.5', '25', '5', '0.25', '2.4']) no('Tấm đặc 2,5li', q);
    no('Tấm đặc 12.5li', '2.5');
    no('Tấm đặc 2.55li', '2.5');
    no('Tấm đặc 22.5m', '2.5');
    no('Tấm đặc 25li', '2.5');
  });
  it('số nguyên không khớp phần nguyên của số thập phân dài hơn / số lớn hơn', () => {
    no('Tấm 12li', '2');
    no('Tấm 2.5li', '2');
    yes('Tấm 2li', '2');
    yes('Tấm 2.0li', '2');
  });
});

describe('đơn vị li / ly / mm / cm / m', () => {
  it('2.5li = 2,5li = 2.5 li = 2.5ly = 2.5mm = li 2.5 = i', () => {
    for (const q of ['2.5li', '2,5li', '2.5 li', '2.5LI', '2.5ly', '2.5lí', '2.5mm', '2,5 mm', 'li 2.5', 'li2.5', 'ly 2,5', '2.5i']) {
      yes('Tấm nhựa đặc XDT 2,5LI', q);
    }
  });
  it('đơn vị phải cùng loại khi có đơn vị', () => {
    no('Tấm đặc 2.5li', '2.5m');
    no('Tấm đặc 2.5li', '2.5kg');
    no('Dài 2.5m', '2.5li');
    no('Dài 2.5m', '2.5mm');
  });
  it('cm quy về m', () => {
    yes('Dài 2.5m', '250cm');
    yes('Khổ 1.22m', '122cm');
    yes('Khổ 1.22m', '122 cm');
    no('Khổ 1.22m', '120cm');
    yes('Khổ 150cm', '1,5m');
  });
  it('2m4 = 2.4m, 1m22 = 1.22m, nhưng m2 là mét vuông', () => {
    yes('Dài 2m4', '2.4m');
    yes('Dài 2.4m', '2m4');
    yes('Khổ 1m22', '1,22m');
    no('Dài 2m4', '2.5m');
    yes('Diện tích 5m2', '5m2');
    no('Diện tích 5m2', '5.2m');
  });
  it('kg / zem / sóng', () => {
    yes(SONG, '4.8kg');
    yes(SONG, '4,8 kg');
    yes(SONG, 'kg 4.8');
    yes(SONG, '6zem');
    yes(SONG, '6 zem');
    yes(SONG, 'zem 6');
    yes(SONG, '11 song');
    yes(SONG, '6m');
    no(SONG, '4.9kg');
    no(SONG, '7zem');
  });
});

describe('thứ tự, ký tự phân cách, nhiều token', () => {
  it('token đảo thứ tự', () => {
    yes(DAC, '2.5li xdt');
    yes(DAC, 'xdt 2,5 li');
    yes(DAC, '1.22m 2.5li');
    yes(DAC, 'std 30m 2.5');
  });
  it('kích thước 1.22 x 30 / 1,22*30', () => {
    yes(DAC, '1.22 x 30');
    yes(DAC, '1,22x30');
    yes(DAC, '1.22×30');
    yes(DAC, '1.22*30');
    no(DAC, '1.22 x 31');
  });
  it('dấu / gạch / ngoặc / gạch ngang unicode', () => {
    yes(DAC, 'đm 2,3li');
    yes(DAC, '(2.3 li)');
    yes(DAC, 'xdt–2.5li');
    yes(SONG, '4.8kg/6m');
    yes(SONG, '4,8kg/6m');
    no(SONG, '4.8kg/7m');
  });
  it('Unicode NFC/NFD, hoa thường, khoảng trắng thừa', () => {
    yes(DAC, 'TẤM   NHỰA   ĐẶC');
    yes(DAC, 'tam nhua dac');
    yes(DAC, 'Tấm nhựa');
    yes(DAC, '  2.5LI  ');
  });
});

describe('mã sản phẩm', () => {
  const code = 'STD01-TRẮNG SỨ-2li*1.22m';
  it('khớp theo mã, có/không phân cách', () => {
    yes(code, 'std01');
    yes(code, 'STD01-trang');
    yes(code, 'std-01');
    yes(code, 'std 01');
    yes(code, 'std01trangsu');
    yes(code, '2li 1,22m');
  });
  it('mã chứa số không bị coi là số riêng', () => {
    no('STS01-XANH', '1');
    yes('STS01-XANH', '01'); // số có 0 đầu = phần mã
    no('Tấm 1li', '01');
    yes('STS01-XANH 1li', '1');
  });
  it('mã số dài tìm theo chuỗi con', () => {
    yes('SP000123 Tấm', '0001');
    yes('SP000123 Tấm', '123');
    no('Tấm 1.23m', '123');
  });
  it('không nhầm mã khác', () => {
    no(code, 'std02');
    no(code, 'std-02');
  });
});

describe('gần đúng có kiểm soát', () => {
  it('chặt: gõ sai không khớp; fuzzy: sai 1 ký tự thì khớp', () => {
    no('Tấm nhựa trắng sứ', 'trang suu');
    assert.equal(matchesSearch('Tấm nhựa trắng sữa', 'nhuaa', 'fuzzy'), true);
    assert.equal(matchesSearch('Tấm nhựa trắng sữa', 'nhuaa'), false);
    assert.equal(matchesSearch('Nhựa sóng xanh', 'sogn xanh', 'fuzzy'), false); // < 5 ký tự: không fuzzy
    assert.equal(matchesSearch('Nhựa trắng sữa', 'xnah', 'fuzzy'), false);
    assert.equal(matchesSearch('Nhựa trắng sữa', 'trnag', 'fuzzy'), true); // đảo 2 ký tự
    assert.equal(matchesSearch('Tấm nhựa trắng sữa', 'trangg', 'fuzzy'), true);
  });
  it('fuzzy không bao giờ nới số', () => {
    no('Tấm nhựa 2.5li', 'nhuaa 2.6li', 'fuzzy');
    no('Tấm nhựa 2.5li', 'nhuaa 12.5', 'fuzzy');
  });
  it('withinOneEdit', () => {
    assert.equal(withinOneEdit('trang', 'trnag'), true);
    assert.equal(withinOneEdit('trang', 'trang'), true);
    assert.equal(withinOneEdit('trang', 'trangg'), true);
    assert.equal(withinOneEdit('trang', 'tran'), true);
    assert.equal(withinOneEdit('trang', 'xrang'), true);
    assert.equal(withinOneEdit('trang', 'tring2'), false);
    assert.equal(withinOneEdit('trang', 'xanh'), false);
  });
});

describe('splitCommaSearchTerms', () => {
  it('dấu phẩy thập phân không tách từ khóa; dấu phẩy khác vẫn tách', () => {
    assert.deepEqual(splitCommaSearchTerms('2,5li'), ['2,5li']);
    assert.deepEqual(splitCommaSearchTerms('Hưng Yên, Phế'), ['Hưng Yên', 'Phế']);
    assert.deepEqual(splitCommaSearchTerms('xanh, 2,5li, 1,22m'), ['xanh', '2,5li', '1,22m']);
    assert.deepEqual(splitCommaSearchTerms(' , ,'), []);
  });
});

describe('truy vấn rỗng / chỉ ký tự phân cách', () => {
  it('không có token thì khớp tất cả', () => {
    yes(DAC, '');
    yes(DAC, ' - ');
  });
});
