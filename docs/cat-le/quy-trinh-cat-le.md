# Quy trình đơn cắt lẻ

| Mục | Nội dung |
| --- | --- |
| Phiên bản | 1.1 |
| Ngày | 2026-11-30 |
| Phạm vi | Từ lúc kinh doanh lên đơn cắt lẻ đến khi xuất hàng cho khách, trong app Việt Nhật Phú Thọ |
| Tài liệu liên quan | `dac-ta-hoan-thien-cat-le.md`, `docs/ai-tables/lenh_cat_le.md` |

## 1. Mục đích

- Giảm thao tác thủ công trong cắt lẻ, vì hiện thời gian làm đơn cắt lẻ tại nhà máy đang chiếm nhiều thời gian.
- Bảo đảm mỗi miếng cắt và phần thừa truy được về tấm nguồn và về đơn hàng.
- Không làm mất phần thừa.

## 2. Thuật ngữ

| Thuật ngữ | Định nghĩa |
| --- | --- |
| Đơn cắt lẻ | Đơn do kinh doanh lập, ghi sản phẩm khách cần (kích thước, số lượng). Chưa có ghi nhận kho. |
| Tấm nguồn | Sản phẩm gốc được xuất ra để cắt. Có mã AMIS trong danh mục. |
| Thành phẩm theo đơn | Sản phẩm đúng quy cách khách cần, nhập lại kho sau khi cắt. |
| Phần thừa | Phần còn lại của tấm nguồn sau khi cắt. Nhập lại kho với mã riêng. |
| Phiếu đặt sản xuất | Phiếu gửi xưởng sản xuất khi kho không đủ hàng. Gắn với đơn cắt lẻ gốc, không tạo đơn cắt lẻ mới. |
| Lệnh xuất hàng | Lệnh kinh doanh lập khi đã đủ hàng để giao khách. |
| Mã AMIS cũ | Mã của tấm nguồn. Dùng để truy ngược. |
| Mã AMIS mới | Mã do hệ thống sinh cho thành phẩm theo đơn và phần thừa. |
| Màu trà | Một màu hàng bình thường, không có mã riêng. Vẫn so màu với mẫu trước khi cắt như các màu khác. |

## 3. Vai trò

| Vai trò | Trách nhiệm |
| --- | --- |
| Kinh doanh | Lập đơn cắt lẻ. Khi thiếu hàng, báo sản xuất. Khi đủ hàng, lập lệnh xuất hàng. |
| Kho | Kiểm tra tồn. Chọn tấm nguồn, cắt, nhập lại thành phẩm và phần thừa. |
| Người phụ trách sản xuất (xưởng) | Nhận phiếu đặt sản xuất và xác nhận có sản xuất được hay không. |
| Người duyệt | Kiểm tra và duyệt lệnh cắt sau khi cắt xong (mục 9). |

## 4. Luồng tổng quát

1. **Kinh doanh lập đơn cắt lẻ.**
2. **Kho kiểm tra tồn.**
   - Đủ hàng: sang bước cắt (mục 5).
   - Thiếu hàng: sang nhánh sản xuất (mục 4.1).
3. **Kiểm tra màu.** Trước khi cắt, so màu với mẫu. Màu trà không khác các màu khác. Nếu màu không đạt, không cắt và báo kinh doanh.
4. **Khi đủ hàng,** kinh doanh lập lệnh xuất hàng.

### 4.1 Nhánh thiếu hàng

1. Kinh doanh kiểm tra hàng đó có đang sản xuất ở xưởng không.
2. Nếu có, kinh doanh lập phiếu đặt sản xuất (giấy tờ), gắn với đơn cắt lẻ hiện tại.
3. Người phụ trách sản xuất xác nhận:
   - Sản xuất được: hàng về kho, quay lại bước kiểm tra tồn.
   - Không sản xuất: kinh doanh báo khách hàng.
4. Khi đủ hàng (từ kho hoặc từ sản xuất), kinh doanh lập lệnh xuất hàng.

## 5. Quy trình cắt của kho

Thứ tự cắt bắt buộc: **cắt theo chiều dài trước, sau đó mới hạ khổ (chiều rộng)**.

1. Chọn tấm nguồn trong kho theo mã đúng với đơn. Ưu tiên phần thừa nhỏ đủ dùng trước, rồi đến tấm nhỏ nhất đủ đơn (mục 4a của đặc tả chức năng).
2. Xuất tấm nguồn khỏi kho.
3. Cắt theo dài để ra tấm trung gian, rồi hạ khổ để ra thành phẩm theo đơn.
4. Nhập lại kho hai loại:
   - Thành phẩm theo đơn (đúng quy cách khách cần).
   - Phần thừa (cắt thừa ra).
5. Ghi nhận lệnh cắt và chuyển sang duyệt (mục 9).

## 6. Công thức

Ký hiệu: khổ nguồn `W`, dài nguồn `L`, kg tấm nguồn `K`.

- Bước 1 (cắt dài, giữ khổ `W`): tấm trung gian có kích thước `W × l`, phần thừa `W × (L − l)`.
- Bước 2 (hạ khổ, giữ dài `l`): thành phẩm có kích thước `w × l`, phần thừa `(W − w) × l`.
- Trọng lượng mỗi phần tỉ lệ với diện tích: `kg = K × (diện tích phần ÷ diện tích tấm nguồn)`.
- Kiểm tra bắt buộc: tổng diện tích thành phẩm và các phần thừa bằng `W × L`. Tổng kg bằng `K`, sai số do làm tròn.
- Nếu cắt một chiều (chỉ dài hoặc chỉ khổ), bỏ qua bước không cần.
- Nếu kích thước bằng tấm nguồn, không sinh phần thừa.
- Ngưỡng phần thừa nhỏ: phần thừa có chiều dài dưới 2 m được xác định theo chiều dài (không theo khổ hay trọng lượng). Cách xử lý phần này: xem câu hỏi mở số 8.

## 7. Trạng thái lệnh cắt

Tên trong cơ sở dữ liệu: `moi`, `hoan_thanh`, `huy`.

| Trạng thái | Ý nghĩa | Thao tác được phép | Chuyển sang |
| --- | --- | --- | --- |
| Chờ duyệt | Đã lưu, chưa ghi kho. | Sửa, xóa, hủy, duyệt | Đã duyệt, Đã hủy |
| Đã duyệt | Đã ghi kho. | Không sửa, không xóa | Không có |
| Đã hủy | Bị hủy khi còn chờ duyệt. | Không có | Không có |

## 8. Kiểm tra trước khi duyệt

- [ ] Mã tấm nguồn đúng với tấm thực tế đã cắt.
- [ ] Đúng thứ tự: cắt dài trước, hạ khổ sau.
- [ ] Diện tích và kg khớp theo mục 6.
- [ ] Số lượng thành phẩm khớp với đơn.
- [ ] Phần thừa đã tách riêng và có nhãn mã.
- [ ] Màu đã được so với mẫu trước khi cắt.

## 9. Duyệt lệnh

- Sau khi cắt xong, người duyệt bấm Duyệt. Hệ thống xuất tấm nguồn, nhập thành phẩm và phần thừa, ghi từng dòng vào bảng cắt lẻ.
- Đã duyệt thì không sửa, không xóa.

## 10. Mã AMIS sau khi cắt

- Mã AMIS cũ luôn là mã của tấm nguồn.
- Mã AMIS mới do hệ thống sinh khi xem trước. Người lập đơn không tự đặt mã.
- Khi khổ khác khổ tấm nguồn, mã mới có đoạn `*Nm` (N là khổ tính bằng mét). Đây là quy ước chưa được xác nhận trên màn hình.

## 11. Xử lý sai sót

- Lệnh đã duyệt không sửa được, không xóa được.
- Không sửa số lượng kho bằng cách khác khi chưa có phiếu điều chỉnh.
- Phát hiện sai sau khi duyệt: báo ngay người có thẩm quyền.

## 12. Câu hỏi mở

Các điểm dưới đây chưa được xác nhận. Mục đã trả lời được ghi rõ.

1. Màu trà: **đã trả lời.** Là màu bình thường, không có mã riêng.
2. Phiếu đặt sản xuất hiện là giấy tờ. Đã có trong app chưa, hay phải làm mới trên app? (**chưa trả lời**)
3. Khi có nhiều tấm cùng mã, kho chọn tấm nào: **đã trả lời** ưu tiên phần thừa nhỏ đủ dùng, rồi tấm nhỏ nhất đủ đơn. Có dùng ngày nhập để xuất trước không? (**chưa trả lời**)
4. Phần thừa nhập về kho nguồn hay kho cắt lẻ: phần dưới 2 m **đã trả lời**, giữ ở Kho cắt lẻ. Phần thừa khác (từ 2 m trở lên) (**chưa trả lời**).
5. Cách điều chỉnh sai sót sau khi duyệt? (**chưa trả lời**)
6. Cấu trúc mã AMIS mới có đúng như mục 10 không? (**chưa trả lời**)
7. Ai được duyệt lệnh, và cơ chế phân quyền đã có trong app chưa? (**chưa trả lời**)

## 13. Mục tiêu tự động hóa

- Từ đơn cắt lẻ, tự gợi ý tấm nguồn tồn kho đúng mã, để kho không phải tìm thủ công.
- Khi thiếu hàng, tự tạo phiếu đặt sản xuất gắn với đơn gốc.
- Tự tính thành phẩm và phần thừa theo đúng thứ tự cắt, giảm nhập tay.
