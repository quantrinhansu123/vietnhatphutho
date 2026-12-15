// One-time local administrator setup. No client secrets or tokens are served to the browser.
import 'dotenv/config';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim();
const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim();
const folderId = process.env.GOOGLE_DRIVE_HR_FOLDER_ID?.trim();
const supabaseUrl = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY?.trim();
if (!clientId || !clientSecret || !folderId) throw new Error('Thiếu cấu hình GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET hoặc GOOGLE_DRIVE_HR_FOLDER_ID trong .env.');
if (!supabaseUrl || !supabaseServiceKey) throw new Error('Cần SUPABASE_URL và SUPABASE_SERVICE_KEY để lưu OAuth account an toàn trong Supabase. Không dùng anon key.');
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const { error: accountTableError } = await supabaseAdmin.from('google_account').select('email').limit(1);
if (accountTableError) throw new Error('Chưa truy cập được bảng google_account. Hãy chạy supabase-google-account.sql trong Supabase SQL Editor và kiểm tra SUPABASE_SERVICE_KEY.');
const origin = 'http://127.0.0.1:43123';
const callback = `${origin}/api/google-drive/oauth/callback`;
const allowedGoogleEmail = 'itvietnhatpt@gmail.com';
const state = crypto.randomBytes(32).toString('base64url');
let started = false;
let processing = false;
let finished = false;
const deadline = Date.now() + 15 * 60 * 1000;
const envPath = path.resolve('.env');

function message(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const pageNonce = crypto.randomBytes(18).toString('base64');
  res.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'nonce-${pageNonce}' https://accounts.google.com; style-src 'unsafe-inline'; frame-src https://accounts.google.com; form-action 'none'; frame-ancestors 'none'; base-uri 'none'`);
  if (req.headers.host !== '127.0.0.1:43123') return message(res, 403, 'Yêu cầu không hợp lệ.');
  const url = new URL(req.url || '/', origin);
  if (Date.now() > deadline || finished) return message(res, 410, 'Phiên kết nối đã kết thúc. Hãy chạy lại công cụ nếu cần.');
  if (url.pathname === '/' && req.method === 'GET') {
    started = true;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kết nối Google Drive</title><script nonce="${pageNonce}" src="https://accounts.google.com/gsi/client"></script></head><body style="font:16px Arial,sans-serif;background:#f4f7fb;color:#172033;min-height:100vh;display:grid;place-items:center;margin:0"><main style="background:white;border:1px solid #dbe3ef;border-radius:16px;padding:32px;max-width:520px;margin:20px;box-shadow:0 12px 30px #17203318"><h1 style="font-size:24px;margin:0 0 12px">Kết nối Google Drive</h1><p style="line-height:1.6;color:#52627a">Chỉ tài khoản <strong>${allowedGoogleEmail}</strong> được kết nối; server sẽ xác minh email Google trước khi lưu token. Để dùng folder HSNS hiện có, ứng dụng yêu cầu quyền Drive rộng, có thể đọc và quản lý file trong Drive của tài khoản. Chỉ tiếp tục nếu bạn đồng ý cấp quyền này.</p><button id="google-login" type="button" style="border:0;border-radius:10px;background:#ef1b2d;color:#fff;padding:12px 18px;font-size:15px;font-weight:700;cursor:pointer">Đăng nhập OAuth Google</button><p id="login-status" role="status" style="color:#b42318;line-height:1.5"></p></main><script nonce="${pageNonce}">const button=document.getElementById('google-login');const status=document.getElementById('login-status');if(!window.google?.accounts?.oauth2){button.disabled=true;status.textContent='Không tải được Google Identity Services. Hãy kiểm tra kết nối mạng rồi tải lại trang.';}else{const client=google.accounts.oauth2.initCodeClient({client_id:${JSON.stringify(clientId)},scope:'openid email https://www.googleapis.com/auth/drive',ux_mode:'redirect',redirect_uri:${JSON.stringify(callback)},state:${JSON.stringify(state)},login_hint:${JSON.stringify(allowedGoogleEmail)},select_account:true,include_granted_scopes:false});button.addEventListener('click',()=>client.requestCode());}</script></body></html>`);
  }
  if (req.method !== 'GET') return message(res, 405, 'Phương thức không hợp lệ.');
  if (url.pathname !== '/api/google-drive/oauth/callback') return message(res, 404, 'Không tìm thấy.');
  const receivedState = url.searchParams.get('state') || '';
  const stateBytes = Buffer.from(receivedState);
  const expectedStateBytes = Buffer.from(state);
  if (!started || stateBytes.length !== expectedStateBytes.length || !crypto.timingSafeEqual(stateBytes, expectedStateBytes)) return message(res, 403, 'Phiên xác thực không hợp lệ.');
  if (processing) return message(res, 409, 'Đang xử lý kết nối.');
  if (url.searchParams.has('error')) return message(res, 400, 'Bạn chưa cấp quyền Google Drive. Hãy đóng trang và chạy lại công cụ khi muốn kết nối.');
  const code = url.searchParams.get('code');
  if (!code) return message(res, 400, 'Thiếu mã xác thực từ Google.');
  processing = true;
  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret,
        redirect_uri: callback, code, grant_type: 'authorization_code' }),
      signal: AbortSignal.timeout(20000)
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token || !token.refresh_token) throw new Error('Không nhận được refresh token. Hãy chạy lại và cấp quyền truy cập ngoại tuyến.');
    const identityResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(20000)
    });
    const identity = await identityResponse.json();
    if (!identityResponse.ok || identity.email_verified !== true || String(identity.email || '').toLowerCase() !== allowedGoogleEmail) {
      throw new Error(`Từ chối kết nối: chỉ cho phép tài khoản ${allowedGoogleEmail}. Hãy chọn đúng tài khoản Google rồi thử lại.`);
    }
    const folderResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType,capabilities(canAddChildren)&supportsAllDrives=true`, {
      headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(20000)
    });
    if (!folderResponse.ok) {
      const driveError = await folderResponse.json().catch(() => ({}));
      const reason = String(driveError?.error?.errors?.[0]?.reason || driveError?.error?.status || 'unknown');
      if (reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED') {
        throw new Error('Google Drive API chưa được bật trong project OAuth. Hãy bật Google Drive API trong Google Cloud Console rồi chạy lại kết nối.');
      }
      if (reason === 'notFound' || reason === 'fileNotFound') {
        throw new Error(`Không tìm thấy folder HSNS (${folderResponse.status}). Kiểm tra GOOGLE_DRIVE_HR_FOLDER_ID và đảm bảo ${allowedGoogleEmail} có quyền truy cập folder.`);
      }
      throw new Error(`Google Drive API từ chối truy cập folder HSNS (HTTP ${folderResponse.status}, ${reason}). Kiểm tra Drive API đã bật và chia sẻ folder cho ${allowedGoogleEmail}.`);
    }
    const folder = await folderResponse.json();
    if (folder.mimeType !== 'application/vnd.google-apps.folder' || !folder.capabilities?.canAddChildren) throw new Error('Tài khoản được chọn không có quyền thêm ảnh vào thư mục HSNS.');
    const { error: saveError } = await supabaseAdmin.from('google_account').upsert({
      provider: 'google',
      email: allowedGoogleEmail,
      refresh_token: token.refresh_token,
      scope: String(token.scope || ''),
      token_type: String(token.token_type || 'Bearer'),
      updated_at: new Date().toISOString()
    }, { onConflict: 'provider,email' });
    if (saveError) throw new Error('Không lưu được OAuth account vào bảng google_account. Kiểm tra migration và SUPABASE_SERVICE_KEY.');
    finished = true;
    res.writeHead(303, {
      Location: 'http://127.0.0.1:3001/nhan-su',
      'Cache-Control': 'no-store'
    });
    res.end();
    console.log('HR Drive connected; folder write permission verified; refresh token saved to server-only Supabase google_account table.');
    server.close();
    clearTimeout(expiry);
  } catch (error) {
    // Do not log the OAuth response or authorization code.
    message(res, 500, error instanceof Error ? error.message : 'Không thể hoàn tất kết nối.');
    console.error('HR Drive connection failed. Check the message in the browser. No credentials logged.');
  } finally { processing = false; }
});
const expiry = setTimeout(() => { console.log('HR Drive setup session expired.'); server.close(); }, 15 * 60 * 1000);
server.on('error', () => { clearTimeout(expiry); console.error('Không mở được cổng local 43123. Kiểm tra có phiên kết nối khác đang chạy.'); process.exitCode = 1; });
server.listen(43123, '127.0.0.1', () => {
  console.log(`Register this exact OAuth redirect URI in Google Cloud: ${callback}`);
  console.log(`Google Identity Services SDK will accept only ${allowedGoogleEmail}; Drive access is used for the existing HSNS folder.`);
  console.log(`Open the local SDK login screen (expires in 15 minutes): ${origin}/`);
});
