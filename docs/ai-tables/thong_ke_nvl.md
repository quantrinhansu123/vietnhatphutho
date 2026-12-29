# thong_ke_nvl (Thống kê NVL)

Excel `.xlsx`: nút Excel xuất hai sheet Danh sách phiếu / Chi tiết NVL theo snapshot bộ lọc, tab chứng từ chỉ xuất chiều Nhập/Xuất đang chọn. Modal phiếu có nút xuất riêng toàn bộ dòng. Helper `src/utils/nvlExcel.ts` giữ số dạng numeric, mã dạng text; không xuất Tên NVL cũ.

Kiểm tra máy: sử dụng trong ca lấy `bang_ban_giao[].tong_su_dung`; tồn sau sử dụng lấy `ton_cuoi_ca` (đã trừ sử dụng), trừ thêm lượng nhập lại liên kết Sổ trộn. Không suy lượng sử dụng từ chênh chứng từ cấp.

Chứng từ nhập–xuất: mỗi phiếu một dòng (gom theo id phiếu sau bộ lọc), số dòng NVL, tổng SL riêng theo ĐVT và thành tiền; click mã phiếu xem toàn bộ NVL trong phiếu. Cột **Thao tác** (cả tab Xuất và Nhập): Sửa mở form phiếu tổng hợp, Xóa gọi DELETE; luôn tác động cả phiếu dù bảng đang lọc. Nút hiện theo quyền sửa/xóa của tab `phieu-nhap-xuat-tong-hop`. Cột **Máy** (Xuất, Nhập, Trừ tồn máy, Excel) hiện tên máy qua `machineDisplayName`.

| | |
|---|---|
| **Bảng** | `phieu_nhap_xuat_tong_hop` (header + `chi_tiet` từng dòng) — không bảng mới |
| **Tab** | `thong-ke-nvl` → `/thong-ke-nvl` (card **Thống kê NVL** trong `/nha-may/kho`) |
| **DB** | Chính — label `he-thong` |

## API (`registerRoutes.ts` + `server.ts`)

| Method | Path | Ghi chú |
|--------|------|---------|
| GET | `/api/xuat-nhap-tong-hop?to=&loai=&paged=1&cursor=&limit=` | Phân trang theo `(ngay,id)` giảm dần, mỗi trang tối đa 500; đọc cả trước kỳ để tính tồn đầu. Không phân trang trả `truncated`. Máy/kho lọc client. |
| GET | `/api/danh-sach-may` | Options máy (`ma_may`) |
| GET | `/api/quan-ly-kho` | Options kho (`ten_kho`) |
| GET | `/api/cai-dat` | Danh sách ca sản xuất theo cài đặt |
| GET | `/api/so-tron?den_ngay=&usage=1&cursor=&limit=` | Phân trang `bang_ban_giao[].tong_su_dung`; tab tồn máy vẫn dùng ngày/ca/máy |
| GET | `/api/ton-kho-nvl?from=&to=&ten_kho=` | Nút kiểm tra tồn kho theo đơn giá trong tab Tồn & sử dụng; đọc `gia_ton[]`, tách “Chưa rõ giá”, chỉ kho vật lý, không gán giá cho máy/đợt |
| POST | `/api/xuat-nhap-tong-hop` | Nhập lại máy → kho; giá nhập điền trên phiếu, số lượng giới hạn theo tồn còn lại của từng mã trong Sổ trộn |

## Frontend

| File | Nội dung |
|------|----------|
| `src/features/thong-ke-nvl/index.tsx` | `ThongKeNvlPanel`: ba tab Tổng quan, Chứng từ nhập–xuất (tab con Xuất/Nhập/Trừ tồn máy, mỗi tab một bảng toàn chiều rộng; xếp ngày mới nhất, rồi số phiếu lớn nhất trước, file Excel cùng thứ tự), Kiểm tra theo máy (tab Tồn & sử dụng `balance` đang ẩn, code giữ lại); thêm tab Xác nhận trả kho (xem `yeu_cau_tra_kho.md`). Bộ lọc chung cho hai tab đầu chỉ áp dụng khi nhấn Xem; CSV dùng cùng snapshot. |
| `src/features/thong-ke-nvl/linkedSlipCodes.ts` | Số hiển thị: phiếu nhiều kho một số (số cũ của kho thứ hai ghi «Gồm số cũ …»); phần trừ tồn máy của phiếu nhập NKVT-… hiện là TTM-… cùng số. Không ghi vào DB, DB vẫn lưu số XKVT cũ hoặc `-DU`; test `tests/unit/linkedSlipCodes.test.ts` |
| `src/features/thong-ke-nvl/MachineDeductionTable.tsx` | Tab con Trừ tồn máy: mỗi phiếu nhập từ máy một dòng TTM, không nằm trong danh sách phiếu xuất, không trừ tồn kho |
| `src/features/thong-ke-nvl/stockModel.ts` | Phân loại nguồn/đích từng dòng, số dư theo phạm vi kho/máy, khử trùng Sổ trộn; test `tests/unit/nvlStockModel.test.ts` |
| `src/features/thong-ke-nvl/MachineStockTab.tsx` | Cột: Tồn đầu ca, Xuất cho máy (cộng dồn), Đã sử dụng, Tồn máy sau sử dụng, Đã nhập lại, Tồn máy sau khi nhập lại. Phiếu nhập lại cũng hiện «Tồn máy sau khi nhập lại» = SL tồn máy − SL thực (chỉ hiển thị, không lưu). Với một máy, nút Nhập lại kho điền NVL còn tồn theo Sổ trộn. Kho được gợi ý nếu xác định được một kho cấp duy nhất. Người lập chọn nhập lại giữa/cuối đợt, kho nhận và điền số lượng, đơn giá trên phiếu. |
| `src/features/xuat-nhap-tong-hop/registerRoutes.ts` | Kiểm tra ngày, ca, máy và tổng lượng đã nhập theo Sổ trộn. Đối chiếu lớp giá cấp chỉ áp dụng cho luồng phiếu xuất nhập lại cũ. |
| `src/features/xuat-nhap-tong-hop/machineReturnPriceGroups.ts` | Tạo khóa và kiểm tra hạn mức nhập lại theo mã NVL + kho nguồn + đơn giá |

## Quy ước lọc

- Bỏ phiếu `trang_thai = huy`; ngày phiếu trong `[from, to]`.
- Gọi API riêng nhập + xuất, đọc hết trang có cursor; nếu trang lỗi, không xuất số liệu thiếu.
- Tồn chứng từ theo phạm vi: chuyển nội bộ kho↔máy không cộng hai lần khi chọn cả hai; sử dụng trừ tại máy một lần từ Sổ trộn. Lọc đợt: tồn đầu/nhập/xuất/tồn cuối tính từ chứng từ gắn đúng đợt (`excludeUsage`); cột Sử dụng ghi «Chưa trừ (lọc đợt)» vì sổ trộn không gắn đợt. Tab Kiểm tra theo máy đối chiếu tồn sổ với (cấp − nhập lại).
- Nhập lại từ tab Kiểm tra theo máy gắn từng dòng với một `so_tron_id`. API giới hạn theo tồn cuối ca còn lại của mã NVL sau khi trừ các lần nhập lại đã ghi. Phiếu không có metadata liên kết Sổ trộn vẫn theo luồng nhập lại cũ.
- Mỗi dòng gom mọi chuỗi định danh (`collectLineTokens`: mọi cột id/tên nguồn-đích header + dòng, trừ số liệu), tra loại theo GIÁ TRỊ qua `buildPartyAliasKind` (`ma_may` + `ten_may` + `ten_kho`) — phiếu lưu máy bằng mã hay tên, ở cột kho hay cột máy đều khớp (`matchTokenFilter`, so khớp `foldPartyKey` bỏ dấu/hoa thường).
- Trống máy/kho = tất cả. Có chọn: dòng được giữ khi khớp ≥1 máy HOẶC ≥1 kho đã chọn (OR).
- Giá nhập kho dòng = đơn giá + chi phí đi kèm/1kg của phiếu (giống `tong-hop-ncc` + `ViewModal`).
- Lọc **Loại sản xuất** (Đặc / Sóng / Rỗng / Nẹp, cột `phan_xuong` của phiếu): nhập, xuất, tồn đầu/cuối tính từ chứng từ có đúng loại SX (phiếu nhập NCC không gắn loại SX nên không tính khi lọc). Như lọc đợt: sổ trộn không có loại SX nên cột Sử dụng «Chưa trừ», tắt nút tồn theo đơn giá. CSV có cột Loại SX. Test: `tests/unit/nvlStockModel.test.ts`.
