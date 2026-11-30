import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDoLiDm,
  calculateDoLiDm,
  classifyProductPxGroup,
  isDiscontinuedWhiteSuProduct,
  normalizeDoLiToken,
  parseAmisSpecs,
  parseSongLengthMeters,
  parseProductionNameParts,
  composeProductionDisplayName,
  seedProductionSpecs,
  buildOrderProductionName,
  replaceCutLengthMeters,
  stripTrailingDuplicateCutAfterTem,
  replaceDoLiDmInProductionName,
  replaceDoLiTokenInProductionName,
  normalizeDoLiDm,
  normalizeDecimalCommasInText,
  extractDoLiDmNumber,
  stripDuplicateLiFromTenGoc,
  parseDoDaiMLength,
  buildCutAmisCodeFull,
  buildSouthOrderProductAmis,
  ensureAmisIntegerLiDot0,
  formatAmisDoLiToken,
  rewriteOrderVariantProductName,
  songStandardDinhMucKg,
  songSheetWeightFromStandardKg,
  extractDoDaiTamTieuChuan,
  resolveSongDoDaiTamTieuChuan,
  stripBareKgToken,
  abbreviateProductionNameFacts,
  extractAmisWidthM,
  detectOrderLineWidthMismatch,
  extractProductColor,
  reorderProductionNameQualifiers
} from './productProductionName.ts';

test('extractDoLiDm bắt (đm n li) và (đm n kg)', () => {
  assert.equal(extractDoLiDm('Tấm nhựa đặc - 6li ( đm 5.7 li ) - ECO'), '(đm 5.7 li)');
  assert.equal(extractDoLiDm('…(đm5.7li)…'), '(đm 5.7 li)');
  assert.equal(extractDoLiDm('…(đm 9,7 li)…'), '(đm 9.7 li)');
  assert.equal(extractDoLiDm('NHỰA SÓNG ( ĐM 7,8KG ) - 2M'), '(đm 7.8 kg)');
  assert.equal(extractDoLiDm('…( đm 5kg )…'), '(đm 5 kg)');
  assert.equal(extractDoLiDm('không có đm'), null);
});

test('normalizeDecimalCommasInText: , thập phân → .', () => {
  assert.equal(normalizeDecimalCommasInText('(đm 4,8 kg) - 1,08 - 2,4m'), '(đm 4.8 kg) - 1.08 - 2.4m');
  assert.equal(normalizeDecimalCommasInText('không số'), 'không số');
});

test('classifyProductPxGroup theo nhom_vthh', () => {
  assert.equal(classifyProductPxGroup('TP; PX Đặc'), 'dac');
  assert.equal(classifyProductPxGroup('TP; PX Sóng'), 'song');
  assert.equal(classifyProductPxGroup('TP; PX Rỗng'), 'rong');
});

test('parseAmisSpecs đọc li*m và zem', () => {
  assert.deepEqual(parseAmisSpecs('STD09-5.0li*1.52m(KT)'), {
    doLi: '5.0li',
    doDayM: '1.52m',
    zem: ''
  });
  assert.equal(parseAmisSpecs('STS02-11s-6zem').zem, '6ZEM');
});

test('Đặc: ưu tiên 8/9/20/30m làm m dài', () => {
  const a = parseProductionNameParts(
    'Tấm nhựa đặc màu TRẮNG - 8li ( đm 7.7 li ) - 8m - 2.1m - ECO',
    'TP; PX Đặc'
  );
  assert.equal(a.doLi, '8li');
  assert.equal(a.doLiDm, '(đm 7.7 li)');
  assert.equal(a.doDayM, '2.1m');
  assert.equal(a.doDaiM, '8m');
  assert.equal(a.mang, 'ECO');

  const b = parseProductionNameParts(
    'Tấm nhựa đặc màu KHUẾCH TÁN - 10li ( đm 9.7 li ) - 9m - 1.56m - ECO',
    'TP; PX Đặc'
  );
  assert.equal(b.doDayM, '1.56m');
  assert.equal(b.doDaiM, '9m');

  const c = parseProductionNameParts(
    'Tấm nhựa đặc màu TRẮNG - 5li ( đm 4.7 li ) - 2.1m - 30m hàng 100% NS Off - STD',
    'TP; PX Đặc'
  );
  assert.equal(c.doDayM, '2.1m');
  assert.equal(c.doDaiM, '30m');
  assert.equal(c.hangPhe, 'hàng chạy 100% NS Off');
  assert.ok(!c.tenGoc.includes('OFF'));

  const d = parseProductionNameParts(
    'Tấm nhựa đặc màu TRẮNG - 6li ( đm 5.7 li ) - 20m - 2.1m - STD',
    'TP; PX Đặc'
  );
  assert.equal(d.doDaiM, '20m');
  assert.equal(d.doDayM, '2.1m');
});

test('Đặc: li x khổ — không có m dài', () => {
  const parts = parseProductionNameParts(
    'Tấm nhựa đặc màu trắng sứ - 2.6li x 1.22m - STD',
    'TP; PX Đặc',
    'STD01-2.6li*1.22m'
  );
  assert.equal(parts.doLi, '2.6li');
  assert.equal(parts.doDayM, '1.22m');
  assert.equal(parts.doDaiM, '');
  assert.equal(parts.mang, 'STD');
});

test('Sóng: mét dài đúng theo tên SX (không max)', () => {
  assert.equal(parseSongLengthMeters('NHỰA 11 SÓNG XANH 6ZEM -6M'), 6);
  assert.equal(
    parseSongLengthMeters('NHỰA SÓNG XDT - NP - 11 SÓNG 4,8KG - 3,5M ( GIÁ RẺ )'),
    3.5
  );

  const short = seedProductionSpecs({
    tenSanXuat: 'NHỰA 11 SÓNG XANH 6ZEM -2M',
    maAmis: 'STS02-11s-6zem',
    nhomVthh: 'TP; PX Sóng'
  });
  assert.equal(short.tenGoc, 'NHỰA');
  assert.equal(short.mau, 'XANH');
  assert.equal(short.zem, '6ZEM', 'ZEM tách riêng khỏi tên gốc');
  assert.equal(short.soSong, '11');
  assert.equal(short.doLi, '', 'ZEM không phải độ li');
  assert.equal(short.doDaiM, '2m');
  assert.equal(short.productionName, 'NHỰA SÓNG XANH - 11 SÓNG - 6ZEM - 2m');

  const kgName = parseProductionNameParts(
    'NHỰA SÓNG XDT - NP - 11 SÓNG 4,8KG - 3,5M ( GIÁ RẺ )',
    'TP; PX Sóng'
  );
  assert.equal(kgName.doDaiM, '3.5m');
  assert.equal(kgName.doLi, '');
});

test('Sóng: kg trong tên là đm tấm 6m — kg/Tấm hiện tại / mét dài × 6', () => {
  assert.equal(songStandardDinhMucKg('11.6', '5.8'), '(đm 12 kg)');
  assert.equal(songStandardDinhMucKg('14.814', '6'), '(đm 14.814 kg)');
  assert.equal(songStandardDinhMucKg('29.629', '12'), '(đm 14.8145 kg)');
  assert.equal(songStandardDinhMucKg('', '6'), '');
  assert.equal(stripBareKgToken('NHỰA SÓNG 4,8KG (đm 4.8 kg)'), 'NHỰA SÓNG (đm 4.8 kg)');
});

test('Sóng: TL/tấm giữ 4 số sau dấu thập phân', () => {
  assert.equal(songSheetWeightFromStandardKg(9.5, 5), 7.9166);
  assert.equal(songSheetWeightFromStandardKg(6.4, 4), 4.2666);
  assert.equal(songSheetWeightFromStandardKg(8, 2.5), 3.3333);
  assert.equal(songSheetWeightFromStandardKg(9.5, 6), 9.5);
  assert.equal(songSheetWeightFromStandardKg(6.8, 3), 3.4);
});

test('Sóng: suy mét dài ĐM từ /6M trong tên hoặc mặc định 6m', () => {
  assert.equal(
    extractDoDaiTamTieuChuan('NHỰA SÓNG XDT - NP - 11 SÓNG 1,2LI ( DM 9.5KG/6M )- DÀI 3.5M'),
    '6m'
  );
  assert.equal(resolveSongDoDaiTamTieuChuan('', '(đm 9.5 kg)', ''), '6m');
  assert.equal(resolveSongDoDaiTamTieuChuan('', '(đm 9.5 kg)', '5.8'), '5.8m');
  assert.equal(resolveSongDoDaiTamTieuChuan('Tấm nhựa đặc màu TRẮNG - 2.5li', '', ''), '');
});

test('Đặc và Rỗng: không điền ĐM kg từ tên', () => {
  const dac = parseProductionNameParts(
    'Tấm nhựa đặc màu TRẮNG - STD - 8li - (đm 7.7 li) - (đm 4.8 kg) - 1.56m - 9m',
    'TP; PX Đặc'
  );
  assert.equal(dac.dinhMucKg, '');
  assert.equal(dac.doLiDm, '(đm 7.7 li)');
  const rong = parseProductionNameParts(
    'Tấm nhựa rỗng màu trắng trong - STD - 4.0li - (đm 12 kg) - 5.8m',
    'TP; PX Rỗng'
  );
  assert.equal(rong.dinhMucKg, '');
  assert.doesNotMatch(rong.tenGoc, /đm\s*12\s*kg/iu);
});

test('Rỗng: li x khổ x dài', () => {
  const a = parseProductionNameParts(
    'Tấm nhựa rỗng màu trắng trong - 4.2li x 2.1m x 6m hàng 100% phế - màng STD',
    'TP; PX Rỗng'
  );
  assert.equal(a.doDayM, '2.1m');
  assert.equal(a.doDaiM, '6m');
  assert.equal(a.mang, 'STD');

  const b = parseProductionNameParts(
    'Tấm nhựa rỗng màu trắng trong - 6li x 2.1m x 5.8m - màng ECO',
    'TP; PX Rỗng'
  );
  assert.equal(b.doDaiM, '5.8m');
  assert.equal(b.mang, 'ECO');

  const c = parseProductionNameParts(
    'Tấm nhựa rỗng màu XDT - 4.5li x 2.1m x 5.8m chạy 100% phế - màng LUX',
    'TP; PX Rỗng'
  );
  assert.equal(c.doDaiM, '5.8m');
  assert.equal(c.mang, 'LUX');
  assert.ok(c.hangPhe.includes('phế'));
});

test('compose: thông số trước, Màng – Phế – Giá rẻ ở cuối', () => {
  const name = composeProductionDisplayName(
    {
      tenGoc: 'Tấm nhựa đặc màu TRẮNG',
      doLi: '8li',
      doLiDm: '(đm 7.7 li)',
      doDayM: '1.56m',
      doDaiM: '9m',
      mang: 'STD',
      hangPhe: ''
    },
    'TP; PX Đặc'
  );
  assert.equal(
    name,
    'Tấm nhựa đặc màu TRẮNG - 8li - (đm 7.7 li) - 1.56m - 9m - STD'
  );
  assert.equal(
    composeProductionDisplayName(
      {
        tenGoc: 'Tấm nhựa đặc màu TRẮNG',
        doLi: '8li',
        doLiDm: '(đm 7.7 li)',
        dinhMucKg: '(đm 4.8 kg)',
        doDayM: '1.56m',
        doDaiM: '9m',
        mang: 'STD'
      },
      'TP; PX Đặc'
    ),
    'Tấm nhựa đặc màu TRẮNG - 8li - (đm 7.7 li) - 1.56m - 9m - STD'
  );
  assert.ok(name.endsWith('STD'));

  const waveNp = seedProductionSpecs({
    tenSanXuat: 'NHỰA SÓNG XDT - NP - 11 SÓNG - 5.55ZEM - (đm 4.8 kg/6m) - 2m',
    nhomVthh: 'TP; PX Sóng'
  });
  assert.equal(
    waveNp.productionName,
    'NHỰA SÓNG XDT - 11 SÓNG - 5.55ZEM - (đm 4.8 kg/6m) - 2m - NP'
  );

  const withAllSuffixes = composeProductionDisplayName({
    tenGoc: 'NHỰA SÓNG TRẮNG',
    soSong: '11',
    zem: '6ZEM',
    dinhMucKg: '(đm 4.8 kg)',
    doDaiM: '6m',
    mang: 'SUN PC',
    hangPhe: 'hàng nguyên phế',
    giaRe: 'Giá rẻ'
  }, 'TP; PX Sóng');
  assert.equal(withAllSuffixes, 'NHỰA SÓNG TRẮNG - 11 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 6m - SUN PC - Giá rẻ');

  // Có ZEM trong tên gốc → không ghép thêm segment độ li (kể cả lỡ truyền doLi = ZEM).
  const song = composeProductionDisplayName(
    { tenGoc: 'NHỰA 11 SÓNG XANH 6ZEM', doLi: '6ZEM', doDaiM: '6m' },
    'TP; PX Sóng'
  );
  assert.equal(song, 'NHỰA SÓNG XANH - 11 SÓNG - 6ZEM - 6m');
});

test('reorderProductionNameQualifiers: chỉ chuyển nhãn, giữ nguyên phần quy cách', () => {
  assert.equal(
    reorderProductionNameQualifiers('Tấm nhựa đặc màu XDT - STD - hàng nguyên phế - 1.22m - 30m - Giá rẻ', 'STD'),
    'Tấm nhựa đặc màu XDT - 1.22m - 30m - STD - hàng nguyên phế - Giá rẻ'
  );
  assert.equal(
    reorderProductionNameQualifiers('Tấm nhựa đặc màu XDT - STD - 1.22m - 30m', ''),
    'Tấm nhựa đặc màu XDT - STD - 1.22m - 30m'
  );
  assert.equal(
    reorderProductionNameQualifiers('NHỰA SÓNG TRẮNG - NP - 11 SÓNG - Giá rẻ - hàng nguyên phế - SUN PC - 6m', 'SUN PC'),
    'NHỰA SÓNG TRẮNG - 11 SÓNG - 6m - SUN PC - NP - hàng nguyên phế - Giá rẻ'
  );
});

test('buildOrderProductionName: cắt lẻ thay mét dài cuối', () => {
  const sx = 'Tấm nhựa đặc màu TRẮNG - 10li ( đm 9,7 li ) - 9m - 1,22m - STD';
  assert.equal(
    buildOrderProductionName(sx, { nhomVthh: 'TP; PX Đặc' }),
    'Tấm nhựa đặc màu TRẮNG - 10li - (đm 9.7 li) - 1.22m - 9m - STD'
  );
  assert.equal(
    buildOrderProductionName(sx, { nhomVthh: 'TP; PX Đặc', cutLengthM: 3 }),
    'Tấm nhựa đặc màu TRẮNG - 10li - (đm 9.7 li) - 1.22m - 3m - STD'
  );
});

test('hàng phế: chỉ khi tên SX ghi rõ, không suy diễn từ NP/mã AMIS', () => {
  const seed = (tenSanXuat: string, maAmis = '', nhomVthh = 'TP; PX Sóng') =>
    seedProductionSpecs({ tenSanXuat, maAmis, nhomVthh });

  // Token NP trong tên hoặc mã AMIS không còn gán hàng phế.
  assert.equal(seed('NHỰA 11 SÓNG XANH 6ZEM -2M', 'STS02-11s-6zem').hangPhe, '');
  assert.equal(seed('Màng PE - NP - 2m', 'STD01-NP-2m', 'TP; PX Đặc').hangPhe, '');
  assert.ok(!seed('NHỰA 11 SÓNG XANH 6ZEM -2M', 'STS02-11s-6zem').productionName.includes('phế'));

  // Cụm ghi rõ trong tên vẫn nhận + chuẩn hóa.
  assert.equal(
    seed('Tấm nhựa rỗng - 4.5li x 2.1m x 5.8m chạy 100% phế - màng LUX', '', 'TP; PX Rỗng').hangPhe,
    'hàng chạy 100% phế'
  );
  assert.equal(
    seed('Tấm đặc - 8li - 8m - hàng 100% NS Off', '', 'TP; PX Đặc').hangPhe,
    'hàng chạy 100% NS Off'
  );
  // Đặc + token OFF: tên sản xuất giữ OFF. Cột hàng phế vẫn là cụm NS Off.
  const offSeed = seed('Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.2li - 1.22m - 30m', 'STD06-NP2', 'TP; PX Đặc');
  assert.equal(offSeed.off, 'OFF');
  assert.equal(offSeed.hangPhe, 'hàng chạy 100% NS Off');
  assert.ok(/(^|[\s-])OFF(?=[\s-]|$)/u.test(offSeed.productionName));
  assert.ok(!offSeed.productionName.includes('hàng chạy 100% NS Off'));
  assert.ok(!offSeed.tenGoc.includes('OFF'));
  assert.equal(
    seed('Tấm đặc - 8li - 8m - hàng nguyên phế', '', 'TP; PX Đặc').hangPhe,
    'hàng nguyên phế'
  );
  assert.ok(
    seed('Tấm đặc - 8li - 8m - hàng nguyên phế', '', 'TP; PX Đặc').productionName.includes('hàng nguyên phế')
  );
  // Marker 100%NS chuẩn hóa về `100% NS`.
  assert.equal(seed('Tấm đặc - 8li - 8m - 100%NS - màng STD', '', 'TP; PX Đặc').hangPhe, '100% NS');
  assert.ok(
    seed('Tấm đặc - 8li - 8m - 100%NS - màng STD', '', 'TP; PX Đặc').productionName.includes('100% NS')
  );
  // Hàng tiêu chuẩn.
  assert.equal(seed('Tấm đặc - 8li - 8m - hàng tiêu chuẩn', '', 'TP; PX Đặc').hangPhe, 'hàng tiêu chuẩn');
  assert.ok(
    seed('Tấm đặc - 8li - 8m - hàng tiêu chuẩn', '', 'TP; PX Đặc').productionName.includes('hàng tiêu chuẩn')
  );
});

test('ZEM trong tên: không lấy/ghép độ li và đm-li (kể cả AMIS có -0.8li)', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc màu TRẮNG 8ZEM - hàng tiêu chuẩn - STD - 0.8li - 1.22m - 30m',
    maAmis: 'STD06-0.8li*1.22m',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(seeded.doLi, '');
  assert.equal(seeded.doLiDm, '');
  assert.equal(
    seeded.productionName,
    'Tấm nhựa đặc màu TRẮNG - 8ZEM - 1.22m - 30m - STD - hàng tiêu chuẩn'
  );
  // ZEM không bao giờ là độ li — kể cả khi không có li tường minh.
  assert.equal(
    seedProductionSpecs({ tenSanXuat: 'NHỰA 11 SÓNG XANH 6ZEM -2M', maAmis: 'STS02-11s-6zem', nhomVthh: 'TP; PX Sóng' }).doLi,
    ''
  );
  assert.equal(
    seedProductionSpecs({ tenSanXuat: 'NHỰA 11 SÓNG XANH 6ZEM -2M', maAmis: 'STS02-11s-6zem', nhomVthh: 'TP; PX Sóng' }).productionName,
    'NHỰA SÓNG XANH - 11 SÓNG - 6ZEM - 2m'
  );
});

test('stripTrailingDuplicateCutAfterTem: bỏ mét nối sau hậu tố tem', () => {
  const orderName = 'Tấm nhựa đặc XDT - ECO - 10li - (đm 5 li) - 2.1m - 3m (Dán Tem 2.5li) Màu Hồng MVCC Dán Tem 2 Đầu';
  assert.equal(
    stripTrailingDuplicateCutAfterTem(`${orderName} - 3m`),
    orderName
  );
  assert.equal(stripTrailingDuplicateCutAfterTem(orderName), orderName);
});

test('replaceCutLengthMeters: thay mét cuối, thiếu thì thêm - Nm', () => {
  assert.equal(
    replaceCutLengthMeters('Tấm nhựa đặc màu TRẮNG 8ZEM - hàng tiêu chuẩn - STD - 0.8li - 1.22m - 30m', 15),
    'Tấm nhựa đặc màu TRẮNG 8ZEM - hàng tiêu chuẩn - STD - 0.8li - 1.22m - 15m'
  );
  assert.equal(
    replaceCutLengthMeters('Tấm đặc - 8li - ECO', 3),
    'Tấm đặc - 8li - 3m - ECO'
  );
  assert.equal(
    replaceCutLengthMeters('Hàng mẫu - test', 2.5),
    'Hàng mẫu - test - 2.5m'
  );
  assert.equal(replaceCutLengthMeters('Tấm đặc - 8li', 0), 'Tấm đặc - 8li');
  assert.equal(replaceCutLengthMeters('', 5), '');
});

test('replaceCutLengthMeters: ưu tiên thay token m dài chính (lỗi 6m-8m)', () => {
  // M dài chính 6m không đứng cuối (cuối là khổ 2.1m): thay đúng 6m, không đụng 2.1m.
  assert.equal(
    replaceCutLengthMeters('Băng keo X - 6m - 2.1m', 8, 6),
    'Băng keo X - 8m - 2.1m'
  );
  // M dài chính đứng cuối: thay như thường.
  assert.equal(
    replaceCutLengthMeters('Tấm - 2.1m - 30m', 15, 30),
    'Tấm - 2.1m - 15m'
  );
  // Không truyền m dài chính: giữ hành vi cũ (thay token mét cuối).
  assert.equal(
    replaceCutLengthMeters('Băng keo X - 6m - 2.1m', 8),
    'Băng keo X - 6m - 8m'
  );
  // Không tìm thấy m dài chính trong chuỗi: fallback token cuối.
  assert.equal(
    replaceCutLengthMeters('Tấm - 2.1m - 9m', 3, 30),
    'Tấm - 2.1m - 3m'
  );
});

test('stripDuplicateLiFromTenGoc: cắt đuôi li trùng độ li', () => {
  assert.equal(
    stripDuplicateLiFromTenGoc('NHỰA SÓNG TRẮNG - NP - 11 SÓNG 1,2LI', '1.2li'),
    'NHỰA SÓNG TRẮNG - NP - 11 SÓNG'
  );
  // Khác số thì giữ nguyên.
  assert.equal(
    stripDuplicateLiFromTenGoc('Tấm đặc - 5li', '8li'),
    'Tấm đặc - 5li'
  );
  // Trong ngoặc (đm) thì giữ nguyên.
  assert.equal(
    stripDuplicateLiFromTenGoc('Tấm đặc (đm 5.7 li)', '5.7li'),
    'Tấm đặc (đm 5.7 li)'
  );
  // Không có độ li thì giữ nguyên.
  assert.equal(
    stripDuplicateLiFromTenGoc('NHỰA 11 SÓNG XANH 6ZEM', ''),
    'NHỰA 11 SÓNG XANH 6ZEM'
  );
});

test('seed Sóng STS06: tên gốc cắt đuôi li, tên ghép đúng', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG 1,2LI - 4M',
    maAmis: 'STS06-1.2li- NP',
    nhomVthh: 'TP; PX Sóng'
  });
  assert.equal(seeded.tenGoc, 'NHỰA SÓNG');
  assert.equal(seeded.mau, 'TRẮNG');
  assert.equal(seeded.np, 'NP');
  assert.equal(seeded.doLi, '1.2li');
  assert.equal(seeded.productionName, 'NHỰA SÓNG TRẮNG - 11 SÓNG - 1.2li - 4m - NP');
});

test('parseDoDaiMLength đọc số m dài từ ô Mét dài (SP cắt lẻ)', () => {
  assert.equal(parseDoDaiMLength('6m'), 6);
  assert.equal(parseDoDaiMLength('5.8m'), 5.8);
  assert.equal(parseDoDaiMLength('5,8m'), 5.8);
  assert.equal(parseDoDaiMLength('5.8'), 5.8);
  assert.equal(parseDoDaiMLength(' 9M '), 9);
  assert.equal(parseDoDaiMLength(''), null);
  assert.equal(parseDoDaiMLength('abc'), null);
  assert.equal(parseDoDaiMLength('0m'), null);
});

test('sóng NP2 (GIÁ RẺ): giữ marker vào hàng phế + tên ghép', () => {
  const parts = parseProductionNameParts(
    'NHỰA SÓNG XDT - NP - 11 SÓNG 4,8KG - 2M ( GIÁ RẺ )',
    'TP; PX Sóng',
    'STS02-4.8kg-6m NP2'
  );
  assert.equal(parts.hangPhe, '');
  assert.equal(parts.giaRe, 'Giá rẻ');
  assert.equal(parts.doDaiM, '2m');
  const seeded = seedProductionSpecs({
    tenSanXuat: 'NHỰA SÓNG XDT - NP - 11 SÓNG 4,8KG - 2M ( GIÁ RẺ )',
    maAmis: 'STS02-4.8kg-6m NP2',
    nhomVthh: 'TP; PX Sóng'
  });
  assert.equal(seeded.productionName, 'NHỰA SÓNG XDT - 11 SÓNG - 2m - Giá rẻ');
});

test('replaceCutLengthMeters: giữ (GIÁ RẺ) ở cuối tên', () => {
  assert.equal(
    replaceCutLengthMeters('NHỰA SÓNG XDT - NP - 11 SÓNG 4,8KG - 2M ( GIÁ RẺ )', 3),
    'NHỰA SÓNG XDT - 11 SÓNG 4,8KG - 3m - NP - ( GIÁ RẺ )'
  );
  assert.equal(
    replaceCutLengthMeters('NHỰA SÓNG XDT - 6m - hàng nguyên phế - SUN PC - Giá rẻ', 3),
    'NHỰA SÓNG XDT - 3m - SUN PC - hàng nguyên phế - Giá rẻ'
  );
});

test('Đặc: giữ NP trong ten_goc khi tên đã compose (miền nam SUNPC)', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc màu TRẮNG - NP - SUN PC - 2.5li - (đm 2.1 li) - 1.22m - 30m',
    maAmis: 'STD06-2.5li*1.22m-NP',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(seeded.tenGoc, 'Tấm nhựa đặc');
  assert.equal(seeded.mau, 'TRẮNG');
  assert.equal(seeded.np, 'NP');
  assert.equal(seeded.hangPhe, '');
  assert.equal(seeded.mang, 'SUN PC');
  assert.equal(seeded.doLi, '2.5li');
  assert.equal(seeded.doLiDm, '(đm 2.1 li)');
  assert.equal(seeded.doDayM, '1.22m');
  assert.equal(seeded.doDaiM, '30m');
  assert.equal(
    seeded.productionName,
    'Tấm nhựa đặc màu TRẮNG - 2.5li - (đm 2.1 li) - 1.22m - 30m - SUN PC - NP'
  );
});

test('Rỗng: giữ NP trong ten_goc khi tên đã compose (miền nam)', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa rỗng màu trắng trong - NP - STD - 4.0li - 5.8m',
    maAmis: 'ECR06-4.0li-5.8m-NP',
    nhomVthh: 'TP; PX Rỗng'
  });
  assert.equal(seeded.tenGoc, 'Tấm nhựa rỗng');
  assert.equal(seeded.mau, 'trắng trong');
  assert.equal(seeded.np, 'NP');
  assert.equal(seeded.mang, 'STD');
  assert.equal(seeded.doLi, '4.0li');
  assert.equal(seeded.doDaiM, '5.8m');
  assert.equal(
    seeded.productionName,
    'Tấm nhựa rỗng màu trắng trong - 4.0li - 5.8m - STD - NP'
  );
  assert.equal(
    composeProductionDisplayName({ ...seeded, doDayM: '2.1', doDaiM: '5.8' }, 'TP; PX Rỗng'),
    'Tấm nhựa rỗng màu trắng trong - 4.0li - 5.8m - STD - NP'
  );
  assert.equal(
    composeProductionDisplayName(
      { ...seeded, dinhMucKg: '(đm 12 kg)', doDayM: '2.1', doDaiM: '5.8' },
      'TP; PX Rỗng'
    ),
    'Tấm nhựa rỗng màu trắng trong - 4.0li - 5.8m - STD - NP'
  );
});

test('Rỗng: tên ghép bỏ khổ 2.1m mặc định nhưng vẫn lưu DB', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa rỗng màu trà - 4.5li x 2.1m x 6m - màng ECO',
    maAmis: 'ECR05-4.5li-6m',
    nhomVthh: 'TP; PX Rỗng'
  });
  assert.equal(seeded.doDayM, '2.1m');
  assert.equal(seeded.productionName, 'Tấm nhựa rỗng màu trà - 4.5li - 6m - ECO');
  // Khổ khác 2.1m thì giữ lại.
  assert.equal(
    composeProductionDisplayName(
      { tenGoc: 'Tấm nhựa rỗng', doLi: '4.5li', doDayM: '1.5m', doDaiM: '6m', mang: 'ECO' },
      'TP; PX Rỗng'
    ),
    'Tấm nhựa rỗng - 4.5li - 1.5m - 6m - ECO'
  );
  // Nhóm khác không bị bỏ khổ.
  assert.equal(
    composeProductionDisplayName(
      { tenGoc: 'Tấm nhựa đặc', doLi: '4.5li', doDayM: '2.1m', doDaiM: '30m', mang: 'ECO' },
      'TP; PX Đặc'
    ),
    'Tấm nhựa đặc - 4.5li - 2.1m - 30m - ECO'
  );
});

test('calculateDoLiDm: bảng trừ lùi theo mốc đã đối chiếu', () => {
  assert.equal(calculateDoLiDm('0.8li', 'TP; PX Đặc'), '(đm 0.75 li)');
  assert.equal(calculateDoLiDm('1.2li', 'TP; PX Đặc'), '(đm 1.1 li)');
  assert.equal(calculateDoLiDm('2.5li', 'TP; PX Đặc'), '(đm 2.4 li)');
  assert.equal(calculateDoLiDm('2.8li', 'TP; PX Đặc'), '(đm 2.6 li)');
  assert.equal(calculateDoLiDm('3li', 'TP; PX Đặc'), '(đm 2.8 li)');
  assert.equal(calculateDoLiDm('4li', 'TP; PX Đặc'), '(đm 3.8 li)');
  assert.equal(calculateDoLiDm('5li', 'TP; PX Đặc'), '(đm 4.7 li)');
  assert.equal(calculateDoLiDm('10li', 'TP; PX Đặc'), '(đm 9.7 li)');
  assert.equal(calculateDoLiDm('2.5li', 'TP; PX Rỗng'), '');
  assert.equal(calculateDoLiDm('', 'TP; PX Đặc'), '');
  assert.equal(calculateDoLiDm('6ZEM', 'TP; PX Đặc'), '');
});

test('Đặc thiếu đm trong tên: tự tính, tên có sẵn thì giữ', () => {
  const auto = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc màu XDT - 5li - 1.52m - 30m - STD',
    maAmis: 'STD02-5.0li*1.52m',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(auto.doLiDm, '(đm 4.7 li)');
  assert.ok(auto.productionName.includes('(đm 4.7 li)'));
  const kept = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc màu XDT - 1.2li ( đm 1,1li ) - 1.56m - 30m - STD',
    maAmis: 'STD02-1.2li*1.56m',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(kept.doLiDm, '(đm 1.1 li)');
  // Tên ghi đm thiếu chữ li `( đm 1,1 )` → extract bỏ qua, auto tính đúng giá trị.
  const autoFromUnitless = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc màu XDT - 1.2li ( đm 1,1 ) - 1.56m - 30m - STD',
    maAmis: 'STD02-1.2li*1.56m',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(autoFromUnitless.doLiDm, '(đm 1.1 li)');
});

test('ZEM chuẩn: có 8ZEM thì tên không kèm 0.8li / đm (AMIS vẫn có -0.8li)', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc màu XDT 8ZEM - 1.22m - 30m hàng nguyên phế - SUN PC',
    maAmis: 'STD02-0.8li*1.22m NP',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(seeded.doLi, '');
  assert.equal(seeded.doLiDm, '');
  assert.equal(
    seeded.productionName,
    'Tấm nhựa đặc màu XDT - 8ZEM - 1.22m - 30m - SUN PC - hàng nguyên phế'
  );
});

test('độ li dạng Ni (10i) vẫn nhận', () => {
  assert.equal(normalizeDoLiToken('10i'), '10li');
  assert.equal(normalizeDoLiToken('2.0li'), '2.0li');
  assert.equal(normalizeDoLiToken('6ZEM'), '');
  assert.equal(formatAmisDoLiToken('4li'), '4.0li');
  assert.equal(formatAmisDoLiToken('1'), '1.0li');
  assert.equal(formatAmisDoLiToken('10li'), '10li');
  assert.equal(formatAmisDoLiToken('2.5li'), '2.5li');
  assert.equal(ensureAmisIntegerLiDot0('STD05-4li*2.1m-NP'), 'STD05-4.0li*2.1m-NP');
  assert.equal(ensureAmisIntegerLiDot0('STS02-1li-NP TEM2li'), 'STS02-1.0li-NP TEM2.0li');
  const seeded = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc XDT - 10i ( đm 9,7 li ) - 9m - 1,22m - STD',
    maAmis: '',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(seeded.doLi, '10li');
});

test('isDiscontinuedWhiteSuProduct: chặn trắng sứ Đặc', () => {
  assert.equal(
    isDiscontinuedWhiteSuProduct({ group: 'TP; PX Đặc', maAmis: 'STD01-2.5li*1.22m', names: [] }),
    true
  );
  assert.equal(
    isDiscontinuedWhiteSuProduct({ group: 'TP; PX Đặc', maAmis: '', names: ['Tấm nhựa đặc màu trắng sứ'] }),
    true
  );
  assert.equal(
    isDiscontinuedWhiteSuProduct({ group: 'TP; PX Đặc', maAmis: 'STD02-1.2li*1.56m', names: ['Tấm XDT'] }),
    false
  );
  assert.equal(
    isDiscontinuedWhiteSuProduct({ group: 'TP; PX Rỗng', maAmis: 'STD01-2.5li*1.22m', names: [] }),
    false
  );
});

test('sóng đm-kg cuối tên được lưu dinhMucKg + tên ghép', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG 1LI - 6M ( đm 7,8kg )',
    maAmis: '',
    nhomVthh: 'TP; PX Sóng'
  });
  assert.equal(seeded.doLi, '1li');
  assert.equal(seeded.doLiDm, '', 'đm kg không còn nằm ở do_li_dm');
  assert.equal(seeded.dinhMucKg, '(đm 7.8 kg)');
  assert.equal(seeded.doDaiM, '6m');
  assert.equal(seeded.productionName, 'NHỰA SÓNG TRẮNG - 11 SÓNG - 1li - (đm 7.8 kg/6m) - 6m - NP');
});

test('TCMB: tách khỏi tên gốc, giữ trong phần thông số trước nhãn cuối', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc màu XDT - STD - TCMB - 2li - (đm 1.8 li) - 1.22m - 30m',
    maAmis: '',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(seeded.tcmb, 'TCMB');
  assert.equal(seeded.tenGoc, 'Tấm nhựa đặc');
  assert.equal(seeded.mau, 'XDT');
  assert.equal(
    seeded.productionName,
    'Tấm nhựa đặc màu XDT - TCMB - 2li - (đm 1.8 li) - 1.22m - 30m - STD'
  );
});

test('ZEM Đặc: tách khỏi tên gốc, ghép sau màu', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa đặc màu TRẮNG 8ZEM - STD - 1.22m - 30m',
    maAmis: '',
    nhomVthh: 'TP; PX Đặc'
  });
  assert.equal(seeded.zem, '8ZEM');
  assert.equal(seeded.doLi, '');
  assert.equal(seeded.tenGoc, 'Tấm nhựa đặc');
  assert.equal(seeded.mau, 'TRẮNG');
  assert.equal(seeded.productionName, 'Tấm nhựa đặc màu TRẮNG - 8ZEM - 1.22m - 30m - STD');
});

test('ZEM Sóng: giữ sau số sóng, đổi số sóng thay tại chỗ', () => {
  const seeded = seedProductionSpecs({
    tenSanXuat: 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG - 6ZEM - ( ĐM 4,8KG/6M ) - 2m',
    maAmis: '',
    nhomVthh: 'TP; PX Sóng'
  });
  assert.equal(seeded.zem, '6ZEM');
  assert.equal(seeded.soSong, '11');
  assert.equal(seeded.tenGoc, 'NHỰA SÓNG');
  assert.equal(seeded.mau, 'TRẮNG');
  assert.equal(seeded.np, 'NP');
  assert.equal(seeded.dinhMucKg, '(đm 4.8 kg)');
  assert.equal(
    seeded.productionName,
    'NHỰA SÓNG TRẮNG - 11 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 2m - NP'
  );

  const changed = composeProductionDisplayName({ ...seeded, soSong: '13' }, 'TP; PX Sóng');
  assert.equal(changed, 'NHỰA SÓNG TRẮNG - 13 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 2m - NP');
});

test('Sóng: tên SX không hiện khổ rộng; mét dài luôn có chữ m', () => {
  assert.equal(
    composeProductionDisplayName(
      {
        tenGoc: 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG',
        zem: '6ZEM',
        soSong: '11',
        dinhMucKg: '(đm 4.8 kg)',
        doDayM: '1.08',
        doDaiM: '2'
      },
      'TP; PX Sóng'
    ),
    'NHỰA SÓNG TRẮNG - 11 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 2m - NP'
  );
  assert.equal(
    composeProductionDisplayName(
      {
        tenGoc: 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG',
        zem: '6ZEM',
        dinhMucKg: '(đm 4.8 kg)',
        doDayM: '1,08',
        doDaiM: '2,4'
      },
      'TP; PX Sóng'
    ),
    'NHỰA SÓNG TRẮNG - 11 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 2.4m - NP'
  );
});

test('normalizeDoLiDm: nhận số trần hoặc chuỗi đm', () => {
  assert.equal(normalizeDoLiDm('0.75'), '(đm 0.75 li)');
  assert.equal(normalizeDoLiDm('7,8 kg'), '(đm 7.8 kg)');
  assert.equal(normalizeDoLiDm('(đm 0.9 li)'), '(đm 0.9 li)');
  assert.equal(normalizeDoLiDm('8', 'kg'), '(đm 8 kg)');
  assert.equal(normalizeDoLiDm(''), '');
  assert.equal(normalizeDoLiDm('2.5li'), '');
});

test('extractDoLiDmNumber: form đơn miền nam chỉ hiện số', () => {
  assert.equal(extractDoLiDmNumber('(đm 0.75 li)'), '0.75');
  assert.equal(extractDoLiDmNumber('(đm 7,8 kg)'), '7.8');
  assert.equal(extractDoLiDmNumber('0.9'), '0.9');
  assert.equal(extractDoLiDmNumber(''), '');
});

test('replaceDoLiDmInProductionName: chỉ thay (đm …), giữ token do_li', () => {
  assert.equal(
    replaceDoLiDmInProductionName(
      'Tấm nhựa đặc - STD - 0.8li - (đm 0.75 li) - 1.22m - 30m',
      '0.9'
    ),
    'Tấm nhựa đặc - STD - 0.8li - (đm 0.9 li) - 1.22m - 30m'
  );
  assert.equal(
    replaceDoLiDmInProductionName(
      'NHỰA SÓNG - 1li - (đm 7,8 kg) - 6m (Dán Tem 5li)',
      '8 kg'
    ),
    'NHỰA SÓNG - 1li - (đm 8 kg) - 6m (Dán Tem 5li)'
  );
  assert.equal(
    replaceDoLiDmInProductionName('Tấm nhựa - ECO - 0.8li - 1.22m - 30m', '0.7'),
    'Tấm nhựa - ECO - 0.8li - (đm 0.7 li) - 1.22m - 30m'
  );
});

test('replaceDoLiTokenInProductionName: Tem đổi độ li chính, giữ (đm n li)', () => {
  assert.equal(
    replaceDoLiTokenInProductionName(
      'Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.2li - (đm 1.1 li) - 1.22m - 30m',
      '1.5li'
    ),
    'Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.5li - (đm 1.1 li) - 1.22m - 30m'
  );
  assert.equal(
    replaceDoLiTokenInProductionName('NHỰA ĐẶC - 8li - 3m (Dán Tem 5li)', '1.5li'),
    'NHỰA ĐẶC - 1.5li - 3m (Dán Tem 5li)'
  );
});

test('buildOrderProductionName: ghi đè do_li_dm, không đổi do_li', () => {
  const name = buildOrderProductionName('Tấm nhựa đặc màu TRẮNG - hàng tiêu chuẩn - STD - 0.8li - 1.22m - 30m', {
    nhomVthh: 'TP; PX Đặc',
    cutLengthM: 15,
    doLiDm: '0.9'
  });
  assert.match(name, /0\.8li/);
  assert.match(name, /\(đm 0\.9 li\)/);
  assert.match(name, /15m/);
  assert.doesNotMatch(name, /\(đm 0\.75 li\)/);
});

test('buildOrderProductionName Sóng: ghi đè do_li_dm, không đổi do_li', () => {
  const name = buildOrderProductionName('NHỰA SÓNG TRẮNG - NP - 1.2li - 6m', {
    nhomVthh: 'TP; PX Sóng',
    cutLengthM: 7,
    doLiDm: '1.5'
  });
  assert.match(name, /1\.2li/);
  assert.match(name, /\(đm 1\.5 li\)/);
  assert.match(name, /7m/);
});

test('buildOrderProductionName: hàng ZEM không ghép độ li / đm-li dù có override', () => {
  const name = buildOrderProductionName('Tấm nhựa đặc màu TRẮNG 8ZEM - hàng tiêu chuẩn - STD - 1.22m - 30m', {
    nhomVthh: 'TP; PX Đặc',
    maAmis: 'STD06-0.8li*1.22m',
    cutLengthM: 15,
    doLiDm: '0.9'
  });
  assert.doesNotMatch(name, /0\.8li/);
  assert.doesNotMatch(name, /\(đm/);
  assert.match(name, /8ZEM/);
  assert.match(name, /15m/);
});

test('rewriteOrderVariantProductName: Đặc / Rỗng đổi độ li + khổ (+ dài)', () => {
  assert.equal(
    rewriteOrderVariantProductName({
      name: 'Tấm nhựa đặc Standart màu trà 3.5li x 1.82m',
      group: 'TP; PX Đặc',
      doLi: '2.5li',
      widthM: '1.22'
    }),
    'Tấm nhựa đặc Standart màu trà 2.5li x 1.22m'
  );
  assert.equal(
    rewriteOrderVariantProductName({
      name: 'Tấm nhựa đặc Standard màu xanh da trời 10i khổ 1.52m',
      group: 'TP; PX Đặc',
      doLi: '8li',
      widthM: 1.22
    }),
    'Tấm nhựa đặc Standard màu xanh da trời 8i khổ 1.22m'
  );
  assert.equal(
    rewriteOrderVariantProductName({
      name: 'Tấm nhựa rỗng Economic màu trắng sữa 4.5li x 2.1m x 5.8m',
      group: 'TP; PX Rỗng',
      doLi: '3li',
      widthM: 2.1,
      lengthM: 6
    }),
    'Tấm nhựa rỗng Economic màu trắng sữa 3li x 2.1m x 6m'
  );
  assert.equal(
    rewriteOrderVariantProductName({
      name: 'Tấm nhựa rỗng Economic màu trắng sữa 5li x 5.8m',
      group: 'TP; PX Rỗng',
      doLi: '4li',
      widthM: '1.22',
      lengthM: 6
    }),
    'Tấm nhựa rỗng Economic màu trắng sữa 4li x 1.22m x 6m'
  );
  assert.equal(
    rewriteOrderVariantProductName({
      name: 'Tấm nhựa rỗng Economic màu trắng sữa - 4.5li - 2.1m - 5.8m',
      group: 'TP; PX Rỗng',
      doLi: '3li',
      widthM: 1.52,
      lengthM: 6
    }),
    'Tấm nhựa rỗng Economic màu trắng sữa - 3li - 1.52m - 6m'
  );
});

test('buildSouthOrderProductAmis: miền nam tạo SP — Đặc giữ STD và NP, độ li theo tem, khổ theo ô khổ', () => {
  assert.equal(
    buildSouthOrderProductAmis({
      baseMaAmis: 'STD05-3li*1.82m-NP',
      nhomVthh: 'TP; PX Đặc',
      tem: '2.5li',
      cutWidthM: '1.52',
      cutLengthM: 30
    }),
    'STD05-2.5li*1.52m-NP'
  );
  assert.equal(
    buildSouthOrderProductAmis({
      baseMaAmis: 'STD05-3li*1.82m-NP2',
      nhomVthh: 'TP; PX Đặc',
      tem: '2.5li',
      cutWidthM: 1.52
    }),
    'STD05-2.5li*1.52m-NP2'
  );
});

test('buildSouthOrderProductAmis: Rỗng giữ độ li, đổi khổ và mét dài', () => {
  assert.equal(
    buildSouthOrderProductAmis({
      baseMaAmis: 'ECR06-4.0li-5.8m-NP',
      nhomVthh: 'TP; PX Rỗng',
      tem: '2.5li',
      cutWidthM: 1.22,
      cutLengthM: '6'
    }),
    'ECR06-4.0li*1.22m-6m-NP'
  );
});

test('buildSouthOrderProductAmis: Sóng không đổi độ li theo tem', () => {
  assert.equal(
    buildSouthOrderProductAmis({
      baseMaAmis: 'STS02-1.2li-NP',
      nhomVthh: 'TP; PX Sóng',
      tem: '1li',
      cutWidthM: 1.08,
      cutLengthM: 3
    }),
    'STS02-1.2li-NP'
  );
  assert.equal(
    buildSouthOrderProductAmis({
      baseMaAmis: 'STD05-4li*2.1m-NP',
      nhomVthh: 'TP; PX Đặc',
      cutWidthM: 2.1
    }),
    'STD05-4.0li*2.1m-NP'
  );
});

test('buildSouthOrderProductAmis: ZEM giữ nguyên mã', () => {
  assert.equal(
    buildSouthOrderProductAmis({
      baseMaAmis: 'STS06-11s-8zem-NP',
      nhomVthh: 'TP; PX Sóng',
      tenSanXuat: 'NHỰA SÓNG - 8ZEM',
      tem: '2li',
      cutLengthM: 2
    }),
    'STS06-11s-8zem-NP'
  );
});

test('buildCutAmisCodeFull: mẫu đủ info TC-màng-dài cuối', () => {
  assert.equal(
    buildCutAmisCodeFull({ baseMaAmis: 'STD06-0.8li*1.22m', cutLengthM: 30, mang: 'ECO', doLiDm: '0.75' }),
    'STD06-0.75li*1.22m-TC-ECO-30m'
  );
});

test('buildCutAmisCodeFull: miền nam giữ STD08, đủ màng mét ngày, không thành DAC', () => {
  assert.equal(
    buildCutAmisCodeFull({
      baseMaAmis: 'STD08-3.5li*1.82m-NP',
      nhomVthh: 'TP; PX Đặc',
      cutLengthM: 2,
      cutWidthM: 1.82,
      mang: 'SUN PC',
      ngayCat: '2026-11-03'
    }),
    'STD08-3.5li*1.82m-NP-SUNPC-2m (03.11.2026)'
  );
});

test('buildCutAmisCodeFull: giữ NP, không thêm TC', () => {
  assert.equal(
    buildCutAmisCodeFull({ baseMaAmis: 'STD06-0.8li*1.22m-NP', cutLengthM: 12 }),
    'STD06-0.8li*1.22m-NP-12m'
  );
});

test('buildCutAmisCodeFull: rỗng thay mét cuối + tem', () => {
  assert.equal(
    buildCutAmisCodeFull({
      baseMaAmis: 'X-30m',
      nhomVthh: 'TP; PX Rỗng',
      cutLengthM: 12,
      tem: '1.2li',
      mauTem: 'Vàng',
      danTem2Dau: true
    }),
    'X-TC-12m - TEM1.2li-MVKH-2DAU'
  );
});

test('buildCutAmisCodeFull: tên sản xuất rút thành viết tắt trong mã cắt lẻ', () => {
  assert.deepEqual(
    abbreviateProductionNameFacts('Tấm nhựa đặc màu TRẮNG 8ZEM - hàng tiêu chuẩn - STD - 0.8li - 1.22m - 30m'),
    ['TR', '8ZEM']
  );
  assert.deepEqual(
    abbreviateProductionNameFacts('NHỰA 11 SÓNG XANH 6ZEM'),
    ['XA', '11s', '6ZEM']
  );
  assert.deepEqual(
    abbreviateProductionNameFacts('NHỰA SÓNG TRẮNG - NP - 11 SÓNG 5KG - 6M'),
    ['TR', '11s', '5kg']
  );
  assert.equal(
    buildCutAmisCodeFull({
      baseMaAmis: 'STD06-0.8li*1.22m',
      cutLengthM: 30,
      mang: 'STD',
      doLiDm: '0.75',
      hangPhe: 'hàng tiêu chuẩn',
      tenSanXuat: 'Tấm nhựa đặc màu TRẮNG 8ZEM - hàng tiêu chuẩn - STD - 0.8li - 1.22m - 30m'
    }),
    'STD06-TR-8ZEM-0.75li*1.22m-TC-STD-30m'
  );
  assert.equal(
    buildCutAmisCodeFull({
      baseMaAmis: 'STS02-11s-6zem',
      tenSanXuat: 'NHỰA 11 SÓNG XANH 6ZEM'
    }),
    'STS02-XA-11s-6zem-TC'
  );
  assert.equal(
    buildCutAmisCodeFull({
      baseMaAmis: 'STS06-5.0kg-NP2',
      cutLengthM: 6,
      cutWidthM: 1.2,
      tenSanXuat: 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG 5KG - 6M'
    }),
    'STS06-TR-11s-5.0kg*1.2m-NP2-6m'
  );
});

test('buildCutAmisCodeFull: không đổi thì ra mã chuẩn hóa (để caller bỏ qua)', () => {
  assert.equal(buildCutAmisCodeFull({ baseMaAmis: 'STD06' }), 'STD06-TC');
  assert.equal(
    buildCutAmisCodeFull({ baseMaAmis: 'STD06-0.75li*1.22m-TC-ECO-30m', cutLengthM: 12, mang: 'ECO', doLiDm: '0.75' }),
    'STD06-0.75li*1.22m-TC-ECO-12m'
  );
});

test('detectOrderLineWidthMismatch: bắt dòng lai mã 2.1m + tên 1.22m (vụ DH015)', () => {
  const hit = detectOrderLineWidthMismatch(
    'STD08-2li*2.1m',
    'Tấm nhựa đặc màu XÁM - 2li ( đm 1.9 li ) - 30m - 1.22m - ECO'
  );
  assert.ok(hit);
  assert.equal(hit?.codeWidthM, 2.1);
  assert.deepEqual(hit?.nameWidthsM, [1.22]);
  // Đúng khổ thì null.
  assert.equal(detectOrderLineWidthMismatch(
    'STD08-2li*2.1m',
    'Tấm nhựa đặc màu XÁM - 2li ( đm 1.9 li ) - 30m - 2.1m - ECO'
  ), null);
  assert.equal(detectOrderLineWidthMismatch(
    'STD08-2li*1.82m-NP',
    'Tấm nhựa đặc màu XÁM - 2li ( đm 1.9 li ) - 1.82m - 30m - hàng chạy 100% phế - SUN PC'
  ), null);
  // Mã không ghi khổ / tên không có token mét / tên trống → không kết luận.
  assert.equal(detectOrderLineWidthMismatch('STS02-11s-6zem', 'NHỰA 11 SÓNG XANH 6ZEM'), null);
  assert.equal(detectOrderLineWidthMismatch('STD08-2li*2.1m', 'Hàng mẫu không ghi khổ'), null);
  assert.equal(detectOrderLineWidthMismatch('STD08-2li*2.1m', ''), null);
  assert.equal(extractAmisWidthM('STD08-2li*2.1m'), 2.1);
  assert.equal(extractAmisWidthM('STD08-2li*1.82m-NP'), 1.82);
  assert.equal(extractAmisWidthM('STS02-11s-6zem'), null);
});

test('detectOrderLineWidthMismatch: bỏ qua mét dài, không chặn nhầm hàng rỗng/cắt', () => {
  // Rỗng: tên có 2.1m + 5.8m → chỉ đối chiếu 2.1m.
  assert.equal(detectOrderLineWidthMismatch(
    'ECR05-4li*2.1m-TC-5.8m',
    'Tấm nhựa rỗng Economic màu trà 4li x 2.1m x 5.8m'
  ), null);
  // Tên chỉ ghi mét dài, không ghi khổ → không kết luận (tránh chặn nhầm).
  assert.equal(detectOrderLineWidthMismatch('STD08-2li*2.1m', 'Hàng cắt lẻ 6m'), null);
});

test('seedProductionSpecs: round-trip idempotent khi ten_san_xuat đã là tên canonical', () => {
  const cases: Array<{ tenSanXuat: string; maAmis?: string; nhomVthh: string }> = [
    {
      tenSanXuat: 'NHỰA 11 SÓNG XANH 6ZEM -2M',
      maAmis: 'STS02-11s-6zem',
      nhomVthh: 'TP; PX Sóng'
    },
    {
      tenSanXuat: 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG 5,8KG - 5M ( GIÁ RẺ )',
      nhomVthh: 'TP; PX Sóng'
    },
    {
      tenSanXuat: 'NHỰA SÓNG TRẮNG - NP - 11 SÓNG 1LI - 6M ( đm 7,8kg )',
      nhomVthh: 'TP; PX Sóng'
    },
    {
      tenSanXuat: 'Tấm nhựa rỗng màu trà - 4.5li x 2.1m x 6m - màng ECO',
      maAmis: 'ECR05-4.5li-6m',
      nhomVthh: 'TP; PX Rỗng'
    },
    {
      tenSanXuat: 'Tấm nhựa đặc màu XDT - 1.6li ( đm 1,5li ) - 1.52m - 30m - hàng chạy 100% phế - STD',
      nhomVthh: 'TP; PX Đặc'
    }
  ];
  for (const input of cases) {
    const first = seedProductionSpecs(input);
    const second = seedProductionSpecs({
      tenSanXuat: first.productionName,
      maAmis: input.maAmis,
      nhomVthh: input.nhomVthh
    });
    assert.equal(second.productionName, first.productionName, `round-trip: ${input.tenSanXuat}`);
  }
});

test('màu Trắng và trắng sữa là hai màu khác nhau', () => {
  assert.equal(extractProductColor('Tấm nhựa rỗng màu trắng sữa - STD - 4.5li - 5.8m'), 'trắng sữa');
  assert.equal(extractProductColor('NHỰA SÓNG TRẮNG - NP - 11 SÓNG - 2m'), 'TRẮNG');
  assert.equal(extractProductColor('Tấm nhựa rỗng màu trắng xứ - ECO - 4.5li - 5.8m'), 'trắng sữa');
  assert.notEqual(
    extractProductColor('NHỰA SÓNG TRẮNG'),
    extractProductColor('Tấm nhựa rỗng màu trắng sữa')
  );
  const sua = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa rỗng màu trắng sữa - NP - STD - 4.5li - 5.8m',
    nhomVthh: 'TP; PX Rỗng'
  });
  const trang = seedProductionSpecs({
    tenSanXuat: 'Tấm nhựa rỗng màu Trắng - NP - STD - 4.5li - 5.8m',
    nhomVthh: 'TP; PX Rỗng'
  });
  assert.equal(sua.mau, 'trắng sữa');
  assert.equal(trang.mau, 'Trắng');
  assert.equal(sua.productionName, 'Tấm nhựa rỗng màu trắng sữa - 4.5li - 5.8m - STD - NP');
  assert.equal(trang.productionName, 'Tấm nhựa rỗng màu Trắng - 4.5li - 5.8m - STD - NP');
  assert.equal(
    abbreviateProductionNameFacts('Tấm nhựa rỗng màu trắng sữa')[0],
    'TSUA'
  );
  assert.equal(abbreviateProductionNameFacts('NHỰA SÓNG TRẮNG')[0], 'TR');
});

test('buildOrderProductionName: Sóng Miền Bắc có ZEM + doLiDm ổn định ngay lần đầu (không phụ thuộc số lần lưu)', () => {
  const opts = { nhomVthh: 'TP; PX Sóng', mien: 'Miền Bắc', doLiDm: '(đm 0.9 li)' };
  for (const name of ['NHỰA SÓNG TRẮNG - 11 SÓNG 6ZEM - DÀI 3M', 'NHỰA SÓNG TRẮNG - 11 SÓNG - 6ZEM - 3m']) {
    const once = buildOrderProductionName(name, opts);
    assert.equal(once, 'NHỰA SÓNG TRẮNG - 11 SÓNG - (đm 0.9 li) - 3m');
    assert.equal(buildOrderProductionName(once, opts), once);
  }
});

test('buildOrderProductionName: Sóng Miền Nam hàng ZEM vẫn không nhận (đm …)', () => {
  const opts = { nhomVthh: 'TP; PX Sóng', mien: 'Miền Nam', doLiDm: '(đm 0.9 li)' };
  const name = 'NHỰA SÓNG TRẮNG - 11 SÓNG - 6ZEM - 3m';
  assert.equal(buildOrderProductionName(name, opts), name);
});

test('buildOrderProductionName: doLi không hợp lệ (số trần) không xóa độ li hiện có', () => {
  const name = 'Tấm nhựa đặc màu TRẮNG - 3li - 1.22m - 6m';
  const out = buildOrderProductionName(name, { nhomVthh: 'TP; PX Đặc', mien: 'Miền Nam', doLi: '2' });
  assert.ok(/\b3li\b/u.test(out), out);
});
