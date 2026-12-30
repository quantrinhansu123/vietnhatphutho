# lenh_sx

Snapshot sản phẩm chỉ dùng `ten_san_xuat` làm tên hiển thị; parser không đọc hoặc ghi khóa JSON `ten_ghep`. Dữ liệu cũ đã sao lưu và dọn bằng `scripts/remove-ten-ghep-json-keys.mjs`.

| | |
|---|---|
| **Bảng** | `lenh_sx` |
| **Tab** | `production-orders` → `/lenh-san-xuat` |
| **SQL** | `supabase-lenh-sx.sql`, `supabase-lenh-sx-drop-personnel-columns.sql`, `supabase-lenh-sx-can-ty-le-tron.sql` |

## API (`server.ts`)

| Method | Path | Dòng |
|--------|------|------|
| GET | `/api/lenh-sx` | ~7461 |
| POST | `/api/lenh-sx` | ~7599 |
| POST | `/api/lenh-sx/from-don-hang/:id` | ~7505 |
| PATCH/DELETE | `/api/lenh-sx/:id` | ~7961 |

## Frontend

| File | Nội dung |
|------|----------|
| `src/features/lenh-sx/index.tsx` | Panel / logic chính |
| `src/features/ke-hoach-san-xuat/index.tsx` | Form thêm / sửa lệnh SX |
| `src/features/ke-hoach-san-xuat/entryConversion.ts` | Đổi SL thì tính lại KG / M2 / M dài theo suất 1 SP |
| `src/App.tsx` | Shell routing — import panel, không chứa logic bảng |
| `src/features/_shared/` | Helper dùng chung (storage, hr, recordHelpers) |

## Liên kết

`ke_hoach_san_xuat`, `don_hang`, `san_pham`

**Lệnh SX không nhận Đơn cắt lẻ kho:** chỉ `Đơn cắt lẻ` bị chặn 400 ở cả `POST /api/lenh-sx/from-don-hang/:id` và `POST /api/lenh-sx` (`isRetailCutOrderTypeServer` đối chiếu `loai_don_hang`); dropdown đơn trong form lệnh SX (`lenh-sx`, `ke-hoach-san-xuat`) lọc bỏ bằng `isRetailCutOrderType`. Danh sách lệnh SX cũng ẩn các lệnh lịch sử có mã đơn tham chiếu đến đơn cắt lẻ miền Bắc/Nam. `Đơn theo quy cách của khách đặt` (QC đặt) vẫn vào Lệnh SX. Đơn cắt lẻ đi qua **Lệnh cắt lẻ** phía kho (`lenh_cat_le.md`).

**Hao hụt trên dòng SP:** khi tạo/sửa, server ghi `ty_le_hao_hut` vào từng dòng JSON `san_pham` (`src/utils/orderProductWaste.ts`, tra `san_pham_mb` + `san_pham_mn` theo ID; không tra được thì giữ mức đã lưu, không có thì để trống). Phiếu trộn định mức đọc trực tiếp mức này.

### Phân công nhân sự

Form **Thêm / Sửa lệnh SX** không ghi `phan_cong_nhan_su` (JSON trên `lenh_sx`) và không ghi bảng `phan_cong_nhan_su_chi_tiet`.

Lịch làm việc theo ngày / ca / máy do tab **Sắp xếp lịch làm việc** ghi thẳng vào `phan_cong_nhan_su_chi_tiet`. Chi tiết lệnh SX đọc lịch từ `GET /api/phan-cong-nhan-su?ma_lenh_sx=...`.

Chạy `supabase-lenh-sx-drop-personnel-columns.sql` để xóa các cột cũ trên `lenh_sx`: `truong_ca`, `nhan_su_chinh`, `tho_phu`, `hoc_viec`, `phan_cong_nhan_su`.

Cột `nhan_su` vẫn giữ trên lệnh SX (mặc định “Chưa phân công”) cho báo cáo / snapshot kế hoạch.

Form KHSX cho sửa `nhan_su` của dòng lệnh bằng dropdown tick nhiều người; bấm **Lưu kế hoạch** (`PUT /api/ke-hoach-sx`) đồng bộ về `lenh_sx.nhan_su` cùng snapshot kế hoạch. Không ghi `phan_cong_nhan_su_chi_tiet` hay các cột vai trò cũ.

### Lọc theo đăng nhập

- Nếu `cong_viec` / chức vụ đăng nhập đúng **Nhân Viên** (không phân biệt hoa thường, bỏ dấu khi so):
  chỉ hiện lệnh SX nếu `currentUser.id` khớp với **bất kỳ entry nào** còn lại trong dữ liệu nhân sự của lệnh (so theo ID trước, fallback theo tên).
- Admin / fullAccess vẫn xem tất cả.

### Danh sách lệnh SX

Danh sách mặc định sắp xếp giảm dần theo **thời gian tạo** (`created_at`, mới nhất lên đầu; thiếu ngày tạo xuống cuối), trùng giờ tạo thì theo mã lệnh giảm dần; không có bộ chọn sắp xếp. Mỗi dòng lệnh: cột **Mã hàng / Tên hàng / Số lượng** trình bày bảng con (mỗi SP một dòng), không ghép bằng `|`.

Gộp dòng tiến độ (`buildProductionProgressForOrder` trong `src/utils/productionProgressByProduct.ts`) giống bản in: cùng **mã hàng chuẩn hóa + ĐVT + m dài quy cách** mới là một dòng (cắt lẻ khác mét, Tấm/Cuộn tách riêng); Đã SX tính 1 lần theo mã rồi phân bổ theo thứ tự dòng.

### Tự điền từ đơn hàng

- Danh mục tra cứu trên trang và form lệnh SX tải cả `san_pham_mb` và `san_pham_mn` qua `/api/san-pham?format=table&mien=Tất cả`; dòng sản phẩm lập lệnh vẫn lấy từ đơn hàng.
- Modal Tự điền **không lọc theo ngày**: luôn hiện mọi đơn **chưa sản xuất / còn SL chưa lập lệnh** (`modalOrdersWithRemaining = selectOrdersWithRemainingQty(orders)`); hết đơn thì báo "Không còn đơn nào chưa sản xuất".
- Ô Mã đơn trong form cũng không lọc theo Ngày bắt đầu: chỉ đơn còn SL (`ordersWithProductionProducts`), mọi ngày.
- Giữ riêng từng dòng trong JSON `don_hang.san_pham`, kể cả các dòng trùng mã hoặc `san_pham_id`; không gộp số lượng.
- Trong form thêm/sửa Lệnh SX, sau khi chọn đơn hàng và chọn sản phẩm, ô **SL** tự điền theo `so_luong` của đúng dòng sản phẩm đã chọn trong đơn hàng (ưu tiên nhận diện theo `san_pham_id` + STT dòng).
- `lenh_sx.san_pham[].san_pham_id` phải giữ nguyên ID từ đúng dòng `don_hang.san_pham[]`; frontend và backend không được fallback/dò lại theo mã hoặc tên sản phẩm vì có thể trỏ sang một dòng danh mục khác.
- Sản phẩm luôn lưu và hiển thị **tên ghép** (`ten_ghep` lấy nguyên từ dòng đơn hàng, không thay mét). Thiếu `ten_ghep` mới ghép lại từ `ten_san_xuat` + mét cắt nếu có.
- Xem trước/in lệnh SX hiển thị đúng `ten_ghep` trong JSON `san_pham` (thiếu thì tên SX thô) — **không tự ghép lại**.
- Các cột KG / M2 / M dài và JSON `lenh_sx.san_pham` lấy trực tiếp dữ liệu quy đổi từ dòng đơn hàng (`ket_qua_quy_doi` và các trường liên quan), không tải lại `san_pham_quy_doi` trong form lệnh SX. Đổi ô **SL** thì tính lại KG / M2 / M dài = suất 1 SP × SL mới (gõ thêm chữ số vẫn cập nhật; suất lấy từ tổng đơn ÷ SL đơn, fallback `kg_1_sp`).
- Quy đổi trọng lượng giữ 3 chữ số sau dấu phẩy bằng **cắt số** (`truncateTo3Decimals`, `src/utils/weightTruncate.ts`; không làm tròn) — suất từ đơn được giữ nguyên, KG/M2/M dài tính lại khi đổi SL đều cắt 3 số lẻ (`src/features/ke-hoach-san-xuat/entryConversion.ts`).

### Mã lệnh SX

- Chuẩn `LSX-...`, tối đa ~80 ký tự; lệnh gộp nhiều đơn nối bằng **gạch ngang** (vd `LSX-DH162-DH161-DH163-DH164`).
- **Cấm `, ; | /`** trong mã (app tách nhiều mã theo các ký tự này). Server tự chuẩn hóa (`normalizeProductionOrderCode` trong `server.ts`): ký tự phân cách → `-`, gộp/trừ `-` thừa.

### Nhiều ca trên một lệnh

- Form thêm/sửa Lệnh SX chọn ca bằng component select2 tìm kiếm (`SearchableMultiSelect`), vẫn cho phép chọn nhiều ca nhưng chỉ gọi `POST /api/lenh-sx` một lần và chỉ tạo một bản ghi `lenh_sx`.
- Các ca được lưu chung trong cột `ca`, phân cách bằng dấu phẩy; ngày giờ bắt đầu/kết thúc bao trùm các ca đã chọn. Danh sách/in hiển thị nhãn từng ca và đối chiếu phiếu xuất kho khớp nếu có ít nhất một ca trùng nhau.
- Thứ tự trường trong form: Ca * (chọn nhiều ca), Máy, Giờ bắt đầu, Giờ kết thúc, Trạng thái.
- Form Thêm/Sửa tại `/lenh-san-xuat` (`src/features/ke-hoach-san-xuat/index.tsx`) đặt Ca, Máy, Giờ bắt đầu (Ngày giờ bắt đầu khi sửa) và Ngày giờ kết thúc trên cùng một hàng ở desktop. Form chia hai cột trên tablet và một cột trên mobile. Ca đã chọn hiển thị dưới ô tìm ca. Trạng thái và Ghi chú nằm ở hàng tiếp theo trên desktop. Ô Ghi chú hiển thị 2 dòng. Ngày giờ dùng `VnCalendarPicker` và `TimePickerInput` tiếng Việt (`DD/MM/YYYY`, `HH:mm`). «Chép vào ghi chú chung» (`mergeProductionOrderNotes`) nối các phần bằng `; `.
- Form thêm/sửa lệnh SX có checkbox **Cần tỷ lệ trộn** (`lenh_sx.can_ty_le_tron`, mặc định `false`); migration bổ sung cột là `supabase-lenh-sx-can-ty-le-tron.sql`.

### Ghi chú chung đơn hàng → lệnh SX

- Mỗi ghi chú một dòng, cấu trúc `Mã ĐH - ghi chú` (vd `DH001 - Giao gấp`); ghi chú nhiều dòng gọn thành một dòng (`; `).
- Helper dùng chung: `buildOrderGeneralNotesText` (+ `splitOrderRefCodes`) trong `src/features/_shared/orderRecordHelpers.ts`.
- **Xem trước lệnh SX** (`/api/lenh-sx/:id/print-preview`, `server.ts` ~24697): TL/tấm, TL/cuộn ưu tiên giá trị trong JSON `san_pham` của lệnh; thiếu thì fallback `san_pham_quy_doi` (`fetchConversionMapBySanPhamIds`). Tổng TL = Tổng SX × TL/đơn vị. Số in: nghìn `,`, thập phân `.`, tối đa 4 số lẻ sau khi cắt, bỏ số 0 thừa sau dấu thập phân (`formatNumber`).
- Hiển thị **trên danh sách sản phẩm**: chi tiết lệnh (`ProductionOrderViewModal`), xem trước/in ở `/lenh-san-xuat` (`src/features/lenh-sx/PrintPreviewModal.tsx`), bản in giấy (`ProductionOrderPrintSheet` + CSS `.production-order-print-notes` trong `src/index.css`).
- Form thêm/sửa: khối "Ghi chú chung từ đơn hàng (tự động)" + nút chép vào `ghi_chu`; lưu để trống thì client/server (`buildProductionOrderNotesFromOrders` trong `server.ts`, `POST /api/lenh-sx`) tự ghép từ `don_hang.ghi_chu`.
- `ProductionOrderViewModal` ở `/bang-dieu-khien` phải được truyền `orders` (đã có fallback tự tải `/api/don-hang`).
