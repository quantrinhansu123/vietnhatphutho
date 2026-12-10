import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { saveSoTronToken } from './soTronSession';

export function SoTronReauthDialog({ username, onDone, onClose }: {
  username: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/so-tron-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) throw new Error(data.error || 'Không xác thực được tài khoản.');
      saveSoTronToken(String(data.token));
      setPassword('');
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết nối máy chủ.');
    } finally {
      setBusy(false);
    }
  };
  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/50 p-4">
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="so-tron-reauth-title" className="w-full max-w-sm space-y-4 rounded-xl bg-white p-5 shadow-xl">
        <h2 id="so-tron-reauth-title" className="font-bold text-slate-900">Xác thực để lưu Sổ trộn</h2>
        <p className="text-sm text-slate-600">Phiên xác thực đã hết hạn hoặc chưa được cấp. Dữ liệu đang nhập vẫn được giữ trên form.</p>
        <label className="block text-sm font-semibold">Tài khoản
          <input value={username} readOnly autoComplete="username" className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3" />
        </label>
        <label className="block text-sm font-semibold">Mật khẩu
          <input type="password" value={password} onChange={event => setPassword(event.target.value)} required autoFocus autoComplete="current-password" disabled={busy} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border px-3 py-2 text-sm">Để sau</button>
          <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Đang xác thực...' : 'Xác thực'}</button>
        </div>
      </form>
    </div>, document.body
  );
}
