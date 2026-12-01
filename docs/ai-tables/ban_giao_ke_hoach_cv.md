# Bàn giao · Kế hoạch công việc (UI)

| | |
|---|---|
| **Bảng** | *(không có bảng — trang hướng dẫn / ghi chú)* |
| **Tab** | `ban-giao-ke-hoach-cv` → `/ban-giao-ke-hoach-cv` |
| **Feature** | `src/features/ban-giao-ke-hoach-cv/index.tsx` |
| **Shared** | `src/features/ban-giao-shared/` (`annotations.ts`, `BanGiaoGuideShell.tsx`, `NoteEditor.tsx`) |

## Persistence

- localStorage key: `ban-giao-ke-hoach-cv-annotations-v1`
- Mỗi vùng: `notes[]` nhiều ghi chú độc lập; thêm mới không ghi đè; tương thích bản chỉ có `note`.
- Dùng shell/annotate chung với Đơn hàng / Lệnh SX.

## Liên kết

- Form thật: `/ke-hoach-san-xuat` tab Kế hoạch công việc · `docs/ai-tables/ke_hoach_san_xuat.md`
- Menu: Bàn giao → Kế hoạch công việc
