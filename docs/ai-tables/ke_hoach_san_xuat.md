# ke_hoach_san_xuat

| **Bảng** | `ke_hoach_san_xuat` + `ke_hoach_san_xuat_dong` |
| **Tab** | `production-plan-history` → `/ke-hoach-san-xuat` |
| **SQL** | `supabase-ke-hoach-sx.sql`, `supabase-ke-hoach-san-xuat.sql`, `supabase-ke-hoach-san-xuat-dong-ptdm-sl.sql`, `supabase-ke-hoach-san-xuat-cong-viec.sql`, `supabase-ke-hoach-san-xuat-chi-tiet-cong-viec.sql`, `supabase-remove-ke-hoach-cong-viec.sql` |

**API:** `server.ts` — `GET/PUT/DELETE /api/ke-hoach-sx`
**Thông tin đầu form:** Form Kế hoạch sản xuất hiển thị Ngày kế hoạch và Ghi chú kế hoạch. Khi tạo mới, `GET /api/ke-hoach-sx/next-ma-so` gợi ý mã bằng số nguyên lớn nhất trong `ma_so` + 1 (khởi đầu 1, giữ số 0 đầu, bỏ qua mã có chữ). Khi sửa, form gửi lại mã số, ngày liên lạc và đặc tả đã lưu để bảo toàn dữ liệu.
**UI:** `src/features/ke-hoach-san-xuat/index.tsx` — kế hoạch, SL ngày, PTĐM, in QR, lịch sử  
**Helpers:** `src/features/ke-hoach-san-xuat/ptdmPlanHelpers.ts`  
**Components:** `ProductionPlanNvlPrintSheet.tsx`, `ProductionPlanMatrixPrintSheet.tsx`, `ProductionPlanNotesTab.tsx`, `StaffAssignmentPrintSheet.tsx`, `ControlBoardShiftSummaryTable.tsx`  
**Utils:** `controlBoardShiftSummary.ts`, `controlBoardShiftSummaryDetails.ts`
**Nhân sự:** `staffMap` (form + phân công công nhân) chỉ lấy người thuộc **Phân xưởng sản xuất**. Dropdown **Sắp xếp lịch làm việc** lấy người đang làm thuộc một trong các phòng ban: `PX Đặc`, `PX Sóng`, `PX PC`, `PX Rỗng`, `PHÂN XƯỞNG SẢN XUẤT`, `Sản xuất` (giữ tương thích với tên phòng ban trong file nhân sự). Người đã gán từ phòng ban khác vẫn hiện trên dòng đã lưu.

## Phân công lịch làm việc

- Form thêm mới kế hoạch mặc định mở tab 2 **Sắp xếp lịch làm việc**; form sửa giữ tab mặc định hiện có.

- Thêm máy/ca tạo tổ hợp trống, không sao chép máy, giờ hay nhân sự từ tổ hợp trước. Trong cùng ngày, một người không được xếp cả 12C1 và 12C2; API cũng kiểm tra khi lưu.

- Thêm ca làm việc từ lịch sử kế hoạch: sau khi lưu lịch, tạo kế hoạch rỗng cho ngày chưa có kế hoạch; nếu ngày đã có thì mở kế hoạch hiện có, không ghi đè các mục khác.

- Lưu kế hoạch sản xuất không tự đồng bộ máy hoặc nhân sự sang lịch làm việc. Lưu nhóm lịch không tự gắn lệnh sản xuất; các lịch đã lưu trước đó không tự xóa.

- Đã gỡ form và luồng tạo công việc độc lập khỏi Kế hoạch sản xuất; tab **Sắp xếp lịch làm việc** mở trực tiếp `SapXepLichLamViecPanel`.
- Tab **Luân chuyển công việc** (`workers`) và **Công việc theo máy** (`machines`) dùng `ScheduleAllocationView` bọc `WorkAllocationView` trong cả lịch sử và form sửa. Nguồn phân công là `GET /api/phan-cong-nhan-su?ngay_lam_viec=<ngày kế hoạch>`, cùng nguồn với Sắp xếp lịch làm việc, không suy nhân sự từ lệnh SX. `scheduleAllocation.ts` nhóm theo máy/ca, giữ công việc, vai trò, giờ riêng từng người; lịch chưa có lệnh/công việc vẫn hiện. Đọc lại khi mở tab/đổi ngày; giữ bộ lọc ca của form. Phân công/luân chuyển ghi về lịch qua `/api/phan-cong-nhan-su/nhom`, đọc mới trước khi ghi và khôi phục nguồn nếu ghi đích thất bại; modal luân chuyển có hai ô giờ cho việc đi và hai ô giờ cho việc đến, mỗi cặp được lưu đúng nhóm máy/ca. Nút Sửa mở tab lịch. Test: `tests/unit/scheduleAllocation.test.ts`.
- Bảng lịch tại `src/features/sap-xep-lich-lam-viec/index.tsx` hiển thị riêng **Tên nhân sự**, **Vị trí / Vai trò** (`vai_tro`) và **Ghi chú** (`ghi_chu` của từng người); nội dung dài xuống dòng, dữ liệu trống có nhãn rõ ràng. Nút **Xóa** (nhóm máy/ca và từng dòng nhân sự) không cần quyền xóa/sửa tab — ai vào mục cũng xóa được; Thêm/Sửa vẫn theo `useTabAccess('production-plan-history')`. Đổi **Ca làm việc** trên form luôn nhảy **Bắt đầu/Kết thúc** (và giờ từng dòng nhân sự) theo giờ ca (`applyShiftTimesToBlock` / batch onChange), không giữ giờ cũ khi đã có giá trị. Form thêm/sửa toàn màn hình chia hai cột: bên trái sắp xếp máy/ca và nhân sự, bên phải xem nhân sự đã xếp theo máy/ca trong ngày; các tổ hợp đã chọn được ẩn khỏi danh sách bên phải. Nút **Điều chuyển** ở cuối dòng nhân sự lưu bản ghi điều động riêng theo máy/ca nguồn và đích; mặc định máy, ca và khung giờ theo lịch hiện tại, vẫn cho chọn lại và chỉnh giờ. Ghi chú điều chuyển không bắt buộc. Khung **Điều chuyển** ở cột phải có nút **Sửa** (theo `canEdit`) và **Xóa** (không phân quyền, như nút xóa lịch): bản ghi đã lưu áp dụng ngay qua `PUT`/`DELETE /api/dieu-dong-nhan-su/:id`, bản chưa lưu chỉ đổi trên form. Bản in giữ câu chữ điều chuyển dưới nhân sự tại ô máy/ca nguồn; chỉ ghi “làm lúc” khi bắt đầu sớm hơn ca gốc và “về lúc” khi kết thúc muộn hơn; nếu chuyển sang máy khác, vẫn ghi máy nhận. Không hiển thị nhân sự tại ô máy/ca đích. Nhân sự thuê ngoài hiển thị nhãn “Thuê ngoài” mà không hiện tên riêng trong form.
- Đồng bộ từ lệnh SX trong danh sách trái: cập nhật kế hoạch hiện có, đồng thời nhóm lệnh theo ngày `created_at` và tạo/cập nhật kế hoạch đánh dấu `[SYNC_LENH_SX_CREATED_AT]` cho từng ngày tạo chưa có kế hoạch đồng bộ; chế độ `snapshot_only` không cập nhật ngược lệnh SX nguồn.
- Chạy `supabase-remove-ke-hoach-cong-viec.sql` để xóa các dòng `nguon = ke_hoach_cv` khỏi bảng dùng chung `ke_hoach_san_xuat_dong` và bỏ cột đếm `so_cong_viec`; giữ nguyên dòng lệnh SX và dữ liệu lịch phân công.

## Tab 5. Nguyên Vật liệu (nguồn: sổ trộn)

- Form và Chi tiết lịch sử có tab Nguyên Vật liệu. `MaterialsView.tsx` gọi `GET /api/so-tron?ngay=<ngày kế hoạch>&limit=300` (xem `so_tron.md`), không ghi DB, không migration.
- `soTronMaterials.ts` (`buildMaterialsByMachineAndOrder`): Máy = `so_tron.ma_may/ten_may`, Lệnh SX = `so_tron.lenh_sx[].ma_lenh` (chỉ lệnh có trong dòng Lệnh SX đang chọn của kế hoạch), NVL = `so_tron.bang_nvl[]` (`ma_nvl`, `ten_nvl_sx` fallback `ten_nvl`, `dvt`, `tong`) gắn đúng lệnh qua `bang_nvl[].lenh_sx[]`. Cùng NVL nhiều ca được cộng dồn. Dòng NVL không ghi lệnh chỉ gán khi sổ trộn đó có đúng 1 lệnh.
- Form lọc thêm theo ca đang lọc (`shiftNamesMatch`); lịch sử không lọc ca, dùng ngày `ngay_ke_hoach` của kế hoạch. Test: `tests/unit/productionPlanSoTronMaterials.test.ts`.
- Số liệu là **kg thực tế đã ghi trong sổ trộn**, không phải định mức PTĐM; chưa có sổ trộn thì hiện thông báo trống.

## Tab 6. Ghi chú & Khung vàng bản in ma trận

- Ghi chú kế hoạch được đưa thành Tab riêng trong form Kế hoạch SX (`ProductionPlanModal`) và khối Chi tiết kế hoạch trong lịch sử (`ProductionPlanHistoryPanel`).
- **Mô hình dữ liệu & Persistence:** Cột `ghi_chu` đã có sẵn trong bảng `ke_hoach_san_xuat` từ `supabase-ke-hoach-sx.sql`; API `PUT /api/ke-hoach-sx` và `GET /api/ke-hoach-sx` đã hỗ trợ đầy đủ qua `saveProductionPlanSnapshot`, không cần SQL migration mới.
- **Component & Tính năng:** `ProductionPlanNotesTab.tsx`:
  - Khung soạn thảo ghi chú chung rộng rãi, hỗ trợ đếm ký tự và nút xóa nội dung nhanh.
  - Gợi ý chèn nhanh nội dung chuẩn xưởng: An toàn lao động, Bàn giao ca, Kiểm tra chất lượng, Bảo dưỡng máy, Nguyên vật liệu, Tiến độ đơn hàng.
  - Thẻ Live Preview mô phỏng chính xác khung vàng chân trang của bản in ma trận (`border-2 border-amber-500 bg-amber-50 text-amber-950`).
  - Đồng bộ 2 chiều với ô nhập ghi chú ở phần thông tin đầu trang và lưu tự động khi bấm «Lưu kế hoạch SX».
- **Bản in ma trận:** `ProductionPlanMatrixPrintSheet.tsx` hiển thị khung vàng nổi bật ở chân trang (`.production-plan-matrix-note-box`); lấy trực tiếp nội dung từ Tab Ghi chú (`planNote` / `header.ghi_chu`), tự động fallback sang quy chuẩn an toàn, vận hành và bàn giao ca mặc định của nhà máy khi để trống. CSS in ấn (`src/index.css`) kích hoạt `-webkit-print-color-adjust: exact` bảo đảm viền vàng và nền vàng hổ phách in ra đúng màu.
- Test: `tests/unit/productionPlanMatrixPrint.test.ts`.

## SL ngày + PTĐM

- Màn xem "Chi tiết kế hoạch" → tab 1 Lệnh SX: dưới mỗi lệnh hiện luôn bảng SP (Mã SP, Tên sản xuất, ĐVT, SL kế hoạch, Sẽ SX) từ snapshot đã lưu.
- Trong chi tiết lệnh có thể bỏ chọn từng sản phẩm và nhập SL kế hoạch ngày trực tiếp; snapshot chỉ lưu sản phẩm được chọn. Các ô phân bổ Bắc/Trung/Nam vẫn tự cộng vào SL khi chỉnh phân bổ. Bảng SP của mọi lệnh SX **mở sẵn** khi mở form; khi sửa kế hoạch đã lưu, SP đã bỏ chọn lúc lưu vẫn hiện lại (bỏ tick) để chọn lại (`mergeSavedPlanProducts`, `computeExcludedPlanProductKeys` trong `index.tsx`).
- Mỗi dòng lệnh: JSON `san_pham[]` có `so_luong` (SL kế hoạch ngày), `so_luong_lenh`, `so_luong_da_sx`.
- Form tạo chỉ hiện lệnh trạng thái `Chờ sx`, lọc theo ca; `so_luong` = tổng SLSX Bắc + Trung + Nam.
- Nút **Lấy thông tin từ lệnh SX** (tab 1): `GET /api/lenh-sx` rồi đồng bộ dòng kế hoạch (`buildUpdateProductionPlanLines`), giữ ghi chú / PTĐM / SL đã nhập và trạng thái bỏ chọn SP.
- **Đã SX** gợi ý từ **sổ trộn** (`GET /api/so-tron?ngay=` → `bang_san_pham`), không dùng nhập kho / nghiệm thu. Nút «Lấy đã SX từ sổ trộn»; cho sửa tay.
- `so_luong_con_lai = so_luong - so_luong_da_sx`.
- Cột `danh_sach_ptdm` jsonb: nhiều phiếu PTĐM / dòng; mỗi phần tử `{ dinh_muc_id, ten_phieu, thoi_gian_gan, so_luong_ap_dung_theo_sp }`.
- Click ô PTĐM (`N phiếu`) hoặc tên phiếu trong panel SL/PTĐM → `PtdmDetailModal.tsx` tải `GET /api/bang-tron-vat-tu-dinh-muc?ids=` và xem chi tiết bằng `MixingNormRatioPrintSheet` (không đổi gắn/bỏ phiếu).
- Hết NVL → tạo PTĐM mới (module định mức) → **sửa** KHSX thêm phiếu (không làm lại cả KH). Server stamp `thoi_gian_gan` khi thêm.
- In NVL: bắt buộc ≥ 1 PTĐM; đổi SL áp dụng của SP ra kg (ĐVT/TL cuộn/TL tấm/quy đổi KG), rồi scale tổng NVL theo tổng trọng lượng PTĐM; nếu thiếu tổng PTĐM thì scale theo định lượng 1 cối. Fallback BOM catalog nếu không khớp SP.

## Xem trước khi in

- Kế hoạch SX **không** thay lệnh SX: là phần theo **ngày** của lệnh + PTĐM đã gắn.
- `PrintPreviewModal.tsx`: bảng **sản phẩm** (SL/TL thành phẩm) + bảng **vật tư theo PTĐM** (scale từ `chi_tiet` theo SL áp dụng / ca).
- `server.ts` `assembleProductionPlanPreviewRows` ưu tiên `san_pham[].ma_don_hang`, fallback `ke_hoach_san_xuat_dong.ma_don_hang`.
- Helper gom NVL: `loadAggregatedPlanMaterialsFromPtdm` trong `ptdmPlanHelpers.ts`.
- **Bản in Phân công công việc (Lịch làm việc theo ngày các tổ):** API lịch trả `ghi_chu` theo từng nhân sự cùng với tên/ca/máy; bản xem trước và bản in hiển thị ghi chú ngay dưới tên nhân sự trong ô máy/ca.
  - Component `StaffAssignmentPrintSheet.tsx`, helper `staffAssignmentMatrixHelpers.ts`. Bố cục theo mẫu chuẩn nhà máy: Tiêu đề nổi bật `LỊCH LÀM VIỆC THEO NGÀY CÁC TỔ`, ngày ở đầu hiển thị kèm thứ (`Thứ X, ngày DD/MM/YYYY`).
  - **Bảng ma trận:** Cột Khung giờ (`06:00 - 18:00`, `18:00 - 06:00`...), cột Ca SX (`Ca 12C1`, `Ca 12C2`...), các cột tiếp theo là từng máy/khu vực (`Máy Đặc 1`, `Sóng 1`, `Sóng 2`, `Thi 1`, `Băm`, `Rỗng`... hoặc các máy theo kế hoạch). Hàng theo từng ca trong ngày; mỗi ô giao ca x máy hiển thị rõ nhân sự phụ trách và công việc/lệnh SX (mã lệnh, tên sản phẩm hoặc tên công việc ngoài lệnh kèm giờ cụ thể nếu có).
  - **Ghi chú chung nổi bật ở cuối trang:** Khung viền đậm hiển thị lưu ý an toàn sản xuất và ghi chú chung của kế hoạch, kèm khối chữ ký người lập và quản đốc/phê duyệt.
  - Tối ưu vừa vặn hoàn hảo trên 1 trang A4 khi in (cả khi in lẻ lẫn khi in qua nút «In tất cả»). Unit test: `tests/unit/staffAssignmentPrintMatrix.test.ts`.
- **In tất cả & Nút in Kế hoạch SX ma trận trong menu in:**
  - Vị trí nút trước đây ghi "Phân công nhân sự" trong menu in được thay thế chính thức bằng nút **In Kế hoạch SX** (nối trực tiếp với component `ProductionPlanMatrixPrintSheet.tsx`), in trực tiếp bản kế hoạch sản xuất dạng ma trận Ca × Máy (khổ ngang A4 landscape) với tiêu đề `LỊCH LÀM VIỆC THEO NGÀY CÁC TỔ`, ngày kế hoạch kèm thứ tiếng Việt, phân bổ công việc theo khung giờ, ca, máy/khu vực, lệnh SX, tên sản phẩm và quy cách/số lượng/PTĐM đầy đủ, không ép cột hẹp.
  - Menu in giữ các nút chức năng phù hợp: Nút «In tất cả» nổi bật ở trên cùng (in toàn bộ các bộ phiếu liên quan, mỗi bộ 1 trang), `In tất cả phiếu liên quan`, `In phiếu NVL`, `In Kế hoạch SX`, `Định mức NVL`, `In QR`.
- **Sửa mẫu in & khống chế 1 trang/bộ:**
  - Sửa `ProductionPlanPrintPreviewTableSheet` & `ProductionPlanPrintSheet`: Chuyển hoàn toàn sang mẫu ma trận `ProductionPlanMatrixPrintSheet.tsx` (tái sử dụng helper `staffAssignmentMatrixHelpers.ts`). Thay thế bảng 13-14 cột bị co hẹp ngang thành ma trận Ca x Máy thoáng rộng: Cột Khung giờ, Ca SX và các máy/khu vực; Hàng theo ca; mỗi ô có huy hiệu Lệnh SX / CV, nhân sự phụ trách, danh sách sản phẩm hiển thị tên sản phẩm đầy đủ trên dòng rộng rãi kèm Tổng SX, ĐVT, phân bổ Bắc/Trung/Nam, Tổng TL kg, phiếu PTĐM và ghi chú. Header chuẩn BM-SX-01 với logo, mã số, lần ban hành, ngày liên lạc và ngày kế hoạch kèm thứ tiếng Việt. Khung Ghi chú chung & Yêu cầu sản xuất viền đậm nổi bật ở chân trang kèm khối chữ ký người lập và quản đốc/phê duyệt. Hỗ trợ in khổ ngang landscape (`@page production-plan-matrix-page`) khi in riêng lẻ và co giãn vừa vặn 1 trang trong batch in liên hoàn. Unit test: `tests/unit/productionPlanMatrixPrint.test.ts`.
  - Sửa `PrintPreviewModal.tsx`: bọc `print:hidden` trên ô input ghi chú và hiển thị span in ấn tự động wrap chữ; sửa lỗi tiềm ẩn crash `line.nhan_su.split` khi công việc chưa gán nhân sự (`String(line.nhan_su || '').split(...)`); tích hợp `ProductionPlanMatrixPrintSheet` cho bản in xem trước giúp đồng bộ toàn diện mọi nơi in kế hoạch.
  - Chuẩn hóa CSS `@media print` trong `src/index.css`: khống chế `.production-order-print-page` với `max-height: 278mm !important; overflow: hidden !important; break-after: page !important; break-inside: avoid !important;`, áp dụng cỡ chữ (9.5pt) và padding bảng (1mm 1.5mm) đồng loạt cho toàn bộ các tài liệu liên quan (`.warehouse-slip-print-doc`, `.machine-nvl-print-doc`, `.mixing-report-print-doc`, `.weighing-slip-print-doc`, `.acceptance-report-print-doc`, `.machine-downtime-print-doc`, `.production-plan-nvl-print-doc`), thu gọn khoảng cách chữ ký (`margin-top: 3mm !important; span { margin-top: 8mm !important; }`), đảm bảo mọi bộ phiếu nằm gọn trên đúng một trang và không bị cắt/tràn trang.
