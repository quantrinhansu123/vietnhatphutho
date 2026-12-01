# Bàn giao · Đơn hàng (UI)

| | |
|---|---|
| **Bảng** | *(không có bảng — trang hướng dẫn / ghi chú)* |
| **Tab** | `ban-giao-dh` → `/ban-giao-dh` |
| **Feature** | `src/features/ban-giao-dh/index.tsx` |

## File

- `src/features/ban-giao-dh/index.tsx` — form mẫu + 3 chế độ
- `src/features/ban-giao-dh/guide.tsx` — bước hướng dẫn cố định (coach)
- `src/features/ban-giao-dh/annotations.ts` — defaults ĐH + re-export shared multi-note
- `src/features/ban-giao-shared/annotations.ts` — model vùng `notes[]` + `createAnnotationPersistence`
- `src/features/ban-giao-shared/BanGiaoGuideShell.tsx` — shell dùng chung (Lệnh SX / Kế hoạch CV)
- `src/features/ban-giao-dh/NoteEditor.tsx` — re-export shared NoteEditor
- `src/features/ban-giao-dh/codeLocations.ts` — map phần tử → dòng `don-hang`, extract `?raw`, clipboard

## Menu Bàn giao liên quan

- Đơn hàng → `/ban-giao-dh` (file này)
- Lệnh Sản xuất → `/ban-giao-lenh-sx` · [ban_giao_lenh_sx.md](./ban_giao_lenh_sx.md)
- Kế hoạch công việc → `/ban-giao-ke-hoach-cv` · [ban_giao_ke_hoach_cv.md](./ban_giao_ke_hoach_cv.md)

## Chế độ

1. **Hướng dẫn** — coach theo `BAN_GIAO_DH_STEPS`
2. **Quét vùng** — kéo chuột khoanh vùng → **nhiều ghi chú** trong cùng vùng (`notes[]`, mỗi mục sửa/xóa/copy độc lập; thêm mới không ghi đè). Bản cũ chỉ có `note` được `normalizeRegion` nâng thành 1 mục. Lưu `localStorage` key `ban-giao-dh-annotations-v1`. **Copy** (yêu cầu + **Đọc nhanh AI**: file/dòng gộp `path:from-to` + 1 fence `from:to:path`)
3. **Chọn phần tử** — bấm từng ô → ghi chú riêng → **Copy** (lưu `localStorage`)

## Test

- `tests/unit/banGiaoRegionNotes.test.ts` — migrate legacy `note` → `notes[]`, thêm ghi chú không ghi đè, copy từng mục

## Liên kết

- Form đơn hàng thật: `src/features/don-hang/index.tsx`
- Menu: `src/app/menus.tsx` (nhóm Bàn giao)
