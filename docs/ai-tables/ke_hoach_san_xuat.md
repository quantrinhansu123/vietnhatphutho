# ke_hoach_san_xuat

| **Bảng** | `ke_hoach_san_xuat` + `ke_hoach_san_xuat_dong` |
| **Tab** | `production-plan-history` → `/ke-hoach-san-xuat` |
| **SQL** | `supabase-ke-hoach-sx.sql`, `supabase-ke-hoach-san-xuat.sql`, `supabase-ke-hoach-san-xuat-dong-ptdm-sl.sql`, `supabase-ke-hoach-san-xuat-cong-viec.sql`, `supabase-ke-hoach-san-xuat-chi-tiet-cong-viec.sql` |

**API:** `server.ts` — `GET/PUT/DELETE /api/ke-hoach-sx`
**Thông tin đầu form:** Form Kế hoạch sản xuất hiển thị Ngày kế hoạch và Ghi chú kế hoạch. Khi tạo mới, `GET /api/ke-hoach-sx/next-ma-so` gợi ý mã bằng số nguyên lớn nhất trong `ma_so` + 1 (khởi đầu 1, giữ số 0 đầu, bỏ qua mã có chữ). Khi sửa, form gửi lại mã số, ngày liên lạc và đặc tả đã lưu để bảo toàn dữ liệu.
**UI:** `src/features/ke-hoach-san-xuat/index.tsx` — kế hoạch, SL ngày, PTĐM, in QR, lịch sử  
**Helpers:** `src/features/ke-hoach-san-xuat/ptdmPlanHelpers.ts`  
**Components:** `ProductionPlanNvlPrintSheet.tsx`, `ProductionPlanMatrixPrintSheet.tsx`, `ProductionPlanNotesTab.tsx`, `StaffAssignmentPrintSheet.tsx`, `ControlBoardShiftSummaryTable.tsx`  
**Utils:** `controlBoardShiftSummary.ts`, `controlBoardShiftSummaryDetails.ts`

## Kế hoạch CV (không thuộc lệnh SX)

- Repo không có bảng/API “Kế hoạch CV” độc lập; form KHSX cho nhập trực tiếp công việc (mô tả bắt buộc, máy/khu vực, ca, nhân sự, ghi chú tùy chọn).
- Khi `PUT /api/ke-hoach-sx` lưu kế hoạch (tạo mới hoặc cập nhật), server gọi `syncPhanCong.ts` (`src/features/ke-hoach-san-xuat/syncPhanCong.ts`) đồng bộ nhân sự của cả dòng `lenh_sx` và `ke_hoach_cv` (`chi_tiet_cong_viec`) sang `phan_cong_nhan_su_chi_tiet`, bảo toàn `vai_tro`, nhân sự thuê ngoài (`EXT:...`), giờ chỉnh tay, ghi chú lịch và phân công xếp tay ở tab 3.
- Dòng `ke_hoach_san_xuat_dong.nguon = 'ke_hoach_cv'`, `cong_viec` chứa mô tả; `lenh_sx_id` null, `san_pham=[]`, không gắn PTĐM/NVL. Dòng lệnh cũ mặc định `nguon='lenh_sx'` sau migration.
- PUT `/api/ke-hoach-sx` chỉ cập nhật bảng `lenh_sx` cho dòng nguồn `lenh_sx`, vẫn lưu snapshot hỗn hợp. Header `so_lenh` chỉ đếm lệnh SX, `so_cong_viec` đếm CV. GET detail, lịch sử và form có nhãn/lọc nguồn; in kế hoạch có phần công việc riêng, in NVL bỏ qua CV.
- **Chạy migration thêm cột trước khi deploy API/UI mới**; schema cũ thiếu `nguon`/`cong_viec` sẽ không lưu/đọc được.
- Form và Lịch sử có 6 tab: `1. Lệnh SX`, `2. Kế hoạch công việc`, `3. Công việc theo công nhân` (gồm 2 tab con: **Phân công theo công nhân** dùng `WorkAllocationView mode="workers"` tách riêng 2 cột `Máy / khu vực` và `Công việc` kèm `Phân công`/`+ Thêm việc`/`Điều chuyển` khi đang mở kế hoạch; và **Sắp xếp lịch làm việc** nhúng `SapXepLichLamViecPanel` từ `src/features/sap-xep-lich-lam-viec/index.tsx` — trang `/sap-xep-lich-lam-viec` riêng đã gỡ khỏi menu/route, giữ alias chuyển hướng sang `/ke-hoach-san-xuat?tab=lich-lam-viec`), `4. Công việc theo máy` (`WorkAllocationView mode="machines"`), `5. Nguyên Vật liệu` (xem mục Tab 5), `6. Ghi chú` (xem mục Tab 6).
- `WorkAllocationView.tsx`: tổng hợp **dòng đã chọn** ở tab `3. Công việc theo công nhân` (sub-tab **Phân công theo công nhân**, tách riêng cột `Máy / khu vực` và cột `Công việc`, hỗ trợ `rowSpan` khi 1 công nhân làm nhiều máy/việc trong 1 ca) và tab `4. Công việc theo máy` (tách riêng cột `Công nhân phụ trách` và cột `Công việc` theo từng dòng việc với `rowSpan`), đối chiếu danh mục nhân sự/máy để hiện cả người/máy trống theo ca; bấm máy mở modal chi tiết kế hoạch máy được thiết kế thoáng rộng (max-w-4xl/5xl), header hiển thị tên máy, mã máy cùng thống kê tổng số công việc và số ca có lịch, phân cấp rõ ràng theo từng ca với badge phân biệt Lệnh SX / Kế hoạch CV, giờ làm việc, người phụ trách, danh sách sản phẩm dạng thẻ chip scannable bo góc kèm số lượng định dạng chuẩn, khung ghi chú trực quan, hỗ trợ phím tắt Esc và click backdrop để đóng nhanh. “Trống” chỉ là chưa phân công trong kế hoạch này, không phải trạng thái máy thực tế hay nghỉ phép.
- Tab **Công việc theo máy** chia hai tab: **Đang hoạt động** / **Tạm dừng**, phân loại theo từng máy + ca; máy/ca có công việc thuộc lệnh sản xuất nằm ở tab **Đang hoạt động**, máy/ca không có công việc trong lệnh sản xuất nằm ở tab **Tạm dừng**. Phân loại dựa trên dữ liệu lệnh SX (`nguon !== 'ke_hoach_cv'`) chứ không suy diễn từ ô trống khác; giữ các cảnh báo/thông tin chi tiết và bộ lọc hiện hành, áp dụng cả form và lịch sử. Helper: `workAllocationGroups.ts` (`splitMachineAllocationRows`).
- Cột **Ghi chú** ở tab 1 'Lệnh SX' (Chi tiết kế hoạch, form tạo/sửa và bảng phân công): dùng `ProductionPlanNoteCell` và helper `planNoteHelpers.tsx` (`parsePlanNoteSegments`) phân tích các chuỗi dài (ghi chú kiểm tra, quy cách đơn hàng, số lượng, lệnh nguồn, mã đơn hàng prefix...) thành các phân đoạn có cấu trúc nhãn riêng biệt, xuống dòng/wrap tự nhiên, khống chế độ rộng hợp lý (`min-w-[200px] max-w-[360px]`), tránh làm bảng quá rộng và vẫn hiển thị đầy đủ, rõ ràng mọi ghi chú. Unit test: `tests/unit/productionPlanNote.test.ts`.
- Khối **Chi tiết kế hoạch** trong lịch sử cũng có đủ 6 tab, thay dropdown lọc nguồn; tổng hợp từ snapshot kế hoạch đang xem, ca lấy từ các dòng đã lưu, đối chiếu danh mục nhân sự/máy hiện tại để thấy người/máy chưa được phân công.
- Tab CV: **máy + đúng 1 ca là nhóm cha**, các dòng con có nhân sự, tên công việc tìm/chọn hoặc nhập mới, giờ bắt đầu/kết thúc `HH:mm` kèm nút đồng hồ mở bộ chọn giờ nhanh (`TimePickerInput.tsx`), ghi chú; thêm/sửa/xóa con và xóa nhóm. `WorkPlanEditor.tsx`; không có PTĐM/NVL cho CV.
- `chi_tiet_cong_viec` jsonb giữ `[{id,staff,description,startTime,endTime,note}]`; NULL (snapshot cũ) dựng 1 con từ `cong_viec/nhan_su/ghi_chu`, không đổi DB cũ. Hai giờ có thể cùng trống để giữ dữ liệu chưa xác định; nhập một giờ phải nhập đủ cặp hợp lệ, không bằng nhau, nằm trong khung ca nếu cài đặt có giờ; ca đêm chấp nhận 23:00→02:00 và 01:00→04:00.
- **Phải chạy migration chi-tiet-cong-viec trước API/UI mới** (`supabase-ke-hoach-san-xuat-chi-tiet-cong-viec.sql`, script `node scripts/migrate-ke-hoach-san-xuat-chi-tiet-cong-viec.mjs`). Thiếu cột `chi_tiet_cong_viec` → mọi `PUT /api/ke-hoach-sx` (kể cả chỉ lệnh SX) trả 500. API kiểm schema và validate toàn bộ con trước khi ghi lệnh/header/snapshot; client cũ thiếu mảng con giữ mảng đã lưu của cùng ID. GET detail/select `*` vẫn đọc được snapshot cũ; GET `cong-viec-options` tách tên từng con.
- `workTasks.ts` là helper dùng chung client/server; `WorkTaskDetails.tsx` cho lịch sử và phiếu in; preview in trả từng con có giờ/nhân sự/ghi chú, tổng hợp công nhân/máy khai triển con nhưng không sửa nhóm gốc. Header đếm nhóm CV, không đếm dòng con.
- Nút `+ Kế hoạch CV` tạo form dòng ngay trong bảng, mặc định **ca đầu tiên đang lọc** (tách chuỗi nhiều ca từ lệnh cũ thành đúng 1 ca), để dòng mới không bị ẩn khi lọc nhiều ca; không đổi bộ lọc/tab. Không lọc ca thì để trống ca như trước. Helper: `workLineDefaults.ts`; regression: `tests/unit/productionPlanWorkDefaults.test.ts`.
- Danh sách chọn máy trong tab CV sắp xếp theo **mã máy tăng dần tự nhiên** (`MAY2` trước `MAY10`), không đổi tên/giá trị chọn hoặc danh mục máy gốc; helper `machineOptions.ts`.
- Danh sách Nhân sự hiện ẩn người ở dòng khác **trùng ngày + có ca giao nhau + cùng máy** (Lệnh SX/CV/con); 12C1 vẫn chọn được ở 12C2 dù lọc cả hai. **Hành vi khác máy còn chờ xác nhận nghiệp vụ**, không coi là đã chốt. Tính dòng tick khớp lọc và đọc snapshot kế hoạch khác cùng ngày; loại bản lưu của kế hoạch đang sửa. Giữ người chính dòng kể cả trùng cũ; bỏ phân công/xóa con/bỏ tick thì hiện lại nếu không còn phân công cùng phạm vi khác. Chỉ lọc options, không sửa dữ liệu ngoài phạm vi; chưa chọn máy/ca không suy đoán. Cảnh báo khi không đọc đủ dữ liệu lưu (lỗi hoặc ≥500 bản/ngày); `staffOptions.ts`. Chưa loại trừ theo giao giờ của từng con.
- Form lấy lệnh có ngày bắt đầu (`ngay_bat_dau`, fallback ngày giờ bắt đầu/ngày hiển thị) không sau **Ngày kế hoạch**, đồng thời khớp ca phía trên. Khi lưu chỉ lấy dòng đã tick **đang khớp bộ lọc**, không lưu dòng ẩn khác ngày/ca. CV nhập trực tiếp thuộc ngày kế hoạch hiện tại; xem/in snapshot đã lưu không lọc lại theo ngày của lệnh gốc.
- Cột Nhân sự của dòng Lệnh SX cho tick chọn nhiều người ngay trong form; **Lưu kế hoạch** ghi cả snapshot và `lenh_sx.nhan_su`. Bỏ hết người = `Chưa phân công` trên lệnh. Không ghi lịch phân công chi tiết; client cũ không gửi `nhan_su` không bị ghi đè nhân sự lệnh.

## Tab 5. Nguyên Vật liệu (nguồn: sổ trộn)

- Form và Chi tiết lịch sử có tab thứ 5. `MaterialsView.tsx` gọi `GET /api/so-tron?ngay=<ngày kế hoạch>&limit=300` (xem `so_tron.md`), không ghi DB, không migration.
- `soTronMaterials.ts` (`buildMaterialsByMachineAndOrder`): Máy = `so_tron.ma_may/ten_may`, Lệnh SX = `so_tron.lenh_sx[].ma_lenh` (chỉ lệnh có trong dòng Lệnh SX đang chọn của kế hoạch), NVL = `so_tron.bang_nvl[]` (`ma_nvl`, `ten_nvl_sx` fallback `ten_nvl`, `dvt`, `tong`) gắn đúng lệnh qua `bang_nvl[].lenh_sx[]`. Cùng NVL nhiều ca được cộng dồn. Dòng NVL không ghi lệnh chỉ gán khi sổ trộn đó có đúng 1 lệnh.
- Form lọc thêm theo ca đang lọc (`shiftNamesMatch`); lịch sử không lọc ca, dùng ngày `ngay_ke_hoach` của kế hoạch. Test: `tests/unit/productionPlanSoTronMaterials.test.ts`.
- Số liệu là **kg thực tế đã ghi trong sổ trộn**, không phải định mức PTĐM; chưa có sổ trộn thì hiện thông báo trống.

## Tab 6. Ghi chú & Khung vàng bản in ma trận

- Ghi chú kế hoạch được đưa thành Tab riêng thứ 6 trong form Kế hoạch SX (`ProductionPlanModal`) và khối Chi tiết kế hoạch trong lịch sử (`ProductionPlanHistoryPanel`).
- **Mô hình dữ liệu & Persistence:** Cột `ghi_chu` đã có sẵn trong bảng `ke_hoach_san_xuat` từ `supabase-ke-hoach-sx.sql`; API `PUT /api/ke-hoach-sx` và `GET /api/ke-hoach-sx` đã hỗ trợ đầy đủ qua `saveProductionPlanSnapshot`, không cần SQL migration mới.
- **Component & Tính năng:** `ProductionPlanNotesTab.tsx`:
  - Khung soạn thảo ghi chú chung rộng rãi, hỗ trợ đếm ký tự và nút xóa nội dung nhanh.
  - Gợi ý chèn nhanh nội dung chuẩn xưởng: An toàn lao động, Bàn giao ca, Kiểm tra chất lượng, Bảo dưỡng máy, Nguyên vật liệu, Tiến độ đơn hàng.
  - Thẻ Live Preview mô phỏng chính xác khung vàng chân trang của bản in ma trận (`border-2 border-amber-500 bg-amber-50 text-amber-950`).
  - Đồng bộ 2 chiều với ô nhập ghi chú ở phần thông tin đầu trang và lưu tự động khi bấm «Lưu kế hoạch SX».
- **Bản in ma trận:** `ProductionPlanMatrixPrintSheet.tsx` hiển thị khung vàng nổi bật ở chân trang (`.production-plan-matrix-note-box`); lấy trực tiếp nội dung từ Tab Ghi chú (`planNote` / `header.ghi_chu`), tự động fallback sang quy chuẩn an toàn, vận hành và bàn giao ca mặc định của nhà máy khi để trống. CSS in ấn (`src/index.css`) kích hoạt `-webkit-print-color-adjust: exact` bảo đảm viền vàng và nền vàng hổ phách in ra đúng màu.
- Test: `tests/unit/productionPlanMatrixPrint.test.ts`.

## SL ngày + PTĐM

- Màn xem "Chi tiết kế hoạch" → tab 1 Lệnh SX: dưới mỗi lệnh hiện luôn bảng SP (Mã SP, Tên sản xuất, ĐVT, SL kế hoạch, Đã SX) từ snapshot đã lưu.
- Trong chi tiết lệnh có thể bỏ chọn từng sản phẩm và nhập SL kế hoạch ngày trực tiếp; snapshot chỉ lưu sản phẩm được chọn. Các ô phân bổ Bắc/Trung/Nam vẫn tự cộng vào SL khi chỉnh phân bổ. Bảng SP của mọi lệnh SX **mở sẵn** khi mở form; khi sửa kế hoạch đã lưu, SP đã bỏ chọn lúc lưu vẫn hiện lại (bỏ tick) để chọn lại (`mergeSavedPlanProducts`, `computeExcludedPlanProductKeys` trong `index.tsx`).
- Mỗi dòng lệnh: JSON `san_pham[]` có `so_luong` (SL kế hoạch ngày), `so_luong_lenh`, `so_luong_da_sx`.
- Form tạo chỉ hiện lệnh trạng thái `Chờ sx`, lọc theo ca; `so_luong` = tổng SLSX Bắc + Trung + Nam.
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
- **Bản in Phân công công việc (Lịch làm việc theo ngày các tổ):**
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
