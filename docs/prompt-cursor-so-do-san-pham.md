# Prompt giao cho Cursor: trang sơ đồ bảng sản phẩm và cách ghép tên sản xuất

## Việc cần làm
Tạo MỘT file HTML tĩnh `docs/so-do-san-pham-ten-san-xuat.html` (tiếng Việt, `<html lang="vi">`), cùng phong cách và cách làm với các file đã có `docs/so-do-tao-don-hang.html`, `docs/so-do-cong-thuc-ha-kho.html`. Chỉ trình bày, không sửa code ứng dụng, không đụng `src/`, `server.ts`, DB. Đọc `docs/ai-tables/README.md` rồi `docs/ai-tables/san_pham.md` trước khi làm.

## Bố cục (cuộn dọc, có mục lục dính trên cùng, chạy tốt ở mobile)
1. **Sơ đồ quan hệ bảng** (ERD đơn giản): `san_pham` (gộp 2 miền, có `mien`), `san_pham_mb` (Miền Bắc), `san_pham_mn` (Miền Nam), `san_pham_quy_doi` (nối bằng `san_pham_id` = `id`, mỗi sản phẩm 1 dòng).
   - Ghi chú trên hình: ghi một sản phẩm phải ghi cả `san_pham_mb` hoặc `san_pham_mn` VÀ `san_pham`, cùng `id` (uuid).
   - `ma_sp`, `ma_amis` KHÔNG unique. Trùng chỉ chặn bằng code theo bộ ba `ma_amis + ten_sp + ten_san_xuat` (server.ts:3189).
   - Số dòng hiện tại: `san_pham` 2600, MB 884, MN 1716. Nhóm: Đặc 1842, Sóng 629, Rỗng 129.
2. **Bảng cột quan trọng**, nhóm theo màu: định danh (`id`, `ma_sp`, `ma_amis`, `ma_amis_cu`, `ten_sp`, `ten_san_xuat`, `nhom_vthh`, `don_vi`, `mien`), thông số sản xuất (`mau`, `zem`, `so_song`, `tcmb`, `tcmn`, `do_li`, `do_li_dm`, `dinh_muc_kg`, `do_dai_tam_tieu_chuan`, `kho_rong`, `do_dai_m`, `mang`, `hang_phe`, `gia_re`, `ten_goc`), tồn kho (`ton_dau_ky`, `so_luong_ton_toi_thieu`, `ty_le_hao_hut`), vết thao tác (`created_by_*`, `updated_by_*`). Mỗi cột: kiểu (text, numeric, boolean, uuid) và một ý nghĩa ngắn kèm ví dụ (`do_li` = `2.5li`, `do_li_dm` = `(đm 2.1 li)`, `dinh_muc_kg` = `(đm 4.8 kg)`).
3. **Sơ đồ ghép tên sản xuất** (phần chính): dạng các ô nối bằng dấu ` - ` theo thứ tự trái sang phải, 3 hàng cho Sóng / Đặc / Rỗng, ô nào không áp dụng thì hiện mờ gạch ngang.
   - **Sóng:** `NHỰA SÓNG <màu>` → `N SÓNG` (hoặc `SÓNG PHẲNG`) kèm `ZEM` → `TCMB` → `TCMN` → độ li → `(đm li)` → `(đm n kg/6m)` → mét dài → màng → NP/phế → hàng phế → giá rẻ. KHÔNG có khổ rộng.
   - **Đặc:** `Tấm nhựa đặc màu <màu>` → `ZEM` → `TCMB` → `TCMN` → độ li → `(đm li)` → khổ rộng → mét dài → màng → OFF/NP → hàng phế → giá rẻ. KHÔNG có ĐM kg.
   - **Rỗng:** như Đặc nhưng đầu là `Tấm nhựa rỗng màu <màu>`, và bỏ khổ rộng khi bằng 2.1m.
   - Làm nổi bật cụm cuối cố định: **Màng → Phế/NP/OFF → Giá rẻ**.
   - Mỗi hàng có 1 ví dụ thật bên dưới, tô từng đoạn bằng đúng màu của ô nguồn:
     - Sóng MB: `NHỰA SÓNG XDT - 11 SÓNG - (đm 6.4 kg/6m) - 5m - NP`
     - Sóng MN: `NHỰA SÓNG XDT - 11 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 2.5m`
     - Đặc MB: `Tấm nhựa đặc XDT - 2li - (đm 1.9 li) - 1.22m - 30m - STD - NP`
     - Rỗng MB: `Tấm nhựa rỗng XDT - 8li - 6m - LUX`
4. **Quy tắc định dạng** (thẻ ngắn): số thập phân dùng dấu chấm (`4,8` → `4.8`); mét dài luôn có `m` (`2` → `2m`); độ li dạng `2.5li`; hàng ZEM bỏ độ li và `(đm li)`; ĐM Sóng ghép `(đm n kg/6m)`; Sóng Miền Bắc luôn bỏ ZEM khi ghép, Sóng Miền Nam giữ ZEM.
5. **Khác biệt theo miền / loại**: bảng nhỏ Sóng / Đặc / Rỗng × Miền Bắc / Miền Nam.
6. **Điểm chưa nhất quán** (khung cảnh báo màu vàng, ghi rõ "chưa sửa", đây chỉ là ghi nhận):
   - Chữ "màu": code sinh `Tấm nhựa đặc màu …`; 1414 dòng Đặc MN có chữ này, 428 dòng Đặc MB không có.
   - `do_dai_m` có hậu tố `m` ở 1712 dòng MN, chỉ 24 dòng MB.
   - 144 dòng MN còn kết thúc bằng `- OFF` (quy tắc: `hàng chạy 100% NS Off`).
   - 114 dòng MN còn dấu phẩy thập phân trong `ten_san_xuat` (dạng `2,5m`).
   - Màu Sóng MN lưu cả `XDT` (30 dòng) và `XANH` (80 dòng).
   - Số dòng `server.ts` trong manifest lỗi thời (route thật: 9892, 9986, 10117, 10329).
7. **Nguồn code** (liên kết dạng chữ, không cần click): `src/utils/productProductionName.ts` (`composeProductionDisplayName` :1374, `buildOrderProductionName` :1524, `reorderProductionNameQualifiers` :1462, `classifyProductPxGroup` :274), `server.ts` :9892 / :9986 / :10117 / :10329.

## Yêu cầu kỹ thuật
- Một file HTML tự chứa (CSS và SVG/HTML nội tuyến, không thư viện ngoài, không cần build). Vẽ sơ đồ bằng HTML/CSS hoặc SVG, không dùng ảnh.
- Hỗ trợ sáng/tối (`prefers-color-scheme`), chữ tối thiểu 14px, tương phản đủ đọc, không tràn ngang ở 375px (hàng ô tên sản xuất tự xuống dòng).
- Ngày giờ nếu có phải theo kiểu Việt Nam `DD/MM/YYYY` (xem AGENTS.md). Không dùng `input type="date"`.
- Không tự bịa số liệu: chỉ dùng số trong tài liệu này. Cuối trang ghi "Số liệu đo từ DB ngày 01/12/2026".

## Cách kiểm tra
Mở file bằng trình duyệt ở bề rộng 375px và 1280px, bật tắt chế độ tối. Đối chiếu từng ví dụ tên với thứ tự ô, và từng số liệu với danh sách trên.
