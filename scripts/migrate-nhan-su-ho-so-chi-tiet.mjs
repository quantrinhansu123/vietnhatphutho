/**
 * Bổ sung các cột hồ sơ chi tiết cho bảng nhan_su (idempotent).
 * Cần SUPABASE_DB_PASSWORD hoặc SUPABASE_DB_URL trong .env
 */
import fs from 'fs';
import path from 'path';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const FILE = 'supabase-nhan-su-ho-so-chi-tiet.sql';

function projectRef() {
  const url = process.env.SUPABASE_URL || '';
  const match = url.match(/https:\/\/([^.]+)\.supabase\.co/);
  return match?.[1] || '';
}

function connectionCandidates(password) {
  const ref = projectRef();
  const custom = process.env.SUPABASE_DB_URL?.trim();
  const list = [];
  if (ref && password) {
    list.push(`postgresql://postgres:${encodeURIComponent(password)}@db.${ref}.supabase.co:5432/postgres`);
    list.push(`postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres`);
    list.push(`postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`);
  }
  if (custom) list.push(custom);
  if (ref && password) {
    list.push(`postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres`);
    list.push(`postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`);
  }
  return list;
}

async function run() {
  const password = process.env.SUPABASE_DB_PASSWORD?.trim();
  const candidates = connectionCandidates(password);
  if (candidates.length === 0) {
    console.error('Thiếu SUPABASE_DB_PASSWORD hoặc SUPABASE_DB_URL trong .env');
    console.error('Hoặc chạy thủ công trong Supabase SQL Editor:', FILE);
    process.exit(1);
  }

  let lastError = null;
  for (const connectionString of candidates) {
    const client = new pg.Client({
      connectionString,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 8000
    });
    try {
      await client.connect();
      await client.query(fs.readFileSync(path.join(process.cwd(), FILE), 'utf8'));
      const check = await client.query(`
        select column_name
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'nhan_su'
          and column_name in (
            'so_so_bao_hiem',
            'so_cccd',
            'hop_dong',
            'mtcv',
            'che_do_luong',
            'ngay_vao_cong_ty',
            'nguoi_lien_he',
            'file_dinh_kem'
          )
        order by column_name
      `);
      console.log('OK', FILE, check.rows.map(row => row.column_name).join(', '));
      await client.end();
      return;
    } catch (error) {
      lastError = error;
      try {
        await client.end();
      } catch {
        // ignore
      }
    }
  }

  console.error('Không chạy được migration:', lastError?.message || lastError);
  process.exit(1);
}

run();
