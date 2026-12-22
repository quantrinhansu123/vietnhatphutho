import React, { useEffect, useSyncExternalStore } from 'react';
import { buildNvlGroupCodeOf, type NvlGroupCodeOf } from '../utils/nvlGroupCode';

const MAX_AGE_MS = 60_000;
// Chưa tải được danh mục thì để trống, không hiện tạm mã con.
let current: NvlGroupCodeOf = () => '';
let loadedAt = 0;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function refresh() {
  if (pending || Date.now() - loadedAt < MAX_AGE_MS) return;
  pending = fetch('/api/kho-nvl')
    .then(async response => {
      const data = await response.json();
      if (!response.ok || !Array.isArray(data?.materials)) throw new Error(data?.error || 'Không tải được danh mục NVL.');
      current = buildNvlGroupCodeOf(data.materials);
      loadedAt = Date.now();
      listeners.forEach(listener => listener());
    })
    .catch(error => console.error('Không tra được mã tổng NVL:', error))
    .finally(() => {
      pending = null;
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Hàm tra mã tổng NVL theo danh mục kho_nvl, dùng chung một lần tải cho cả ứng dụng. */
export function useNvlGroupCodeOf(): NvlGroupCodeOf {
  useEffect(refresh, []);
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** Hiện mã tổng của một dòng NVL thay cho mã con đang lưu. */
export function NvlGroupCode({ id, code, name, empty = '—' }: {
  id?: unknown;
  code: unknown;
  name?: unknown;
  empty?: string;
}) {
  const groupCodeOf = useNvlGroupCodeOf();
  return <>{groupCodeOf(id, code, name) || empty}</>;
}
