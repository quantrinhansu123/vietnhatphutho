# Quy trình cắt lẻ tấm nguồn

| Mục | Nội dung |
| --- | --- |
| Phiên bản | 1.0 |
| Ngày | 2026-11-30 |
| Phạm vi | Cắt một tấm nguồn thành miếng cắt và phần thừa trong app Việt Nhật Phú Thọ |
| Tài liệu liên quan | `docs/cat-le/dac-ta-hoan-thien-cat-le.md`, `docs/ai-tables/lenh_cat_le.md` |

## 1. Mục đích

Quy trình bảo đảm ba điều:
- Truy được mỗi miếng cắt và phần thừa về tấm nguồn.
- Bảo toàn số lượng, diện tích và trọng lượng giữa tấm nguồn và các phần sau khi cắt.
- Không làm mất phần thừa.

## 2. Thuật ngữ

| Thuật ngữ | Định nghĩa |
| --- | --- |
| Tấm nguồn | Sản phẩm gốc được cắt. Có mã AMIS trong danh mục sản phẩm. |
| Miếng cắt | Sản phẩm sinh ra từ tấm nguồn, có khổ hoặc dài nhỏ hơn tấm nguồn. |
| Phần thừa | Phần còn lại của tấm nguồn sau khi cắt. Có mã riêng. |
| Mã AMIS cũ | Mã của tấm nguồn. Dùng để truy ngược về tấm gốc. |
| Mã AMIS mới | Mã do hệ thống sinh cho miếng cắt và phần thừa. |
| Kho nguồn | Kho Đặc, Kho Sóng hoặc Kho Rỗng, theo nhóm vật tư của sản phẩm. |
| Lệnh cắt lẻ | Phiếu ghi tấm nguồn, các miếng cắt và phần thừa, kèm trạng thái. |
| Bảng cắt lẻ | Bảng `bang_cat_le`, ghi từng dòng (tấm nguồn, miếng cắt, phần thừa) khi lệnh được duyệt. |

## 3. Vai trò

| Vai trò | Trách nhiệm |
| --- | --- |
| Người lập lệnh | Tạo lệnh, chọn đúng mã tấm nguồn, nhập kích thước và số lượng miếng cắt. |
| Người thực hiện cắt | Cắt trên máy và ghi nhận số liệu thực tế. |
| Người duyệt | Đối chiếu lệnh với thực tế và bấm Duyệt. Chỉ người được phân quyền mới duyệt. |
| Thủ kho | Đối chiếu tồn kho sau khi duyệt. Dán tem hoặc ghi mã mới lên miếng cắt. |

Ghi chú: app hiện ghi nhận "Người thực hiện" và "Người lập phiếu" trên lệnh. Cơ chế phân quyền duyệt chưa có trong app (xem mục 10).

## 4. Trạng thái lệnh

| Trạng thái | Ý nghĩa | Thao tác được phép | Chuyển sang |
| --- | --- | --- | --- |
| Chờ duyệt | Đã lưu. Chưa ghi kho. | Sửa, xóa, hủy, duyệt | Đã duyệt, Đã hủy |
| Đã duyệt | Đã ghi kho. | Không sửa, không xóa | Không có |
| Đã hủy | Lệnh bị hủy khi còn chờ duyệt. Không ảnh hưởng kho. | Không có | Không có |

## 5. Các bước thực hiện

1. **Kiểm tra trước khi cắt.** Xác nhận tấm nguồn có đủ số lượng trong kho và đúng mã. Xác nhận sản phẩm đã có khổ, dài và độ dày trong danh mục.
2. **Tạo lệnh.** Vào trang Lệnh cắt lẻ, bấm Tạo mới. Ở ô Mã AMIS, chọn mã tấm nguồn từ danh sách gợi ý.
3. **Nhập kích thước miếng cắt.** Nhập khổ mới, dài (nếu thay đổi), độ li và số lượng miếng cắt.
4. **Bấm Xem.** Hệ thống tính miếng cắt, phần thừa và trọng lượng. Ghi lại mã AMIS mới hiện trên màn hình.
5. **Kiểm tra theo mục 7.**
6. **Bấm Lưu.** Lệnh chuyển sang Chờ duyệt. Kho không thay đổi.
7. **Cắt thực tế** theo lệnh đã lưu.
8. **Duyệt.** Sau khi cắt xong, người duyệt bấm Duyệt. Hệ thống xuất tấm nguồn, nhập miếng cắt và phần thừa, và ghi từng dòng vào bảng cắt lẻ. Lệnh chuyển sang Đã duyệt.
9. **Đối chiếu.** Thủ kho kiểm tra tồn kho sau duyệt: tấm nguồn giảm đúng số lượng, miếng cắt và phần thừa tăng đúng số lượng.

## 6. Công thức

Ký hiệu: khổ nguồn `W`, dài nguồn `L`, kg tấm nguồn `K`.

- Diện tích tấm nguồn: `A = W × L`
- Diện tích miếng cắt: `a = w × l`, trong đó `w` là khổ cắt và `l` là dài cắt.
- Trọng lượng miếng cắt: `k = K × (a ÷ A)`
- Phần thừa khi cắt một chiều theo khổ: `w_thừa = W − w`, `l_thừa = L`
- Kiểm tra bắt buộc:
  - Tổng diện tích miếng cắt và phần thừa bằng `A`.
  - Tổng kg miếng cắt và phần thừa bằng `K`, sai số do làm tròn.
- Nếu khổ và dài cắt bằng tấm nguồn thì không sinh phần thừa.

## 7. Kiểm tra trước khi duyệt

- [ ] Mã AMIS tấm nguồn đúng với tấm thực tế đã cắt.
- [ ] Diện tích và kg đã khớp theo công thức mục 6.
- [ ] Số lượng miếng cắt thực tế khớp với lệnh.
- [ ] Phần thừa đã được tách riêng và có nhãn mã.
- [ ] Người duyệt đã kiểm tra lệnh trước khi duyệt.

## 8. Mã AMIS sau khi cắt

- Mã AMIS cũ luôn là mã của tấm nguồn.
- Mã AMIS mới do hệ thống sinh khi bấm Xem. Người lập lệnh không tự đặt mã.
- Khi khổ cắt khác khổ tấm nguồn, mã mới có thêm đoạn `*Nm`, trong đó `N` là khổ cắt tính bằng mét.
- Mã mới có thể kèm tên sản xuất viết tắt, độ dày hoặc tem. Cấu trúc đầy đủ phải xác nhận trên màn hình (mục 10).

## 9. Xử lý sai sót

- Lệnh đã duyệt không sửa được và không xóa được.
- Không sửa số lượng kho bằng cách khác khi chưa có phiếu điều chỉnh.
- Phát hiện sai sau khi duyệt: báo ngay người có thẩm quyền. Cách điều chỉnh xem mục 10.

## 10. Câu hỏi mở

Các điểm dưới đây chưa được xác nhận. Không được coi là quy định cho đến khi có câu trả lời.

1. Phần thừa nhập về kho nguồn hay kho cắt lẻ? Tài liệu hiện có cả hai cách.
2. Cách điều chỉnh sai sót sau khi duyệt: phiếu điều chỉnh hay lệnh đảo? App có hỗ trợ sẵn không?
3. Cấu trúc mã AMIS mới có đúng như mục 8 không? Cần đối chiếu với màn hình sau khi có sản phẩm thật.
4. Ai được duyệt lệnh, và cơ chế phân quyền này đã có trong app chưa?

## 11. Kiểm soát định kỳ

- Hằng ngày: đối chiếu các lệnh đã duyệt với tồn kho thực tế.
- Cuối tuần: xem báo cáo bảng cắt lẻ để kiểm tra từng miếng, từng tấm đã cắt.
- Cuối tháng: rà soát phần thừa còn trong kho, loại phần không dùng được.
