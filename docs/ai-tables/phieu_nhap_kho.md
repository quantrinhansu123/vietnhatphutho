# phieu_nhap_kho

| | |
|---|---|
| **Bảng** | `phieu_nhap_kho` (tách từ `phieu_xuat_nhap_kho`) |
| **Tab** | `warehouse-slip`, `warehouse-history` (dùng chung panel, lọc nhập) |
| **DB** | Chính — label `he-thong` |
| **SQL** | `supabase-phieu-nhap-kho.sql` + `supabase-phieu-nhap-xuat-split-backfill.sql` + `supabase-phieu-nhap-xuat-id-danh-muc.sql` (`id_danh_muc`, `loai_danh_muc`) + `supabase-phieu-nhap-kho-dot.sql` (`dot`) + `supabase-phieu-nhap-kho-nhan-vien-kinh-doanh.sql` (snapshot nhân viên kinh doanh dòng nhập TP) |

## API (`server.ts`)

| Method | Path | Ghi chú |
|--------|------|---------|
| GET | `/api/phieu-nhap-kho` | `handleWarehouseList` forced `nhap` |
| POST | `/api/phieu-nhap-kho` | `handleWarehouseCreate` forced `nhap` (ghi `nhap_kho` khi TP) |
| PUT | `/api/phieu-nhap-kho/:slipCode` | `handleWarehouseUpdate` forced `nhap`, cấm đổi loại |
| DELETE | `/api/phieu-nhap-kho/slip/:slipCode`, `/api/phieu-nhap-kho/:id` | Xóa xuyên bảng |
| GET | `/api/phieu-nhap-kho/gia-tb-nhap`, `/lo-ton`, `/:slipCode/lich-su` | Alias sub-endpoint |

## Frontend

`src/features/phieu-nhap-kho/api.ts` (client) — panel vẫn dùng `src/features/phieu-xuat-nhap-kho/index.tsx` qua facade `/api/phieu-xuat-nhap-kho` cho tới khi tách UI.

## Ghi chú tách bảng

- Backfill giữ nguyên `id` → đọc gộp dedupe theo `id` (`mergeWarehouseMovementRows`).
- Endpoint cũ `/api/phieu-xuat-nhap-kho` là facade đọc/ghi cả 2 bảng mới + bảng cũ.
- Dòng NVL ghi `id_danh_muc` = `kho_nvl.id` đang sống và `loai_danh_muc = kho_nvl`. Cùng hai cột dùng sau cho id thành phẩm. Không khóa ngoại.
- Phiếu nhập thành phẩm lưu **loại nhập** trên phiếu để phân loại/truy vết: **Nhập từ sản xuất** (bắt buộc có Đợt), Đại lý/Mua hàng, Bán trả lại KM/khác (bắt buộc có khách hàng và ghi chú trong cột `ghi_chu`; không lưu lý do vào `ly_do`), Điều chuyển, Điều chỉnh, Nhập khác. Phiếu xuất thành phẩm phân loại qua giá trị `ly_do`: Sản xuất, Mua trả lại, Bán hàng, Khuyến mại, Điều chuyển, Điều chỉnh, Xuất khác. Số lượng theo lệnh được lưu/hiển thị là định mức (`so_luong_chung_tu`); `so_luong` và `trong_luong_kg` là số lượng/trọng lượng thực tế dùng để cập nhật tồn.
- Nhập thành phẩm lấy nhân viên kinh doanh theo đơn hàng liên kết với lệnh SX (`don_hang.nhan_vien`), cho phép sửa trên từng dòng và lưu snapshot vào `phieu_nhap_kho.nhan_vien_kinh_doanh`; không dùng tên khách hàng thay cho nhân viên kinh doanh.
