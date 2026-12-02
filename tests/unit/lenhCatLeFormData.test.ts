import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cutOrderQuantityRegion, loadCutProductCatalog, readCutFormApi } from '../../src/features/lenh-cat-le/formData';

const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json' }
});
const regionReply = (url: string | URL | Request) => {
  const north = decodeURIComponent(String(url)).includes('Miền Bắc');
  return reply({
    sourceTables: [north ? 'san_pham_mb' : 'san_pham_mn'],
    products: [{ id: north ? 'north-id' : 'south-id', ma_sp: 'SAME-AMIS', ten_sp: north ? 'Bắc' : 'Nam' }]
  });
};
describe('cut form catalogue loading', () => {
  it('does not mistake the string zero for a South quantity when autofilling', () => {
    assert.equal(cutOrderQuantityRegion('Đơn cắt lẻ miền Bắc', { soLuongBac: '1', soLuongTrung: '0', soLuongNam: '0' }), 'slBac');
    assert.equal(cutOrderQuantityRegion('Đơn cắt lẻ miền Nam', { soLuongBac: '0', soLuongNam: '2' }), 'slNam');
    assert.equal(cutOrderQuantityRegion('Đơn cắt lẻ miền Bắc', { soLuongTrung: '3', soLuongNam: '0' }), 'slTrung');
    assert.equal(cutOrderQuantityRegion('Đơn cắt lẻ miền Nam', {}), 'slNam');
    assert.equal(cutOrderQuantityRegion('Đơn cắt lẻ', {}), 'slBac');
    assert.equal(cutOrderQuantityRegion('Đơn cắt lẻ miền Bắc', { soLuongBac: '1', soLuongNam: '1' }), '');
  });
  it('loads both regional tables, preserving distinct products sharing an AMIS code', async () => {
    const data = await loadCutProductCatalog(async url => regionReply(url));
    assert.equal(data.rows.length, 2);
    assert.deepEqual(data.rows.map(row => row.mien), ['Miền Bắc', 'Miền Nam']);
    assert.deepEqual(data.rows.map(row => row.id), ['north-id', 'south-id']);
    assert.deepEqual(data.warnings, []);
  });
  it('keeps the working region and reports the unavailable region', async () => {
    const data = await loadCutProductCatalog(async url => decodeURIComponent(String(url)).includes('Miền Bắc')
      ? reply({ error: 'Mất kết nối' }, 503) : regionReply(url));
    assert.equal(data.rows.length, 1);
    assert.equal(data.rows[0].id, 'south-id');
    assert.match(data.warnings[0], /Miền Bắc: Mất kết nối/);
  });
  it('rejects legacy or malformed catalogue responses rather than showing silent empty options', async () => {
    await assert.rejects(loadCutProductCatalog(async () => reply({ products: [], sourceTables: ['san_pham'] })), /không hợp lệ/);
    await assert.rejects(loadCutProductCatalog(async () => reply({ sourceTables: ['san_pham_mb'] })), /không hợp lệ/);
  });
  it('explains HTML fallback / stopped API server', async () => {
    await assert.rejects(readCutFormApi('/api/test', async () => new Response('<html>index</html>')), /JSON.*server/);
  });
  it('reports a genuinely empty regional catalogue separately from a request failure', async () => {
    const data = await loadCutProductCatalog(async url => {
      const north = decodeURIComponent(String(url)).includes('Miền Bắc');
      return reply({ products: [], sourceTables: [north ? 'san_pham_mb' : 'san_pham_mn'] });
    });
    assert.deepEqual(data, { rows: [], warnings: [] });
  });
});
