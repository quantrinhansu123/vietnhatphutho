# lenh_cat_le

| | |
|---|---|
| **Bảng** | `lenh_cat_le` |
| **Tab** | `lenh-cat-le` → `/lenh-cat-le` (card **Lệnh cắt lẻ** trong `/nha-may/kho`) |
| **SQL** | `supabase-lenh-cat-le.sql` (bảng + seed `Kho cắt lẻ`/`Kho tái chế`), `supabase-nhap-kho-cat-le.sql` (7 cột thông số ghép tên trên `nhap_kho`), `supabase-bang-cat-le.sql` (bảng `bang_cat_le`: miếng nguồn/cắt/thừa ghi lúc Duyệt) |

## Vai trò

Một lệnh chọn **nhiều sản phẩm**. Cột lưu: `kho_nguon`, `kho_dich`, `kho_tai_che`, JSON `san_pham`, mã phiếu, người thực hiện/lập, ghi chú.
Mỗi phần tử JSON: `san_pham_nguon`, `san_pham_cat_1` (nhập thành phẩm), `san_pham_cat_2` (phần còn lại 1), `san_pham_cat_3` (phần còn lại 2 khi hạ cả 2 chiều), `di_tai_che`, cùng ô form `sl_can`, `sl_bac`, `sl_trung`, `sl_nam`, `dinh_muc_kg`, `tong_kg`, `tem`, `mau_tem`, `dan_tem_2_dau` để bấm Sửa đổ lại.
Không có cột nguồn/cắt, `kho_tp`, hay `di_tai_che` trên bảng — `CREATE TABLE` trong `supabase-lenh-cat-le.sql` đã là schema cuối (chưa chạy trên Supabase, không có `ALTER`).

**Tạo mới / Sửa** chỉ lưu lệnh trạng thái `moi` (chờ duyệt), không ghi kho.
**Xem → cột Hành động:** chỉ hiển thị trạng thái (Chờ duyệt / Đã xuất·nhập + mã phiếu); **không còn nút Xuất/Nhập từng dòng**. Xuất nguồn và nhập kho thành phẩm làm một lần ở **Duyệt** (`duyet-xuat` + `hoan-thanh`). Cắt dư tách riêng `cat_du` (SL = tổng cắt − SL cần), không cộng trùng vào `cat_1`. Dòng không có SP/SL không có hành động.
**Migration bắt buộc:** `supabase-lenh-cat-le-stock-actions.sql` (sau các migration cắt lẻ/kho hiện có); backend cần `SUPABASE_SERVICE_KEY` role `service_role`. Thêm `lenh_cat_le.kho_actions` (key `index:kind`, lưu mã phiếu/kho/người lập/thời gian), `bang_cat_le.dong_index` để cùng mã ở hai dòng không ghi đè. RPC khóa và kiểm tra lại tồn, ghi phiếu + catalog + bảng cắt + dấu vết trong **một transaction**; lỗi rollback toàn bộ phần kho. Bấm lại bỏ qua dòng đã ghi; request đồng thời nhận 409 để tải lại. Lệnh đã ghi một phần không được sửa/xóa/hủy; phiếu liên kết không được sửa/xóa riêng. Lệnh cũ `moi` có mã phiếu nhưng thiếu ledger phải đối soát thủ công, không tự ghi lại.
Trong form chọn **SP đích trước** (mã SP, số lượng, m dài, m² của đơn), danh sách mã SP đích lấy đủ `san_pham_mb` + `san_pham_mn` (đã bỏ ô Miền trên dòng), rồi bấm **Gợi ý nguồn** để lấy tấm nguồn cắt đủ đơn đó — form **không còn khối Nguồn riêng** (đã bỏ cổng portal `sourceHost` + cột phải; nguồn chỉ điền qua modal Gợi ý nguồn, dòng đã có nguồn được giữ nguyên khi mở sửa). Nút **Xem** hiện sản phẩm nguồn cắt thành cắt 1 / cắt 2 / cắt 3.
**Hiện tại Duyệt một chạm** (`openApproveModal` trong `index.tsx`): xác nhận → `duyet-xuat` → `hoan-thanh` không gửi `khoByKey`, kho tự suy theo nhóm VTHH từng dòng, không chọn lại kho; `CatLeApproveModal` không còn được mở. Mô tả modal cũ: bấm **Duyệt** mở modal 2 bước (`CatLeApproveModal`): **Bước 1 — Duyệt lệnh xuất kho** (`POST /:id/duyet-xuat`) trừ tồn và tạo phiếu xuất sản phẩm nguồn (giữ trạng thái `moi`); **Bước 2 — Chọn kho đích cho sản phẩm cuối** (Cắt, Cắt dư, Còn lại / Thừa) từ `quan_ly_kho` và bấm **Duyệt & tạo phiếu nhập kho** (`POST /:id/hoan-thanh` kèm `khoByKey`) để tạo các phiếu nhập kho liên quan trong một transaction nguyên tử, ghi `bang_cat_le` (`ma_lenh,dong_index,loai`) và chuyển `hoan_thanh`. Gọi trực tiếp `POST /:id/hoan-thanh` không truyền `khoByKey` vẫn hỗ trợ bù các dòng chưa ghi kho theo kho mặc định để tương thích ngược. Bản in `buildCatLePrintSlips` sắp xếp theo thứ tự `nguon → cat_1 → cat_du → cat_2 → cat_3` và dùng đúng mã phiếu, kho, SL và mã biến thể từ ledger; lệnh cũ chưa có ledger vẫn in kiểu cũ.

- Được hạ một chiều (xẻ khổ giữ dài / cắt ngắn giữ rộng) hoặc hạ cả khổ lẫn m dài (`kieu_cat = ca_hai`). Khi hạ cả 2 chiều (`ca_hai`), tự động sinh đủ 2 phần thừa: phần thừa 1 (`san_pham_cat_2`, dải dọc: khổ = khổ nguồn − khổ cắt, dài = dài nguồn) và phần thừa 2 (`san_pham_cat_3`, đuôi dài: khổ = khổ cắt, dài = dài nguồn − dài cắt), bảo toàn 100% diện tích và trọng lượng tấm nguồn. Độ li đích đổi riêng được: khi đổi, `do_day_m` của sản phẩm cắt ghép lại theo số li (vd `1` → `1m`) rồi ghi `nhap_kho`; phần còn lại giữ `do_day_m` nguồn. Tên SP cắt và phần còn lại nối thêm `mo_ta_tem` của nguồn.
- **Kho nguồn suy từ nhóm VTHH** (`inferKhoChinhTuNhom` trong `logic.ts`): Đặc → `Kho Đặc`; Sóng → `Kho Sóng`; Rỗng → `Kho Rỗng` riêng (seed trong `supabase-bang-cat-le.sql`). Form **luôn gửi `kho_nguon`/`kho_dich` trống**; server suy theo dòng lúc Duyệt. Đối soát tồn + phiếu xuất/nhập + catalog + xem trước/in đều **chia theo kho từng dòng** (lệnh cũ/API gửi kho chung thì giữ 1 kho); cùng VTHH gom 1 phiếu, nhiều kho → nhiều phiếu (mỗi phiếu 1 trang in đúng tên kho), mã phiếu lưu gộp bằng dấu phẩy. Thiếu nhóm thì đoán từ tên/mã (`resolveCatLeNhomVthh`). **Kho cắt lẻ đã bỏ** — không còn là kho mặc định; tên cũ bị bỏ qua khi duyệt.
- **Mã mới + mã cũ:** SP cắt / phần thừa mang `ma_amis` = mã MỚI (`buildCutAmisCodeFull`: mã gốc + viết tắt từ tên sản xuất — TRẮNG→`TR`, XANH→`XA`, `11 SÓNG`→`11s`, `8ZEM`→`8ZEM`, `5KG`→`5kg` — rồi TC/phế, màng, khổ, mét dài, tem) + `ma_amis_cu` = mã gốc. Tính lúc lập dòng (`buildCatLeSanPhamLine`). Ô **Hạ khổ rộng (m)** trống thì giữ khổ nguồn; có số khác khổ nguồn thì ghi `*Nm` vào mã mới. Duyệt lệnh upsert biến thể vào `san_pham` (tìm theo `ma_amis + ten_sp`, cần migration `supabase-san-pham-ma-amis-cu.sql`); phiếu xuất/nhập và catalog `nhap_kho` ghi `ma_sp` = mã mới + `ma_sp_cu` = mã gốc (migration `supabase-nhap-kho-ma-sp-cu.sql`, để tổng hợp về sau).
- **Mã cũ luôn quy về gốc** (`resolveOriginMaCu`): khi chốt dòng (form Xác nhận/Lưu, API tạo/sửa/duyệt), `ma_amis_cu` = mã cũ đã lưu trong `san_pham` cho mã nguồn (chuỗi cắt nhiều nhát từ biến thể vẫn về mã gốc đầu tiên); nguồn gốc thật (chưa có mã cũ) thì lấy mã nguồn. Không bao giờ lưu mã trung gian làm mã cũ.
- **Tạo từ đơn cắt lẻ kho:** ô **Chọn đơn cắt lẻ để tự điền** (`CutOrderMultiSelect.tsx` + `cutOrderSelection.ts`) cho phép tick chọn **nhiều đơn cắt lẻ cùng lúc** bằng checkbox (tìm theo mã đơn/khách/SP, giữ menu mở khi tick nhiều đơn, hỗ trợ Chọn tất cả / Bỏ chọn hết), tự động nối hoặc gỡ toàn bộ dòng SP tương ứng từng đơn mà không ghi đè các dòng đang chỉnh sửa. Nút **Tự điền từ đơn hàng** vẫn hỗ trợ chọn từng dòng sản phẩm cụ thể trên nhiều đơn. Hai picker dùng `Đơn cắt lẻ miền Bắc` / `Đơn cắt lẻ miền Nam` và nhãn cũ `Đơn cắt lẻ` (`isRetailCutOrderType`); `Đơn theo quy cách của khách đặt` đi Lệnh SX. Miền SL lấy theo số dương, không xem chuỗi `"0"` là có SL.
- **Mã AMIS nguồn:** combobox có mũi tên + ô tìm kiếm riêng, tải `san_pham_mb` và `san_pham_mn` theo API miền, giữ từng ID (không gộp theo mã AMIS). Quy cách nguồn lấy từ đúng ID danh mục. Tải hai miền độc lập; một miền lỗi vẫn dùng được miền còn lại và hiện cảnh báo. Lỗi API/JSON/nguồn sai phải hiện rõ trên đầu form kèm **Tải lại dữ liệu**, không biến thành “Không có dữ liệu” âm thầm; tải lại không xóa dữ liệu đang nhập.
- **Tên sản xuất một quy định:** ô form, picker đơn và bảng Xuất/Cắt/Còn lại đều hiện tên ghép `ten gốc - hàng phế - màng - độ li - đm - khổ - mét dài` (`composeProductionDisplayName`). Rỗng bỏ khổ 2.1m mặc định. Đổi Dài / Hạ khổ / Độ li ĐM thì ghép lại đúng thứ tự đó.
- **Giữ nguyên quy cách:** khổ/dài/li mới giống hệt nguồn thì cho qua luôn (`keptIdentical`, cắt = nguồn, không thừa) — cả dòng nhập tay lẫn fill từ đơn, không validate chặn. Mã cắt vẫn hiện đủ viết tắt từ tên sản xuất (màu, ZEM, số sóng, kg) kể cả khi khổ/dài không đổi. Trọng lượng đơn mang qua theo thứ tự TL/tấm → TL cuộn (`sheetKg`).
- Gốc trọng lượng là 3 hệ số 1 SP của nguồn (`kg/m2/m dài`): `kg2 = kg1 × (w2×l2)/(w1×l1)`.
  Mất số nguồn thì nhập kg cân tay. Chuỗi cắt (20m→12m→10m) lấy TP làm nguồn qua `parent` logic.

## API (`server.ts`, sau `/api/ton-kho-thanh-pham`)

| Method | Path | Ghi chú |
|--------|------|---------|
| GET | `/api/lenh-cat-le` (?trang_thai) | Danh sách mới nhất trước |
| POST | `/api/lenh-cat-le` | `sanPham[]`: lưu lệnh `moi`, chưa ghi kho |
| PUT | `/api/lenh-cat-le/:id` | Sửa lệnh `moi`. Đã duyệt thì từ chối |
| DELETE | `/api/lenh-cat-le/:id` | Xóa lệnh `moi` |
| POST | `/api/lenh-cat-le/:id/duyet-xuat` | **Bước 1 Duyệt**: duyệt xuất kho toàn bộ sản phẩm nguồn (giữ `moi`) |
| POST | `/api/lenh-cat-le/:id/hoan-thanh` | **Bước 2 Duyệt / Hoàn thành**: nhận `khoByKey` cho kho đích SP cuối, tạo phiếu nhập + `bang_cat_le` → `hoan_thanh` |
| POST | `/api/lenh-cat-le/:id/ghi-kho` | API cũ (UI không còn gọi); `{index, kind: nguon/cat_1/cat_du/cat_2/cat_3, kho}` |
| POST | `/api/lenh-cat-le/:id/huy` | Hủy nháp (chỉ `moi`) |

`nhap_kho` raw + tồn kỳ đã kèm specs (`ten_goc/do_li/do_li_dm/do_day_m/do_dai_m/mang/hang_phe/ma_amis`,
resilient khi DB chưa migrate) — xem [nhap_kho.md](./nhap_kho.md).

## Frontend

**Tìm SP nguồn & Tồn cuối:** đọc cả `san_pham_mb` và `san_pham_mn`, tính theo phiếu thành phẩm `/api/kho-hang/phieu-san-pham` bằng `matchMienMovement`/`computeMienStock`; tách từng kho, chỉ ghép ID hoặc định danh duy nhất trên cả hai miền và báo số phiếu không ghép được. SP không có tồn dương ở kho vẫn hiển thị nhưng không thể chọn làm nguồn. Không cộng dữ liệu sổ cũ theo mã đơn lẻ.

| File | Nội dung |
|------|----------|
| `src/features/lenh-cat-le/index.tsx` | Modal lớn (bố cục sản phẩm 2 hàng cân đối, nút Xem số liệu) + danh sách (lọc Từ ngày/Đến ngày/Tìm SP/**Trạng thái**; không hiện cột Mã lệnh, Người TH, Người lập). Không còn nút Demo. Danh mục kho đích bỏ **Kho cắt lẻ**. Xác nhận và Xem trước phiếu (bản tạm): 1 phiếu xuất kho nguồn sản phẩm nguồn, nhập SP cắt + mọi phần còn lại về kho nguồn. Duyệt mới ghi kho |
| `src/features/lenh-cat-le/CutOrderMultiSelect.tsx` | Dropdown tick checkbox nhiều đơn cắt lẻ cùng lúc (tìm không dấu, Chọn tất cả / Bỏ chọn hết) |
| `src/features/lenh-cat-le/cutOrderSelection.ts` | Helper thuần đồng bộ danh sách đơn cắt lẻ đã chọn qua checkbox với các dòng SP trên form |
| `src/features/lenh-cat-le/CatLeApproveModal.tsx` | Modal **Duyệt** 2 bước: duyệt xuất kho nguồn → chọn kho đích cho từng sản phẩm cuối & duyệt tạo phiếu nhập kho |
| `src/features/lenh-cat-le/CatLeDemoModal.tsx` | Modal hoạt ảnh SVG mô phỏng tấm nguồn, đường cắt, các miếng thành phẩm / cắt dư / phần còn lại và hướng dẫn thiếu đầu vào |
| `src/features/lenh-cat-le/demoModel.ts` | Pure: `buildCatLeDemoModel` dựng hình học 2D, đường cắt và bảng đối chiếu từ kết quả `computeCatLe` |
| `src/features/lenh-cat-le/logic.ts` | Pure: `computeCatLe` (tên + quy đổi; phần thừa về kho nguồn, không dùng Kho cắt lẻ), `motherFromNhapKhoRow`, parse/format mét |
| `tests/unit/lenhCatLe.test.ts` | Chuỗi 20m→12m→10m, xẻ khổ, validate, cân tay |
| `tests/unit/lenhCatLeDemo.test.ts` | Unit test `buildCatLeDemoModel` (thiếu đầu vào, DH043, cat_tam, xe_kho, ca_hai, giữ nguyên/đổi li, nhiều tấm có cắt dư) |
| `src/features/lenh-cat-le/stockActions.ts` | Pure: plan dòng chưa ghi, số lượng cần/dư, kiểm tra xuất nguồn trước nhập |
| `src/features/lenh-cat-le/formData.ts` | Đọc API danh mục theo miền, báo lỗi/nguồn không hợp lệ, xử lý tải một phần, chọn miền SL đúng khi tự điền |
| `tests/unit/lenhCatLeFormData.test.ts` | Danh mục 2 miền/cùng AMIS, lỗi JSON/API/sai bảng, tải một phần, miền SL với chuỗi `"0"` |
| `tests/unit/lenhCatLeOrderSelection.test.ts` | Unit test helper tick/bỏ tick nhiều đơn cắt lẻ, nối dòng không ghi đè và đồng bộ khi xóa dòng |
| `tests/unit/lenhCatLeStockActions.test.ts` | Chống trùng, phân bổ SL, thứ tự xuất/nhập, in đúng ledger |
| `src/features/lenh-cat-le/meterSummary.ts` | Pure: `computeRollMeterSummary`, `summarizeCatLeLineMeters` tổng hợp số mét cắt (gồm cắt dư), mét còn lại cuộn gốc và ghi chú xuất cắt lẻ theo từng dòng |
| `src/features/lenh-cat-le/CatLeMeterSummaryBar.tsx` | Thanh hiển thị tổng hợp số mét cắt / còn lại cuộn gốc và đối soát m²/kg (phân biệt Dự kiến vs Thực tế) |
| `src/features/lenh-cat-le/sourceStock.ts` | Pure: chuẩn hóa/lọc tồn cuối `/api/nhap-kho` theo định danh kho + mã + tên + hệ số 1 SP, tính tổng mét tồn |
| `src/features/lenh-cat-le/sourcePlan.ts` | Pure: `planCutSources` tự gợi ý nhiều tấm nguồn cho tấm đích (cùng mã gốc/đơn vị/màng/hàng phế/miền, không vượt tồn − phần giữ, tối thiểu tổng diện tích xuất ⇒ tấm đúng quy cách trước, hết mới thay tấm lớn, báo thừa m²/TP dư/thiếu) |
| `tests/unit/cutSourcePlan.test.ts` | Đủ tồn, hết tồn, thay tấm lớn, nhiều nguồn, trùng mã, thiếu thông số, khác mã/miền/màng |
| `src/features/lenh-cat-le/batchSourcePlan.ts` | Pure: `planAllCutSources` gợi ý nguồn cho **nhiều dòng đích dùng chung kho**. Nhóm ưu tiên: y hệt → cắt mét dài (cùng khổ) → hạ khổ → cả hai; dòng ít ứng viên xếp trước; tồn trừ dần giữa các dòng; dòng còn thiếu cắt tiếp trên **phần thừa** tấm của dòng khác (cùng mã gốc, vừa kích thước; chỉ xem plan, Áp dụng không điền) |
| `src/features/lenh-cat-le/BatchSourcePlanModal.tsx` | Modal **Gợi ý nguồn cả đơn** (gần full màn hình): chia 2 bảng **Đích** / **Nguồn** (cột `#` đối chiếu), sơ đồ SVG theo tỉ lệ (**dài ngang, khổ dọc**), miếng cắt màu theo nhóm, phần thừa gạch chéo, ✓/✕; **Áp dụng** điền `sources` cho dòng chưa có nguồn (`applyBatchPlan` trong `index.tsx`) |
| `tests/unit/batchSourcePlan.test.ts` | Phân nhóm, ưu tiên cắt dài, hết dài → hạ khổ, chia kho giữa dòng, thứ tự dòng khó, tồn đã giữ |
| `src/features/lenh-cat-le/sheetPacking.ts` | Pure: `packCutSheets` **xếp nhiều mã đích lên ít tấm nguồn nhất** (guillotine first-fit decreasing, giữ chiều khổ/dài, nhóm ưu tiên y hệt → cắt dài → hạ khổ → cả hai, hết tồn thì báo thiếu); `packPlanFromBatch` đổi phương án mỗi dòng một tấm sang cùng cấu trúc |
| `src/features/lenh-cat-le/CutMaterialTables.tsx` | **Bảng vật tư cắt** (cha) dưới khối Sản phẩm; bên dưới là 2 bảng con cạnh nhau: **Thành phẩm** (gộp SP đích) và **Vật tư thừa** (phần thừa, đuôi, cắt dư). Dữ liệu `materialTables` từ `previews` trong `index.tsx` |
| `tests/unit/sheetPacking.test.ts` | Gộp nhiều mã lên 1 tấm, miếng không chồng/ngoài tấm, khác mã gốc, khổ trống, ưu tiên cắt dài, không quá tồn |
| `src/features/lenh-cat-le/SourceStockLookupPanel.tsx` | View tìm sản phẩm nguồn và tồn cuối kỳ; chế độ picker có thẻ **Gợi ý tấm nguồn tự động** (prop `suggestion`, nút Dùng phương án gợi ý điền SL xuất từng nguồn) (lọc ngày VN, kho, từ khóa, làm mới sau khi ghi kho) |
| `src/features/lenh-cat-le/catLeSlipPrint.ts` | Pure: `buildCatLeSlipPrintModel` dựng dữ liệu mẫu ĐƠN ĐẶT CẮT LẺ & dòng tổng hợp xuất cắt lẻ (Dự kiến vs Thực tế) |
| `src/features/lenh-cat-le/CatLeSlipPrintModal.tsx` | Modal xem trước từng phiếu & in A4 mẫu ĐƠN ĐẶT CẮT LẺ (riêng biệt với `WarehouseSlipPrintModal`) |
| `tests/unit/lenhCatLeMeterSummary.test.ts` | Unit test tổng hợp mét cắt, cắt dư, nhiều cuộn, thập phân, vượt nguồn, xẻ khổ/hai chiều, thiếu chiều dài |
| `tests/unit/lenhCatLeSourceStock.test.ts` | Unit test tra cứu SP nguồn & tồn cuối (khớp định danh đa kho/hệ số, tìm không dấu, lỗi API) |
| `tests/unit/lenhCatLeSlipPrint.test.ts` | Unit test dựng mẫu phiếu cắt lẻ dự kiến vs thực tế ledger |
| `tests/integration/lenhCatLeStockSql.mjs` | PostgreSQL cô lập bằng PGlite: migration chạy lại, transaction/rollback, thiếu tồn, retry, bảo vệ sửa/xóa, duyệt không ghi trùng |

## Không đọc

`App.monolith.backup.tsx` — logic phiếu TP xem [phieu_xuat_nhap_kho.md](./phieu_xuat_nhap_kho.md).
