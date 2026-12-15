import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import path from 'node:path';

const allowedEmail = 'itvietnhatpt@gmail.com';
const supabaseUrl = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY?.trim();
const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim();
const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim();
const folderId = process.env.GOOGLE_DRIVE_HR_FOLDER_ID?.trim();
const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
const staffTable = process.env.SUPABASE_STAFF_TABLE?.trim() || 'nhan_su';
if (!supabaseUrl || !supabaseServiceKey || !clientId || !clientSecret || !folderId || !cloudName) {
  throw new Error('Cần SUPABASE_URL, SUPABASE_SERVICE_KEY, GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_HR_FOLDER_ID và CLOUDINARY_CLOUD_NAME.');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const { data: account, error: accountError } = await supabase.from('google_account')
  .select('refresh_token').eq('provider', 'google').eq('email', allowedEmail).maybeSingle();
if (accountError || !account?.refresh_token) throw new Error('Không đọc được refresh token từ google_account.');
const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: account.refresh_token, grant_type: 'refresh_token' }),
  signal: AbortSignal.timeout(20000)
});
const token = await tokenResponse.json().catch(() => ({}));
if (!tokenResponse.ok || !token.access_token) throw new Error('Không làm mới được quyền Google Drive. Kết nối lại OAuth rồi thử lại.');
const accessToken = String(token.access_token);
const driveApi = 'https://www.googleapis.com/drive/v3';
const uploadApi = 'https://www.googleapis.com/upload/drive/v3';
const employeeFolders = new Map();

async function driveJson(url, init = {}) {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(30000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Google Drive API HTTP ${response.status}.`);
  return body;
}

async function getEmployeeFolder(code) {
  if (employeeFolders.has(code)) return employeeFolders.get(code);
  const escapedCode = code.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const query = new URLSearchParams({
    q: `'${folderId}' in parents and name = '${escapedCode}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id)', pageSize: '100', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true'
  });
  const listed = await driveJson(`${driveApi}/files?${query}`);
  let id = String(listed.files?.[0]?.id || '');
  if (!id) {
    const created = await driveJson(`${driveApi}/files?supportsAllDrives=true&fields=id`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: code, mimeType: 'application/vnd.google-apps.folder', parents: [folderId] })
    });
    id = String(created.id || '');
  }
  if (!id) throw new Error(`Không tạo được thư mục Drive cho ${code}.`);
  employeeFolders.set(code, id);
  return id;
}

function isConfiguredCloudinaryUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com' && url.pathname.startsWith(`/${cloudName}/`);
  } catch { return false; }
}

async function copyCloudinaryFileToDrive(rawUrl, code, desiredName) {
  if (!isConfiguredCloudinaryUrl(rawUrl)) throw new Error('Bỏ qua URL không thuộc Cloudinary đã cấu hình.');
  const response = await fetch(rawUrl, { signal: AbortSignal.timeout(45000), redirect: 'error' });
  if (!response.ok) throw new Error(`Không tải được file Cloudinary (HTTP ${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 100 * 1024 * 1024) throw new Error('File rỗng hoặc vượt quá 100 MB.');
  const mimeType = String(response.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  const parsedUrl = new URL(rawUrl);
  const fileName = path.basename(decodeURIComponent(parsedUrl.pathname)) || desiredName;
  const safeName = path.basename(desiredName || fileName).replace(/[\r\n]/g, '') || fileName;
  const employeeFolder = await getEmployeeFolder(code);
  const boundary = `hrmigration_${crypto.randomBytes(12).toString('hex')}`;
  const metadata = JSON.stringify({ name: safeName, mimeType, parents: [employeeFolder] });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    bytes,
    Buffer.from(`\r\n--${boundary}--`)
  ]);
  const uploaded = await driveJson(`${uploadApi}/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,webViewLink`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body
  });
  if (!uploaded.id) throw new Error('Google Drive không trả về mã file.');
  return { fileId: String(uploaded.id), folderId: employeeFolder, fileName: String(uploaded.name || safeName), mimeType: String(uploaded.mimeType || mimeType), bytes: bytes.length, driveUrl: String(uploaded.webViewLink || '') };
}

function parseAttachments(raw) {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { return []; }
  }
  return Array.isArray(raw) ? raw.filter(item => item && typeof item === 'object').map(item => ({ ...item })) : [];
}

async function migrateRow(row) {
  const code = String(row.ma_nhan_su || '').trim();
  if (!code || !/^[A-Za-z0-9_-]{2,40}$/.test(code)) return;
  let changed = false;
  const attachments = parseAttachments(row.file_dinh_kem);
  for (let i = 0; i < attachments.length; i++) {
    const item = attachments[i];
    const oldUrl = String(item.url || item.file_url || item.link || '').trim();
    if (!isConfiguredCloudinaryUrl(oldUrl)) continue;
    const uploaded = await copyCloudinaryFileToDrive(oldUrl, code, String(item.ten_file || item.name || `Tai-lieu-${i + 1}`));
    attachments[i] = {
      ...item,
      id: String(item.id || `att-${i + 1}-${uploaded.fileId.slice(0, 8)}`),
      ten_file: String(item.ten_file || item.name || uploaded.fileName),
      url: `/api/google-drive/hr-files/${encodeURIComponent(uploaded.fileId)}/content`,
      google_drive_file_id: uploaded.fileId,
      google_drive_folder_id: uploaded.folderId,
      google_drive_url: uploaded.driveUrl,
      mime_type: String(item.mime_type || uploaded.mimeType),
      kich_thuoc: Number(item.kich_thuoc || item.size || uploaded.bytes)
    };
    delete attachments[i].public_id;
    delete attachments[i].publicId;
    changed = true;
  }

  const signature = String(row.link_chu_ky || '').trim();
  let newSignature = signature;
  if (isConfiguredCloudinaryUrl(signature)) {
    const uploaded = await copyCloudinaryFileToDrive(signature, code, `chu-ky-${code}`);
    newSignature = `/api/google-drive/hr-files/${encodeURIComponent(uploaded.fileId)}/content`;
    changed = true;
  }
  if (!changed) return;
  const { error } = await supabase.from(staffTable).update({ file_dinh_kem: attachments, link_chu_ky: newSignature }).eq('ma_nhan_su', code);
  if (error) throw new Error(`Đã upload một số file của ${code} nhưng không cập nhật được hồ sơ Supabase.`);
  console.log(`Migrated Google Drive HR files for ${code}.`);
}

let total = 0;
for (let offset = 0; ; offset += 500) {
  const { data: rows, error } = await supabase.from(staffTable).select('ma_nhan_su,file_dinh_kem,link_chu_ky').range(offset, offset + 499);
  if (error) throw new Error('Không đọc được hồ sơ nhân sự từ Supabase.');
  if (!rows?.length) break;
  for (const row of rows) await migrateRow(row);
  total += rows.length;
  if (rows.length < 500) break;
}
console.log(`Checked ${total} staff records. Cloudinary source copies were kept; active HR links now use Google Drive.`);
