import { randomUUID } from 'node:crypto';

/**
 * Gom mọi thao tác ghi của một phiếu rồi gửi một lần cho hàm `ghi_phieu_kho_transaction`
 * (supabase-phieu-kho-transaction.sql): hoặc ghi đủ, hoặc không ghi gì.
 */
type Row = Record<string, unknown>;
export type SlipOp =
  | { op: 'code'; token: string; loai: 'nhap' | 'xuat'; ngay: string; catalog: 'nvl' | 'san_pham' }
  | { op: 'insert'; table: string; rows: Row[]; optional?: string[]; skip_missing_table?: boolean }
  | { op: 'update'; table: string; where: Row; expect?: Row; set: Row; optional?: string[]; one?: boolean; skip_missing_table?: boolean }
  | { op: 'delete'; table: string; where: Row; expect?: Row; one?: boolean; skip_missing_table?: boolean }
  | { op: 'history'; table: string; row: Row; moi?: { ma_phieu: string; tables: string[] }; skip_missing_table?: boolean };

export type SlipCommitResult = { results: unknown[]; codes: Record<string, string> };
export type SlipCommit = (key: string, ops: SlipOp[]) => Promise<SlipCommitResult>;

export const SLIP_TRANSACTION_RPC = 'ghi_phieu_kho_transaction';
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isTransactionKey = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/** Lỗi do người khác vừa sửa / xóa cùng phiếu. */
export class SlipConflictError extends Error {}

export class SlipTransaction {
  readonly ops: SlipOp[] = [];
  private codeCount = 0;

  /** Đặt chỗ số phiếu: database cấp số thật trong transaction, lỗi thì số không bị mất. */
  reserveCode(loai: 'nhap' | 'xuat', ngay: string, catalog: 'nvl' | 'san_pham') {
    const token = `@@SO_PHIEU_${++this.codeCount}@@`;
    this.ops.push({ op: 'code', token, loai, ngay, catalog });
    return token;
  }

  /** Dòng phiếu được gán id ngay để vế sau trỏ tới được. */
  insertSlipRows(table: string, rows: Row[], optional: string[] = []) {
    const saved = rows.map(row => ({ ...row, id: row.id || randomUUID() }) as Row & { id: string });
    this.ops.push({ op: 'insert', table, rows: saved, optional });
    return saved;
  }

  insert(table: string, rows: Row[], options: { optional?: string[]; skip_missing_table?: boolean } = {}) {
    if (!rows.length) return -1;
    this.ops.push({ op: 'insert', table, rows, ...options });
    return this.ops.length - 1;
  }

  /** Trả vị trí thao tác để đọc dòng kết quả sau khi ghi. */
  add(op: SlipOp) {
    this.ops.push(op);
    return this.ops.length - 1;
  }

  deleteSlip(tables: string[], code: string) {
    for (const table of tables) this.ops.push({ op: 'delete', table, where: { ma_phieu: code }, skip_missing_table: true });
  }

  async commit(commit: SlipCommit, key: string = randomUUID()) {
    const { results, codes } = await commit(key, this.ops);
    const resolve = (value: string) => Object.entries(codes).reduce((all, [token, code]) => all.split(token).join(code), value);
    return { rows: (index: number) => (Array.isArray(results[index]) ? results[index] : []) as Row[], resolve };
  }
}

type RpcClient = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: { code?: string; message?: string } | null }>;
};

export async function commitSlipTransaction(client: RpcClient, key: string, ops: SlipOp[]): Promise<SlipCommitResult> {
  const { data, error } = await client.rpc(SLIP_TRANSACTION_RPC, { p_khoa: key, p_ops: ops });
  if (error) {
    if (error.code === 'PGRST202') {
      throw new Error('Chưa ghi phiếu: cơ sở dữ liệu thiếu hàm ghi transaction. Hãy chạy supabase-phieu-kho-transaction.sql.');
    }
    if (error.code === '40001') throw new SlipConflictError(error.message);
    // Không có mã lỗi = mất kết nối, không phải database từ chối: có thể đã ghi xong mà chưa nhận được trả lời.
    if (!error.code) {
      throw new Error('Mất kết nối với cơ sở dữ liệu nên chưa rõ phiếu đã ghi hay chưa. Hãy xem danh sách phiếu trước khi làm lại.');
    }
    throw new Error(`Chưa ghi phiếu, dữ liệu giữ nguyên. ${error.message || ''}`.trim());
  }
  if (!data || !Array.isArray(data.results)) throw new Error('Cơ sở dữ liệu trả kết quả ghi phiếu không hợp lệ.');
  return data as SlipCommitResult;
}
