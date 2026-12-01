# Đặc tả hoàn thiện module Cắt lẻ

| Mục | Nội dung |
| --- | --- |
| Phiên bản | 1.0 |
| Ngày | 2026-11-30 |
| Quy trình nghiệp vụ | `docs/cat-le/quy-trinh-cat-le.md` (bắt buộc đọc trước) |
| Đối tượng | AI hoặc lập trình viên viết code cho module Cắt lẻ |

## 1. Bối cảnh

App đã có đủ các trang và API của module Cắt lẻ. Hiện tại có hai trang không hiển thị được dữ liệu:
- `/bao-cao-don-cat-le` (Báo cáo đơn cắt lẻ)
- `/theo-doi-cat-le` (Theo dõi cắt lẻ)

Cả hai đều báo lỗi:
> Could not find the table 'public.bang_cat_le' in the schema cache

Nguyên nhân đã xác định: bảng `bang_cat_le` tồn tại trong database, nhưng bộ đệm schema của PostgREST chưa được tải lại. Xử lý theo mục 5.1.

## 2. Phạm vi

Trong phạm vi:
- Đảm bảo hai trang báo cáo hiển thị dữ liệu đúng từ bảng `bang_cat_le`.
- Bổ sung phần còn thiếu theo quy trình nghiệp vụ.
- Thêm thông báo lỗi rõ ràng khi bảng chưa có.

Ngoài phạm vi:
- Viết lại trang Lệnh cắt lẻ. Trang này đang hoạt động.
- Thay đổi cấu trúc bảng `bang_cat_le` hoặc `lenh_cat_le` nếu không báo trước.
- Tự quyết các điểm ở mục 7 khi chưa có câu trả lời.

## 3. Thành phần hiện có

| Thành phần | File | Ghi chú |
| --- | --- | --- |
| Trang Lệnh cắt lẻ | `src/features/lenh-cat-le/index.tsx`, `logic.ts` | Đang hoạt động. Duyệt ghi vào `bang_cat_le`. |
| Trang Báo cáo đơn cắt lẻ | `src/features/bao-cao-don-cat-le/index.tsx` | Lỗi schema cache. |
| Trang Theo dõi cắt lẻ | `src/features/theo-doi-cat-le/index.tsx` | Lỗi schema cache. |
| API lệnh cắt | `server.ts`: `/api/lenh-cat-le` | Gồm tạo, sửa, xóa, hủy, duyệt. |
| API báo cáo | `server.ts`: `/api/bao-cao-don-cat-le` | Lưu và đọc báo cáo đơn cắt lẻ. |
| API theo dõi | `server.ts`: `/api/theo-doi-cat-le` (khoảng dòng 19914) | Đọc `bang_cat_le`, gộp theo mã AMIS cũ. |
| Hàm ghi bảng cắt lẻ | `server.ts`: `catLeBangRow` (khoảng dòng 18872) | Ghi một dòng cho mỗi miếng khi duyệt. |
| Schema bảng | `supabase-bang-cat-le.sql` | Nguồn duy nhất cho tên cột. |

## 4. Yêu cầu chức năng

### 4.1 Báo cáo đơn cắt lẻ
- Tổng hợp tồn kho theo mã AMIS cũ: đầu kỳ, nhập kho, xuất kho, cuối kỳ.
- Bộ lọc: từ ngày, đến ngày, nhóm vật tư (Tất cả, Đặc, Sóng, Rỗng, Khác), tìm mã hàng.
- Số lượng hiển thị theo đơn vị tính và theo đơn vị quy chuẩn (ĐVC), kèm giá trị.
- Xuất Excel đúng theo dữ liệu đang lọc.

### 4.2 Theo dõi cắt lẻ
- Danh sách mã AMIS mới, gộp theo mã AMIS cũ.
- Tồn cuối tính đến ngày được chọn.
- Bộ lọc tương tự mục 4.1.
- Xuất Excel đúng theo dữ liệu đang lọc.

### 4.3 Xử lý lỗi
- Nếu bảng `bang_cat_le` chưa có, hiển thị thông báo kèm tên file SQL cần chạy. Không hiển thị bảng trống im lặng.
- Nếu lỗi khác, hiển thị nội dung lỗi từ server.

## 5. Các việc cần làm

### 5.1 Xử lý lỗi schema cache (làm trước)
Người vận hành chạy trong SQL Editor của Supabase local:
```sql
NOTIFY pgrst, 'reload schema';
```
Sau đó tải lại hai trang. Nếu vẫn lỗi, AI kiểm tra bảng có nằm trong schema `public` không.

### 5.2 Đối chiếu dữ liệu
- Đọc `supabase-bang-cat-le.sql` để lấy đúng tên cột. Không đoán tên cột.
- Kiểm tra API `/api/theo-doi-cat-le` và `/api/bao-cao-don-cat-le` đang đọc đúng cột.

### 5.3 Bổ sung phần còn thiếu
- Hoàn thiện các yêu cầu ở mục 4 nếu code hiện tại chưa đủ.
- Không thay đổi logic duyệt lệnh trừ khi có lỗi được xác nhận.

## 6. Tiêu chí nghiệm thu

- [ ] Hai trang mở được, không báo lỗi schema cache khi bảng đã tồn tại.
- [ ] Một lệnh đã duyệt xuất hiện đúng trên cả hai báo cáo.
- [ ] Tổng diện tích và tổng kg của miếng cắt cộng phần thừa bằng tấm nguồn (sai số làm tròn).
- [ ] Lệnh ở trạng thái Chờ duyệt không làm thay đổi tồn kho.
- [ ] Xuất Excel có đúng dữ liệu đang lọc.
- [ ] Khi bảng chưa có, thông báo chỉ rõ file SQL cần chạy.

## 7. Câu hỏi cần trả lời trước khi code phần liên quan

Nếu chưa có câu trả lời, không tự quyết. Ghi chú giả định vào báo cáo kết quả.

1. Phần thừa nhập về kho nguồn hay kho cắt lẻ? Code hiện có cả hai cách.
2. Cách điều chỉnh sai sót sau khi duyệt: phiếu điều chỉnh hay lệnh đảo?
3. Cấu trúc mã AMIS mới có đoạn `*Nm` và các thành phần khác đúng như đã mô tả không?

## 8. Báo cáo khi hoàn thành

AI cần báo lại:
- Danh sách file đã sửa, mỗi file kèm lý do.
- Những việc đã làm và kết quả kiểm tra theo mục 6.
- Các giả định đã đưa ra cho mục 7.
- Các lỗi phát hiện ngoài phạm vi, không sửa.
