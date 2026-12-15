import 'dotenv/config';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs/promises';
import path from 'node:path';

const envPath = path.resolve('.env');
const contents = await fs.readFile(envPath, 'utf8');
const parsed = dotenv.parse(contents);
const refreshToken = String(parsed.GOOGLE_DRIVE_REFRESH_TOKEN || '').trim();
const url = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_KEY?.trim();
if (!refreshToken) throw new Error('Không có GOOGLE_DRIVE_REFRESH_TOKEN trong .env để chuyển sang Supabase.');
if (!url || !serviceKey) throw new Error('Cần SUPABASE_URL và SUPABASE_SERVICE_KEY. Không dùng anon key.');

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const { error } = await supabase.from('google_account').upsert({
  provider: 'google',
  email: 'itvietnhatpt@gmail.com',
  refresh_token: refreshToken,
  scope: '',
  token_type: 'Bearer',
  updated_at: new Date().toISOString()
}, { onConflict: 'provider,email' });
if (error) throw new Error('Không chuyển được refresh token vào google_account. Hãy kiểm tra đã chạy supabase-google-account.sql và dùng service role key.');

const removed = contents.replace(/^[ \t]*GOOGLE_DRIVE_REFRESH_TOKEN[ \t]*=.*(?:\r?\n|$)/m, '');
const temporary = `${envPath}.google-account-${process.pid}`;
try {
  await fs.writeFile(temporary, removed, { mode: 0o600, flag: 'wx' });
  await fs.rename(temporary, envPath);
} finally {
  await fs.unlink(temporary).catch(() => {});
}
console.log('Google refresh token moved to server-only Supabase table google_account; removed from local .env.');
