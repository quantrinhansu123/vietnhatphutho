# Đặc tả hoàn thiện module Cắt lẻ

| Mục | Nội dung |
| --- | --- |
| Phiên bản | 1.1 |
| Ngày | 2026-11-30 |
| Quy trình nghiệp vụ | `quy-trinh-cat-le.md` (bắt buộc đọc trước) |
| Đối tượng | AI hoặc lập trình viên viết code cho module Cắt lẻ |

## 1. Bối cảnh

Module Cắt lẻ đã có trang và API. Hai trang báo cáo đang lỗi không hiển thị dữ liệu:
- `/bao-cao-don-cat-le`
- `/theo-doi-cat-le`

Lỗi: `Could not find the table 'public.bang_cat_le' in the schema cache`.

Nguyên nhân đã xác định: bảng `bang_cat_le` tồn tại trong database, nhưng bộ đệm schema của PostgREST chưa được tải lại. Xử lý theo mục 5.1.

Nghiệp vụ thực tế bắt đầu từ đơn cắt lẻ của kinh doanh, qua bước kiểm tra tồn, có nhánh sản xuất khi thiếu hàng, rồi mới đến cắt. Mục tiêu chung là giảm thao tác thủ công trong cắt lẻ.

## 2. Phạm vi

Trong phạm vi:
- Hai trang báo cáo hiển thị đúng dữ liệu từ `bang_cat_le`.
- Thông báo lỗi rõ ràng khi bảng chưa có.
- Các phần còn thiếu theo quy trình trong `quy-trinh-cat-le.md`, gồm: gợi ý tấm nguồn từ đơn, nhánh thiếu hàng và phiếu đặt sản xuất, cắt hai bước (dài rồi khổ).

Ngoài phạm vi:
- Viết lại trang Lệnh cắt lẻ đang hoạt động.
- Đổi cấu trúc `bang_cat_le` hoặc `lenh_cat_le` mà không báo trước.
- Tự quyết các điểm ở mục 7.

## 3. Thành phần hiện có

| Thành phần | File | Ghi chú |
| --- | --- | --- |
| Trang Lệnh cắt lẻ | `src/features/lenh-cat-le/index.tsx`, `logic.ts` | Đang hoạt động. Duyệt ghi vào `bang_cat_le`. Đã có chọn đơn cắt lẻ để điền lệnh. |
| Trang Báo cáo đơn cắt lẻ | `src/features/bao-cao-don-cat-le/index.tsx` | Lỗi schema cache. |
| Trang Theo dõi cắt lẻ | `src/features/theo-doi-cat-le/index.tsx` | Lỗi schema cache. |
| API lệnh cắt | `server.ts`: `/api/lenh-cat-le` | Tạo, sửa, xóa, hủy, duyệt. |
| API báo cáo | `server.ts`: `/api/bao-cao-don-cat-le` | Lưu và đọc báo cáo. |
| API theo dõi | `server.ts`: `/api/theo-doi-cat-le` (khoảng dòng 19914) | Đọc `bang_cat_le`, gộp theo mã AMIS cũ. |
| Ghi bảng cắt lẻ | `server.ts`: `catLeBangRow` (khoảng dòng 18872) | Ghi một dòng cho mỗi phần khi duyệt. |
| Schema bảng | `supabase-bang-cat-le.sql` | Nguồn duy nhất cho tên cột. |

## 4. Yêu cầu chức năng

### 4.1 Báo cáo đơn cắt lẻ
- Tổng hợp tồn theo mã AMIS cũ: đầu kỳ, nhập, xuất, cuối kỳ.
- Bộ lọc: từ ngày, đến ngày, nhóm vật tư (Tất cả, Đặc, Sóng, Rỗng, Khác), tìm mã hàng.
- Số lượng theo đơn vị tính và đơn vị quy chuẩn (ĐVC), kèm giá trị.
- Xuất Excel đúng theo dữ liệu đang lọc.

### 4.2 Theo dõi cắt lẻ
- Danh sách mã AMIS mới, gộp theo mã AMIS cũ.
- Tồn cuối tính đến ngày được chọn.
- Bộ lọc và xuất Excel như mục 4.1.

### 4.3 Gợi ý tấm nguồn từ đơn cắt lẻ
- Từ đơn cắt lẻ, gợi ý tấm nguồn tồn kho đúng mã gốc.
- Ưu tiên tấm nhập trước, xuất trước. Chờ xác nhận ở mục 7.3.
- Kho vẫn được chọn lại tay nếu gợi ý không đúng.

### 4.4 Nhánh thiếu hàng
- Khi kho không đủ, cho phép tạo phiếu đặt sản xuất gắn với đơn cắt lẻ gốc. Không tạo đơn cắt lẻ mới.
- Phiếu có trạng thái chờ xưởng xác nhận: sản xuất được hoặc không.
- Khi đủ hàng, cho phép lập lệnh xuất hàng.

### 4.5 Cắt hai bước
- Thứ tự bắt buộc: cắt theo chiều dài trước, rồi hạ khổ.
- Mỗi bước sinh phần thừa tương ứng, theo công thức mục 6 của quy trình.
- Tổng diện tích và kg của thành phẩm cộng phần thừa bằng tấm nguồn.

### 4.6 Xử lý lỗi
- Bảng `bang_cat_le` chưa có: hiển thị thông báo kèm tên file SQL cần chạy. Không hiển thị bảng trống im lặng.
- Lỗi khác: hiển thị nội dung lỗi từ server.

## 4a. Quy tắc đã xác nhận (2026-11-30)

- **Chọn tấm nguồn:** ưu tiên phần thừa nhỏ đủ dùng trước, rồi đến tấm nhỏ nhất đủ đơn. Hệ thống gợi ý, kho xác nhận.
- **Phần thừa dưới 2 m** (tính theo chiều dài): giữ ở Kho cắt lẻ, nhập lại như phần thừa thường. Không chuyển Kho tái chế.
- **Màu trà:** là màu bình thường, không có mã riêng. Trước khi cắt, phải tick "đã so màu với mẫu" trên lệnh.
- **Phiếu đặt sản xuất:** hiện đang là giấy tờ. Tạo gắn với đơn cắt lẻ gốc, không tạo lại đơn.
- **Bước Duyệt** do người duyệt thực hiện sau khi cắt xong. Đây là quy trình thực tế.

**Thứ tự ưu tiên:** (1) điền sẵn lệnh từ đơn và tự tính kết quả cắt, (2) gợi ý tấm nguồn và kiểm tra đủ/thiếu, (3) tự tạo phiếu đặt SX và lệnh xuất hàng, (4) ô tick màu trà. Làm (1) trước vì giảm được nhiều việc nhập tay nhất.

## 5. Các việc cần làm

### 5.1 Xử lý lỗi schema cache (làm trước)
Người vận hành chạy trong SQL Editor của Supabase local:
```sql
NOTIFY pgrst, 'reload schema';
```
Sau đó tải lại hai trang. Nếu vẫn lỗi, kiểm tra bảng có nằm trong schema `public` không.

### 5.2 Đối chiếu dữ liệu
- Đọc `supabase-bang-cat-le.sql` để lấy đúng tên cột. Không đoán tên cột.
- Kiểm tra `/api/theo-doi-cat-le` và `/api/bao-cao-don-cat-le` đang đọc đúng cột.

### 5.3 Bổ sung phần còn thiếu
- Hoàn thiện mục 4 theo phần code hiện có. Không viết lại phần đang chạy.
- Không thay đổi logic duyệt lệnh trừ khi có lỗi được xác nhận.

## 6. Tiêu chí nghiệm thu

- [ ] Hai trang mở được, không báo lỗi schema cache khi bảng đã tồn tại.
- [ ] Một lệnh đã duyệt xuất hiện đúng trên cả hai báo cáo.
- [ ] Cắt dài trước, hạ khổ sau; tổng diện tích và kg khớp với tấm nguồn (sai số làm tròn).
- [ ] Lệnh Chờ duyệt không làm thay đổi tồn kho.
- [ ] Từ đơn cắt lẻ có gợi ý tấm nguồn đúng mã.
- [ ] Thiếu hàng tạo được phiếu đặt sản xuất gắn với đơn gốc.
- [ ] Xuất Excel đúng theo dữ liệu đang lọc.
- [ ] Khi bảng chưa có, thông báo chỉ rõ file SQL cần chạy.

## 7. Câu hỏi cần trả lời trước khi code phần liên quan

Chưa có câu trả lời thì không tự quyết. Ghi giả định vào báo cáo kết quả.

1. Đã trả lời: màu trà là một màu bình thường, không cần mã hay trường riêng.
2. Phiếu đặt sản xuất hiện là giấy tờ. Đã có trong app chưa, hay phải làm mới?
3. Khi nhiều tấm cùng mã, chọn tấm nào: nhập trước xuất trước, hay theo tiêu chí khác?
4. Phần thừa nhập về kho nguồn hay kho cắt lẻ? Code hiện có cả hai cách.
5. Cách điều chỉnh sai sót sau khi duyệt: phiếu điều chỉnh hay lệnh đảo?
6. Cấu trúc mã AMIS mới có đoạn `*Nm` và các thành phần khác đúng như mô tả không?

## 8. Báo cáo khi hoàn thành

- Danh sách file đã sửa, kèm lý do.
- Kết quả kiểm tra theo mục 6.
- Các giả định đã đưa ra cho mục 7.
- Lỗi phát hiện ngoài phạm vi, không sửa.
