/** Xoa cac dong cong viec doc lap khoi bang ke hoach dung chung. */
import fs from 'fs';
import path from 'path';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const FILE = 'supabase-remove-ke-hoach-cong-viec.sql';

function projectRef() {
  const url = process.env.SUPABASE_URL || '';
  return url.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1] || '';
}

function connectionCandidates(password) {
  const ref = projectRef();
  const custom = process.env.SUPABASE_DB_URL?.trim();
  if (custom) return [custom];
  if (!ref || !password) return [];
  return [
    `postgresql://postgres:${encodeURIComponent(password)}@db.${ref}.supabase.co:5432/postgres`,
    `postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
    `postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`,
    `postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres`
  ];
}

async function run() {
  const candidates = connectionCandidates(process.env.SUPABASE_DB_PASSWORD?.trim());
  if (!candidates.length) {
    console.error('Thieu SUPABASE_DB_PASSWORD hoac SUPABASE_DB_URL trong .env');
    console.error(`Chay thu cong trong Supabase SQL Editor: ${FILE}`);
    process.exit(1);
  }

  let lastError;
  for (const connectionString of candidates) {
    const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } });
    try {
      await client.connect();
      await client.query(fs.readFileSync(path.join(process.cwd(), FILE), 'utf8'));
      const result = await client.query(`
        select
          (select count(*)::int from public.ke_hoach_san_xuat_dong where nguon = 'ke_hoach_cv') as remaining,
          exists (
            select 1 from information_schema.columns
            where table_schema = 'public' and table_name = 'ke_hoach_san_xuat'
              and column_name = 'so_cong_viec'
          ) as has_work_count
      `).catch(() => ({ rows: [{ remaining: null, has_work_count: null }] }));
      console.log(`Da xoa du lieu ke_hoach_cv. Dong con lai: ${result.rows[0]?.remaining ?? 'khong the kiem tra'}; cot dem cong viec: ${result.rows[0]?.has_work_count ? 'con' : 'da bo'}`);
      await client.end();
      return;
    } catch (error) {
      lastError = error;
      try { await client.end(); } catch { /* ignore */ }
    }
  }

  console.error('Khong chay duoc migration:', lastError?.message || lastError);
  process.exit(1);
}

run();
