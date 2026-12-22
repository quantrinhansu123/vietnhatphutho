# bang_tron_vat_tu_dinh_muc

**Tên NVL:** JSON không còn lưu `ten_nvl`; giữ `material_id`, `ma_nvl`, `ten_nvl_san_xuat`. Form/in dùng tên sản xuất; đối chiếu theo ID và mã + tên sản xuất khi thiếu ID. Migration: `docs/nvl-document-production-name.md`.

| **Bảng** | `bang_tron_vat_tu_dinh_muc` |
| **Tab** | `/danh-sach-bao-cao-phoi-tron` → **Phiếu trộn định mức** |
| **SQL** | `supabase-bang-tron-vat-tu-dinh-muc.sql`, `supabase-bang-tron-vat-tu-dinh-muc-ngay-bat-buoc.sql`, `supabase-bang-tron-vat-tu-dinh-muc-ten-phieu.sql`, `supabase-bang-tron-vat-tu-dinh-muc-lich-su.sql`, `supabase-bang-tron-vat-tu-dinh-muc-may.sql` (cột `may`) |

**API:** `/api/bang-tron-vat-tu-dinh-muc`  
Query: `ngay`, `ca`, `q`  
**UI:** `MixingNormMaterialsTab.tsx` · in: `MixingNormRatioPrintSheet.tsx` (A4 dọc `@page mixing-norm-ratio-page`) · chọn nhanh theo nhóm: `MixingNormProductGroupModal.tsx` + `utils/mixingNormProductCategories.ts` (rule `.ai/Rule_hien_thi_san_pham_phieu_tron.xlsx`) · đối soát SL: `utils/mixingNormCoverage.ts` (khóa dòng = lệnh + productId/mã + tên SX + ghi chú + mét cắt + ĐVT, **không** dùng STT)
Gợi ý sang form phối trộn: `MixingReportForm.tsx` + `utils/mixingNormSuggestion.ts` (phiếu không ca khớp theo ngày)

**In / đối soát (19/11):** khoảng cách giữa khối SP khi in tăng (`mixing-norm-ratio-print-block`); tổng TL ngoài danh sách NVL = `tong_trong_luong` SP (cắt 4 số lẻ, không làm tròn 2 số rồi cộng lại); chọn nhanh sort khổ → độ li; form hiện banner đối soát TL/SP với lệnh SX.

**Lưới NVL chính:** Mã NVL rộng 160px; các cột Giá trị / % / Tổng trọng lượng tăng theo độ dài số của dòng và tổng. Header, dòng và tổng dùng chung template; màn hình hẹp cuộn ngang. Giá trị tính sẵn dùng `output` để không cắt nội dung như input chỉ đọc.

**Lưu phiếu (perf):** FE serialize NVL 1 lần / SP, `lan_tron` chỉ `{lan, tong_trong_luong}` (server gắn lại `nvl` từ công thức); sau lưu ghép `record` vào list thay vì `GET` full; validate NVL index theo mã.

**Nghiệp vụ hiện tại:**
- **Nhiều lệnh SX / 1 phiếu:** ô Lệnh SX là select2 chọn nhiều (`SearchableMultiSelect`); các lệnh phải **cùng máy/nhóm máy** — trùng tên máy chuẩn hóa hoặc cùng `loai_may` trong danh mục máy (lọc options + validate khi chọn/đổi máy/lưu, thông báo ghi rõ nhóm máy). `ma_lenh_sx` lưu text nối bằng dấu phẩy (vd `"LSX-001, LSX-002"`); API khớp token khi lọc nên tương thích ngược.
- **Bỏ ô Ca / Ngày / Ghi chú chung:** ngày phiếu tự điền (hôm nay khi tạo, giữ ngày cũ khi sửa); `ca` lưu `null`; ghi chú chung giữ lại khi sửa, phiếu mới để trống. Server không còn bắt buộc `ca`.
- **Máy phiếu:** ô Máy (select2, bắt buộc, lưu mã máy) mặc định theo máy chung các lệnh; danh sách hiển thị **tên máy** (tra `danh-sach-may` theo mã/tên). Tên máy in cạnh tiêu đề và có trong `ten_phieu`. Cột `may` (migration `...-may.sql`).
- **Tên phiếu PTĐM:** `PTĐM - <tên máy> - <mã lệnh SX>` (không ghép ngày; dùng **tên máy** không phải mã máy; nhiều mã nối bằng ` - `, vd `PTĐM - Máy Thổi 1 - LSX-001 - LSX-002`). List gộp `/danh-sach-bao-cao-phoi-tron` hiển thị tên này + `Máy <tên máy> · N SP`. Danh sách phiếu định mức có cột **Tổng** = cộng `tong_trong_luong` các SP công thức (không cộng block NVL phụ).
- **Trạng thái theo lệnh SX:** cột Trạng thái trên list suy từ lệnh liên quan (tất cả xong → Hoàn thành; có Đang sx → Đang sx; còn lại Chờ sx). Lệnh `Hoàn thành`/`Hủy` ẩn khỏi ô chọn lệnh, **chặn tạo PTĐM mới** (client + `POST` server tra `lenh_sx.trang_thai`), và phiếu của lệnh đã xong ẩn khỏi picker xuất kho NVL. Lệnh chỉ xuất hiện trong picker tạo mới khi `lenh_sx.can_ty_le_tron = true` và chưa có PTĐM. Server kiểm tra lại cờ này và tình trạng đã có phiếu khi lưu. Khi sửa, các lệnh đã gắn với chính phiếu đó vẫn được giữ; lệnh đã gắn với phiếu khác không được thêm. Nhãn option lệnh SX: `<mã lệnh> - <tên lệnh> - <tên máy>`. Options lọc cùng máy và sắp xếp lệnh tạo mới → cũ (`created_at`); dropdown giữ nguyên thứ tự này (`keepOptionsOrder`, hiện tối đa 200). Mã lệnh trong form nhưng không còn trong danh sách tải về hiện chip vàng cảnh báo (cho phép bỏ mã lẻ) thay vì biến mất.
- **Danh mục SP / hao hụt:** hao hụt lấy từ `ty_le_hao_hut` trên dòng SP của lệnh trước, lệnh cũ chưa có thì lấy từ danh mục. Form tải `/api/san-pham?format=table&mien=Tất cả` (`san_pham_mb` + `san_pham_mn`). Không bỏ `mien`: bảng `san_pham` rỗng làm hao hụt ra 0%. SP không có trong danh mục hiện cảnh báo thay vì 0%.
- **SP đã chọn (SP chính và SP phụ):** `renderSelectedProducts` hiện mỗi SP một dòng, chỉ #STT + mã + tên sản xuất, xếp theo khổ rồi m dài (`utils/mixingNormProductSize.ts`); chỉ đổi cách hiện, thứ tự lưu giữ nguyên.
- **Ghi chú sản phẩm:** textarea nhiều dòng; bản in giữ xuống dòng (`PrintNote`, `white-space: pre-wrap`).
- **Lệnh đổi SP cùng mã khác ID:** `utils/mixingNormReplacedProducts.ts` tìm SP không còn trên lệnh; form hiện nút “Thay bằng …” (đổi cả SP chính và NVL phụ, giữ NVL), không tự thay. Nút “Tính lại hao hụt” hiện khi tổng đã lưu lệch mức tính từ lệnh + danh mục.
- Mỗi lệnh SX chỉ được gắn với **một phiếu trộn định mức**. Mã lệnh đã nằm trong bất kỳ phiếu nào đều bị ẩn khỏi picker tạo mới và server chặn lưu phiếu trùng.
- Chỉ khi thêm/bớt/thay NVL chính, NVL phụ hoặc sửa giá trị của chúng (`hasMixingNormMaterialWeightChanges`), FE gửi `tao_lich_su: true`; API tạo dòng mới, giữ dòng cũ và gán `id_phieu_tron_dm_ban_dau` thẳng về phiếu gốc. Tên bản mới có hậu tố ` - tỷ lệ N`. Đổi SP, hao hụt, số lượng (tổng KG tính lại), tên, ghi chú… cập nhật tại chỗ, giữ nguyên tỷ lệ.
- `ngay` là ô nhập bắt buộc trên form và cột `bang_tron_vat_tu_dinh_muc.ngay` là `NOT NULL`.
- Nhân bản phiếu giữ lại `ma_lenh_sx`, người dùng chọn ngày cho phiếu mới.
- Phiếu xuất kho NVL tra định mức theo từng phiếu (`dinh_muc_id`), hiển thị tên PTĐM; cho phép tạo nhiều phiếu xuất từ cùng 1 PTĐM, chỉ ẩn PTĐM khi tất cả lệnh SX trong đó đã xong.
- Picker phiếu trộn thực tế hiển thị cả mã lệnh, ngày định mức và ca để phân biệt các phiếu.

## Mô hình

**Tìm NVL chính/phụ:** nhãn và chỉ mục tìm kiếm dùng mã chính `kho_nvl.ma_nhom` (thiếu mới dùng `ma_npl`), không hiển thị mã con. Giữ riêng từng ID danh mục, kể cả trùng mã chính. `ma_nvl` trên snapshot vẫn giữ mã gốc cùng `material_id` để đối chiếu phiếu kho hiện có.

### Tên sản phẩm

JSON `chi_tiet` không lưu khóa `ten_ghep`; dùng `ten_sp` làm nhãn phiếu và `ten_san_xuat` khi cần tên sản xuất. Dữ liệu cũ được dọn bằng `scripts/remove-ten-ghep-json-keys.mjs` sau khi có thể kết nối Supabase.

**1 form nhập = 1 dòng DB = 1 phiếu**

- `ten_phieu`: Tự động ghép theo quy tắc `PTĐM + ngày + ca + lệnh sản xuất` (ví dụ: `PTĐM - 2026-09-08 - Ca 1 - LSX-001`).
- `ma_lenh_sx`, `ngay`, `ca`, `ghi_chu`
- **Memory nghiệp vụ:** Khi chọn lệnh SX, form chỉ tạo **1 block công thức** và nạp toàn bộ sản phẩm của lệnh vào danh sách options của ô multi-select **Sản phẩm**; **không tự động chọn chip nào**. Người dùng tự chọn các sản phẩm trong cùng ô, không tạo mỗi sản phẩm thành một block/dòng riêng. Các dòng cùng `san_pham_id` chỉ hiện 1 chip và được cộng tổng trọng lượng quy đổi trước khi tính hao hụt; khác `san_pham_id` vẫn là các chip riêng trong cùng ô. Hao hụt/SL quy đổi/Tổng Cuộn-Tấm gộp theo `(san_pham_id, quy_cach_m_dai)` (cùng SP khác mét cắt tách dòng); JSON block lưu `san_pham_id`/`san_pham_ids` + `quy_cach_m_dai` (chung) hoặc `quy_cach_m_dai_list` (nhiều mét).
- **Chọn nhanh theo nhóm:** nút trên **từng block SP**, mở modal full màn hình gom SP lệnh SX theo rule Excel (Sóng/Đặc/Rỗng + **KHÁC**). Modal chỉ hiện SP của block đang mở + SP chưa chọn; SP đã gắn block khác bị ẩn. SP đang gắn block được tick sẵn. Có thể **tick từng SP** hoặc **tick cả nhóm** rồi Add; kéo thả / nút Chuyển để chỉnh cột. Add nhóm → `ten_sp` = tên nhóm; Add từng SP → gộp vào ô mã SP của block đang mở.
- Chip/label SP và phiếu in dùng **`ten_ghep`** (không hiện raw `ten_san_xuat`). Sau khi chọn SP, khối **Hao hụt theo sản phẩm** tự hiện `Tổng sản phẩm: n Cuộn, n Tấm` theo ĐVT trên lệnh SX.
- Mỗi SP (danh sách, form, phiếu in) hiện nhãn **Đặc** / **Rỗng** / **Sóng** theo nhóm VTHH `TP; PX …` (fallback tên SP). Tên phiếu và dòng meta phiếu in gom các loại có trên phiếu.
- Mỗi SP lưu thêm `so_luong_goc`, `ty_le_hao_hut`, `tong_trong_luong`, `dinh_luong_coi`, `so_lan_tron`, `ten_ghep`.
- `tong_trong_luong = so_luong_goc × (1 + ty_le_hao_hut / 100)` — % hàng hỏng cộng thêm vào SL quy đổi trước hao hụt (mặc định lấy từ `san_pham.ty_le_hao_hut`), không phải trừ đi.
- Form chỉ nhập **1 công thức "cối trộn tiêu chuẩn"** cho mỗi SP (không còn nhập riêng từng "Lần trộn N"); `so_lan_tron = ceil(tong_trong_luong / dinh_luong_coi)` chỉ mang tính thông tin. Khi lưu, hệ thống tự nhân bản công thức này thành `so_lan_tron` phần tử trong `lan_tron` (cối cuối lấy phần khối lượng còn lại) để tương thích với Phiếu trộn thực tế (`phieu_tron_thuc_te`), vốn cần theo dõi thực tế theo từng cối.
- **Định lượng 1 cối mẫu** tự điền bằng tổng Giá trị các dòng NVL chính và cập nhật khi sửa/xóa dòng; tổng giữ tối đa 4 chữ số thập phân. Giá trị nhập ở NVL chính/phụ cũng giới hạn 4 số lẻ. Quy ước số chung: `.` là thập phân, `,` là hàng nghìn; một dấu chấm như `6.125` luôn là số thập phân.
- `chi_tiet` jsonb = mảng sản phẩm:

```json
[{
  "ma_sp": "...",
  "ten_sp": "...",
  "tong_trong_luong": 1000,
  "dinh_luong_coi": 500,
  "so_lan_tron": 2,
  "nvl": [{ "ma_nvl", "ten_nvl", "ten_nvl_san_xuat", "gia_tri", "don_vi", "khoi_luong", "ty_le_coi", "ty_le_tong", "tong_khoi_luong" }]
}]
```

`khoi_luong` (kg, cho 1 cối): nếu `don_vi = %` → `dinh_luong_coi × gia_tri / 100`; nếu `kg` → bằng `gia_tri`.
`ty_le_coi` (%) = `gia_tri (kg) / dinh_luong_coi × 100`. `ty_le_tong` giữ nguyên bằng `ty_le_coi` vì tỷ lệ phối trộn không đổi theo mẻ. `tong_khoi_luong` (kg, cho cả SP) = `ty_le_tong / 100 × tong_trong_luong`, được làm tròn tối đa 2 chữ số thập phân ngay trên form thêm/sửa và khi lưu.

`ten_sp` là ô nhập tự do, **không tự động điền** từ catalog dù chọn 1 hay nhiều mã SP — người dùng luôn phải tự gõ tên hiển thị cho công nhân trộn.

Trong danh sách NVL của form thêm/sửa, ô chọn mã NVL tìm được theo mã, tên, tên NVL sản xuất và kho. Dropdown hiện `mã - tên sản xuất (kho)` (không có tên sản xuất thì dùng tên NVL); khi chọn, ô giữ mã + kho để phân biệt bản ghi trùng mã. NVL chính và NVL phụ được chọn ở hai danh sách riêng, mỗi danh sách giữ từng dòng danh mục theo `material_id`, không gộp các dòng trùng mã/tên và không giới hạn 50 kết quả tìm kiếm. NVL chính lọc loại **Nguyên vật liệu chính** ở mọi kho; NVL phụ lọc **Nguyên vật liệu phụ** ở mọi kho rồi lọc tiếp theo nhóm VTHH của xưởng. `material_id` lưu là id của đúng dòng kho được chọn; hai dòng có cùng mã nhưng ID khác nhau được coi là NVL khác nhau. Ô **Tên NVL sản xuất** là searchable select được lọc theo mã và tên NVL đang chọn, đồng thời cho phép nhập tùy chỉnh.

**Ô "Mã sản phẩm" trong mỗi dòng SP là multi-select, hiển thị `ma_amis — ten_san_xuat`** — 1 dòng SP (1 công thức "cối trộn tiêu chuẩn") có thể gán cho nhiều mã SP cùng lúc (`ma_sp` lưu dạng chuỗi nối bằng dấu phẩy, ví dụ `"A, B"`). **NVL chính không tự điền** khi chọn mã SP (không lấy từ `san_pham.npl_phan_tram`); người dùng tự bấm “Thêm NVL chính”. Đổi/thêm/bớt mã SP trên cùng 1 dòng **không xóa** NVL chính đã nhập.

Danh sách hiển thị **1 dòng / phiếu** (nhiều SP gộp trong phiếu). In A4 ngang: phiếu định mức in 1 bảng cối tiêu chuẩn/SP (kèm dòng "Tổng trọng lượng NVL cần"); cột tổng trọng lượng của NVL chính và tổng cuối bảng được làm tròn tối đa 2 chữ số thập phân. Các khối SP in **đúng thứ tự lúc tạo phiếu** (`chi_tiet`), không sắp theo mã/tên; NVL chính in trước, NVL phụ in sau nhưng vẫn giữ thứ tự đã lưu trong từng nhóm. Tiêu đề mỗi khối SP: chỉ tên hiển thị cho CN (`ten_sp`, chữ xanh), không dòng phụ Mã SP/`ten_ghep`; phiếu thực tế (`isActual`) vẫn in theo từng lần trộn, tối đa 6 lần trộn mỗi bảng và giữ dòng tên kỹ thuật.

**NVL phụ** nhập giống NVL chính: bấm **Thêm sản phẩm** → **tự điền + chọn các SP đã chọn ở block sản phẩm chính cùng vị trí** (block phụ #N lấy SP của block chính #N, có thể sửa lại; bỏ qua mã đã dùng ở block phụ khác để không trùng khi lưu), rồi **Thêm NVL phụ**. Không tự fill theo lệnh SX. Với **Băng dính / Tem**, ô **Chọn VTHH** tự điền Đặc / Sóng / Rỗng khi suy được một nhóm duy nhất từ: nhóm VTHH hoặc tên SP phụ → họ mã AMIS (`ECR`/`STS`/`STD`) → fallback SP chính trên phiếu (`resolveDefaultSecondaryVthh`). Tổng Cuộn/Tấm (theo lệnh SX) hiển thị theo từng block phụ và tổng toàn danh sách NVL phụ. Lưu thành block `loai: "nvl_phu"` (`ma_sp` nối bằng dấu phẩy). Trùng mã SP chỉ chặn **trong** NVL chính hoặc **trong** NVL phụ — cùng mã ở cả hai phần là hợp lệ. Phiếu cũ gắn `nvl_phu` trên từng SP công thức vẫn mở được; nhóm các SP cùng danh sách NVL phụ thành 1 block.

Picker NVL phụ luôn gồm toàn bộ danh mục có **Phân loại = Nguyên vật liệu phụ**, cộng thêm mọi NVL thuộc **Kho NVL phụ** và **Kho PC**; bộ lọc nhóm theo xưởng không ẩn các vật tư của hai kho này.

`nvl_phu[].don_vi` luôn lấy từ đơn vị chính `kho_nvl.don_vi` của NVL đã chọn; API tra lại danh mục trước khi lưu để không nhận đơn vị sai từ client/dữ liệu cũ.
Mỗi dòng NVL lưu kèm `material_id` trong JSON để phiếu xuất kho gộp đúng theo ID danh mục; API tra lại `kho_nvl.id` và bổ sung ID cho payload mới.

Khối lượng NVL phụ là **tổng trọng lượng (kg)** dùng cho toàn bộ SP, không có `% Cối trộn` và không có `Giá trị (kg/cối)`. Khi lưu, `gia_tri`, `khoi_luong` và `tong_khoi_luong` cùng mang giá trị tổng này; các trường tỷ lệ để `null`. Trên phiếu in, **toàn bộ NVL chính in trước**, rồi mới tới khối **Nguyên liệu phụ** (kể cả phiếu cũ gắn `nvl_phu` trên từng SP công thức). Bảng NVL phụ bỏ hẳn hai cột `% Cối trộn`, `Giá trị (kg/cối)`.

**Lưu ý san_pham_id (Quy tắc quan trọng):**
- Mỗi block sản phẩm (NVL chính & NVL phụ) **BẮT BUỘC** phải gắn `san_pham_id` hợp lệ.
- Hệ thống tự động dùng `resolveValidProductIds` để truy vết ID sản phẩm chuẩn từ `catalogProducts` / `selectedOrder` nếu `maSpIds` bị khuyết.
- Khi lưu, payload gửi backend luôn đảm bảo: `san_pham_id = validIds[0]` (không gửi chuỗi rỗng `""`) và `san_pham_ids = validIds` nếu chọn nhiều SP gộp. Nguồn validate client sẽ chặn và báo lỗi nếu sản phẩm hoàn toàn không có `san_pham_id` hợp lệ.
