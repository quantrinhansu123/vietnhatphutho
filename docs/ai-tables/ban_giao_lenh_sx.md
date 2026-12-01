# Bàn giao · Lệnh Sản xuất (UI)

| | |
|---|---|
| **Bảng** | *(không có bảng — trang hướng dẫn / ghi chú)* |
| **Tab** | `ban-giao-lenh-sx` → `/ban-giao-lenh-sx` |
| **Feature** | `src/features/ban-giao-lenh-sx/index.tsx` |
| **Shared** | `src/features/ban-giao-shared/` (`annotations.ts`, `BanGiaoGuideShell.tsx`, `NoteEditor.tsx`) |

## Persistence

- localStorage key: `ban-giao-lenh-sx-annotations-v1`
- Mỗi vùng: `notes[]` nhiều ghi chú độc lập (thêm/sửa/xóa/copy); legacy `note` được normalize.
- Dùng `createAnnotationPersistence` chung — không nhân đôi model.

## Liên kết

- Form thật: `/lenh-san-xuat` · `docs/ai-tables/lenh_sx.md`
- Menu: Bàn giao → Lệnh Sản xuất
