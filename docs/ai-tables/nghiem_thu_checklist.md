# nghiem_thu_checklist

| **Bảng** | `nghiem_thu_checklist` |
| **Tab** | `nghiem-thu` → `/nghiem-thu` (card **Nghiệm thu** ngoài menu chính `/` và trong Quản trị; tab mặc định **Checklist nghiệm thu**) |
| **SQL** | `supabase-nghiem-thu-checklist.sql` · script `npm run migrate:nghiem-thu-checklist` |

**API:** `src/features/nghiem-thu/checklistRoutes.ts` (gọi trong `server.ts`) — `GET /api/nghiem-thu-checklist`, `POST /api/nghiem-thu-checklist/seed`, `POST /api/nghiem-thu-checklist`, `PUT/PATCH/DELETE /api/nghiem-thu-checklist/:id`  
**UI:** `src/features/nghiem-thu/ChecklistTab.tsx` + `FishboneDiagram.tsx` (sơ đồ xương cá 3 cấp: Phần chính → Phần phụ → Yêu cầu, mặc định) + `ChecklistPrintModal.tsx` + `checklistPrint.ts` (tích hợp trong `src/features/nghiem-thu/index.tsx`, ngày dùng `VnCalendarPicker`, in chuẩn A4 có logo Việt Nhật)  
**Helpers & Mẫu 131126/TB-VN:** `src/features/nghiem-thu/checklistData.ts`, `types.ts`  
**Test:** `tests/unit/nghiemThuChecklist.test.ts`

## Bảng tổng đợt nghiệm thu

- `nghiem_thu_dot`: `ngay`, `ten_dot`, `nhan_su_phu_trach`, `ngay_bat_dau`, `han_hoan_thanh` (kèm id và timestamps).
- UI `RoundsSummary.tsx` ở đầu trang `/nghiem-thu`, thêm/sửa theo quyền; ngày hiển thị DD/MM/YYYY, lịch popup tiếng Việt.
- API `roundRoutes.ts`: GET/POST `/api/nghiem-thu-dot`, PUT `/api/nghiem-thu-dot/:id`; kiểm tra ngày hợp lệ và hạn không trước ngày bắt đầu.
- SQL `supabase-nghiem-thu-dot.sql`; chạy `node scripts/migrate-nghiem-thu-dot.mjs`. Bảng tổng lưu riêng, chưa liên kết checklist/nhật ký theo từng đợt.

## Trường checklist

- `ma_bo_phan` text — `kinh-doanh | quan-doc | qc-thong-ke | kho-vat-tu | kiem-soat-noi-bo | nhan-su | it` (Phần chính)
- `ten_bo_phan` text
- `chi_tieu_chinh` text
- `phan_phu` text — Nhánh xương phụ (Phần phụ) dưới mỗi Phần chính
- `tieu_de` text — Yêu cầu / hạng mục kiểm tra
- `mo_ta` text
- `thu_tu` integer
- `da_hoan_thanh` boolean
- `ngay_hoan_thanh` date nullable
- `nguoi_hoan_thanh` text
- `han_hoan_thanh` date nullable (mặc định `2026-11-30`)
- `ghi_chu` text
- `ma_mau` text unique partial (`where ma_mau is not null`) — nạp mẫu idempotent

## Menu / quyền

- Cùng tab `nghiem-thu` với [nghiem_thu_cong_viec.md](./nghiem_thu_cong_viec.md).
- Phân quyền nhân sự: `STAFF_MENU_VIEW_TREE` nhóm Quản trị (`useTabAccess('nghiem-thu')`).
