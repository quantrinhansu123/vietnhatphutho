# Bàn giao · Lệnh Sản xuất (UI)

| | |
|---|---|
| **Bảng** | *(không có bảng — trang hướng dẫn / ghi chú)* |
| **Tab** | `ban-giao-lenh-sx` → `/ban-giao-lenh-sx` |
| **Feature** | `src/features/ban-giao-lenh-sx/index.tsx` |
| **Shared** | `src/features/ban-giao-shared/` (`annotations.ts`, `BanGiaoGuideShell.tsx`, `NoteEditor.tsx`), `src/features/ban-giao-dh/guide.tsx` (`GuideSpot`) |

## File trong `src/features/ban-giao-lenh-sx/`

- `index.tsx` — shell 3 chế độ + thanh chuyển 6 view + sidebar đa ghi chú theo vùng & phần tử
- `views.ts` — dữ liệu mẫu & helper thuần túy cho 6 view (5 trạng thái thật `Chờ sx / Đang sx / Tạm dừng / Hoàn thành / Hủy`, quy đổi cắt 3/4 số lẻ, tự điền ĐH giữ nguyên `san_pham_id`, gộp ghi chú ĐH, validate phân bổ Bắc/Trung/Nam, lọc danh sách)
- `LenhSxViews.tsx` — UI tương tác đủ 6 view khớp `/lenh-san-xuat`: dùng trực tiếp `SearchableSelect`, `SearchableMultiSelect`, `FilterCombobox`, `MultiSelectFilter`, `RowActionsMenu`, `StatusBadge`, `VnCalendarPicker`, `TimePickerInput` (không dùng native `date` / `datetime-local`, không gọi API DB)
- `annotations.ts` — `ELEMENT_LABELS`, `DEFAULT_ELEMENT_NOTES` (41 phần tử) + `banGiaoLenhSxPersistence`
- `guide.tsx` — `BAN_GIAO_LENH_SX_STEPS_BY_VIEW` (41 bước hướng dẫn chi tiết theo từng view) + `BanGiaoLenhSxCoach`
- `codeLocations.ts` — ánh xạ từng phần tử → file/dòng thật ở `lenh-sx`, `ke-hoach-san-xuat`, `PrintPreviewModal` để sao chép yêu cầu

## 6 View điều hướng đầy đủ (khớp `/lenh-san-xuat`)

1. `list` — **Danh sách lệnh SX**: nút `+ Thêm mới`, toggle mô phỏng quyền Nhân Viên, KPI, bộ lọc (`FilterCombobox` Trạng thái & Sắp xếp, `MultiSelectFilter` Máy, lịch VN `VnCalendarPicker` Từ ngày/Đến ngày), bảng header đen 10 cột nhóm theo ngày, bảng con tiến độ (`Đã SX / Đang SX / Chưa SX`), menu nổi `RowActionsMenu (...)` (`Xem chi tiết` / `In lệnh SX` / `Sửa lệnh SX` / `Xóa lệnh SX`) + overlay xác nhận xóa.
2. `create` — **Thêm mới lệnh SX**: khung vàng Ghi chú chung từ ĐH + nút `Chép vào ghi chú chung`, Mã lệnh (`LSX-...`, cấm `, ; | /`), Ngày bắt đầu (`VnCalendarPicker`), nút `Tự điền từ đơn hàng` + `Thêm dòng`, bảng 13 cột (sắp xếp dòng, `SearchableSelect` Mã đơn/Mã hàng, đổi SL tự tính KG/M2/M dài cắt 3 số lẻ), `Ca *` (`SearchableMultiSelect` toàn hàng), lưới 3 cột desktop (`Máy *`, `Giờ bắt đầu` / `Ngày giờ kết thúc`, `Trạng thái` 5 giá trị thật + `Ghi chú` textarea cố định ~2 dòng chiếm 2 cột), nút `Tạo lệnh SX`.
3. `autofill` — **Tự điền từ đơn hàng**: danh sách đơn còn SL (chặn `Đơn cắt lẻ` đi `/lenh-cat-le`), giữ riêng dòng trùng mã theo `san_pham_id`, bộ lọc `SearchableSelect` + tìm SP + `Chọn tất cả`, hỗ trợ `Nối thêm vào dòng hiện có` và nút `Tự điền`.
4. `edit` — **Chỉnh sửa lệnh SX**: cùng lưới 3 cột với Thêm mới, đủ `Ngày giờ bắt đầu` + `Ngày giờ kết thúc` (`VnCalendarPicker` + `TimePickerInput`), Máy mở sẵn, không có `Tự điền từ đơn hàng`, lưu `Cập nhật`.
5. `detail` — **Xem chi tiết lệnh SX**: header chỉ có nút `Đóng`, 10 thẻ thông tin lưới 2 cột (`DD/MM/YYYY`), Lịch làm việc nhân sự theo từng thẻ Ngày (chỉ đọc từ `/api/phan-cong-nhan-su`), Ghi chú ĐH, bảng Sản phẩm.
6. `print-preview` — **Xem trước & In lệnh SX**: header đen `Xem trước khi in`, Thông tin biểu mẫu 4 cột (gồm gợi ý `Đặc tả`), Ghi chú ĐH & lệnh, bảng đủ **14 cột** (gồm `Tồn kho`, `SLSX Bắc/Trung/Nam`, `TL/cuộn`, `TL/Tấm`, `Tổng TL`, `Thực tế SX`), cảnh báo đỏ & khóa Lưu khi vượt `Tổng SX`, nút `Đóng` · `Lưu` · `Lưu & In`.

## Chế độ & Persistence

- localStorage key: `ban-giao-lenh-sx-annotations-v1`
- 3 chế độ: **Hướng dẫn** (mặc định), **Quét vùng** (lưu `view?: string` trên mỗi `RegionAnnotation`, hỗ trợ `notes[]` đa ghi chú độc lập; bấm vùng thuộc view khác ở sidebar tự chuyển view), **Chọn phần tử** (ghi chú riêng + sao chép vị trí code thật).
- Dùng `createAnnotationPersistence` chung từ `ban-giao-shared/annotations.ts`.

## Test

- `tests/unit/banGiaoLenhSxViews.test.ts` — độ phủ 6 view / bước / code map, quy đổi 3/4 số lẻ, `applyDemoAutofillLines`, `mergeDemoOrderNotes`, `overLimit`, chặn `Đơn cắt lẻ`, persistence `view`.

## Liên kết

- Form thật: `/lenh-san-xuat` · [lenh_sx.md](./lenh_sx.md)
- Menu: Bàn giao → Lệnh Sản xuất
