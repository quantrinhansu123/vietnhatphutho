import fs from 'node:fs';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config({ quiet: true });
const ref = (process.env.SUPABASE_URL || '').match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
const password = process.env.SUPABASE_DB_PASSWORD?.trim();
const custom = process.env.SUPABASE_DB_URL?.trim();
const candidates = custom ? [custom] : ref && password ? [
  ...['ap-southeast-1', 'ap-northeast-1'].map(region =>
    `postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-${region}.pooler.supabase.com:5432/postgres`),
  `postgresql://postgres:${encodeURIComponent(password)}@db.${ref}.supabase.co:5432/postgres`
] : [];
if (!candidates.length) throw new Error('Thiếu SUPABASE_DB_URL hoặc SUPABASE_DB_PASSWORD/SUPABASE_URL.');
const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || process.env.NEXT_PUBLIC_SUPABASE_KEY;
if (!key) throw new Error('Backend chưa có Supabase key.');
if (key.split('.').length === 3) {
  const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
  if (claims.role !== 'service_role') throw new Error('Cần cấu hình SUPABASE_SERVICE_KEY role service_role trước khi chạy.');
  if (claims.ref && ref && claims.ref !== ref) throw new Error('Backend key và SUPABASE_URL không cùng project.');
} else if (!key.startsWith('sb_secret_')) {
  throw new Error('Backend cần service-role/secret key, không phải public key.');
}
let client;
for (const connectionString of candidates) {
  const candidate = new pg.Client({
    connectionString, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 8000
  });
  try {
    await candidate.connect();
    client = candidate;
    break;
  } catch {
    await candidate.end().catch(() => {});
  }
}
if (!client) throw new Error('Không kết nối được database; chưa chạy migration.');
try {
  const check = await client.query(`select
    to_regclass('public.lenh_cat_le') is not null as orders,
    to_regclass('public.bang_cat_le') is not null as cut_rows,
    to_regclass('public.nhap_kho') is not null as catalog`);
  if (Object.values(check.rows[0]).some(value => !value)) throw new Error('Thiếu bảng tiền đề; chưa chạy migration.');
  console.log(`Database project: ${ref || 'custom connection'}. Backend service-role/secret key: OK.`);
  await client.query(`set lock_timeout = '5s'; set statement_timeout = '30s'`);
  // Once execution starts, never retry a mutation on another connection.
  await client.query(fs.readFileSync(new URL('../supabase-lenh-cat-le-stock-actions.sql', import.meta.url), 'utf8'));
  await client.query(`notify pgrst, 'reload schema'`);
  const verified = await client.query(`select
    exists(select 1 from information_schema.columns where table_schema='public' and table_name='lenh_cat_le' and column_name='kho_actions') as ledger_column,
    exists(select 1 from information_schema.columns where table_schema='public' and table_name='bang_cat_le' and column_name='dong_index') as row_index_column,
    has_function_privilege('service_role','public.commit_lenh_cat_le_stock(uuid,jsonb,jsonb,jsonb,jsonb,boolean,jsonb,jsonb,jsonb,text[],text[])','EXECUTE') as server_can_execute,
    not has_function_privilege('anon','public.commit_lenh_cat_le_stock(uuid,jsonb,jsonb,jsonb,jsonb,boolean,jsonb,jsonb,jsonb,text[],text[])','EXECUTE') as anonymous_blocked,
    exists(select 1 from pg_trigger where tgrelid='public.lenh_cat_le'::regclass and tgname='guard_lenh_cat_le_stock') as order_guard`);
  console.log('Migration committed. Verification:', JSON.stringify(verified.rows[0]));
  if (Object.values(verified.rows[0]).some(value => !value)) throw new Error('Migration đã commit nhưng kiểm tra chưa đạt; cần kiểm tra database.');
} catch (error) {
  await client.query('rollback').catch(() => {});
  // Avoid printing connection strings, database passwords or backend keys.
  console.error('Migration/verification error:', error.code || '', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
