# phieu_nhap_xuat_tong_hop

**Mã phiếu NVL:** migration `supabase-nvl-slip-number.sql` cấp `NKVT-YYYYMM-NNN` / `XKVT-YYYYMM-NNN` theo tháng ngày phiếu, số tăng riêng theo loại; dùng chung cho phiếu tổng hợp và các dòng nhập/xuất kho NVL. Thành phẩm giữ bộ mã PNTP/PXTP riêng. **Một phiếu chỉ lấy một số** (`slipLegCode` trong `slipRevision.ts`): kho thứ 2 trở đi mang `-2`, `-3`; vế đối ứng (vd. trừ tồn máy khi nhập lại) mang `-DU`; phiếu đảo khi hủy mang `<mã>-HUY`; hai vế chuyển kho NVL mang `CK-…-X` / `CK-…-N`. Số được cấp ngay trong transaction ghi phiếu nên ghi lỗi thì bộ đếm tự lùi lại. Phiếu cũ giữ nguyên mã. Vế máy (`isMachineOnlySlipRow`: có `may`, không `ten_kho`) có `id_danh_muc` nhưng không được tính vào tồn kho, lô nhập hay lịch sử kho.

**Transaction:** mọi lần ghi / sửa / hủy / xóa phiếu tổng hợp, phiếu nhập kho, phiếu xuất kho, hoàn thành / hủy chuyển kho và đổi ca hàng loạt đều gom thao tác vào `SlipTransaction` (`slipTransaction.ts`) rồi gọi một lần hàm SQL `ghi_phieu_kho_transaction` (`supabase-phieu-kho-transaction.sql`, **bắt buộc chạy trước khi deploy**): ghi đủ hoặc không ghi gì. Không ghi thẳng các bảng phiếu bằng `supabase.from(...).insert`. Màn hình gửi `request_key`; gửi lại cùng khóa thì trả phiếu đã ghi, không ghi trùng. `updated_at` đổi giữa chừng → 409. Việc kiểm tồn vẫn đọc trước khi vào transaction. Test SQL: `tests/integration/phieuKhoTransactionSql.mjs`.

**Mã hiển thị:** form, cửa sổ xem, bản in và thông báo lỗi hiện mã tổng (`kho_nvl.ma_nhom`) + tên sản xuất, không hiện mã con; các loại NVL chung mã tổng vẫn là dòng riêng. Quy tắc và component dùng chung: [kho_nvl.md](./kho_nvl.md). Thông báo lỗi server dùng `nvlLabel` (`src/utils/nvlServerLabel.ts`, dạng `mã tổng · tên sản xuất`). Bản in xét từng dòng (`isNvl` trong `printSlips.ts`), không dựa vào `warehouseKind` của cả phiếu.

**Tên NVL:** chứng từ chỉ lưu mã + tên sản xuất; JSON giữ `material_id`/`loai_danh_muc`, bỏ `ten_hang` với NVL. Lưới phiếu nhập chỉ có cột **Tên sản xuất** (không cột Tên), thêm **Diễn giải** theo dòng dạng textarea 3 dòng; với nhập NCC có thể thêm NVL vào danh mục ngay trong form. Migration/khôi phục: `docs/nvl-document-production-name.md`.

| | |
|---|---|
| **Bảng** | `phieu_nhap_xuat_tong_hop` |
| **Tab** | Form `phieu-nhap-xuat-tong-hop` → `/phieu-nhap-xuat-tong-hop`. Danh sách → `/danh-sach-phieu-nhap-xuat-tong-hop`. Hướng dẫn → `/huong-dan-nhap-nvl`. Theo dõi đợt–máy → `/nvl-theo-dot-may`. Mô phỏng nguồn → `/nvl-mo-phong` |
| **SQL** | `supabase-phieu-nhap-xuat-tong-hop.sql`, `supabase-nhap-kho-ma-may.sql` (`nhap_kho.ma_may`), `supabase-phieu-chi-phi-kem-theo.sql`, `supabase-phieu-nhap-xuat-tong-hop-dot-phan-xuong.sql` (`dot_san_xuat_id`, `dot_so`, `phan_xuong`, `phieu_xuat_goc_id`, `phieu_xuat_goc_ma`) |
| **Recipes** | `src/features/xuat-nhap-tong-hop/nvlProcessRecipes.ts` — 7 quy trình bán tự động (băm, tạo hạt, trộn màu, mua ngoài, xuất SX, nhập lại, phế) |

## API

| Method | Path | Ghi chú |
|--------|------|---------|
| GET/POST | `/api/xuat-nhap-tong-hop` | Header + ghi vế `phieu_nhap_kho` / `phieu_xuat_kho`. Vế NVL có kho ghi `id_danh_muc` + `loai_danh_muc = kho_nvl`. Kiểm tồn phiếu nhiều dòng gom mã theo nguồn và đọc theo lô; các dòng cùng nguồn/đích insert một lượt. POST dùng `createSlip`, cũng được xác nhận trả kho gọi (`yeu_cau_tra_kho.md`). |
| PUT | `/api/xuat-nhap-tong-hop/:id` | Sửa header, ghi lại vế với số phiếu và id lô cũ, snapshot `phieu_xuat_nhap_kho_lich_su`. Tồn nguồn được so sau khi hoàn số cũ của chính phiếu |
| POST | `/api/xuat-nhap-tong-hop/:id/huy` | Phiếu đảo, không xóa vế lẻ |
| DELETE | `/api/xuat-nhap-tong-hop/:id` | Xóa vĩnh viễn header + các mã `ma_phieu_nhap` / `ma_phieu_xuat` / phiếu đảo liên quan, lưu snapshot vào lịch sử |
| GET | `/api/xuat-nhap-tong-hop/ton` | Tồn dòng theo kho hoặc máy |
| POST | `/api/xuat-nhap-tong-hop/ton-danh-sach` | Tồn theo lô mã NVL trong kho, dùng để chỉ gợi ý vật liệu còn tồn |
| GET | `/api/ton-may?ma_may=` | Tồn NVL máy, đối chiếu `so_tron` / `bao_cao_may_nvl_ton` |
| POST | `/api/xuat-nhap-tong-hop/ma-moi` | Thêm mã NVL hoặc dòng `nhap_kho` (nhánh NVL bắt buộc `ten_kho` kho NVL đã có trong quản lý kho, lưu `ten_nvl_sx` + `phan_loai` + `loai_kho` theo unique `ma+ten+ten_sx+kho`; trùng unique trả dòng đang sống thay vì 500) |

## Frontend

`src/features/xuat-nhap-tong-hop/index.tsx` — `TongHopPanel` (form + **wizard quy trình**). `NvlDotMayPanel.tsx` — theo dõi xuất/nhập lại/phế theo đợt–máy–loại SX. `MoPhongNvlPanel.tsx` — trang mô phỏng nguồn dữ liệu mẫu. `list.tsx` — danh sách (+ cột Loại SX). `huong-dan-nhap-nvl` — hướng dẫn 7 quy trình. **Ca không bắt buộc**. **In đúng 1 phiếu** (`printSlips.ts`).

**Loại sản xuất:** UI label «Loại sản xuất» (Đặc/Sóng/Rỗng/Nẹp), lưu cột `phan_xuong`. Không tạo mới «Xuất/Nhập theo phân xưởng» — dùng «Xuất theo máy» + Loại SX (phân biệt Máy Sóng 1 chạy đặc/sóng). Phiếu cũ PX vẫn đọc được.

**Wizard bán tự động:** chọn quy trình + bước → prefill `loai_nhap`/`loai_xuat`, mã, kho; user sửa rồi lưu từng phiếu. Nhập thành phẩm từ máy tạo hạt và từ máy băm là hai loại riêng; phiếu lịch sử vẫn giữ nhãn cũ. Nhập lại: nút gợi ý kho từ phiếu xuất cùng đợt–máy. Từ tab Kiểm tra theo máy có thể mở phiếu nhập lại đã gắn NVL, ngày/ca/máy, Sổ trộn, kho cấp và giá; người dùng chọn loại nhập giữa/cuối đợt. Nhập phế: validate SX01→Kho PC, SX06→Kho NVL Chính.

Khi xuất theo PTĐM, sau khi chọn phiếu tỷ lệ trộn định mức có thể mở ngăn trượt bên phải để xem các sản phẩm của lệnh sản xuất liên kết, theo các trường in trên phiếu lệnh. NVL trùng theo mã + tên sản xuất được cộng khối lượng thành một dòng trước; sau đó chọn một đơn giá cho dòng đã gộp.

API tests: `tests/api/nvlWarehouseFlow.test.ts` (opt-in integration test, 10 mã × 4 đơn giá, đủ 7 loại xuất; mặc định hủy phiếu và xóa danh mục test, đặt thêm `NVL_API_TEST_KEEP_DATA=1` để giữ dữ liệu cho kiểm tra UI). Chạy bằng `NVL_API_BASE_URL=<test-api>`, `NVL_API_TEST_ALLOW_WRITES=1`, rồi `npx tsx --test tests/api/nvlWarehouseFlow.test.ts`.

## Lô tồn NVL (trừ lùi theo lô)

- `supabase-nvl-lo-ton-counter.sql`: cột `so_luong_da_xuat` + `so_luong_con` (sinh sẵn) trên `phieu_nhap_kho`/`phieu_xuat_nhap_kho`, trigger `trg_nvl_lo_ton` trên bảng xuất (cộng/trừ lô, chặn xuất vượt tồn có khóa dòng), view đối soát `v_nvl_lo_ton_lech`.
- `server.ts` `buildNvlInboundLots`: đường nhanh đọc cột counter; thiếu cột → `buildNvlInboundLotsByScan` (cách cũ).
- UI: `lotAllocation.ts` (FIFO + giá bình quân), dòng vắt nhiều lô được tách theo lô khi lưu (`splitLinesByLot`).

## Sửa / xóa phiếu và tồn

- Phần tính thuần: `slipRevision.ts`; test `tests/unit/slipRevision.test.ts` chạy route thật với database giả.
- Tồn đọc trực tiếp từ sổ phiếu nên sửa/xóa là tồn đổi theo. Từ chối (400) khi làm âm tồn kho/máy đã nhận hàng, hoặc khi lô của phiếu đã được phiếu khác xuất.
- Ghi lỗi giữa chừng thì các vế cũ được khôi phục nguyên id.
- Form Sửa giữ `material_id`, đơn giá lẻ và không tự gắn lô cho dòng đã lưu không có lô (`savedWithoutLot`).

## Quy ước phiếu xuất (kho vật tư)

- Ô `Người giao hàng` hiển thị `Người nhận hàng` ở mode xuất (nhập giữ nguyên); xem chi tiết tương tự (`ViewModal` theo `loai`).
- Lưới dòng xuất bỏ cột `Nhóm VTHH`, ẩn cột `Tồn đầu ca` (logic tồn + cảnh báo vượt tồn giữ nguyên).
- Cột **Giá** (nhập + xuất): dropdown từng lần nhập của mã NVL (`GET /api/phieu-xuat-kho/gia-nvl?ma_npl=` trả `lots[]` ngày + `ly_do`/`ghi_chu` + giá; `prices[]` gom theo giá vẫn giữ tương thích), chọn option chỉ điền đơn giá (`NvlPriceSelect` + `nvlPriceHistory.ts`); cùng mã khác giá/ngày/diễn giải hiện riêng; vẫn cho gõ tay giá mới.

## Quy ước

- **Đợt (1–10) chỉ theo dõi ở phiếu xuất NVL cho sản xuất** (xuất đến máy: «Xuất theo máy» / theo PTĐM / legacy PX; hàm `needsDotSo` trong `model.ts`). API từ chối phiếu xuất loại này thiếu đợt hợp lệ. **Phiếu nhập không có đợt** (UI ẩn ô Đợt, `dot_so` luôn `null` ở server); phế băm/phế cái, trả NCC, xuất khác cũng không cần đợt. Có loại **Xuất theo máy** để chọn máy đích trực tiếp, không cần PTĐM. Danh sách lọc theo đợt (chỉ phiếu xuất có đợt). «NVL theo đợt–máy»: xuất theo đợt, nhập lại/phế cộng theo ngày–máy–loại SX (phiếu nhập cũ có `dot_so` bị bỏ qua).

- Phiếu nhập: Nguồn Kho / Máy / NCC. Nhập lại / phế: máy nguồn + **Loại sản xuất** (không đợt). Gợi ý kho nhập từ phiếu xuất NVL SX gần nhất của cùng máy (+ Loại SX). Phế: SX01→Kho PC, SX06→Kho NVL Chính. Kho nhập chỉ Chính / Phụ / PC. Tên SX gõ + gợi ý (`revertOnBlurMismatch`).
- Kho NVL được chọn và lưu theo từng dòng phiếu nhập (`chi_tiet[].kho_dong`). Kho phía trên chỉ là mặc định cho **dòng thêm sau khi chọn**, không ghi đè dòng đã có; lần chọn đầu điền dòng trống ban đầu. Có thể chỉnh kho riêng từng dòng (kể cả khi nguồn là Kho); đổi kho trên dòng sẽ bỏ mã NVL/giá cũ để chọn lại đúng danh mục.
- Phiếu xuất (UI mới): tỷ lệ trộn, **theo máy**, trả NCC, phế băm/cái, khác — **không** tạo «Xuất theo phân xưởng». Xuất máy SX thường: đợt + ca + máy + Loại sản xuất; chuyển phế cho máy băm/tạo hạt không cần đợt hoặc Loại sản xuất. Lưới Xuất từ kho/máy; vật liệu nguồn kho chỉ hiện khi còn tồn, lô chọn lọc có số dư dương; ô tìm NVL hỗ trợ nhiều từ khóa ngăn cách bằng dấu phẩy. Phiếu cũ PX vẫn đọc.
- **Lô tồn khi xuất từ kho:** `GET /api/phieu-xuat-kho/lo-ton?ma_npl=&id_danh_muc=` khớp lô nhập theo mã **hoặc** `id_danh_muc` (danh mục đổi mã không làm mất lô); form `xuatNvlDetail.tsx` ưu tiên khớp theo `id_danh_muc`, lô cũ chưa gắn danh mục mới so kho + tên + tên SX. Khi không có lô giá, vẫn cho xuất trong giới hạn `kho_nvl.ton_dau_ky`; dòng xuất không gắn lô và giá vốn để trống/0, không tự suy đoán giá. Tồn đầu kỳ được cộng vào kiểm tra tồn khả dụng; khi đổi mã trong danh mục kho NVL, đồng bộ `ma_npl` các phiếu có `id_danh_muc` tương ứng (script mẫu: `scratch/sync-slip-ma-npl.mjs`).
- **Chỉ nhập từ NCC mới chọn lô. Đơn giá, thành tiền chỉ có ở nhập từ NCC và «Nhập lại từ máy cuối đợt» (không bắt buộc)** (`slipHasPrice` trong `model.ts`; form, cửa sổ xem, bản in đều theo cờ này). Phiếu khác ghi `don_gia = 0`; sửa phiếu cũ giữ giá đã lưu. 
- **Phiếu xuất: mỗi NVL (mã + tên SX) một dòng, không tách theo lô** ở cả `chi_tiet` lẫn `phieu_xuat_kho` (`mergeExportLines`, chạy khi lưu ở server và khi mở sửa). Dòng xuất mới để trống `id_dong_nhap_nguon`; tồn = tổng nhập − tổng xuất theo dòng danh mục (`stockOfMany`), tồn đầu danh mục chỉ cộng khi NVL chưa có phiếu «Tồn đầu». Báo cáo tồn theo đơn giá tự trừ nhập trước – xuất trước.
- **Nhập lại kho từ Sổ trộn:** dòng có `so_tron_id` hiện hai cột **SL tồn máy** (tự lấy, không sửa, lưu `chi_tiet[].sl_ton_may`) và **SL thực** (người nhập điền, là `so_luong` ghi sổ và tính tiền).
- **Nguồn nhập theo loại nhập:** chọn loại nhập lại / phế / thành phẩm từ máy → Nguồn = Máy; từ NCC → NCC (`defaultNguonLoaiForLoaiNhap` trong `model.ts`). Chọn Nguồn = Kho cho loại nhập SX bị chặn kèm thông báo rõ.
- Header lưu `nguoi_lap`, `nguoi_giao`, `dia_diem`, `ly_do`, `ghi_chu`. Ô trên form ghi vào `nguoi_giao`: phiếu nhập hiện **Người giao**, phiếu xuất hiện **Người nhận** (chọn nhân sự `trang_thai = Đang làm` mọi bộ phận hoặc gõ tên ngoài). Phiếu nhập có thêm ô **Người nhận** ghi cột `nguoi_nhan` (chạy `supabase-phieu-nhap-xuat-nguoi-nhan.sql`). `nguoi_lap` không còn ô chọn: phiếu mới tự lấy tài khoản đăng nhập, sửa phiếu cũ giữ nguyên. Chạy lại `supabase-phieu-nhap-xuat-tong-hop.sql` nếu thiếu 3 cột mới.
- Phiếu **xuất NVL SX**: bắt buộc ngày + đợt (1–10) + **Loại sản xuất** (cột `phan_xuong`). Phiếu nhập SX: ngày + Loại SX, không đợt. Xuất máy: tồn đầu ca **không bắt buộc** (để trống thì không gửi `ton_dau_ca`).
- Quy trình băm / tạo hạt / trộn màu / mua ngoài: **wizard bán tự động** (`nvlProcessRecipes.ts`) gợi ý mã/kho/loại phiếu; chuyển PC→Chính/Phụ qua menu Chuyển kho. Mỗi nhập tạo lô giá; xuất trừ đúng `id_dong_nhap_nguon`.
- Ảnh số cân: tạm ẩn (`SHOW_NVL_ACTUAL_WEIGHT_IMAGE = false`).
- **Ca không bắt buộc** trên phiếu nhập và xuất (header `ca` / `ca_list`); riêng **Nhập kho từ Nhà cung cấp** ẩn trường Ca và lưu ca rỗng. Nếu chọn nhiều ca ở loại phiếu khác thì phải cùng loại ca. Ca lấy mục `loai_cai_dat = Thời gian` trong `/cai-dat`. Nhập lại dùng ca đầu tiên (nếu có) để tham chiếu tồn cuối sổ trộn.
- `ten_kho` chỉ là tên kho. Máy ghi cột `may`. Row máy trên `nhap_kho`: `ma_may` có giá trị, `ten_kho=''`.
- Báo cáo kho cũ bỏ dòng `nhap_kho.ma_may` không rỗng.
- Không sửa `phieu_chuyen_kho`.
- Chi phí kèm theo **từng dòng**: nút «Chi phí» mở modal (`ChiPhiLineModal`) — chọn phiếu nhập + SL + giá theo phiếu, hoặc «Thêm chi phí khác». Lưu `chi_tiet[].chi_phi_kem_theo` (`ten`, `don_gia`, `thanh_tien`, tối đa 50 khoản). `thanh_tien` dòng hàng vẫn là SL × đơn giá. Mirror cột trên `phieu_nhap_kho` / `phieu_xuat_kho`.
- Bố cục phiếu nhập: «Loại sản xuất» nằm cùng hàng với «Nguồn nhập» (Nguồn nhập | Loại SX | Kho nhập mặc định); phiếu xuất giữ ở hàng đầu. Nhập–xuất–tồn theo Đặc/Sóng: xem tab Thống kê NVL (bộ lọc Loại sản xuất), manifest `thong_ke_nvl.md`.
- Báo vượt tồn khi gõ (nền đỏ, viền đỏ): `src/utils/nvlOverStock.ts`, dùng chung cho phiếu xuất tổng hợp, phiếu xuất kho, Chuyển kho, Sổ NVL.

## Tùy chỉnh giao diện (cột lưới dòng hàng)

Nút **Tùy chỉnh giao diện** (từ màn hình ≥768px) chọn cột ẩn/hiện, đổi tên, độ rộng, thứ tự, cố định cột. Dùng chung `src/features/_shared/slipColumns/` (`model.ts` tính thuần, `useSlipColumns` + `SlipGridRow`). Mỗi ô trong lưới khai báo `data-col="<khóa>"`, thêm cột mới phải thêm khóa ở cả tiêu đề, dòng và danh sách cột (lời gọi `useSlipColumns` trong `index.tsx` / `xuatNvlDetail.tsx`). Cấu hình lưu `localStorage` `slip_columns_v1:<tài khoản>:<loại phiếu>`, chưa lưu DB. Chưa tùy chỉnh thì giữ nguyên lưới gốc. Test: `tests/unit/slipColumns.test.ts`, `tests/e2e/slip-columns.spec.ts` (API giả).
