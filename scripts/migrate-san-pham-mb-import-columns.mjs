import fs from 'node:fs';
import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config();
const ref=(process.env.SUPABASE_URL||'').match(/https:\/\/([^.]+)\.supabase\.co/)?.[1]||'';
const password=process.env.SUPABASE_DB_PASSWORD?.trim();
const urls=[];
if(ref&&password){ for(const region of ['ap-southeast-1','ap-northeast-1']){ urls.push(`postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-${region}.pooler.supabase.com:5432/postgres`); } }
if(process.env.SUPABASE_DB_URL) urls.push(process.env.SUPABASE_DB_URL.trim());
if(ref&&password){ for(const region of ['ap-southeast-1','ap-northeast-1']) urls.push(`postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-${region}.pooler.supabase.com:6543/postgres`); }
if(!urls.length){ console.error('Thiếu SUPABASE_DB_PASSWORD/SUPABASE_DB_URL'); process.exit(1); }
let last;
for(const connectionString of urls){ const client=new pg.Client({connectionString,ssl:{rejectUnauthorized:false}}); try{ await client.connect(); await client.query(fs.readFileSync('supabase-san-pham-mb-import-columns.sql','utf8')); const q=await client.query("select column_name from information_schema.columns where table_schema='public' and table_name='san_pham_mb' order by ordinal_position"); console.log('Migration chạy xong. Cột bảng:',q.rows.map(r=>r.column_name).join(', ')); await client.end(); process.exit(0); }catch(e){last=e;try{await client.end()}catch{}} }
console.error('Không chạy được SQL:',last?.message||last); process.exit(1);
