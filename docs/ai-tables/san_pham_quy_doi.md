# san_pham_quy_doi

| | |
|---|---|
| **Bảng** | `san_pham_quy_doi.san_pham_id` nhận ID từ đúng một trong `san_pham`, `san_pham_mb`, `san_pham_mn`; miền xác thực bằng trigger `supabase-san-pham-quy-doi-region-ids.sql` |
| **Tab** | Không còn route riêng; nhập trong `/san-pham` |
| **SQL** | `supabase-san-pham-quy-doi.sql`, `supabase-san-pham-quy-doi-trong-luong-cuon.sql`, `supabase-san-pham-quy-doi-bo-don-vi-tinh.sql`, `supabase-san-pham-quy-doi-region-ids.sql` |

**API:** CRUD `/api/bang-quy-doi-san-pham`; import lô `POST /api/bang-quy-doi-san-pham/import` (**đúng số trong file** — `,` → `.`, giữ chuỗi thập phân gửi Postgres; **không làm tròn / không cắt / không suy công thức** điền ô trống); export CSV `GET /api/export-bang-quy-doi-san-pham` trong `server.ts`  
**UI:** `src/features/san-pham/index.tsx`  
**Công thức dùng chung:** `src/utils/productConversionCalculation.ts` (form tay vẫn làm tròn 2dp; import không chạy công thức)  
**Excel:** `src/utils/productConversionExcel.ts` — đọc `raw: true` (giá trị ô thật, không theo format hiển thị 0.00)  
**CSV:** `src/utils/productConversionCsv.ts`  
**Menu:** Nhà máy → QC (`factory-qc`)

Mỗi `san_pham_id` trong bảng quy đổi phải trỏ tới đúng một sản phẩm thuộc `san_pham`, `san_pham_mb` hoặc `san_pham_mn`; trigger thay cho FK đơn bảng, chặn ID mồ côi/trùng chủ catalog, đồng thời ngăn xóa hoặc đổi ID sản phẩm khi còn quy đổi. Bảng có unique theo `san_pham_id`, một bộ quy đổi cho mỗi sản phẩm. Quy đổi Excel miền khớp bằng `ma_amis + ten_san_xuat`, sau đó lưu theo ID sản phẩm miền; ID của hai catalog miền không nằm trong `san_pham`.

Tạo biến thể từ đơn hàng: `src/features/don-hang/variantConversions.ts` tính đủ 9 trường theo khổ/dài/độ li ĐM hoặc định mức kg/tấm nhập tay, không lấy Tổng KG đơn. Trọng lượng cắt 4 số lẻ, diện tích làm tròn 2. Thiếu căn cứ thì xóa số dẫn xuất cũ và yêu cầu bổ sung. API từ chối mảng quy đổi nhiều dòng thay vì âm thầm chỉ lưu dòng đầu; không đổi cấu trúc một bộ quy đổi/SP.
