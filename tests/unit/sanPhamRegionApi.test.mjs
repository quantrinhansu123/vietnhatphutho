import { createServer } from 'node:http';
import assert from 'node:assert/strict';
const calls = [];
let missingRegionalTables = false;
const db = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const table = url.pathname.split('/').pop();
  let body = ''; for await (const chunk of req) body += chunk;
  calls.push({ table, method: req.method, body });
  res.setHeader('Content-Type', 'application/json');
  if (missingRegionalTables && table === 'san_pham_quy_doi_mb') { res.statusCode = 404; res.end(JSON.stringify({message:'missing table'})); return; }
  res.setHeader('Content-Range', '0-0/1');
  const single = String(req.headers.accept || '').includes('application/vnd.pgrst.object');
  const row = { id: '00000000-0000-4000-8000-000000000001', ma_sp: 'A', ma_amis: 'A', ten_sp: 'A', ten_san_xuat: 'A' };
  if (req.method === 'PATCH' && body) Object.assign(row, JSON.parse(body));
  res.end(JSON.stringify(url.searchParams.has('ma_amis') ? [] : table.startsWith('san_pham_quy_doi') || table.startsWith('san_pham_audit_log') ? [] : single ? row : [row]));
});
await new Promise(r => db.listen(0, '127.0.0.1', r));
process.env.SUPABASE_URL = `http://127.0.0.1:${db.address().port}`;
process.env.SUPABASE_SERVICE_KEY = 'mock-key';
process.env.VERCEL = '1';
const { createApp } = await import('../../server.ts');
const app = createApp().listen(0, '127.0.0.1');
await new Promise(r => app.once('listening', r));
const base = `http://127.0.0.1:${app.address().port}`;
try {
  for (const [region, table] of [['Miền Bắc', 'san_pham_mb'], ['Miền Nam', 'san_pham_mn']]) {
    calls.length = 0;
    const response = await fetch(`${base}/api/san-pham?format=table&mien=${encodeURIComponent(region)}`);
    assert.equal(response.status, 200); assert.deepEqual((await response.json()).sourceTables, [table]);
    assert.equal(calls.at(-1).table, table);
  }
  for (const scope of ['mb', 'mn']) {
    calls.length = 0;
    const response = await fetch(`${base}/api/san-pham/00000000-0000-4000-8000-000000000001?scope=${scope}`, {method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({description:'test'})});
    assert.equal(response.status, 200, await response.text());
    assert(calls.some(c => c.method === 'PATCH' && c.table === `san_pham_${scope}`));
    assert(!calls.some(c => c.method === 'PATCH' && c.table !== `san_pham_${scope}`));
    assert(calls.some(c => c.method === 'POST' && c.table === `san_pham_audit_log_${scope}`));
  }
  for (const scope of ['mb', 'mn']) {
    calls.length = 0;
    let result = await fetch(`${base}/api/bang-quy-doi-san-pham?scope=${scope}`);
    assert.equal(result.status, 200); assert(calls.some(c => c.table === `san_pham_quy_doi_${scope}`));
    calls.length = 0;
    result = await fetch(`${base}/api/san-pham?scope=${scope}`, {method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ids:['00000000-0000-4000-8000-000000000001']})});
    assert.equal(result.status, 200); assert(calls.some(c => c.method === 'DELETE' && c.table === `san_pham_${scope}`));
    calls.length = 0;
    result = await fetch(`${base}/api/san-pham/import-batch?scope=${scope}`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({updates:[{id:'00000000-0000-4000-8000-000000000001', code:'A', name:'A', unit:'T'}]})});
    assert.equal(result.status, 200, await result.text());
    assert(calls.some(c => c.method === 'PATCH' && c.table === `san_pham_${scope}`));
    assert(!calls.some(c => c.method === 'POST' && c.table === `san_pham_${scope}`));
  }
  missingRegionalTables = true;
  calls.length = 0;
  let blocked = await fetch(`${base}/api/san-pham?scope=mb`, { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ids:['00000000-0000-4000-8000-000000000001']}) });
  assert.equal(blocked.status, 503);
  assert(!calls.some(c => c.method === 'DELETE'));
  missingRegionalTables = false;
  calls.length = 0;
  let response = await fetch(`${base}/api/san-pham/00000000-0000-4000-8000-000000000001?scope=invalid`, {method:'PATCH', headers:{'Content-Type':'application/json'}, body:'{}'});
  assert.equal(response.status, 400); assert.equal(calls.length, 0);
  calls.length = 0;
  response = await fetch(`${base}/api/san-pham?format=table`); assert.equal(response.status, 200); assert.equal(calls.at(-1).table, 'san_pham');
  console.log('PASS: region reads, isolated PATCH/audit, invalid scope and legacy read');
} finally { app.close(); db.close(); }
