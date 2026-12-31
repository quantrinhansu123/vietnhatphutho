# don_hang

| | |
|---|---|
| **Bảng** | `don_hang` |
| **Tab** | `orders` → `/don-hang` |
| **SQL** | `supabase-don-hang-*.sql` (bao gồm `supabase-don-hang-updated-at.sql`, `supabase-don-hang-soft-delete.sql`) |

## API (`server.ts`)

| Method | Path | Dòng |
|--------|------|------|
| GET/POST/PATCH/DELETE | `/api/don-hang` | 7475–7645 |
| POST | `/api/don-hang/:id/restore` | khôi phục xóa mềm |
| GET/PUT | `/api/don-hang/:id/production-draft` | mở, lưu bản nháp cho đơn đã lập đủ lệnh SX |
| POST | `/api/don-hang/:id/production-draft/approve` | Admin duyệt bản nháp và đồng bộ lệnh SX liên kết |

**Sửa nháp:** `supabase-don-hang-production-draft.sql` thêm `don_hang.production_draft` và hàm duyệt trong một giao dịch. Lưu nháp chỉ cập nhật cột nháp. Khi duyệt, các dòng của đơn được cập nhật trong lệnh SX, giữ tỷ lệ phân bổ giữa các lệnh cho mặt hàng đang có và giữ nguyên dòng của các đơn khác.

**Hao hụt trên dòng SP:** khi tạo/sửa, server ghi `ty_le_hao_hut` vào từng dòng JSON `san_pham` (`src/utils/orderProductWaste.ts`, tra `san_pham_mb` + `san_pham_mn` theo ID; không tra được thì giữ mức đã lưu, không có thì để trống). Phiếu trộn định mức đọc trực tiếp mức này.

### Xóa mềm (soft delete)

- Cột `deleted_at` (+ `deleted_by`, migration `supabase-don-hang-soft-delete.sql`).
- `GET /api/don-hang` mặc định ẩn đã xóa; `?includeDeleted=1` để xem thùng rác.
- `DELETE` → xóa mềm; `?hard=1` → xóa vĩnh viễn. Frontend có nút "Đơn đã xóa" (khôi phục / xóa vĩnh viễn).
- Danh sách `/don-hang` luôn gọi `includeDeleted=1` và hiện cả đơn đã xóa: dòng bôi xám, nhãn "Đã xóa" cạnh mã đơn, cột Trạng thái cũng ghi "Đã xóa" (cả ở "Đơn đã xóa"), mỗi đơn gọn một dòng và không hiện sản phẩm (STT, Mã SP, Tên sản xuất, SL, ĐVT, SL LSX), giữ vị trí theo ngày tạo, không cộng vào số đơn / khách / SL. Danh sách đơn cắt lẻ vẫn ẩn đơn đã xóa.
- **Chỉ Quản trị viên** thấy menu Thao tác của đơn đã xóa, cả ở danh sách chính lẫn "Đơn đã xóa" (In / Xem / Khôi phục / Xóa vĩnh viễn). API `restore` và `DELETE ?hard=1` chặn bằng `denyUnlessOrderAdmin` (Bearer token cấp lúc đăng nhập + chức danh trong `nhan_su`).
- `POST /api/lenh-sx/from-don-hang/:id` từ chối đơn đã xóa mềm.

Helper parse/lưu JSON `san_pham` (kèm `stt`): ~4986–5550.
Helper bổ sung quy đổi: `enrichOrderProductsWithConversionData` trong `server.ts`.

Đơn cắt lẻ miền Bắc (kể cả nhãn cũ `Đơn cắt lẻ`) lấy kích thước và tỷ lệ trọng lượng trực tiếp từ `san_pham_mb` theo `san_pham_id`. Form và API dùng chung ánh xạ `src/utils/northCutConversion.ts`: khổ/dài tấm hoặc cuộn, diện tích, kg/m dài (`trong_luong_kg_1_m_dai`), kg/m², kg/tấm và kg/cuộn. Dòng dùng ĐVT Tấm ưu tiên kg/tấm theo tỷ lệ chiều dài khi có đủ số liệu.
Helper tự sinh mã: `generateNextOrderCodeFromDb()` ~2924.

## Frontend

- **Danh sách đơn:** sắp xếp giảm dần theo mã sản xuất (cột này đã ẩn khỏi danh sách; `maSx`, `MDHSX_…`, so theo số; cấp cho đơn bán, đơn sản xuất, đơn đặt theo quy cách của khách); đơn không có mã này (đơn cắt lẻ, miền Nam) nằm cuối, giảm dần theo mã đơn (`DH10` trước `DH2`). `maSx` không lưu DB: `normalizeOrders` đánh số lại theo ngày tạo mỗi lần tải nên xóa hoặc đổi loại đơn sẽ làm dồn số; ô thông tin chung có `rowSpan` được căn trên cùng (`align-top`); mỗi đơn tô nền theo sọc trắng/xám nhạt theo đơn, các dòng sản phẩm của cùng đơn cùng màu.

- **In đơn cắt lẻ:** cột Tên hàng chỉ hiện tên sản xuất; mỗi dòng sản phẩm được in riêng, kể cả khi tên trùng. Khách hàng theo dòng (hoặc khách chung của đơn) nằm trong cột KH riêng.

- **Trọng lượng 1 SP (đơn thường):** khi có Tổng KG và SL hiện tại, hiển thị Tổng KG / SL (cắt 4 số lẻ), kể cả KG nhập tay; không ưu tiên `tl_tam` cũ. Khi tính lại mà chưa có SL, lấy trọng lượng danh mục theo ĐVT. Đổi sản phẩm xóa cache `tlTam` / `tlCuon` / `kg1Sp` của sản phẩm trước.

- **Form tạo đơn:** ẩn ô Tên sản phẩm ở mọi loại đơn; vẫn lấy `productName` từ sản phẩm đã chọn và lưu `ten_sp` trong JSON như trước. Tên sản xuất vẫn hiển thị. Form sửa giữ ô Tên sản phẩm.
- **Bố cục dòng cắt lẻ miền Bắc / theo quy cách:** Độ li ĐM và Định mức KG nằm cùng hàng số lượng, ngay trước Trọng lượng 1 SP. Đơn cắt lẻ miền Bắc ẩn Tem / Màu tem / Tùy chọn (`hideTemControls`), giá trị đã lưu vẫn giữ khi sửa. Nhãn đến Độ li ĐM là 13px, các ô sau dùng `smallLabel` (10px). Dòng đang chọn hoặc vừa nhân bản bằng `+` dùng `orderLineSelectedClass`.
- **Màng:** ẩn ô Màng khi dòng thuộc nhóm nhựa sóng (`classifyProductPxGroup === 'song'`); giá trị `mang` vẫn giữ/lưu nếu đã có. Đặc / rỗng vẫn hiện ô Màng.
- **Mã sản xuất:** đã ẩn cột trong danh sách và ô trên form tạo/sửa. Modal chi tiết và hộp thoại sau khi tạo đơn vẫn hiện mã. Bản in chưa hiện vì mã chưa lưu cố định.
- **Sau khi tạo đơn:** hộp thoại `createdOrderNotice` hiện mã đơn hàng và mã sản xuất (`maSx`, lấy từ danh sách vừa tải lại), giữ tới khi bấm Đóng; đơn không có mã sản xuất chỉ hiện mã đơn.
- **Nhân viên:** bắt buộc chọn tên nhân viên khi tạo hoặc cập nhật đơn; form chặn lưu và API `/api/don-hang` xác thực `staffName` không rỗng.

- **Danh sách `/don-hang`:** mỗi đơn hiển thị gọn trên **1 dòng duy nhất** (dùng helper `src/features/don-hang/orderListRowSummary.ts` tóm tắt khách hàng, số lượng dòng SP + tên SP đầu, tổng SL và tổng SL LSX); nhấn vào dòng đơn để mở modal `Chi tiết đơn hàng` (xem đầy đủ từng dòng sản phẩm và thao tác In/Sửa/Xóa/Khôi phục). Cột Thao tác chặn propagation để mở menu không bật modal chi tiết.

- **Định dạng số trên nhãn quy đổi đơn hàng:** dùng dấu chấm cho phần thập phân và dấu phẩy phân tách hàng nghìn (ví dụ `1,234.5`), qua `formatNumber`. KG tối đa 4 chữ số thập phân; m² và mét dài tối đa 3 chữ số.

### Khách hàng của đơn

- Bỏ chọn **Nhiều khách hàng** để dùng một khách chung. Bật checkbox sẽ hiện ô khách hàng bên cạnh tên sản xuất của từng dòng. Khách hàng là tùy chọn ở cả hai chế độ.
- Chế độ nhiều khách lưu `nhieu_khach_hang`, tên và ID khách riêng trong JSON `san_pham`. Cột `don_hang.khach_hang` chứa tên tổng hợp để tìm kiếm và hiển thị danh sách. Dòng trống giữ nguyên khi mở lại đơn.
- Đơn cũ có khách hàng riêng trên dòng tự mở ở chế độ nhiều khách. Đơn cũ chỉ có khách chung tự mở ở chế độ một khách.

| File | Nội dung |
|------|----------|
| `src/features/don-hang/index.tsx` | Panel / logic chính |
| `src/features/don-hang/BulkSouthProductsModal.tsx` | Chọn nhiều sản phẩm miền Nam theo khổ, màu và nhiều cặp quy cách; mỗi cặp có độ li/ĐM/đơn vị/SL, lọc màng-phế riêng, màu tem và 2 đầu riêng; danh sách sắp theo thứ tự màu đã chọn rồi quy cách, xem trọng lượng trước khi thêm vào đơn |
| `src/features/don-hang/orderListRowSummary.ts` | Helper tóm tắt 1 dòng danh sách đơn hàng (khách hàng, sản phẩm, số lượng) |
| `src/features/don-hang/dacDoLiDm.ts` | Ô Độ li ĐM = số trong `(đm n li)` mọi nhóm, kể cả Đặc; không điền độ li thực |
| `src/features/don-hang/OrderProductCreateModal.tsx` | Thêm biến thể từ dòng đang chọn; đọc lại SP + quy đổi theo ID, xử lý dùng lại |
| `src/features/don-hang/variantConversions.ts` | Tính và kiểm tra đủ 9 trường quy đổi của biến thể; trọng lượng cắt 4 số lẻ |
| `src/components/shared/Select2.tsx` | Select khách hàng (gõ để tìm) trên form thêm/sửa |
| `src/features/_shared/orderHelpers.ts` | Panel / logic chính |
| `src/App.tsx` | Shell routing — import panel, không chứa logic bảng |
| `src/features/_shared/` | Helper dùng chung (storage, hr, recordHelpers) |

Trang `/cat-le` có mục **Danh sách đơn cắt lẻ** (`/danh-sach-don-cat-le`) dùng lại danh sách đơn hàng, chỉ hiển thị đơn cắt lẻ Bắc, Nam và nhãn cũ; mặc định không giới hạn ngày, dùng quyền xem/sửa/xóa của đơn hàng. API `GET /api/don-hang?all=1` đọc phân trang toàn bộ danh sách để tránh giới hạn 1.000 dòng.

Trong panel danh sách đơn hàng, tài khoản Quản đốc không thấy đơn cắt lẻ miền Bắc/Nam; tài khoản khác giữ nguyên quyền xem. Nếu mở danh sách cắt lẻ riêng dùng cùng panel, tài khoản Quản đốc cũng không thấy các đơn này.


## Liên kết

### Tên sản xuất chuẩn

- Với sản phẩm Sóng, ngưỡng hiện độ li thực là 7.8 kg trên tấm chuẩn 6 m. Định mức theo chiều dài khác được quy về 6 m trước khi so sánh. Tên sản xuất giữ nguyên thông tin định mức, khổ, chiều dài và các hậu tố.

- Khi lưu đơn, `updateMasterOrderProductionName` cập nhật từng phần trong tên từ danh mục. Dấu `-` viết liền theo master, giữ nhãn `đm cũ`, ĐM kg của Sóng và ngoại lệ `(đm 10kg)` của Rỗng. Độ li thực không hiển thị trên form đơn; dữ liệu hiện có vẫn được giữ để ghép tên. Ô Độ li ĐM sửa cụm `(đm n li)`. Với đơn miền Nam, dán tem nhóm Đặc cập nhật độ li thực, giữ nguyên độ li ĐM và không tính lại trọng lượng. Hậu tố màu và 2 Đầu được gắn một lần sau phần tên sản xuất.

- Khi hạ khổ/li/mét dài chỉ cập nhật **một** `ten_san_xuat`, không tạo/lưu/đọc `ten_ghep`. Dữ liệu cũ đã dọn riêng bằng script có sao lưu; in giữ tên cuối trên snapshot, không tự ghép lại.
- API lưu đơn giữ nguyên `ten_san_xuat` đã được form tính theo quy cách; không compose lại thiếu nhóm/miền. Không có nhánh đọc tên ghép legacy. `parseOrderProductsInput` **từ chối** dòng thiếu `ten_san_xuat` (lỗi "Thiếu tên sản xuất…"); không suy tên từ `ten_sp` và không bóc/thêm hậu tố tem phía server (`resolveStoredOrderProductionName(tenSanXuat)` chỉ trim). Kiểm tra lưu lại nhiều lần và bỏ qua khóa cũ trong `tests/unit/orderStoredProductionName.test.ts`.
- `buildOrderProductionName` nhận `mien` từ sản phẩm danh mục (đơn Tất cả vẫn dùng miền từng dòng): Sóng Bắc không tự đưa ZEM từ mã AMIS vào tên, Sóng Nam giữ ZEM. Giữ `SÓNG PHẲNG`, ĐM kg/6m khi đổi mét sản phẩm. Hậu tố Màng → Phế/NP → Giá rẻ; Sóng Giá rẻ bỏ NP/hàng phế. Không đổi mã AMIS hoặc quy đổi để sửa tên.

Snapshot đơn hàng, lệnh SX và phiếu trộn chỉ đọc/ghi tên sản xuất chuẩn. Không giữ khóa hoặc fallback tên ghép cũ. `scripts/remove-ten-ghep-json-keys.mjs` là công cụ di trú có sao lưu, không phải luồng đọc dữ liệu thường xuyên.

Tạo lệnh SX: `POST /api/lenh-sx/from-don-hang/:id`

### Form đơn hàng

- **Chọn sản phẩm Sóng**: dropdown Mã AMIS và Tên sản xuất sắp theo ĐM kg tăng dần, cùng ĐM thì mét dài tăng dần (`sortOrderProductOptions` trong `orderHelpers.ts`); so sánh số, không lấy kg/tấm làm ĐM. Ô Tên sản xuất dùng `SearchableSelect multiline`: tối thiểu 2 dòng, tự tăng chiều cao khi tên dài hơn, giữ hành vi tìm/chọn và không nạp lại thông số khi chỉ click rồi rời ô.
- **KG/1m miền Nam**: `southOrderKgPerMeter` ưu tiên `san_pham_quy_doi.trong_luong_kg_m_dai`, áp dụng cùng nguồn cho hiển thị và payload Tổng KG. Chỉ chia kg tiêu chuẩn / chiều dài khi DB thiếu kg/m hoặc người dùng thay đổi chuẩn so với danh mục. Không chia lại TL/tấm đã cắt 4 số (vd 2.5598 / 2.4) khiến kg/m từ 1.0666 thành 1.0665.
- **Kiểm tra khổ mã vs tên SX** (`detectOrderLineWidthMismatch` FE, `detectOrderLineWidthMismatchServer` `server.ts`): chỉ áp dụng đơn thường. Đơn cắt lẻ được hạ khổ / đổi dài nên bỏ qua; lệnh SX bỏ qua dòng có `kho` hoặc `dai_m`.
- **Tên/khổ khi tạo payload:** đơn thường lưu nguyên Tên sản xuất trên form, không ghép lại từ thông số ẩn, không thay tên bằng tên theo ID/danh mục ở cả nhánh tính lại và giữ quy đổi. Thiếu tên thì chặn lưu, không fallback. Chỉ đơn cắt/miền Nam được ghép theo thông số quy cách. Kiểm tra hồi quy: `tests/unit/orderPayloadWidth.test.ts`.
- **TL/tấm miền Nam**: `southOrderTlAndTotal` — Dài đúng Độ dài tấm tiêu chuẩn thì TL/tấm = Định mức tiêu chuẩn (kg) × hệ số (vd 7.9 kg / 5.8m → 7.9, không phải 1.3621 × 5.8 = 7.9001). Dài khác mới tính kg/1m × Dài. Dùng chung cho hiển thị form, payload lưu và kiểm tra tính lại khi mở đơn.

- **Thêm sản phẩm** nằm trong ô STT của từng dòng, ngay trước nút copy/nhân bản; lấy trực tiếp dòng được bấm, không phụ thuộc dòng đang chọn trước đó. Cần có sản phẩm và quyền tạo SP. Dùng chung `ProductEditModal`, lấy thông số dòng, tạo danh mục bằng `createOrReuse`, đọc lại `/api/san-pham/:id/with-conversions` rồi thay sản phẩm của đúng dòng; giữ SL/vùng/ghi chú, không tự lưu đơn. Bộ nhận diện đã tồn tại thì dùng đúng ID và quy đổi đã lưu (khác quy đổi đề xuất phải xác nhận). `VAR-…` là mã nội bộ riêng; Mã AMIS vẫn là mã hiển thị và có thể trùng giữa các tên SX. Biến thể đã lưu, thông số không đổi thì giữ mã AMIS.

- **Khách hàng**: Select2 (gõ để tìm) lấy từ `/api/khach-hang` (bảng danh mục Khách hàng), bắt buộc chọn.
- **Sản phẩm JSON `san_pham`**: mỗi object có `stt` (1, 2, 3…) theo thứ tự dòng. Form thêm/sửa: kéo thả hoặc cụm action cố định `[Xóa] [↑] [↓]` bên phải; Lên/Xuống disabled ở đầu/cuối. Lưu luôn chuẩn hóa `stt` liên tục. Dữ liệu cũ chưa có `stt` hiển thị theo vị trí mảng.
- **Quy đổi khi thêm/sửa**: tải `san_pham_quy_doi`, áp dụng quy tắc nhóm VTHH và công thức tại `.ai/spec/tinh_toan_quy_doi.md`. Khi sửa, dòng chưa bị tác động hiển thị/giữ nguyên quy đổi trong JSON `san_pham`; chỉ tính theo bảng mới sau khi người dùng đổi dữ liệu ảnh hưởng quy đổi hoặc chọn lại sản phẩm cũ.
- **Quy đổi trọng lượng (kg)**: giữ 4 chữ số sau dấu phẩy bằng **cắt số** (`truncateTo4Decimals` trong `src/utils/weightTruncate.ts` — `Math.floor(x*1000 + 1e-6)/1000`, KHÔNG làm tròn) cho KG/1 SP, TL/tấm, TL/cuộn, kg/1m, Định mức kg, Tổng KG. Áp dụng mọi loại đơn (thường, cắt lẻ, miền nam) tại FE `orderProductLinesToPayload`/`calculateCutOrderWeight`/`southWeight.ts` và BE mirror `calculateCutOrderWeightServer`/`enrichOrderProductsWithConversionData` trong `server.ts`. M2 / M dài không phải trọng lượng — giữ làm tròn 2 số lẻ.
- Dòng JSON `san_pham` lưu mã AMIS, `ten_san_xuat`, `ten_ghep` và mảng `ket_qua_quy_doi`; thiếu cấu hình quy đổi vẫn cho phép lưu đơn.
- **NP/OFF trên mã biến thể**: `productionNameAmisGrade` trong `src/utils/productProductionName.ts` đọc token tường minh trong tên sản xuất: `NP` → `NP`, `OFF/off` → `NP2` (ưu tiên khi có cả NP và OFF). Dùng chung cho miền nam/cắt lẻ và modal thêm SP; bóc token cũ trước khi ghép để không lặp. NP2 đã lưu không bị hạ thành NP chỉ vì tên có NP. Không sửa tên hoặc quy đổi theo nhãn này.
- **Miền + Loại đơn (form thêm/sửa)**: `src/utils/orderScope.ts` là quy tắc dùng chung form/API. Miền chỉ gồm **Tất cả / Miền Bắc / Miền Nam**. Tất cả chỉ có **Đơn sản xuất** (giữ quyền Quản đốc/admin); Bắc có **Đơn bán / Đơn đặt sản xuất theo quy cách của khách / Đơn cắt lẻ miền Bắc**; Nam có **Đơn miền nam / Đơn cắt lẻ miền Nam**. Nhãn cũ `Đơn theo quy cách của khách đặt` được chuẩn hóa sang tên mới khi đọc, không cần migration DB. Áp dụng lọc cả admin; đổi miền tự chọn loại hợp lệ, cắt lẻ Bắc/Nam chuyển qua loại cắt lẻ tương ứng. `khu_vuc` lưu đúng miền của loại đơn; API chặn cặp sai. Đơn cắt lẻ cũ đọc như cắt lẻ miền Bắc, đơn SX cũ mở lại là Tất cả. Tất cả hiện đủ sản phẩm Bắc/Nam.
- **Nguồn sản phẩm theo miền**: form mở/đổi miền/Đồng bộ gọi `GET /api/san-pham?format=table&mien=Miền Bắc|Miền Nam|Tất cả` (URL encode). Bắc đọc **san_pham_mb**, Nam đọc **san_pham_mn**, Tất cả phân trang và gộp cả hai theo ID. Không fallback sang san_pham nếu thiếu bảng. API gắn `mien` theo bảng nguồn; nhãn TCMB/TCMN trong tên không được ghi đè miền nguồn. Đơn thường nạp `san_pham_quy_doi`, rồi ưu tiên các cột quy đổi đã đồng bộ trực tiếp trên `san_pham_mb` / `san_pham_mn` theo ID; đơn cắt lẻ miền Bắc đọc trực tiếp danh mục miền Bắc. Request cũ chưa xong khi đổi miền không được ghi đè danh mục mới.
- **Ghi chú sản phẩm theo miền**: `ghi_chu_san_pham` từ `san_pham_mb` / `san_pham_mn` được nạp cùng danh mục. Khi chọn Mã AMIS hoặc sản phẩm trong dòng đơn, tự điền vào ô Ghi chú của dòng; người dùng vẫn có thể chỉnh sửa ghi chú cho riêng đơn đó. Miền Nam được nhập từ cột `Ghi chú sản phẩm` của master miền Nam.
- **Luồng cắt lẻ**: `isRetailCutOrderType` nhận cả Bắc/Nam và nhãn cũ, chỉ đi **Lệnh cắt lẻ**, không vào Lệnh SX. `isSouthOrderType` nhận Đơn miền nam và cắt lẻ miền Nam để dùng đúng lưới miền Nam, SL Nam, KG/1m DB và quy tắc tên/mã miền Nam. QC khách đặt vẫn đi Lệnh SX.
- **Lưới SP đơn bán / đơn sản xuất**: mỗi SP 3 tầng — (1) STT · Mã AMIS · Tên SP · Màng · Ghi chú; (2) **Tên sản xuất** full-width ngay phía trên (hiện 2 dòng); (3) SL lệnh SX · ĐVT · SL Bắc / Trung / Nam / SL (tổng) (**Đơn sản xuất và Đơn bán**; SL tổng = Bắc + Trung + Nam, server `isRegionQuantityOrderTypeServer`, form `isFormRegionQtyOrder`) · Trọng lượng 1 SP · KG · M2 · M dài. **Nhãn cột luôn gắn ngay trên từng ô giá trị** (`OrderLineField`), không dùng hàng tiêu đề sticky riêng cho lưới này.
- **`ma_amis` / `ma_amis_cu` dòng biến thể**: đơn miền nam và đơn cắt lẻ kho sinh mã đủ thông tin bằng `buildCutAmisCodeFull` (giữ họ mã gốc `STD08`/`STS06`, không đổi thành `DAC`/`SONG`/`RONG`; gắn viết tắt tên, khổ, mét, TC/NP, màng, tem, ngày). Đơn theo quy cách chỉ sửa token trên mã gốc bằng `buildMaAmisMoi`. **Tạo sản phẩm mới từ đơn miền nam** dùng `buildSouthOrderProductAmis`: giữ họ mã và `NP`/`NP2`; Đặc đổi độ li theo tem và khổ `*Nm`; Rỗng giữ độ li, chỉ đổi khổ `*Nm` và mét dài `-Nm`; Sóng không đổi độ li theo tem. Sóng có kg trong tên: số đó là định mức của tấm 6m; khi mở form thêm SP, ô ĐM (đm kg) được điền (kg/Tấm theo mét dài hiện tại / mét dài) × 6. Đổi mét dài hoặc khổ khi chưa sửa ô này thì tính lại; người dùng sửa ô ĐM (đm kg) thì giữ số đã gõ. `ten_sp` Rỗng viết lại cả `Nli x Am x Bm`, `Nli x mét-dài` (thiếu khổ) và dạng `- li - khổ - dài`. Hàng ZEM chưa áp công thức này. `ma_amis_cu` = mã gốc, `ma_sp` giữ mã gốc; BE passthrough trong `parseOrderProductsFromRow`/`parseProductionOrderProductsInput`/`buildProductionOrderRecordFromOrder` (`server.ts`).
- **`ten_ghep`**: luôn lưu cho mọi loại đơn, **lấy từ `ten_ghep` đã lưu trên danh mục SP** (`OrderProductOption.tenGhep`; thiếu mới ghép lại từ `ten_san_xuat`). Đơn cắt lẻ: nhóm **Đặc/Sóng** thay đúng token **m dài chính** (`doDaiM` trên SP) thành mét cắt (`replaceCutLengthMeters` — kể cả khi m dài không đứng cuối, vd `…6m - 2.1m` cắt 8m → `…8m - 2.1m`); các nhóm VTHH khác giữ luật cũ (thay token mét cuối, thiếu thì thêm `- Nm`). Danh sách và chi tiết đơn hàng hiển thị theo thứ tự `ten_ghep` → `ten_san_xuat` → `ten_sp`, để các đơn cũ thiếu `ten_ghep` vẫn có tên. Không ghép lại hoặc nối thêm dòng tem (tem đã nằm trong tên ghép). In đơn hàng và lệnh SX (thêm/sửa) ưu tiên hiển thị và lưu `ten_ghep`.
- **Ngày giao hàng**: cột `ngay_giao_hang`, migration `supabase-don-hang-ngay-giao-hang.sql`.
- **ĐVT dòng đơn**: theo `allowedOrderUnits` (`src/features/_shared/orderHelpers.ts`) — Đặc/Sóng: `Tấm`/`Cuộn`; Rỗng: `Tấm`; còn lại: `kg`. Phân loại nhóm qua `classifyProductGroupKind` (chứa từ khóa, không tuyệt đối) nên biến thể nhóm (`TP;PX Đặc`, `Đặc`…) vẫn ra `Tấm`/`Cuộn`.
- **KG khách hàng nhập**: cột KG/Tổng KG trên mọi loại đơn cho phép nhập tay. Khi có giá trị, JSON `san_pham[]` ưu tiên `tong_kg` này, ghi `nguon_quy_doi = "khach_hang_nhap_kg"`, cập nhật `ket_qua_quy_doi`; nếu ĐVT là Tấm/Cuộn thì suy ra `tl_tam`/`tl_cuon = tong_kg / so_luong`. Backend giữ nguồn nhập tay, không ghi đè bằng định mức danh mục.
- **TL/tấm thiếu trong quy đổi**: esolveSheetKgPerUnit (src/utils/productConversionCalculation.ts) suy ra = kg/m² × khổ × dài tấm (ô tấm trước, thiếu thì khổ/dài cuộn). Áp ở FE (withResolvedSheetKg khi nạp bảng quy đổi) và server (etchConversionMapBySanPhamIds).
- **TL 1 SP (form thêm/sửa đơn thường + đơn sản xuất)**: cột readonly trước KG (nhập) — Tấm = TL/tấm, Cuộn = TL/cuộn, còn lại = `kg_1_sp` / tổng trọng lượng danh mục (`resolveOrderLineWeightPerProduct`).
- **Mọi loại đơn**: ô STT chứa nút lên/xuống, nút Thêm sản phẩm màu xanh dương và nút `+` xanh lá copy/nhân bản toàn bộ dòng xuống bên dưới (theo thứ tự đó). Cột thao tác cuối chỉ còn nút xóa. Cột STT rộng 9.5rem.
- **Đơn cắt lẻ và Đơn miền nam dùng chung một lưới form** (vì cắt lẻ vẫn phải hạ khổ, hạ li và đổi định mức): Mã AMIS / Tên sản xuất / ĐVT — mặc định `Tấm`, SP Đặc/Sóng chọn được `Tấm`/`Cuộn` qua `resolveCutOrderLineUnit` / Dài m / **Khổ rộng (m)** (miền nam) hoặc **Hạ khổ rộng (m)** (cắt lẻ) — JSON `kho` / **Độ li ĐM** / **Định mức KG** / Bắc-Trung-Nam / SL tổng / Tổng KG / **Tem** / **Màu tem** / **2 Đầu** / Ghi chú. Khổ khác `kho_rong` danh mục thì `buildMaAmisMoi` thay token `*Nm` (không có thì chèn `*Nm`) và `replaceCutWidthMeters` sửa tên ghép — **riêng SP Sóng khóa ô Khổ rộng (`disabled` trong lưới cắt lẻ/miền nam, `isSongLine`/`isSongOrderLine` theo `classifyProductPxGroup`)**: bắt buộc dùng khổ chuẩn danh mục (`kho` vẫn lưu trên JSON `san_pham[]` = khổ danh mục, dùng cho tính kg/M2), nhưng tên ghép không chứa khổ (compose nhóm Sóng bỏ segment khổ rộng) và Mã AMIS mới không thêm segment khổ. **Tem** (`SOUTH_TEM_OPTIONS`: 11 loại `1.2li…5li` gợi ý, cho nhập tay qua `allowCustomValue`), **Màu tem** (`Hồng` gợi ý mặc định ở placeholder + `Vàng`/`Trắng`/`Xanh`, cho nhập tay qua `allowCustomValue`, dropdown hiển thị nhãn `Tem Hồng (MVCC)`… qua `southTemColorLabel` nhưng giá trị lưu vẫn là tên màu gốc) và checkbox **Dán Tem 2 Đầu**. **Tem / Màu tem / 2 Đầu độc lập**: chọn tem không tự điền màu, xóa tem không tự xóa màu/tick — lưu đúng như màn hình, màu trống thì không tự mặc định (FE `orderProductLinesToPayload`, BE mirror trong `server.ts` cho mọi `isCutLikeOrderTypeServer`). Hậu tố tên ghép từng phần riêng (`(Dán Tem X)` / `Màu Y MV…` / `Dán Tem 2 Đầu`) nên màu hoặc tick lẻ không kèm tem vẫn lên tên; strip/parse (FE + BE + `extractTemSuffix` cắt lẻ) bóc được cả suffix không tem, tránh nối lặp khi sửa. Ô **Độ li ĐM** chỉ nhập/hiển thị **số** (vd `0.75`), không lấy số từ `(đm n kg)`. **Nhóm khác**: khi lưu tự thành `do_li_dm = (đm n li)` và chỉ thay segment `(đm …)` trong `ten_ghep`, **không** đổi token `do_li`. **Nhóm Đặc**: ô mang nghĩa **độ li thực** (token độ li chính, vd `2li` → `2`) — load/prefill theo thứ tự `do_li` → token li đầu tiên ngoài ngoặc của tên → token li trên mã AMIS → số đm cũ (legacy); sửa ô → đổi token độ li chính trong tên ghép (`replaceDoLiTokenInTenGhep`), `(đm …)` tự tính lại bằng `calculateDoLiDm`, `do_li` lưu token vừa nhập, `do_li_dm` lưu `(đm …)` canonical; không sửa ô thì giữ `(đm …)`/`do_li_dm` cũ để không ghi đè dữ liệu legacy. Tem chỉ với nhóm Đặc mới đổi ô Độ li ĐM và `do_li_dm` theo li của tem khi đang là `(đm n li)` (vd `(đm 1.5 li)`), áp sau cùng (Tem thắng). Sóng và Rỗng không đổi độ li theo tem. Độ li chính và `(đm n kg)` giữ nguyên. Hàng ZEM không dùng độ li/đm-li. Helper thuần: `src/features/don-hang/dacDoLiDm.ts` (`resolveOrderDoLiDmField`, `dacDoLiRealForProduct`, `catalogWeightLi`). **Tem độ li** chỉ chọn được với nhóm Đặc: Sóng và Rỗng khóa lựa chọn tem; riêng đơn miền Nam, sản phẩm nhóm Đặc có ZEM khóa ô Tem và bỏ tem khi lưu nên tem không thể đổi định mức; Màu tem và 2 Đầu vẫn được chọn và lưu (`temLiLockedForGroup`, `SouthOrderTemCells`). Tem khi bị khóa lưu trống, không ghi tem li vào tên/mã/`mo_ta_tem`. Màu tem và 2 Đầu vẫn chọn được. Form đơn không hiển thị ô Độ li thực; vẫn giữ dữ liệu độ li hiện có để ghép/lưu tên sản xuất. **Tem** chỉ nhóm Đặc mới đổi ô Độ li ĐM và `do_li_dm` theo li của tem (chỉ khi đang là `(đm n li)`, không đụng `(đm n kg)`; Sóng và Rỗng không đổi độ li theo tem), rồi ghi segment đó vào `ten_san_xuat`; token độ li chính giữ nguyên (vd `2.2li` vẫn `2.2li`, `(đm 1.8 li)` → `(đm 1.5 li)`). Tổng KG miền nam tính lại theo Độ li ĐM mới. FE gửi `nhom_vthh` theo dòng để BE mirror cùng luật. Màu lạ (không phải Vàng) quy MV về MVCC. Màng KHÔNG nối thêm (đã có trong tên gốc). JSON `san_pham[]` lưu `tem`, `mau_tem`, `dan_tem_2_dau`, `do_li_dm`, và `mo_ta_tem` (hậu tố tem đã trim; khi `(đm n li)` đã theo tem thì bỏ `(Dán Tem …)`, vd `Màu Hồng MVCC Dán Tem 2 Đầu`; bỏ key khi không chọn tem); tên sản xuất = tên ghép (đã thay mét + đm) + hậu tố màu/2 Đầu, không lặp `(Dán Tem …)` khi đm li đã đổi theo tem, MV tự động theo màu (Hồng→MVCC, Vàng→MVKH, Trắng→MVPY, Xanh→MVGL; màu lạ quy về MVCC). Backend validate `dai_m > 0`, tính quy đổi như nhau. In (`OrderPrintSheet`): miền nam tiêu đề `ĐƠN ĐẶT HÀNG MIỀN NAM`, tên dòng là `ten_ghep`. **Đơn cắt lẻ** in theo mẫu giấy (`ĐƠN ĐẶT CẮT LẺ`, cột STT / Tên hàng / ĐVT / Kích thước Khổ + Dài (m) / Số lượng / Ghi chú). **Tên hàng = `ma_amis` mới** (chưa có biến thể thì mã gốc). **Khổ** in từ ô khổ rộng khi có nhập, không thì lấy từ tên sản xuất gốc. **Dài (m)** dùng ô form khi khác mét dài danh mục, không đổi thì giữ số gốc. Độ li ĐM đổi thì nằm trong mã AMIS mới, không ghi đè khổ.
- **Định mức KG (đơn cắt lẻ + miền nam)**: cột `Định mức KG` (kg/tấm) trên lưới form, sau `Độ li ĐM` và trước Bắc/Trung/Nam. Có giá trị > 0 thì `Tổng KG = Định mức × SL tổng` (ưu tiên hơn cả KG nhập tay), `tl_tam = Định mức`, `tl_cuon` giữ theo danh mục, `nguon_quy_doi = khach_hang_nhap_kg` để backend giữ số. JSON `san_pham[]` lưu thêm `dinh_muc_kg` (passthrough ở `parseOrderProductsInput`/normalize/read/lệnh SX trong `server.ts`, restore khi sửa đơn qua `orderRecordHelpers` + `orderToForm`).
- **Đơn miền nam (cột Màng & tự động fill)**:
  - Bổ sung cột **Màng** dạng ô input (mặc định là `SUN PC`, người dùng có thể xóa đi hoặc viết lại tùy ý).
  - Khi người dùng chọn **Tên sản xuất** (hoặc chọn Mã AMIS), hệ thống **tự động fill các cột phía sau nếu có**: Màng (`SUN PC` hoặc trích xuất từ tên/danh mục), ĐVT, Dài (m), Khổ rộng (m), Độ li ĐM, Độ dài tấm tiêu chuẩn (m), Định mức tiêu chuẩn (kg), Tem, Màu tem, Dán tem 2 đầu từ dữ liệu của sản phẩm và bảng quy đổi. Cột KG/1m và Tổng KG tự động tính toán ngay sau khi có thông số.


- Form Đơn hàng, loại **Đơn sản xuất**: khi tìm/chọn sản phẩm miền Nam hiển thị nhãn **MN** màu đỏ; các dòng miền Nam có Tem, Màu tem, 2 Đầu theo quy tắc nhóm/ZEM của đơn miền Nam. Các giá trị được lưu cùng dòng san_pham và ghép hậu tố vào tên sản xuất.
