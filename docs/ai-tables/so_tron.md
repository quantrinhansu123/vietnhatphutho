# so_tron

**Tên NVL:** giao diện và bản in chỉ hiển thị tên sản xuất, không hiện mã con; riêng cột Nguyên Liệu trên tờ sổ trộn hiện tên sản xuất + mã tổng (`kho_nvl.ma_nhom`, tra qua `nvlGroupCodeOf`, thiếu thì hiện mã đang lưu), không hiện mã lệnh SX; `ma_nvl` vẫn được lưu nội bộ làm khóa định danh. Serializer và transport server bỏ tên thương mại, giữ ID/định lượng. Quy trình migration: `docs/nvl-document-production-name.md`.

| Bảng | `so_tron` |
| Tab | `so-tron` → `/so-tron` (card **Sổ trộn và biên bản phiếu giao ca** trong `/bao-cao-truong-ca-tron`) + `so-tron-list` → `/danh-sach-so-tron` (card riêng **Danh sách phiếu giao ca** trên menu Sản xuất) |
| SQL | `supabase-so-tron.sql` + `supabase-so-tron-tong-hop.sql` + `supabase-so-tron-tong-nhap.sql` |

## API (`server.ts`)

| Method | Path | Ghi chú |
|--------|------|---------|
| GET | `/api/so-tron` | `?ngay&ma_may&ca&limit` (tối đa 300), sort `ngay desc, created_at desc`; kèm `tra_kho` = SL đã nhập lại kho theo mã, dùng trừ tồn đầu ca sau |
| POST | `/api/so-tron` | unique `(ma_may, ngay, ca)` — trùng trả 409 |
| PUT | `/api/so-tron/:id` | cập nhật toàn bộ phiếu |
| DELETE | `/api/so-tron/:id` | xóa phiếu — trưởng ca và quản trị, thiếu token thì 401 |
| POST | `/api/auth/so-tron-token` | JWT vai trò sổ trộn |
| POST/PUT | `/api/so-tron/vat-tu` | ghi vật tư, scope cố định `vat_tu` |
| POST/PUT | `/api/so-tron/thanh-pham` | ghi thành phẩm, scope cố định `thanh_pham` |
| POST | `/api/so-tron/:id/lock` | trưởng ca chốt ca |
| POST | `/api/so-tron/:id/unlock` | quản trị mở khóa, body `{ ly_do }` |

## Frontend

**Phiên xác thực:** API ghi yêu cầu JWT Sổ trộn riêng. Nếu lưu trả 401, form mở `SoTronReauthDialog.tsx` xác thực lại cùng tài khoản qua `/api/auth/so-tron-token`, giữ nội dung đang nhập; xác thực xong người dùng bấm Lưu lại. `LoginPage` chặn đăng nhập hoàn tất nếu cấp token thất bại thay vì âm thầm bỏ qua lỗi.

**Đổi sản phẩm:** `applySpSuggestion` thay ID/mã/lệnh, TL định mức, KG/M2/m dài 1 SP bằng snapshot của đúng dòng được chọn và tính lại Trọng lượng theo SL hiện tại; không giữ thông số của sản phẩm trước khi nguồn mới trống. Chỉ click rồi rời dropdown không đổi lựa chọn thì không cập nhật dữ liệu.

**Trọng lượng bảng Sản phẩm:** SL × KG/1 SP và tổng trọng lượng dùng phép tính thập phân bằng số nguyên (`productDecimal`), không làm tròn; snapshot quy đổi giữ nguyên số nhận được. Tổng hiển thị đủ phần lẻ, dấu nghìn `,`, thập phân `.`. Bảng giấy mở rộng SL 120px, TL định mức 150px, Trọng lượng 180px và cuộn ngang khi thiếu chỗ.

**Trọng lượng chưa màng:** Khi lưu Sổ trộn và lưu Thành phẩm từ modal giao ca, tự lưu ngầm `bang_san_pham[].trong_luong_khong_mang`. Máy Đặc trừ định mức màng kg/m² theo khổ; Máy Rỗng trừ định mức kg/m dài theo loại màng; Sóng không trừ màng. Thiếu quy đổi hoặc màng ngoài bảng thì bỏ trường, không ghi số ước tính.

**Chọn sản phẩm trong bảng Sản phẩm:** Mã SP và Tên hàng hóa dùng `SearchableSelect` có ô tìm riêng theo mã/tên sản xuất/lệnh SX, lọc theo lệnh đang chọn ở dòng. Giữ riêng từng dòng gợi ý, chọn đúng snapshot ID + quy đổi của dòng, không dùng datalist native hoặc lấy dòng đầu theo mã trùng.

| File | Nội dung |
|------|----------|
| `src/features/so-tron/index.tsx` | Panel nhập (`SoTronPanel`: props `onBack/onOpenList/editReport/onEditConsumed/currentUser`) + danh sách (`SoTronListView`: props `onBack/onCreate/onEdit/currentUser`). Cụm nút thao tác dòng dùng `SoTronRowActions` (inline, xem quy ước UI bên dưới). Ô chọn ngày dùng `SoTronDatePicker` (lịch popup 1 nút). |
| `src/features/so-tron/membraneWeight.ts` | Định mức màng máy Đặc/Rỗng; tự tính trọng lượng nhựa chưa màng khi lưu, Sóng giữ nguyên. |
| `src/features/so-tron/SoTronDatePicker.tsx` | Lịch popup chọn ngày 1 nút (hiển thị DD/MM/YYYY, lưới tháng T2–CN tiếng Việt, nút Hôm nay/Xóa, đóng khi click ngoài/Esc) + `formatNgayVN`. Chọn năm nhanh: nút « / » nhảy ±1 năm, bấm `Tháng M / YYYY` mở panel gõ năm (1–2999) + lưới 12 tháng. Dùng cho ô lọc ngày ở cả 2 màn hình danh sách + toàn bộ ô ngày sổ MMTB — KHÔNG dùng 3 ô Ngày/Tháng/Năm rời (`VnDatePicker`). |
| `src/features/so-tron/PhieuGiaoCaModal.tsx` | Modal xem trước & cho phép sửa trực tiếp phiếu giao ca (nhật ký sản xuất) 2 trang chuẩn theo mẫu thực tế (Trang 1: Vật tư L1..L10 + tồn đầu + lấy kho + tồn cuối; Trang 2: Thành phẩm + Hàng lỗi + Sự cố + 4 Chữ ký). Có các nút: Lưu, Lưu & In, In, Đóng. |
| `src/features/so-tron/printPhieuGiaoCa.ts` | Tạo HTML và kích hoạt in phiếu giao ca 2 trang A4 dọc (`@page size: A4 portrait`). Cột 2 trang vật tư ghi «Tên vật tư». Trang thành phẩm in cột Mã TP để trống. Cột lần trang vật tư trống trên mọi dòng thì không in. Mọi chữ xuống dòng, không cắt bằng dấu ba chấm. Phần chưa kín trang được chèn ô trống cho đủ trang, không tràn thêm trang. |
| `src/features/so-tron/print.ts` | (HIỆN KHÔNG DÙNG — nút `In A4` đã bỏ theo yêu cầu, giữ file phòng khi cần lại) Phiếu in đúng mẫu giấy: 1 tờ A4 ngang (`@page landscape`, font 7.5–9pt, `table-layout: fixed`). Header Ngày/Máy-Ca/Nhân sự → bảng NVL L1..L20 + Tổng → dòng tổng SP → 3 bảng cạnh nhau (Sản phẩm có Cộng | Hàng lỗi có Stt + Cộng | Bàn giao). Đệm dòng trống cho đủ form. In qua cửa sổ riêng (`printSoTronSlip`, pattern `LichLamViecPrintModal`). |
| `src/App.tsx` | Shell routing — import panel, không chứa logic bảng |
| `src/routes.ts` | `so-tron` → `/so-tron`, `so-tron-list` → `/danh-sach-so-tron` |
| `src/app/menus.tsx` | Card Sổ trộn và biên bản phiếu giao ca trong `BAO_CAO_TRUONG_CA_TRON_MENU_ITEMS` |

## Phân quyền ca

Vai trò lấy từ chức vụ / vị trí gán của `nhan_su`. Phòng ban **Phân xưởng sản xuất** chọn chức vụ **Nhân Viên** (vật tư), **Trộn** (vật tư), **Trưởng Phòng** (thành phẩm và chốt ca). JWT ký khi đăng nhập, gửi `Authorization: Bearer` lúc ghi.

| | Vật tư (NVL, cối, bàn giao) | Thành phẩm + hàng lỗi |
|---|---|---|
| Tổ trộn, NV phân xưởng | Tạo và sửa phiếu mình tạo, khi chưa chốt | Ẩn trên sổ trộn, không xem và không sửa |
| Trưởng ca, Trưởng phòng phân xưởng | Chỉ xem, được xóa cả phiếu | Tạo và sửa thành phẩm + hàng lỗi khi chưa chốt, kể cả trên xem trước phiếu giao ca. Ca hồ sơ (Ca Ngày…) không khóa theo mã ca sổ (12C1, HC1). Chỉ 403 khi cả hai bên là mã ca sản xuất và khác nhau. Được chốt ca |
| Quản trị, Quản trị viên, Admin | Thêm, sửa, xóa mọi phần (vật tư, thành phẩm, hàng lỗi, bàn giao), kể cả xem trước phiếu giao ca. JWT cũ thiếu vai ADMIN vẫn được nhận lại lúc ghi | Đủ quyền, kể cả xóa và mở khóa (bắt buộc lý do) |

Kiêm nhiệm được cộng quyền. Xem phiếu ca khác vẫn được. Sửa thành phẩm khác mã ca sản xuất thì 403 khi tài khoản được gán đúng mã đó (12C1, HC1…). Trưởng phòng ghi «Ca Ngày» trên hồ sơ vẫn sửa mọi ca. Sau khi chốt, cả vật tư và thành phẩm khóa đến khi quản trị mở khóa. Phiếu cũ chưa có người tạo: lần sửa vật tư đầu tiên ghi `vat_tu_owner_id`. `GET /api/so-tron` không đòi token vì báo cáo ngày/tuần vẫn đọc sổ. Nhật ký nằm ở `so_tron_audit_log`.

## Nghiệp vụ

- **Header:** Chi nhánh cố định Phú Thọ. Chọn Ngày + Máy (1) + Ca (1, trống = tất cả, nguồn từ `cai_dat_thoi_gian`, `SearchableSelect` đơn). Ô Ca ở Thêm mới chỉ hiện ca **chưa có sổ trộn** của ngày + máy đang chọn (`caCreateOptions` lọc `shiftOptions` bằng `usedCaKeysForDateMachine`, trừ phiếu đang sửa; ca đã tạo mà vẫn chọn thì cảnh báo lưu sẽ cập nhật phiếu cũ).
- **Lệnh SX:** `GET /api/lenh-sx` → lọc client: **bắt buộc có cả `ngay_bat_dau` và `ngay_ket_thuc`**, ngày chọn nằm trong khoảng (so qua key `YYYYMMDD`). Ô chọn kiểu phiếu trộn định mức (`SearchableMultiSelect<ProductionOrderRow>`, values là object lệnh): nhãn `<mã> - <máy> · <ngày> · <ca>`, tìm theo mã/máy/ca/SP; options = lệnh trong ngày + lệnh thiếu ngày; mã đã chọn mà không còn trong danh sách hiện chip cảnh báo. Máy/ca lưu phiếu rút từ combo sẽ lưu (`saveCombos`: combo của lệnh đã chọn, lọc tiếp theo Ca ở mục 1 nếu có); nhân sự (`phan-cong-nhan-su`), tồn đầu ca ưu tiên ngày + máy + ca đã chọn ở mục 1 (1 phiếu/combo, trùng thì cập nhật).
- **Cối trộn mẫu:** 1 request `GET /api/bang-tron-vat-tu-dinh-muc?ma_lenh_sx=<mã1>,<mã2>…` cho tất cả lệnh đã chọn (server tách token `,;|/` và khớp từng mã trong `ma_lenh_sx` của phiếu). Hiển thị gom theo **sản phẩm** (tên hiển thị cho công nhân trộn, không hiện tên phiếu; chỉ NVL cối chính, bỏ `nvl_phu`); mỗi cối hiện Lệnh SX, Tổng trọng lượng sản phẩm (định dạng `1,234.50 kg`, phần nghìn `,`, thập phân `.`, làm tròn 2 chữ số), Định lượng cối, Ghi chú.
- **Thêm NVL khác:** một ô `SearchableMultiSelect` nằm dưới bảng nguyên liệu của từng sản phẩm (không còn một ô chung dưới cùng). Chỉ load dòng `kho_nvl` kho **Kho NVL Chính** và phân loại **Nguyên vật liệu chính**. Chọn nhiều 1 lúc; dòng thêm gắn sản phẩm đó và vào bảng bàn giao.
- **Nhân sự:** CHỈ fill theo ngày + máy + ca đã chọn ở mục 1 (không theo lệnh SX). Tra mã → **tên** bằng 2 lớp: `GET /api/nhan-su/by-code?codes=…` truy vấn trực tiếp bảng `nhan_su` theo mã (tối đa 200 mã) + map từ `/api/nhan-su?format=groups&scope=all`, resolve live lúc hiển thị (ô tay không bị ghi đè). Hiển thị gom theo từng combo Máy-Ca (chỉ tên). Cạnh tiêu đề có link nhỏ mở **Sắp xếp lịch làm việc** trong tab mới + nút **Đồng bộ** (tải lại cả danh mục NV + phân công).
- **Lưu:** 1 phiếu cho mỗi combo Máy-Ca sẽ lưu (cùng bộ số liệu 4 bảng); trùng máy + ngày + ca thì cập nhật phiếu cũ. Khi đã chọn Ca ở mục 1 (Lọc theo ca) thì CHỈ tạo cho ca đó (`saveCombos` lọc `orderCombos` bằng `shiftMatchesSingle`, lệch ca thì báo lỗi không lưu); chưa chọn ca mới tạo cho tất cả combo. Tồn đầu ca lấy theo combo đầu tiên khi chọn nhiều.
- **Bảng 1 NVL thực tế:** fill toàn bộ NVL của mọi lệnh đã chọn, đối chiếu kho NVL (`kho-nvl` → id + tên SX). Tên sản xuất ở trên, cỡ 16px màu đen; mã tổng một dòng 14px ở dưới. Không đưa NVL phụ vào bảng. Gộp theo **id kho** (fallback mã): trùng thì 1 dòng, cộng dồn nguồn lệnh (lưu `lenh_sx[]`, không hiện trên dòng) và tổng sử dụng. NVL chính được xuất từ kho đúng ngày + máy + ca nhưng không có trong PTĐM cũng tự thêm thành dòng NVL phát sinh; định mức để trống, lượng cấp hiện ở **Nhập trong ngày/Lấy kho**, người dùng có thể ghi số sử dụng thực tế. Mỗi dòng lưu `material_id/ten_nvl_sx/lenh_sx[]`. Tồn kỳ trước tra tương thích cả phiếu cũ (theo mã). Tờ phiếu giấy (thêm và sửa): một sản phẩm thì một bảng NVL; nhiều sản phẩm thì mỗi sản phẩm một khối, chỉ NVL và các lần **SỬ DỤNG** của sản phẩm đó, **Định mức vật tư** tính riêng sản phẩm đó. Cột **Định mức vật tư** giá trị = Tổng trọng lượng kg của NVL đó trên phiếu trộn định mức (`tong_khoi_luong`, fallback `% Tổng SL × tổng trọng lượng SP`), định dạng một chữ số thập phân, ví dụ `1,234.5`.
- **Cối thực tế trên tờ phiếu:** dòng Máy-Ca có chọn ngày + ca + nút **Đồng bộ** để lấy tồn cuối phiếu đúng ngày/ca/máy vào cột **Tồn đầu ca** của bảng nguyên liệu. Ô sản phẩm mỗi lần rộng 390px. Lần bắt đầu từ L1, bấm **Thêm** tăng dần, không sửa số lần. Dải vàng phía trên hiện tên và tổng trọng lượng của mọi sản phẩm trên phiếu định mức, không chờ chọn sản phẩm ở dòng Lần. Chọn tỷ lệ thì hiện **Cối mẫu** theo định lượng cối của sản phẩm đó, rồi **Số lần trộn** tự tính = tổng trọng lượng sản phẩm / cối mẫu × 5 (làm tròn lên). Thứ tự mỗi dòng: **Lần**, **Sản phẩm** (sản phẩm đã chọn vẫn nằm trong ô, không ẩn khi dòng khác cũng chọn), **Cối mẫu**, **Số lần trộn**, **Bội số**, **Cối thực tế** (người dùng nhập), các thao tác còn lại trong menu ba chấm. Dòng từ L2 có thêm **Bỏ**. **Thêm** tạo lần kế tiếp cùng sản phẩm và tỷ lệ lần trước; cối thực tế để trống để nhập. **Bỏ** xóa số NVL của lần đó nếu không còn dòng nào dùng lần ấy. Không có nút Xác nhận. Gõ **Bội số** thì cối thực tế = bội số × cối mẫu và NVL của lần đó tự điền ngay (`nhapBoiSo`). Gõ **Cối thực tế** thì bội số bị xóa, ngừng gõ 1 giây hoặc rời ô thì NVL tự điền theo kg (`nhapCoiThucTe`); bấm Lưu lúc còn chờ thì điền xong mới lưu. Xóa trống thì xóa kg đã tính. Đổi sản phẩm khi đã có cối thì xóa kg của phiếu cũ và điền lại. Bảng NVL chỉ hiện cột của lần có ở bảng trên hoặc lần đã có kg, không hiện sẵn L1 đến L5. Ô sản phẩm chỉ liệt kê sản phẩm có trong phiếu đang chọn; đổi lệnh/phiếu thì lần chưa có kg tự bỏ sản phẩm cũ, lần đã có kg giữ số và báo đỏ để chọn lại. Kg NVL trên màn sổ trộn ghi dạng `1,234.6` (phần nghìn `,`, thập phân `.`, một chữ số; ô số không tràn sang cột bên): kg mẫu (`%` → định lượng cối × giá trị / 100; `kg` → giá trị) × (cối thực tế / định lượng cối). Chỉ ghi NVL của đúng sản phẩm; NVL sản phẩm khác và cột lần khác giữ nguyên. Thiếu định lượng cối thì không chia, không ghi đè. Đổi lần thì hiện lại sản phẩm và kg đã nhập. Lưu trong `coi_tron_mau` phần tử `{ loai: 'lan_coi', items: [{ lan, ma_sp, ten_sp, trong_luong_coi, so_lan_tron }] }` (không hiện ở danh sách cối mẫu). Kg từng NVL vẫn nằm ở `bang_nvl.lan`. NVL chung (có ở nhiều sản phẩm trong phiếu trộn) xếp trên, NVL riêng xếp dưới. Mục 2 chia hai cột: trái chọn nhiều lệnh, phải chọn nhiều phiếu trộn định mức của các lệnh đó (`tyLeTron.ts`, khóa = id phiếu; chọn phiếu là lấy mọi sản phẩm trong phiếu). Chọn lệnh thì tự chọn hết phiếu của lệnh đó. Lệnh chưa có phiếu thì cùng ô đó liệt kê thêm các phiếu định mức cùng máy, bắt chọn thêm hoặc bấm `dùng phiếu đang chọn`; phiếu chọn thêm gắn cho mọi lệnh chưa có phiếu cùng máy (`doiPhieu`) (máy ở mục 1, trống thì máy của lệnh; so theo mã máy vì phiếu ghi lẫn mã và tên; máy không có phiếu nào thì vẫn cho lưu) (`ganPhieuChoLenh`: khối lưu trong `coi_tron_mau` mang mã lệnh đó, không sửa phiếu gốc), chưa chọn thì không lưu được. Cối mẫu và NVL chỉ lấy theo phiếu đã chọn. Bỏ lệnh thì bỏ luôn phiếu chỉ thuộc lệnh đó. Mở sổ cũ lấy phiếu từ `coi_tron_mau` đã lưu, phiếu đã xóa thì giữ khối đã lưu. Tồn cuối ca làm tròn 1 số thập phân. Phiếu giao ca: cột tên in `ten_nvl_sx`, thiếu thì `ten_nvl`; mục Sự cố chọn trong 9 mục chuẩn, nhập số lần, số giờ = lần × giờ/lần và giảm trừ kg = lần × kg/lần (làm tròn 1 số lẻ), lưu `ghi_chu` dạng `{tên} — {lần} lần — {giờ} giờ — {kg} kg` (bỏ vế bằng 0), phiếu cũ chỉ có giờ vẫn đọc được.
- **Bảng 2 Sản phẩm:** người dùng thêm dòng, gợi ý SP từ lệnh đã chọn. Cột Lệnh SX để biết SP thuộc lệnh nào. Trường: lệnh SX, tên hàng, số lượng, định mức, trọng lượng, ghi chú + **snapshot quy đổi 1 SP** (`san_pham_id, kg_1_sp, m2_1_sp, m_dai_1_sp, nguon_quy_doi` trong `bang_san_pham` — tự fill từ `lenh_sx.san_pham[]`: `kg_1_sp` lấy trực tiếp, `m2/m_dai` là tổng cả dòng nên chia cho SL đặt; sửa tay 1 chỉ số → `nguon_quy_doi='tay'`; mỗi lần đổi SL hoặc KG/1 SP thì tính lại `SL × KG/1 SP` (gõ thêm chữ số vẫn cập nhật, xóa hết SL thì xóa Trọng lượng)). Server `parseSoTronBody` pass-through `bang_san_pham` nguyên mảng nên không cần sửa backend; `PhieuGiaoCaModal` giữ nguyên các key này khi lưu phiếu giao ca.
- **Bảng 3 Hàng lỗi hỏng:** tên lỗi + số lượng (kg).
- **Bảng nguyên liệu:** trên tờ thêm/sửa, mỗi dòng NVL có **Định mức vật tư** và **SỬ DỤNG**. **Nhựa bàn giao ca sau** hiện cuối tờ (sau sản phẩm và hàng lỗi): Loại nhựa, **Tồn đầu ca**, **Lấy kho** (`lay_trong_kho`), **Tổng SD**, **Tồn cuối**. Một nhựa một dòng cho cả ca, không tách theo sản phẩm. Tồn đầu ca fill khi bấm **Đồng bộ** ở dòng Máy-Ca (đúng ngày + ca + máy, không tự lùi). `tồn_cuối = Lấy kho + Tồn đầu ca − Tổng SD`, làm tròn 1 số. Tên sản xuất ở trên, cỡ 16px màu đen; mã tổng một dòng 14px ở dưới. Không đưa NVL phụ vào bảng.
- **Phiếu giao ca (Nhật ký sản xuất):** Thao tác in phiếu giao ca trực tiếp từ danh sách (`/danh-sach-so-tron`) hoặc panel (`/so-tron`). Số trên xem trước hiện đủ, cỡ 16px màu đen. Bản in A4 dọc: cột 2 trang vật tư là «Tên vật tư». Trang thành phẩm in cột Mã TP để trống. Cột lần trang vật tư không có số thì bỏ khỏi bản in (giữ đúng số lần còn lại, ví dụ chỉ Lần 1 và Lần 3). Nội dung Sự cố sản xuất căn sát lề trái. Tiêu đề bảng 14px, cột Lần ghi «Lần» trên và số dưới; ô số 14px căn giữa một hàng; tên vật tư 16px xuống dòng. Viền bảng 0.5pt. Trang vật tư không tách riêng một trang chỉ có dòng tổng. Dòng Giao ca và Tổng sử dụng nằm cuối trang vật tư. Dòng trống chỉ chèn trong trang đang có số liệu; nếu dòng tổng còn đủ chỗ thì không tạo trang mới. Bốn chữ ký cao 5 cm nằm cuối trang thành phẩm. Số trên ô nhập sổ trộn / xem trước: phần nghìn `,`, thập phân `.`, cho phép tới 3 chữ số khi gõ (ví dụ `7.125`); không làm tròn mỗi lần gõ. Bản in phiếu giao ca vẫn làm tròn 1 chữ số (ví dụ `1,234.6`). Cỡ 13px, một dòng, không tràn sang cột bên. NVL phụ không đưa vào bảng nguyên liệu. Mã VT (tiêu đề và mã trong ô) cỡ 12px, xuống dòng trong ô, không tràn sang cột bên. Bản in và xem trước phiếu giao ca có cột Mã TP để trống. Tiêu đề trang vật tư: Định mức vật tư, Tồn đầu ca, Lấy kho, SỬ DỤNG, Tổng SD, Tồn cuối. Khổ in A4 dọc; mọi chữ xuống dòng, không có dấu ba chấm. Thiết kế chuẩn 2 trang theo form thực tế (ảnh 1: Vật tư, ảnh 2: Thành phẩm/Lỗi/Sự cố/Chữ ký), cho phép xem & sửa trước khi in, nút Lưu, Lưu & In, In. **Thành phẩm và hàng lỗi trên xem trước phiếu giao ca:** trưởng ca và trưởng phòng phân xưởng sửa số (định mức, lần 1–3, tổng nhập, tổng TL, tên lỗi, số lượng), không thêm dòng sản phẩm. Tên thành phẩm chỉ xem; rê chuột vào tên bị cắt thì hiện đủ tên. Cột Mã TP vẫn in nhưng để trống. Bấm Lưu hoặc Lưu & In thì ghi vào sổ. Đổi tổng nhập thì tính lại tổng TL theo KG/1 SP đã lưu. Tổ trộn chỉ xem hai bảng này. Cột **Định mức vật tư** = Tổng trọng lượng kg của từng NVL trên phiếu trộn định mức của lệnh SX (NVL chính lấy `tong_khoi_luong`, fallback `% Tổng SL × tổng trọng lượng SP`; NVL phụ lấy `tong_khoi_luong`; nhiều bản tỷ lệ chỉ lấy bản mới nhất). NVL phụ không thêm vào danh sách in/xem. Font xem phiếu: Times New Roman. Trang in A4 dọc: mọi chữ xuống dòng hết, không cắt bằng dấu ba chấm; phần chưa kín trang thì chèn ô trống cho đủ trang. Bốn chữ ký ưu tiên chân trang 2 và luôn nằm cùng một trang — nếu II tràn thì cả khối ký chuyển sang trang sau. Cột Màng trên sổ trộn chỉ hiển thị (tự tra), không chọn/sửa tay. Tồn đầu ca / Lấy kho trên bảng nguyên liệu: phiếu đã lưu không bị effect xuất kho/ca trước ghi đè số đã có, nhưng dòng Lấy kho còn trống thì tự lấy từ phiếu xuất đúng ngày + máy + ca; nút **Cập nhật lại từ phiếu xuất kho** ở bảng Nhựa bàn giao ca sau thay cả số đã có (`layKho.ts`); xem trước/in phiếu giao ca từ danh sách cũng tự điền dòng Lấy kho còn trống (`loadXuatKho`), trừ ca đã chốt; giữ dòng đã lưu dù không còn trong cối mẫu.

## Quy ước UI bắt buộc (không được tái phạm)

- **CHỈ có nút `In phiếu giao ca` — đã BỎ nút `In A4` (theo yêu cầu), không tự ý thêm lại:**
  - Form nhập (`SoTronPanel` tab form, chân trang): chỉ `Lưu/Cập nhật` + `In phiếu giao ca` (dựng snapshot `SoTronSavedReport` → `PhieuGiaoCaModal` → `printPhieuGiaoCaSlip`, 2 trang A4 dọc) + `Phiếu mới`.
  - Từng dòng danh sách (tab Danh sách trong panel + `SoTronListView` ở `/danh-sach-so-tron`): chỉ `In phiếu giao ca` (→ `setPreviewPhieuGiaoCaReport`/`setSelectedPhieuGiaoCa`) + `Sửa` + `Xóa`.
- **Cột Thao tác KHÔNG dùng menu three-dots:** dùng `SoTronRowActions` — 4 nút inline `In A4` / `In phiếu giao ca` / `Sửa` / `Xóa`, `flex flex-wrap justify-end gap-1.5` + `whitespace-nowrap`; bảng `min-w-[980px]`, cột Thao tác `w-[300px]` để không chen lấn.
- **Bộ lọc danh sách:** hai ô `Từ ngày:` / `Đến ngày:` (`OChonKhoangNgay`, dùng `SoTronDatePicker`), mặc định từ ngày 1 của tháng hiện tại đến hôm nay, vào trang là hiện luôn. Hook `useSoTronTheoKhoang` tải `/api/so-tron?tu_ngay&den_ngay&limit=1000` mỗi khi đổi khoảng hoặc mở lại tab Danh sách; tách khỏi `savedReports` (100 phiếu mới nhất, dùng cho form). Quy tắc đổi ngày ở `khoangNgay.ts`: xóa một ô thì ô đó về mặc định, chọn ngược thì đầu còn lại đi theo ngày vừa chọn. Lọc thêm theo Máy/Ca ngay trên kết quả. **Không dùng 3 ô Ngày/Tháng/Năm rời** (`VnDatePicker`). **Không có ô Tìm từ khóa**. Nút `Xóa bộ lọc` chỉ xóa Máy/Ca (giữ khoảng ngày).
- **Danh sách tải nền:** `SoTronListView` tải danh sách bằng `useSoTronTheoKhoang`, còn danh mục máy/ca tải riêng trong `load()` (lỗi danh mục không được làm trắng trang).

## Chống kẹt cache khi đổi UI (đã từng khiến nút `In A4` không hiện dù code đã có)

- Nguyên nhân đã gặp: `public/sw.js` cache-first mọi request + `VERSION` cứng → trình duyệt giữ `index.html`/bundle cũ mãi, người dùng không thấy nút mới.
- Quy tắc: `sw.js` dùng network-first cho navigation (`req.mode === 'navigate'`) để `index.html` luôn mới (bundle JS/CSS có hash nên cache-first vẫn an toàn); **mỗi bản build có đổi giao diện phải đổi `VERSION`** trong `public/sw.js` để xóa cache cũ.
- Sau build (`npm run build`), kiểm tra `dist/assets/*.js` mới nhất có chứa chuỗi UI mới (vd đếm `In A4`) và `dist/sw.js` đã lên VERSION mới; dặn người dùng hard-reload (Ctrl+F5) 1–2 lần nếu vẫn thấy giao diện cũ.

## Cập nhật 10/2026 (sổ trộn công nhân)

- Số trong ô tờ giấy + modal lên `16px`; tên SP hiển thị bôi vàng `bg-yellow-200` **chỉ màn hình** (bản in giữ trắng-đen).
- Mỗi dòng Lần có nút `Xem` (scroll tới đúng khối NVL của SP) + ô `Bội số` (`Cối thực tế = Bội số × Định lượng cối mẫu`, lưu trong `coi_tron_mau.lan_coi[].boi_so`) + nút `Lưu` (upsert 1 cối vào `phieu_tron_thuc_te` theo `dinh_muc_id` của block cối mẫu, lần sau update đúng phiếu; `CoiMauItem.dinh_muc_id` lấy từ `bang_tron_vat_tu_dinh_muc.id`).
- Tổng NVL từng Lần: strip dưới cụm Lần + dòng `Tổng NVL` cuối mỗi khối SP.
- Ghi chú SP từ phiếu định mức (`block.ghi_chu`) hiện dưới tên vàng.
- Bảng Thành phẩm tờ giấy còn 8 cột: Mã SP | Tên Hàng Hóa (chỉ tên, bản ghi cũ `"Mã — Tên"` tự tách lúc mở) | M dài/1 tấm | Màng | SL | TL ĐM/tấm | Trọng lượng | Ghi chú. Snapshot `kg/m2/m dài + ma_lenh_sx` vẫn giữ ngầm để tự tính Trọng lượng và lưu DB.
- `so_tron.giao_ca_note` (migration `supabase-so-tron-giao-ca-note.sql`, pass-through `parseSoTronBody`, thuộc `HEADER_FIELDS` + nhánh `thanh_pham` trong `applySoTronScopes`): Giao ca = tổng tồn cuối. Tồn cuối từng dòng = Tồn đầu ca + Lấy kho − Tổng SD (làm tròn 1 số). Sổ trộn và phiếu giao ca tính lại khi đổi số; sửa tay ô Giao ca thì giữ đến lần đổi số kế tiếp. Có in.
- Sự cố: nút cũ → `Thêm sự cố cố định` (9 mẫu); thêm nút `Thêm sự cố` tự do (Ghi chú + Từ giờ → Đến giờ + Tổng giờ tự tính, sửa được; lưu chung `ghi_chu` dòng `Tự do — ...`, đọc được bản ghi cũ).
- Ca trước/sau logic chỉ xem/sửa ở `/cai-dat`; tờ giấy có dòng hint + link sang Cài đặt.

## Cập nhật 10/2026 đợt 2

- Nút `Lưu Ln` nằm dưới strip `Tổng NVL Ln` (không còn trên dòng Lần).
- Cối trộn mẫu thu gọn mặc định ẩn (nút Hiện/Ẩn, giữ cảnh báo lệnh thiếu định mức); Danh sách NVL thu gọn mặc định hiện.
- Giao diện trưởng ca (`canSeeThanhPham && !canVatTu`): ẩn toàn bộ khối Lần trộn + DS NVL; giữ SP/Hàng lỗi/Sự cố/Nhựa bàn giao. Khối `Sự cố sản xuất` sửa trực tiếp trên form chính (parse/compose `ghi_chu` giống modal, dùng chung `suCoGiaoCa.ts`).
- Xả cối: ô `Xả cối (kg)` từng Lần (`lan_coi[].xa_coi`), bấm `Xác nhận xả` tự trừ vào Cối thực tế (≥ cối thì báo lỗi, xong xóa về trống).
- Khối `Thành phẩm còn phải sản xuất` đã ẩn khỏi tờ sổ trộn. `sanXuatConLai.ts` nay dùng để ẩn lệnh đã sản xuất xong khỏi ô chọn Lệnh SX: `trang_thai` = Hoàn thành, hoặc mọi dòng SP của lệnh đủ SL đặt theo các sổ trộn đã lưu (100 sổ gần nhất, không tính sổ đang mở). Có nút Hiện lại; lệnh đang chọn không bị ẩn.
- Tờ sổ trộn chia 5 tab (`TAB_SO_TRON`): Tỷ lệ trộn, Sản phẩm, Hàng lỗi hỏng, Sự cố sản xuất, Nhựa bàn giao ca sau. Tab ẩn bằng CSS nên không mất số đang nhập. Ghi chú, Cập nhật, Chốt ca, In phiếu, Phiếu mới nằm ngoài tab.
- Danh sách lần trộn là bảng; Xem, Xả cối, Thêm, Bỏ nằm trong `RowActionsMenu`.
- **Đồng bộ** (`dongBoTon.ts`): NVL chính còn phải sản xuất` đã ẩn khỏi tờ sổ trộn. `sanXuatConLai.ts` nay dùng để ẩn lệnh đã sản xuất xong khỏi ô chọn Lệnh SX: `trang_thai` = Hoàn thành, hoặc mọi dòng SP của lệnh đủ SL đặt theo các sổ trộn đã lưu (100 sổ gần nhất, không tính sổ đang mở). Có nút Hiện lại; lệnh đang chọn không bị ẩn.
- Tờ sổ trộn chia 5 tab (`TAB_SO_TRON`): Tỷ lệ trộn, Sản phẩm, Hàng lỗi hỏng, Sự cố sản xuất, Nhựa bàn giao ca sau. Tab ẩn bằng CSS nên không mất số đang nhập. Ghi chú, Cập nhật, Chốt ca, In phiếu, Phiếu mới nằm ngoài tab.
- Danh sách lần trộn là bảng; nút Xem, Xả cối, Thêm, Bỏ nằm trong `RowActionsMenu`.
- **Đồng bộ** (`dongBoTon.ts`): NVL chính còn tồn ở ca đã chọn mà phiếu chưa có thì thêm dòng vào Nhựa bàn giao ca sau. Đồng bộ sang ca khác thì bỏ số của lần đồng bộ trước.
- Nút **Thêm NVL** ở Nhựa bàn giao ca sau: chọn theo tên sản xuất, chỉ mã tổng MN03, MN04, MN06 (`maHat.ts`; sản xuất tự nhập khi kho chưa kịp xuất), trùng tên chỉ hiện một dòng. Lưu `bang_ban_giao[].them_tay = true` để NVL phụ không bị lọc bỏ.
- Ô chọn NVL (Thêm NVL, Thêm NVL chính) và cột Loại nhựa hiện `mã tổng · tên sản xuất`, không hiện mã con.
- Nút **Thêm tồn ca trên phễu**: một dòng `Tồn trên phễu giao ca` nằm trong danh sách NVL, trên dòng Giao ca, nhập tay (kg) ở cột Tồn cuối, lưu ở `ton_pheu` của mục `lan_coi` trong `coi_tron_mau`, in cạnh Giao ca; không cộng vào Giao ca, không đồng bộ sang ca sau.
- `bang_nvl[].gan_sp`: các khối tỷ lệ mà NVL được thêm tay vào, cộng thêm vào khối vốn có NVL đó.
- Bảng Hàng lỗi hỏng nằm dưới bảng Sản phẩm (không còn cạnh phải).
- Sự cố tự do nhập được `Giảm trừ kg` (`giam_tru_kg`), lưu cuối dòng `Tự do — … — {giờ} giờ — {kg} kg` trong `ghi_chu`, cộng vào Tổng và có in. Sự cố cố định vẫn tính theo số lần.

## Cập nhật 12/2026 (tẩy lồng)

- Mỗi Lần có ô tick `Tẩy lồng` cạnh ô Sản phẩm: chọn sản phẩm rồi tick (`lan_coi[].tay_long = true`, lưu kèm SP, không lưu bội số/cối; sổ cũ có thể không có SP). Bỏ tick thì trả lại bội số/cối trước đó nếu chưa tải lại trang. Dòng Lần và cột Ln trong bảng NVL nền vàng; dòng chỉ còn nút `Xem` (chạy tới cột của lần đó) và `Bỏ` (xóa cả kg của lần đó, từ dòng thứ hai), trừ khi mọi dòng đều tẩy lồng thì dòng cuối giữ `Thêm`. Cột tẩy lồng chỉ hiện ở khối của SP đã chọn; chưa chọn SP thì hiện ở mọi khối SP. Bảng `NVL xuất từ kho nhưng không có trong tỷ lệ` không có cột Lần; muốn nhập kg thì chọn NVL đó ở ô `Thêm NVL chính` của SP, dòng sẽ chuyển sang bảng SP. Kg nhập tay. Lần thêm sau tẩy lồng lấy SP của lần trộn gần nhất phía trên.
- Phiếu giao ca (bản in + xem trước) ghi `TN` phía trên số kg NVL ở cột lần tẩy lồng, ô trống thì không ghi (`lanTayLong.ts` → `PhieuGiaoCaInput.lanTayLong`).

- Cột **Tổng sử dụng** cuối các lần ở mỗi bảng SP (`tongSuDung.ts`): tự cộng các lần, gõ vào để sửa, xóa trống thì tự tính lại; đổi kg hoặc sản phẩm một lần của dòng đó cũng tính lại. Số sửa tay lưu ở `bang_nvl[].tong_tay` ({goc, chenh}), `bang_nvl[].tong` và `tong_su_dung` là số cuối cùng, dùng cho tồn cuối, giao ca, phiếu in.

## Cập nhật 10/2026 đợt 3

- Nút `Lưu Ln` nằm ở dòng cuối (footer) của từng khối NVL, dưới ô tổng từng Lần. Biến `createdSoTronId` trống thì POST tạo sổ trộn và giữ `id` trả về; có id thì PUT cập nhật đúng phiếu đó. Không tải lại trang, không bắt chọn sản phẩm hay phiếu định mức.
- Accordion từng khối: Cối trộn mẫu bấm mở từng SP (mặc định ẩn hết, có Mở tất cả/Thu gọn); khối NVL bấm thu gọn từng SP (mặc định mở hết, nút `Xem` tự mở khối đang gấp rồi scroll tới).
- Bảng Thành phẩm có lại cột `Mã lệnh` (select theo lệnh đã chọn) đầu tiên. Chọn Mã lệnh thì gợi ý Mã SP/Tên ở dòng đó chỉ hiện SP thuộc lệnh đó; lệnh chưa có dòng SP (hoặc mã lệnh lệch) thì hiện tất cả để vẫn chọn được; dòng mới khi 1 lệnh thì gán sẵn lệnh, nhiều lệnh thì để trống. Fill trùng mã ở nhiều lệnh thì ưu tiên đúng lệnh của dòng.

## Cập nhật 10/2026 đợt 4 (phân quyền + giờ 24h)

- Trưởng ca (không kiêm trộn): form ẩn khối Lần + DS NVL; xem/sửa/xóa SP, Hàng lỗi, Sự cố, Nhựa bàn giao (bàn giao đổi scope `vat-tu → thanh-pham` trên form + server `applySoTronScopes` cho `thanh_pham` ghi `bang_ban_giao/tong_nhap_nvl`).
- Tổ trộn / NV PX: modal giao ca chỉ hiện Trang 1 (ẩn Trang 2 = SP + lỗi + sự cố, bản in cũng lọc); form chính đã ẩn SP + sự cố từ trước.
- Giờ sự cố tự do dùng `SuCoTimeInput`: chọn giờ 00–23 và phút, không gõ tay. Lưu `HH:MM`. Chung cho form chính và modal phiếu giao ca.
- Xả cối: nút `Xả cối` từng Lần mở popup nhập kg xả → `Xác nhận xả`: `Cối thực tế = Cối hiện tại − xả`, bỏ bội số, tự tính lại NVL lần đó (xả ≥ cối thì chặn).

## Liên kết

`lenh_sx`, `bang_tron_vat_tu_dinh_muc`, `phan_cong_nhan_su_chi_tiet`, `danh_sach_may`, `cai_dat_thoi_gian`
- Bảng Nhựa bàn giao ca sau: dòng thêm bằng nút `Thêm NVL` (`them_tay`) sửa được cả 4 ô. Tổng SD / Tồn cuối gõ tay lưu vào `tong_su_dung` / `ton_cuoi_ca` kèm cờ `sd_tay` / `cuoi_tay`, tính vào Giao ca, Tổng sử dụng và tồn ca sau; xóa trống thì tự tính lại (`banGiaoTay.ts`). Dòng `Tồn trên phễu giao ca` nhập tay cả 4 ô (`ton_pheu_dau`, `ton_pheu_kho`, `ton_pheu_sd`, `ton_pheu` trên mục `lan_coi`), không tự tính, không vào Giao ca.
- Cột **Trả lại kho** ở Nhựa bàn giao ca sau (`src/utils/soTronTraKho.ts`): lấy `tra_kho` (số kho đã xác nhận, GET gắn vào). Hiện, Giao ca và bản in: Tồn cuối = Tồn đầu + Lấy kho − Tổng SD − Trả lại kho. `bang_ban_giao[].ton_cuoi_ca` vẫn **lưu số trước khi trả**, vì ca sau, form trả kho và Thống kê NVL tự trừ.
