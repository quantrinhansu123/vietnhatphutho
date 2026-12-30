import crypto from 'crypto';
import express, { type Express, type Request, type Response } from 'express';
import { detectJobFile, findOrgNode, JOB_FILE_MAX_BYTES, jobFileDriveName, jobFileKindOfMime, type JobFile } from './moTaCongViec';

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_ID = process.env.GOOGLE_DRIVE_JOB_FOLDER_ID?.trim() || '1JFeNpIcioi1hd-IP4O_m2W_D1L_xlnZr';
const FILE_FIELDS = 'id,name,mimeType,createdTime,webViewLink,parents,trashed,appProperties';

type DriveFile = {
  id: string; name: string; mimeType: string; createdTime?: string; webViewLink?: string;
  parents?: string[]; trashed?: boolean; appProperties?: Record<string, string>;
};

export type MoTaCongViecDeps = {
  driveFetch: (url: string, init?: RequestInit) => Promise<globalThis.Response>;
  driveJson: <T>(url: string, init?: RequestInit) => Promise<T>;
  isSignedIn: (req: Request) => boolean;
};

function toJobFile(file: DriveFile): JobFile | null {
  const nodeId = file.appProperties?.orgNode || '';
  const kind = jobFileKindOfMime(file.mimeType);
  if (!kind || !findOrgNode(nodeId)) return null;
  return { nodeId, fileId: file.id, name: file.name, kind, uploadedAt: file.createdTime || '', driveUrl: file.webViewLink || '' };
}

/** File mô tả công việc của từng ô sơ đồ tổ chức; lưu thẳng trên Google Drive, ô nào ghi ở appProperties.orgNode. */
export function registerMoTaCongViecRoutes(app: Express, { driveFetch, driveJson, isSignedIn }: MoTaCongViecDeps) {
  const guard = (req: Request, res: Response, next: () => void) => {
    if (isSignedIn(req)) return next();
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Hãy đăng xuất rồi đăng nhập lại.' });
  };
  const fail = (res: Response, error: any, fallback: string) => {
    console.error('Mo ta cong viec:', error?.message || error);
    return res.status(502).json({ error: error?.message ? `${fallback} (${error.message})` : fallback });
  };

  /** Mới nhất trước. */
  const listFiles = async () => {
    const files: DriveFile[] = [];
    let pageToken = '';
    do {
      const query = new URLSearchParams({
        q: `'${FOLDER_ID}' in parents and trashed = false`,
        fields: `nextPageToken,files(${FILE_FIELDS})`,
        orderBy: 'createdTime desc', pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true'
      });
      if (pageToken) query.set('pageToken', pageToken);
      const page = await driveJson<{ files?: DriveFile[]; nextPageToken?: string }>(`${DRIVE_API}?${query}`);
      files.push(...(page.files || []));
      pageToken = page.nextPageToken || '';
    } while (pageToken);
    return files.map(toJobFile).filter((file): file is JobFile => Boolean(file));
  };

  const trash = (fileId: string) =>
    driveJson(`${DRIVE_API}/${encodeURIComponent(fileId)}?supportsAllDrives=true`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true })
    });

  app.get('/api/co-cau-to-chuc/mo-ta', guard, async (_req, res) => {
    try {
      const files: Record<string, JobFile> = {};
      for (const file of await listFiles()) files[file.nodeId] ??= file;
      return res.json({ files });
    } catch (error) {
      return fail(res, error, 'Không đọc được file mô tả công việc trên Google Drive.');
    }
  });

  app.post(
    '/api/co-cau-to-chuc/mo-ta/:nodeId', guard,
    express.raw({ type: 'application/octet-stream', limit: JOB_FILE_MAX_BYTES }),
    async (req, res) => {
      const node = findOrgNode(String(req.params.nodeId));
      if (!node) return res.status(404).json({ error: 'Không có ô này trên sơ đồ.' });
      const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const fileName = String(req.query.ten || '');
      const type = detectJobFile(fileName, bytes);
      if (!type) return res.status(400).json({ error: 'Chỉ nhận file Word, PDF hoặc ảnh (JPG, PNG, WEBP) còn mở được.' });
      try {
        const previous = (await listFiles()).filter(file => file.nodeId === node.id);
        const boundary = `mota_${crypto.randomBytes(12).toString('hex')}`;
        const metadata = JSON.stringify({
          name: jobFileDriveName(node.title, fileName), mimeType: type.mime, parents: [FOLDER_ID], appProperties: { orgNode: node.id }
        });
        const uploaded = await driveJson<DriveFile>(
          `${DRIVE_UPLOAD}?uploadType=multipart&supportsAllDrives=true&fields=${encodeURIComponent(FILE_FIELDS)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
            body: Buffer.concat([
              Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${type.mime}\r\n\r\n`),
              bytes,
              Buffer.from(`\r\n--${boundary}--`)
            ])
          }
        );
        // File mới đã lưu xong mới chuyển file cũ vào thùng rác Drive.
        const stale = await Promise.allSettled(previous.map(file => trash(file.fileId)));
        stale.forEach(result => result.status === 'rejected' && console.error('Mo ta cong viec, trash:', result.reason?.message));
        return res.status(201).json({ file: toJobFile(uploaded) });
      } catch (error) {
        return fail(res, error, 'Không lưu được file lên Google Drive.');
      }
    }
  );

  app.delete('/api/co-cau-to-chuc/mo-ta/:nodeId', guard, async (req, res) => {
    try {
      const files = (await listFiles()).filter(file => file.nodeId === req.params.nodeId);
      for (const file of files) await trash(file.fileId);
      return res.json({ success: true });
    } catch (error) {
      return fail(res, error, 'Không xóa được file trên Google Drive.');
    }
  });

  /** Word được Google đổi sang PDF để xem; `?goc=1` trả file gốc để tải về. */
  app.get('/api/co-cau-to-chuc/mo-ta-file/:fileId', guard, async (req, res) => {
    const fileId = String(req.params.fileId);
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(fileId)) return res.status(400).json({ error: 'Mã file không hợp lệ.' });
    try {
      const url = `${DRIVE_API}/${encodeURIComponent(fileId)}`;
      const file = await driveJson<DriveFile>(`${url}?supportsAllDrives=true&fields=${encodeURIComponent(FILE_FIELDS)}`);
      const job = toJobFile(file);
      // Tài khoản Drive đọc được nhiều thứ khác; chỉ trả file thuộc đúng thư mục này.
      if (!job || file.trashed || !file.parents?.includes(FOLDER_ID)) return res.status(404).json({ error: 'File không còn trên Google Drive.' });

      let bytes: Buffer;
      let mime = file.mimeType;
      if (job.kind === 'word' && req.query.goc !== '1') {
        const copy = await driveJson<{ id: string }>(`${url}/copy?supportsAllDrives=true&fields=id`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: `Bản xem tạm ${file.name}`, mimeType: 'application/vnd.google-apps.document', parents: ['root'], appProperties: { orgNode: '' } })
        });
        try {
          const pdf = await driveFetch(`${DRIVE_API}/${encodeURIComponent(copy.id)}/export?mimeType=application%2Fpdf`);
          if (!pdf.ok) throw new Error('Google không đổi được file Word sang bản xem');
          bytes = Buffer.from(await pdf.arrayBuffer());
          mime = 'application/pdf';
        } finally {
          await driveFetch(`${DRIVE_API}/${encodeURIComponent(copy.id)}?supportsAllDrives=true`, { method: 'DELETE' }).catch(() => undefined);
        }
      } else {
        const content = await driveFetch(`${url}?alt=media&supportsAllDrives=true`);
        if (!content.ok) throw new Error('Google Drive từ chối đọc file');
        bytes = Buffer.from(await content.arrayBuffer());
      }
      res.setHeader('Content-Type', mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      return res.send(bytes);
    } catch (error) {
      return fail(res, error, 'Không mở được file.');
    }
  });
}
