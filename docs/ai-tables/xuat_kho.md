# xuat_kho

| | |
|---|---|
| **Bảng** | `xuat_kho` |
| **Tab** | `warehouse-slip` — ghi khi lưu phiếu **xuất** thành phẩm |
| **SQL** | `supabase-xuat-kho.sql` |

## Vai trò

Sổ sản phẩm xuất kho thành phẩm, **cùng cột** với `nhap_kho`. Một dòng sản phẩm trên phiếu xuất thành phẩm = một dòng `xuat_kho`. Số lượng, kg, m², m dài của chứng từ nằm ở `phieu_xuat_kho`.

`loai_kho` = `quan_ly_kho.ma_kho`. `ten_kho` = tên kho trên phiếu. Phiếu NVL không ghi bảng này.

## API

Ghi trong `insertXuatKhoThanhPhamRows` (`server.ts`) sau `POST`/`PUT` phiếu xuất thành phẩm. Không có màn riêng.
