# huong_dan_man_hinh

| **Bảng** | `huong_dan_man_hinh` (khóa `man_hinh` + `muc`) |
| **SQL** | `supabase-huong-dan-man-hinh.sql` |
| **UI** | Nút **Hướng dẫn** sau "Xóa lọc" ở `/don-hang` và `/khach-hang`; trên thanh tab ở `/so-tron` |

**API:** `GET/PUT /api/huong-dan-man-hinh/:manHinh` (`don-hang` \| `khach-hang` \| `so-tron`), đăng ký từ `src/features/huong-dan-man-hinh/registerRoutes.ts`. PUT cần phiên đăng nhập.
**Feature:** `src/features/huong-dan-man-hinh/index.tsx` (`GuideButton`), `logic.ts` (chuẩn hóa link http/https).

- Đơn hàng: mỗi loại đơn một dòng, `muc` = tên loại đơn, chỉ có link. Nút **Thêm hướng dẫn** tạo dòng riêng (`muc` = tên tự đặt); PUT nhận thêm `removed: string[]` để xóa dòng tự thêm.
- Khách hàng, Sổ trộn: một dòng `muc = ''`, có link và ghi chú.
- Ai có quyền Sửa của màn hình thì điền được; người khác chỉ xem và mở link.
