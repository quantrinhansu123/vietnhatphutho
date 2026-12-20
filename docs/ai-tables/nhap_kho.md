# nhap_kho

| | |
|---|---|
| **Bảng** | `nhap_kho` |
| **Tab** | `/kho-hang` → mọi kho (sổ tồn chung SP + NVL, phân biệt `loai_kho` + `ten_kho`); ghi sau phiếu nhập (TP và NVL) |
| **SQL** | `supabase-nhap-kho.sql` + `supabase-nhap-kho-cat-le.sql` (7 cột thông số) + `supabase-nhap-kho-loai-kho.sql` (backfill `loai_kho`) + `supabase-nhap-kho-mo-ta-tem.sql` (`mo_ta_tem`) + `supabase-nhap-kho-ten-san-xuat.sql` (`ten_san_xuat` = tên NVL SX) + `supabase-nhap-kho-backfill-nvl.sql` (catalog NVL từ phiếu cũ) + `supabase-kho-cat-le-seed.sql` (20 SP Kho cắt lẻ, phiếu `PNK-CL-SEED` / `PXK-CL-SEED`) + `supabase-nhap-kho-ma-sp-cu.sql` (`ma_sp_cu`) |

## Vai trò

Sổ **tồn chung mọi loại hàng** (`ma_sp` = mã hàng — NVL thì `ma_sp = ma_npl`; `ten_sp` = tên hàng; `ten_san_xuat` = tên NVL SX, TP để trống), phân biệt kho bằng `loai_kho` (mã kho từ `quan_ly_kho.ma_kho`: TP `kho_thanh_pham` | cắt lẻ `kho_cat_le` | tái chế `kho_tai_che` | NVL `kho_nvl/kho_nvl_chinh/kho_nvl_phu/kho_pc`; mã cũ đọc tương thích).  
**Không** dùng bảng `ton_kho_thanh_pham` cho màn Kho hàng.

- Danh sách SP: gộp theo `ma_sp` + `ten_sp` + `ten_san_xuat` + `trong_luong_kg_mot_sp|so_m2_mot_sp|so_m_dai_mot_sp`. Cùng mã/tên nhưng khác tên sản xuất hoặc quy đổi là hai dòng.
- Tồn đầu / Nhập / Xuất / Tồn: tính từ phiếu `phieu_xuat_nhap_kho` (`loai_kho=san_pham`)
- **NVL kho-only (chốt):** phiếu nhập NVL và chuyển kho NVL **không ghi** `nhap_kho` nữa (dòng NVL cũ vẫn nằm đây để tra cứu legacy). Master NVL nằm ở `kho_nvl` (tự ensure theo unique `ma_npl+ten_npl+ten_nvl_sx`), tồn tính từ phiếu qua `GET /api/ton-kho-nvl`.

Cột: `ma_sp`, `ten_sp`, `don_vi`, `trong_luong_kg_mot_sp`, `so_m2_mot_sp`, `so_m_dai_mot_sp` (hệ số **1 SP**), `loai_kho` (không default), `ten_kho`, `ma_may`, `ten_may` (`supabase-nhap-kho-ma-may.sql`: row kho `ma_may` trống, row máy `ma_may` có giá trị và `ten_kho=''`), `mo_ta_tem`, `ma_sp_cu` (mã gốc của biến thể cắt lẻ — `ma_sp` dòng này là mã mới, dùng tổng hợp về sau; migration `supabase-nhap-kho-ma-sp-cu.sql`). Báo cáo kho bỏ dòng có `ma_may`.

SL và tổng kg / m² / mét dài của dòng phiếu nằm ở `phieu_xuat_nhap_kho`. `nhap_kho` không lưu `so_luong`, `trong_luong_kg`, `so_m2`, `so_m_dai`.

## `/kho-hang`: giao diện thống nhất (Miền + Kho NVL + Kho TP & kho khác)

`KHO_HANG_TAM_THOI_CHI_HAI_MIEN = false` (`src/features/kho-hang/index.tsx`). `/kho-hang` hiển thị 3 nhóm tab chuyển đổi trực tiếp:
- **Theo miền (`MienKhoHangPanel`):** `Miền Bắc` (`san_pham_mb`) / `Miền Nam` (`san_pham_mn`).
- **Kho NVL (`MaterialsInventoryPanel`):** `Kho NVL` (toàn bộ 4 kho lõi), `Kho NVL chính`, `Kho NVL phụ`, `Kho PC`.
- **Kho TP & kho khác (`ThanhPhamStockPanel` + `TpOpeningStockImportModal`):** toàn bộ kho còn lại từ `quan_ly_kho`. Tab **Dữ liệu** và **Thống kê** chỉ để ô tìm kiếm trên mặt bảng; nút mép phải mở ngăn tiêu chí từ phải sang trên mọi kích thước màn hình, gồm khoảng ngày ở trên cùng (dùng chung cho Dữ liệu và Thống kê), chế độ **Tổng hợp/Chi tiết** và đơn vị Tấm/Cuộn/kg/m dài/m². Đơn vị và cột phân loại chi tiết dùng chung lựa chọn. **Chi tiết** cho chọn các cột phân loại (mặc định chọn tất cả); bấm Xem áp dụng lựa chọn. Dữ liệu giữ riêng từng dòng sản phẩm/QR (không gộp, mã QR không hiển thị); cột mã và tên sản xuất được cố định khi cuộn ngang. Có ngày nhập gần nhất và nhân viên kinh doanh từ phiếu nhập thành phẩm; cột khách hàng chỉ hiển thị tên gắn với dòng nhập của nhân viên miền Trung (dựa trên khu vực nhân viên trong danh mục), và tìm kiếm cũng giới hạn theo điều kiện này. Phiếu mới có khách hàng cần cột `khach_hang` (migration `supabase-phieu-kho-khach-hang.sql`). Thống kê gộp mọi kho theo cặp **mã sản phẩm + tên sản xuất**. Chế độ **Tổng hợp** hiển thị ĐVT và đầu kỳ/nhập/xuất/tồn; **Chi tiết** giữ các nhóm phân loại số lượng/giá trị theo workbook. Nhóm giao dịch suy ra từ `loai_nhap_kho` / `ly_do`; dòng thiếu phân loại được xếp vào nhóm khác. Giá trị tồn đầu/cuối không có trong dữ liệu hiện tại. Chi tiết nhập/xuất hiển thị mã SP và tên sản xuất. Báo cáo tra danh mục theo cặp mã và tên bán hàng khi xác định được duy nhất một tên sản xuất. Logic phân loại & thứ tự nằm tại `src/features/kho-hang/warehouseTabs.ts`.
- **ĐVT kho thành phẩm:** `nhap_kho` lưu ĐVT theo từng lần nhập. Khi gộp các dòng danh mục trùng sản phẩm, dùng ĐVT ở dòng được lưu mới nhất; không để dòng lịch sử cũ ghi đè ĐVT mới. Trong bảng Kho thành phẩm, chọn **Xem phát sinh dòng này** ở dòng sản phẩm để xem các phiếu nhập/xuất gắn với đúng dòng đó trong kỳ; bấm số ở cột Nhập/Xuất mở đúng loại giao dịch. Modal lọc Tất cả/Nhập/Xuất, đặt Khách hàng ngay sau Ngày, hiển thị mã phiếu, luồng kho, số lượng/ĐVT, thành tiền và kg/m²/m dài nếu phiếu có dữ liệu; không có chế độ xem theo phiếu.

- **Danh mục:** `GET /api/san-pham?format=table&mien=Miền Bắc|Miền Nam` → đúng một bảng `san_pham_mb` / `san_pham_mn` (`sourceTables` trong response; UI từ chối nếu khác). Không fallback `san_pham`.
- **Phiếu:** `GET /api/kho-hang/phieu-san-pham?to=YYYY-MM-DD` (`server.ts`, ngay trước `/api/nhap-kho`) — chỉ đọc `phieu_nhap_kho` / `phieu_xuat_kho` (+ bảng cũ), phân trang 1000, lọc `loai_kho` thành phẩm. Không đọc `nhap_kho`/`san_pham`.
- **Ghép tồn** (`src/features/kho-hang/mienStock.ts`, test `tests/unit/khoHangMienStock.test.ts`): (1) `id_danh_muc` + `loai_danh_muc` ∈ `san_pham|san_pham_mb|san_pham_mn` = `id` danh mục; (2) `ma_sp + ten_sp + ten_san_xuat` (chuẩn hóa hoa/thường, khoảng trắng). **Không** dùng `ma_sp` đơn lẻ (DB 02/12/2026: MB 884 dòng/277 mã, MN 1716 dòng/612 mã; 4 mã trùng giữa hai miền). Phiếu thiếu `ten_san_xuat` chỉ ghép khi `ma_sp + ten_sp` ra đúng 1 sản phẩm trên cả hai miền. Khớp 0 hoặc >1 sản phẩm → không tính vào tồn, UI báo số dòng (`unmatched` / `ambiguous`).
- **Hiện trạng dữ liệu:** 67 dòng phiếu thành phẩm (Kho Sóng/Rỗng/Nẹp) đều là mã cũ không khớp danh mục MB/MN → tồn hiện 0 cho mọi SP, 67 dòng `unmatched`. Phiếu mới cần ghi `id_danh_muc` (id dòng `san_pham_mb|mn`, `loai_danh_muc='san_pham_mb|mn'`) hoặc đủ `ma_sp/ten_sp/ten_san_xuat` đúng danh mục.
- **Xác nhận 2 nguồn DB:** `node scratch/inspect-kho-mien.mjs` (đếm dòng, trùng `ma_sp`, trùng định danh, giao nhau giữa hai miền).

## API (`server.ts`)

| Method | Path | Ghi chú |
|--------|------|---------|
| GET | `/api/kho-hang/phieu-san-pham` | Dòng phiếu thành phẩm thô đến `to` cho 2 tab miền (xem mục trên) |
| GET | `/api/nhap-kho` | Không `from`/`to`: raw records. Có `from`+`to`: rows tồn kỳ (catalog `nhap_kho` + số liệu phiếu NX). `strictKho=1` + `ten_kho`: chỉ hàng đúng kho (lọc catalog theo `ten_kho` hoặc `loai_kho`, phiếu qua `ten_kho`) — `/kho-hang`, Lệnh cắt, Chuyển kho dùng |
| GET | `/api/ton-kho-thanh-pham` | Alias cũ → cùng `loadNhapKhoThanhPhamPeriodRows` (không đọc/ghi `ton_kho_thanh_pham`) |
| (ghi) | Sau `POST`/`PUT` phiếu nhập TP | `insertNhapKhoThanhPhamRows` — nếu payload có `maLenhSx`, đọc `lenh_sx.ma_don_hang` rồi JSON `don_hang.san_pham` để ghi `ten_goc`, `do_li`, `do_li_dm`, `do_day_m`, `do_dai_m`, `mang`, `hang_phe`, `ma_amis`, `mo_ta_tem` |

## Frontend

| File | Nội dung |
|------|----------|
| `src/features/kho-hang/ThanhPhamStockPanel.tsx` | Gọi `/api/nhap-kho?from=&to=` (Kho Đặc, Rỗng, Sóng, Nẹp, Thành phẩm, ...) |
| `src/features/kho-hang/index.tsx` | Giao diện `/kho-hang` thống nhất: tab Theo miền + Kho NVL + Kho TP & kho khác |
| `src/features/kho-hang/warehouseTabs.ts` | Pure helper phân loại kho (`isNvlWarehouseName`, `warehouseCatalogKind`), sắp xếp & quản lý nhóm tab `/kho-hang` |
| `src/features/kho-hang/MienKhoHangPanel.tsx` | Tab Miền Bắc / Miền Nam (danh mục `san_pham_mb`/`mn` + tồn từ phiếu) |
| `src/features/kho-hang/mienStock.ts` | `computeMienStock`, `matchMienMovement` (ghép tồn theo định danh ổn định) |
| `src/features/kho-hang/slipRoute.ts` | Pure helper suy diễn `Kho đi`, `Kho tới / Khách hàng` và tóm tắt luồng cho chi tiết phiếu |
| `src/features/kho-hang/SlipDetailRows.tsx` | Bảng chi tiết phiếu nhập/xuất (`SLIP_DETAIL_HEADERS`, `SlipRouteCells`, mở rộng dòng phiếu) |
| `src/features/phieu-xuat-nhap-kho/thanhPham.ts` | `aggregateNhapKhoProducts`, `mergeNhapKhoCatalogWithPeriodBalances` |
