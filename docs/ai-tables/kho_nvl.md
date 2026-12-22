# kho_nvl

Import danh mục NVL (`src/utils/materialCatalogExcel.ts`): ô số Excel lấy giá trị gốc; ô text số bắt buộc dấu `,` ngăn hàng nghìn và `.` thập phân (ví dụ `1,234.56`). Chuỗi sai định dạng báo dòng/cột, dừng trước khi ghi. Giá trị gửi API bỏ dấu hàng nghìn. Bảng kho NVL hiển thị cùng quy ước.

Xuất Excel tồn kho: `MaterialsInventoryPanel` có nút Xuất Excel tại bộ lọc ngày, dùng `visibleMaterials` đang hiển thị và kỳ đang chọn; file `.xlsx` gồm Kho / Mã NVL / Tên NVL sản xuất / ĐVT / Tồn đầu / Nhập / Xuất / Tồn cuối. Helper `src/utils/nvlExcel.ts`.

| | |
|---|---|
| **Bảng** | `kho_nvl` |
| **Tab** | `materials` → `/kho-nvl` (danh mục); tồn theo kho/ngày qua `inventory-catalog` → `/kho-hang` |
| **SQL** | `supabase-kho-nvl.sql`, `supabase-kho-nvl-ten-kho.sql` (`ten_kho`), `supabase-kho-nvl-loai-kho.sql` (`loai_kho` = mã kho, backfill từ `quan_ly_kho`), `supabase-kho-nvl-unique-ma-ten-sx-kho.sql` (unique bộ 4 `ma_npl, ten_npl, ten_nvl_sx, ten_kho`) |
| **Mã tổng** | `supabase-kho-nvl-ma-nhom.sql` — cột `ma_nhom` (mã tổng/nhóm, vd `SX06-D`); `ma_npl` là **mã con** (vd `BXA3 - Đ06`). Bảng NVL hiển thị Mã tổng và Tên NVL sản xuất. Mã con vẫn lưu làm định danh, tự sinh khi tạo mới và chỉ hiện trong form thêm/sửa danh mục và file Excel nhập danh mục. **Mọi màn hình, bản in, file xuất, thông báo lỗi khác không hiện mã con**: dùng `<NvlGroupCode id code name />` hoặc `useNvlGroupCodeOf()` (`src/components/NvlGroupCode.tsx`, hàm thuần `src/utils/nvlGroupCode.ts`) để đổi mã con đang lưu sang mã tổng, kèm tên sản xuất; `SearchableSelect` có `getMissingLabel` cho giá trị ngoài danh sách. Chỉ đổi phần hiển thị, khóa lưu/gộp vẫn là mã con. Dòng danh mục thiếu `ma_nhom` hiện «Chưa có mã tổng». Đã nạp lại 261 dòng từ `N-X-T vật tư theo đợt sản xuất T12-CN2.xls` (sheet `NXT VAT TU`, chỉ ghi `ton_dau_ky`), giữ `id` cũ khi trùng tên |
| **Chặn trùng mã tổng** | `src/utils/nvlCatalogGuard.ts`: thêm mới / import Excel với mã là mã tổng của dòng cùng tên + kho → 409; phiếu kho thì gắn vào dòng đang có. Dòng tự tạo ở kho mới chép `ma_nhom` từ kho khác |
| **Fix precision** | `supabase-kho-nvl-precision.sql` (giữ số lẻ, không bị làm tròn) |
| **Ảnh thực tế** | `supabase-kho-nvl-anh-thuc-te.sql` — link Cloudinary số cân / số bao thực tế |
| **QR đã cấp** | `supabase-ma-qr-nvl.sql` — cấp một mã QR cho mỗi đơn vị nhập kho, lưu lịch sử in và trạng thái |

## API (`server.ts`)

| Method | Path | Dòng |
|--------|------|------|
| GET | `/api/kho-nvl?ten_kho=` | Có `ten_kho` thì chỉ dòng đúng kho (không phân biệt hoa thường / dấu). Bỏ trống = toàn bộ danh mục |
| GET | `/api/kho-nvl/ma-qr?ma_npl=...&ten_kho=...` | Danh sách QR NVL đã cấp |
| POST | `/api/ma-qr-nvl/danh-dau-in` | Ghi lịch sử in lại QR NVL |
| PATCH | `/api/ma-qr-nvl/:id/trang-thai` | Đổi trạng thái QR NVL |
| POST | `/api/kho-nvl` | ~8118 |
| POST | `/api/kho-nvl/import-batch` | insert `creates` + upsert `updates` theo `id` (client 200 dòng/lần) |
| POST | `/api/kho-nvl/fill-total-kg` | ~8146 |
| PATCH | `/api/kho-nvl/:id` | ~8195 |
| DELETE | `/api/kho-nvl` (bulk `{ ids }`) | ~8237 |
| DELETE | `/api/kho-nvl/:id` | ~8290 |
| GET | `/api/ton-kho-nvl?from&to&ten_kho` | Tồn kỳ kèm `gia_ton[]` theo đơn giá/lô nhập và `tong_tien_ton`; xuất có liên kết lô trừ đúng lô, xuất cũ thiếu liên kết được phân bổ FIFO. `ton_chua_ro_gia` báo phần tồn không thể gắn với giá. Bỏ `ten_kho` = toàn bộ 4 kho lõi; có `ten_kho` = đúng kho đó. Danh sách `kho_nvl` + `nhap_kho`; nếu đã chạy `supabase-phieu-nhap-xuat-id-danh-muc.sql` thì lọc phiếu theo đúng id danh mục đang sống. |

## Frontend

| File | Nội dung |
|------|----------|
| `src/features/kho-nvl/index.tsx` | `/kho-nvl` và NVL trong `/kho-hang`: dòng tổng theo NVL hiển thị tồn cuối + tổng tiền; ngay dưới có chi tiết tồn theo từng đơn giá. Danh sách được sắp theo mã NVL A–Z, so sánh tự nhiên với chữ số; trường hợp trùng mã xếp tiếp theo tên sản xuất rồi kho. Tồn đầu / Nhập / Xuất / Tồn cuối tính riêng theo kho qua `GET /api/ton-kho-nvl`; hàng Tổng cộng cộng tất cả lượng trực tiếp, không tách theo đơn vị và ô ĐV để trống. Modal xem NVL → một tab **Lịch sử** gộp nhập và xuất theo ngày, hiển thị lượng nhập, lượng xuất, tồn sau phiếu và đơn giá nhập; có 2 chế độ `Xem theo SP` / `Xem theo phiếu` (`SlipViewModeToggle` + `SlipDetailRows`) |
| `src/features/kho-hang/index.tsx` | Kho hàng — liệt kê đầy đủ tất cả các kho; chọn đúng "Kho NVL" = toàn bộ bảng kho-nvl tách riêng từng kho (`warehouseFilter=""`), chọn kho NVL cụ thể khác = chỉ kho đó. Kho thành phẩm vẫn `ThanhPhamStockPanel` |
| `src/App.tsx` | Shell routing — import panel, không chứa logic bảng |
| `src/features/_shared/` | Helper dùng chung (storage, hr, recordHelpers) |

**Hai lối vào:** `/kho-nvl` & `/san-pham` = danh mục CRUD. `/kho-hang` = cùng UI danh mục, lọc theo tên kho đã chọn.


## Liên kết

Phiếu xuất nhập (`phieu_xuat_nhap_kho`) cập nhật tồn kho NVL.

**NVL kho-only (chốt):** phiếu nhập NVL (`POST`/`PUT` nhập `loaiKho=nvl`), phiếu nhập tổng hợp và chuyển kho NVL (hoàn thành/hủy) tự `ensure` master `kho_nvl` theo unique `ma_npl+ten_npl+ten_nvl_sx+ten_kho` (đúng kho đó thì bỏ qua, thiếu mới thêm dòng của kho nhận; cùng mã ở kho khác vẫn thêm). Dòng mới, hoặc dòng kho nhận đang trống phân loại, ghi `phan_loai` là Nguyên vật liệu chính / phụ theo dòng phiếu — `ensureKhoNvlCatalogForNvlLines` trong `server.ts`. Không ghi `nhap_kho` cho NVL nữa nên PTĐM (`fetch /api/kho-nvl`) thấy hàng mới ngay.

**View gộp Kho NVL (Tất cả / đúng "Kho NVL"):** khi đã chọn kỳ, ẩn dòng trùng mã có Tồn đầu = Nhập = Xuất = 0 nếu cùng mã đã phát sinh ở kho khác — `filterDuplicateZeroWarehouseRows` (`src/features/_shared/recordHelpers.ts`), dùng trong `displayedMaterials` → `visibleMaterials` (`src/features/kho-nvl/index.tsx`). Master cũ Kho NVL 0/0/0 không còn che dòng Kho NVL Phụ vừa nhập; lọc kho cụ thể và dữ liệu gốc giữ nguyên.

### Sổ cái `nhap_kho` không còn tạo dòng NVL (26/11/2026)

- `/api/ton-kho-nvl` không đọc `nhap_kho` để tạo dòng NVL nữa (trước đây các dòng `loai_kho = kho_nvl` tạo dòng "Kho NVL" 0/0/0 trùng lặp). Dòng NVL chỉ lấy từ `kho_nvl`.
- Đã xóa 14 dòng cũ `nhap_kho` (`loai_kho = kho_nvl`, không gắn máy, tạo 28/09) — không có phiếu nào tham chiếu.

### Không còn "Tên nguyên vật liệu" (26/11/2026)

- Danh mục `kho_nvl` chỉ còn **Mã NPL + Tên NVL sản xuất** (+ kho, ĐV, nhóm). Cột `ten_npl` luôn **null** trong DB: `parseMaterialBody` bỏ `name`, bắt buộc `productionName`; `ensureKhoNvlCatalogForNvlLines` / `/api/xuat-nhap-tong-hop/ma-moi` ghi `ten_nvl_sx` (dòng thiếu tên SX lấy tên hiển thị), `ten_npl = null`.
- Nhận diện dòng (`materialImportIdentityFromRecord`, `stampOutboundKhoNvlIds`) = **mã + tên NVL sản xuất + kho** (phần tên luôn rỗng, giữ vị trí identity).
- API trả `ten_npl` = tên NVL sản xuất (`materialWithClassificationAliases`, catalog `/api/ton-kho-nvl`) để phiếu / PTĐM / sổ trộn (vốn đọc `ten_npl`) vẫn có tên hiển thị.
- Bảng `/kho-nvl` & `/kho-hang`: ẩn cột Tên NVL, Phân loại và Nhóm vật tư phụ (ô tìm kiếm không còn lọc theo nhóm); cột **Kho** đứng ngay sau **Tên NVL sản xuất**. Form thêm/sửa: bỏ ô Tên NVL, Tên NVL sản xuất bắt buộc. Excel mẫu bỏ cột "Tên nguyên vật liệu"; import không gửi tên.
- Đã xóa hết 236 dòng và import lại từ `MASTER DATA - NHÀ MÁY PHÚ THỌ-v3-7.8.xlsx` (sheet `DM_NVL`, cột Mã / Tên NVL SX / Mã kho ngầm định / Phân loại chính phụ / Nhóm vật tư phụ / ĐVT) — **giữ nguyên `id` cũ** (upsert theo id) để `id_danh_muc` trên phiếu vẫn khớp, tồn không mất.

### Excel danh mục NVL

- **Tải mẫu Excel** / **Tải Excel lên** — `src/utils/materialCatalogExcel.ts`
- Cột khớp bảng + form: Mã NPL, Tên, ĐV, Tổng kg, Tồn đầu, Nhập, Xuất, Kg nhựa/túi/lõi, Khổ cuộn, Chiều dài ĐV
- Ô trống vẫn đẩy lên (null); tạo mới cần Mã + Tên; cập nhật thiếu tên thì giữ tên cũ
- Import Excel/CSV: insert batch / update batch 200 dòng qua `POST /api/kho-nvl/import-batch`. Khớp dòng đã có theo bộ `ma_npl` + `ten_npl` + `ten_nvl_sx` + `ten_kho` (unique `kho_nvl_ma_ten_sx_kho_key`), không theo riêng mã. Trùng bộ đó trong file thì dòng sau ghi đè. Ô Kho trống chỉ cập nhật khi bộ mã/tên/tên sản xuất khớp đúng một kho.
- Mẫu 2 cột cũ tách riêng: **Mẫu cập nhật Tổng kg** / **Nhập Tổng kg**
