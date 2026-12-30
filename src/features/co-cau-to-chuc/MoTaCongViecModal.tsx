import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, ExternalLink, FileText, Loader2, LogIn, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { soTronAuthHeaders } from '../so-tron/soTronSession';
import { JOB_FILE_ACCEPT, JOB_FILE_MAX_BYTES, type JobFile } from './moTaCongViec';

/** Google chỉ cho đăng nhập trên tên miền này; kết nối lưu chung nên bản chạy trên máy cũng dùng được. */
const GOOGLE_LOGIN_URL = 'https://vietnhatphutho.vercel.app/api/google-drive/oauth/connect';

/** Lỗi do kết nối Drive, không phải do phiên đăng nhập hệ thống hay file đã bị xóa. */
const isDriveError = (message: string) => message.includes('Google Drive') && !message.includes('không còn');

/** Kết nối Google hết hạn, bị thu hồi hoặc chưa có thì báo ngắn gọn; lỗi khác giữ nguyên chi tiết. */
const errorText = (message: string) =>
  /(Không làm mới được|Chưa) kết nối Google Drive/.test(message) ? 'Chưa liên kết tài khoản Google.' : message;

function GoogleLoginLink({ className }: { className: string }) {
  return (
    <a href={GOOGLE_LOGIN_URL} target="_blank" rel="noreferrer" className={className}>
      <LogIn className="h-4 w-4" /> Đăng nhập Google
    </a>
  );
}

export async function fetchJobFiles(): Promise<Record<string, JobFile>> {
  const res = await fetch('/api/co-cau-to-chuc/mo-ta', { headers: soTronAuthHeaders() });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Không đọc được file mô tả công việc.');
  return data.files || {};
}

async function fetchJobBlob(fileId: string, original: boolean) {
  const res = await fetch(`/api/co-cau-to-chuc/mo-ta-file/${encodeURIComponent(fileId)}${original ? '?goc=1' : ''}`, { headers: soTronAuthHeaders() });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Không mở được file. Hãy bấm "Mở trên Drive".');
  }
  return res.blob();
}

type Props = {
  nodeId: string;
  title: string;
  file?: JobFile;
  loading: boolean;
  loadError: string;
  onReload: () => void;
  onChange: (file: JobFile | undefined) => void;
  onClose: () => void;
};

export function MoTaCongViecModal({ nodeId, title, file, loading, loadError, onReload, onChange, onClose }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [viewUrl, setViewUrl] = useState('');
  const [busy, setBusy] = useState<'' | 'upload' | 'delete' | 'download'>('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [viewError, setViewError] = useState('');
  const [viewAttempt, setViewAttempt] = useState(0);

  useEffect(() => {
    setViewUrl('');
    setViewError('');
    if (!file) return;
    let alive = true;
    let url = '';
    fetchJobBlob(file.fileId, false)
      .then(blob => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setViewUrl(url);
      })
      .catch(err => alive && setViewError(err.message));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file?.fileId, viewAttempt]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const upload = async (picked?: File) => {
    if (!picked) return;
    if (picked.size > JOB_FILE_MAX_BYTES) {
      setError(`File "${picked.name}" quá 4 MB. Hãy giảm dung lượng rồi tải lại.`);
      return;
    }
    setBusy('upload');
    setError('');
    setConfirmDelete(false);
    try {
      const res = await fetch(`/api/co-cau-to-chuc/mo-ta/${encodeURIComponent(nodeId)}?ten=${encodeURIComponent(picked.name)}`, {
        method: 'POST',
        headers: { ...soTronAuthHeaders(), 'Content-Type': 'application/octet-stream' },
        body: picked
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.file) throw new Error(data.error || 'Không tải được file lên.');
      onChange(data.file);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    setBusy('delete');
    setError('');
    try {
      const res = await fetch(`/api/co-cau-to-chuc/mo-ta/${encodeURIComponent(nodeId)}`, { method: 'DELETE', headers: soTronAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không xóa được file.');
      onChange(undefined);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy('');
      setConfirmDelete(false);
    }
  };

  const download = async () => {
    if (!file) return;
    setBusy('download');
    setError('');
    try {
      const url = URL.createObjectURL(await fetchJobBlob(file.fileId, true));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const action = 'flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
  const primary = 'flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-700';
  const driveHelp = (message: string, onRetry: () => void) => (
    <div className="px-4 py-8">
      <p role="alert" className="text-sm font-semibold text-red-700">{errorText(message)}</p>
      {isDriveError(message) ? (
        <p className="mt-2 text-sm text-slate-600">Đăng nhập Google ở thẻ mới, xong quay lại đây bấm "Thử lại".</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {isDriveError(message) ? <GoogleLoginLink className={primary} /> : null}
        <button type="button" className={action} onClick={onRetry}><RefreshCw className="h-4 w-4" /> Thử lại</button>
      </div>
    </div>
  );
  const spinner = <Loader2 className="h-4 w-4 animate-spin" />;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-2 sm:p-4" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Mô tả công việc: ${title}`}
        onClick={event => event.stopPropagation()}
        className={`flex w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl ${file ? 'h-[92dvh] max-w-5xl' : 'max-w-lg'}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">Mô tả công việc: {title}</h2>
            {file ? (
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {file.name}{file.uploadedAt ? ` · tải lên ${new Date(file.uploadedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}` : ''}
              </p>
            ) : null}
          </div>
          <button type="button" onClick={onClose} disabled={Boolean(busy)} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={JOB_FILE_ACCEPT}
          className="hidden"
          onChange={event => {
            void upload(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        {error ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700">
            <span className="min-w-0 flex-1">{errorText(error)}</span>
            {isDriveError(error) ? <GoogleLoginLink className={primary} /> : null}
          </div>
        ) : null}

        {file ? (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2">
              <button type="button" className={action} disabled={Boolean(busy)} onClick={() => inputRef.current?.click()}>
                {busy === 'upload' ? spinner : <Upload className="h-4 w-4" />} Thay file
              </button>
              <button type="button" className={action} disabled={Boolean(busy)} onClick={download}>
                {busy === 'download' ? spinner : <Download className="h-4 w-4" />} Tải về
              </button>
              {file.driveUrl ? (
                <a className={action} href={file.driveUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Mở trên Drive</a>
              ) : null}
              {confirmDelete ? (
                <span className="flex items-center gap-2 text-sm text-slate-700">
                  Xóa file này?
                  <button type="button" className={`${action} !border-red-300 !text-red-700`} disabled={Boolean(busy)} onClick={remove}>
                    {busy === 'delete' ? spinner : null} Xóa
                  </button>
                  <button type="button" className={action} disabled={Boolean(busy)} onClick={() => setConfirmDelete(false)}>Không</button>
                </span>
              ) : (
                <button type="button" className={action} disabled={Boolean(busy)} onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" /> Xóa</button>
              )}
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-slate-100">
              {viewError ? (
                driveHelp(viewError, () => setViewAttempt(n => n + 1))
              ) : !viewUrl ? (
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-500">{spinner} Đang mở file…</p>
              ) : file.kind === 'image' ? (
                <img src={viewUrl} alt={file.name} className="max-h-full max-w-full object-contain" />
              ) : (
                <iframe src={viewUrl} title={file.name} className="h-full w-full border-0" />
              )}
            </div>
          </>
        ) : loading ? (
          <p className="flex items-center justify-center gap-2 px-4 py-12 text-sm font-semibold text-slate-500">{spinner} Đang kiểm tra file…</p>
        ) : loadError ? (
          driveHelp(loadError, onReload)
        ) : (
          <div className="p-4">
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => inputRef.current?.click()}
              onDragOver={event => event.preventDefault()}
              onDrop={event => {
                event.preventDefault();
                if (!busy) void upload(event.dataTransfer.files?.[0]);
              }}
              className="flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed border-slate-300 px-4 py-10 text-slate-700 hover:border-slate-500 hover:bg-slate-50"
            >
              {busy === 'upload' ? <Loader2 className="h-7 w-7 animate-spin" /> : <FileText className="h-7 w-7 text-slate-400" />}
              <span className="text-sm font-semibold">{busy === 'upload' ? 'Đang tải lên Google Drive…' : 'Chưa có file. Bấm để chọn hoặc kéo file vào đây'}</span>
              <span className="text-xs text-slate-500">Word, PDF hoặc ảnh, tối đa 4 MB</span>
            </button>
            <GoogleLoginLink className="mx-auto mt-3 flex w-fit items-center gap-1.5 text-sm font-semibold text-slate-600 underline hover:text-slate-900" />
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
