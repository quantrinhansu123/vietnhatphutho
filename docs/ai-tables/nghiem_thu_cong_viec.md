# nghiem_thu_cong_viec

| **Bảng** | `nghiem_thu_cong_viec` |
| **Tab** | `nghiem-thu` → `/nghiem-thu` (tab **Nhật ký vấn đề**; card **Nghiệm thu** ngoài menu chính `/` và trong Quản trị, dùng chung màn với [nghiem_thu_checklist.md](./nghiem_thu_checklist.md)) |
| **SQL** | `supabase-nghiem-thu-cong-viec.sql` · script `node scripts/migrate-nghiem-thu-cong-viec.mjs` |

**API:** `server.ts` — `GET/POST /api/nghiem-thu-cong-viec`, `GET/PUT/DELETE /api/nghiem-thu-cong-viec/:id`  
**Ảnh:** upload Cloudinary qua `/api/cloudinary/upload` (folder `nghiem_thu_cong_viec`); DB chỉ lưu `anh_minh_hoa` jsonb `[{url, public_id}]` — từ chối data URL/base64.  
**UI:** `src/features/nghiem-thu/index.tsx` + `ImagePasteField.tsx` (Ctrl+V nhiều ảnh liên tiếp, xem trước, xóa từng ảnh)  
**Helpers:** `src/features/nghiem-thu/helpers.ts`  
**Test:** `tests/unit/nghiemThuHelpers.test.ts`

## Trường

- `ngay_thoi_gian` timestamptz — Ngày thời gian (UI: `VnCalendarPicker` + giờ `HH:mm`)
- `mo_ta_van_de` text
- `phuong_an_giai_quyet` text
- `ngay_hoan_thanh` date nullable
- `anh_minh_hoa` jsonb array
- `nguoi_lap` text

## Menu / quyền

- Quản trị → card **Nghiệm thu**; hub `quan-tri` imply tab `nghiem-thu`.
- Phân quyền nhân sự: `STAFF_MENU_VIEW_TREE` nhóm Quản trị.
