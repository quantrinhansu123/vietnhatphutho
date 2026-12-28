# huong_dan_man_hinh

| **Bảng** | `huong_dan_man_hinh` (khóa `man_hinh` + `muc`) |
| **SQL** | `supabase-huong-dan-man-hinh.sql` |
| **UI** | Nút **Hướng dẫn** sau "Xóa lọc" ở `/don-hang` và `/khach-hang`; trên thanh tab ở `/so-tron`; các màn khác ở thanh tiêu đề chung (`src/App.tsx`, `hasHeaderGuide`), trừ trang chỉ có thẻ menu |

**API:** `GET/PUT /api/huong-dan-man-hinh/:manHinh` (`don-hang` \| `khach-hang` \| tên tab trong `src/routes.ts`), đăng ký từ `src/features/huong-dan-man-hinh/registerRoutes.ts`. PUT cần phiên đăng nhập.
**Feature:** `src/features/huong-dan-man-hinh/index.tsx` (`GuideButton`), `logic.ts` (chuẩn hóa link http/https).

- Đơn hàng: mỗi loại đơn một dòng, `muc` = tên loại đơn, chỉ có link. Mọi màn: nút **Thêm hướng dẫn** tạo dòng riêng (`muc` = tên tự đặt); PUT nhận thêm `removed: string[]` để xóa dòng tự thêm.
- Sổ trộn: thêm mục cố định `Trả lại kho` (link) dưới link chung, không có ô ghi chú.
- Màn khác: một dòng `muc = ''`, có link và ghi chú.
- Ai có quyền Sửa của màn hình thì điền được; người khác chỉ xem và mở link.
