import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { chuTonPheu, docTonPheu, lanTayLongIndexes, luuTonPheu } from './lanTayLong';
import type { PhieuGiaoCaInput } from './printPhieuGiaoCa';

// Bản in kéo theo logo .png mà Node không tự đọc được.
registerHooks({
  load: (url, context, nextLoad) =>
    url.endsWith('.png')
      ? { format: 'module', source: "export default 'logo.png'", shortCircuit: true }
      : nextLoad(url, context)
});
const { buildPhieuGiaoCaHtml } = await import('./printPhieuGiaoCa');

const vatTu = (ten: string, lan: string[]) => ({
  key: ten, ma_nvl: ten, ten_nvl: ten, dvt: 'Kg', dinh_muc: '', ton_dau_ca: '', lay_trong_kho: '',
  lan, tong_su_dung: 0, ton_cuoi_ca: 0
});
const input = (lanTayLong?: number[]): PhieuGiaoCaInput => ({
  header: {
    tieuDeMay: 'M1', kyHieu: '', lanBanHanh: '', ngayHieuLuc: '', gioTu: '', gioDen: '',
    ngay: '2026-12-22', soPhieu: '', nguoiThucHien: '', tenMay: 'M1'
  },
  vatTu: [vatTu('A', ['75', '145']), vatTu('B', ['25', ''])],
  lanTayLong,
  giaoCaNote: '', thanhPham: [], hangLoi: [], suCoLuuY: '',
  chuKy: { thuKhoVatTu: '', truongCa: '', thuKhoThanhPham: '', keHoachSanXuat: '' }
});
const demTN = (html: string) => html.split('>TN</span>').length - 1;

test('đọc các lần tẩy lồng từ coi_tron_mau', () => {
  assert.deepEqual(
    lanTayLongIndexes([
      { ma_sp: 'A', nvl: [] },
      { loai: 'lan_coi', items: [{ lan: 1, ma_sp: 'A' }, { lan: 7, tay_long: true }] }
    ]),
    [6]
  );
  assert.deepEqual(lanTayLongIndexes(undefined), []);
});

test('in TN phía trên số kg của lần tẩy lồng, bỏ qua ô trống và lần thường', () => {
  const html = buildPhieuGiaoCaHtml(input([1]));
  assert.equal(demTN(html), 1);
  assert.match(html, /<span class="tay-long">TN<\/span>145\.0<\/td>/);
});

test('không có lần tẩy lồng thì không in TN', () => {
  assert.equal(demTN(buildPhieuGiaoCaHtml(input())), 0);
});

test('tồn ca trên phễu đọc đúng và chỉ in khi có nhập', () => {
  const cu = docTonPheu([{ ma_sp: 'A' }, { loai: 'lan_coi', items: [], ton_pheu: '120' }]);
  assert.deepEqual(cu, { dau: '', kho: '', sd: '', cuoi: '120' });
  assert.equal(chuTonPheu(cu), '120 kg');
  assert.equal(docTonPheu([{ loai: 'lan_coi', items: [] }]), null);
  const du = { dau: '10', kho: '5', sd: '', cuoi: '120' };
  assert.deepEqual(luuTonPheu(du), { ton_pheu_dau: '10', ton_pheu_kho: '5', ton_pheu: '120' });
  assert.deepEqual(docTonPheu([{ loai: 'lan_coi', items: [], ...luuTonPheu(du) }]), du);
  assert.equal(chuTonPheu(du), '120 kg (Tồn đầu ca 10 kg, Lấy kho 5 kg)');
  assert.match(buildPhieuGiaoCaHtml({ ...input(), tonPheu: '120 kg' }), /Tồn trên phễu giao ca: <b>120 kg/);
  assert.doesNotMatch(buildPhieuGiaoCaHtml(input()), /Tồn trên phễu giao ca/);
});
