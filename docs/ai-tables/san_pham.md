# san_pham

Ghép tên sản xuất: `composeProductionDisplayName` trong `src/utils/productProductionName.ts` gộp độ li và định mức li bằng dấu cách (`4li (đm 3.8 li)`); dấu `-` chỉ phân tách với các cụm khác.

Form sửa SP truyền `doDaiTamTieuChuan` (Mét dài ĐM) vào hàm ghép để nhựa Sóng giữ đúng phần `(đm … kg/…m)` theo thông số nhập.

`normalizeProducts` và hàm ghép tên dùng chung quy tắc nối định mức bằng dấu cách khi liền sau thông số tương ứng, ví dụ `4li (đm 3.8 li)`, `11 SÓNG (đm 4.8 kg/6m)` hoặc `SÓNG PHẲNG (đm 4.8 kg/6m)`. Danh sách và form sửa chuẩn hóa tên cũ khi đọc dữ liệu.

| | |
|---|---|
| **Bảng** | `san_pham` |
| **Tab** | `products` → `/san-pham` |
| SQL | `supabase-san-pham.sql`, `supabase-san-pham-mien-ton-ky.sql` (cột `nhap_trong_ky` / `xuat_trong_ky` / `ton_cuoi_ky` trên `san_pham_mb` và `san_pham_mn`), `supabase-san-pham-ma-amis-khong-unique.sql`, `supabase-san-pham-dinh-muc.sql`, `supabase-san-pham-npl-phan-tram.sql`, `supabase-san-pham-nhom-vthh-kinh-doanh.sql`, `supabase-san-pham-nhom-vthh-them-khac.sql`, `supabase-san-pham-ton-dau-ky.sql`, `supabase-san-pham-kiem-kho-dong-bo.sql`, `supabase-san-pham-thong-so-sx.sql`, `supabase-san-pham-kho-rong.sql` (**đổi `do_day_m` thành `kho_rong`, xóa cột cũ**), `supabase-san-pham-ma-amis-cu.sql`, `supabase-san-pham-tcmb-zem-so-song.sql`, `supabase-san-pham-mau-np-tcmn.sql`, `supabase-san-pham-do-dai-tam-tieu-chuan.sql`, **`supabase-san-pham-mien-ghi-chu.sql`** (`ghi_chu_san_pham` trên `san_pham`, `san_pham_mb` / `san_pham_mn`), **`supabase-san-pham-kho-cuon-trong-luong.sql`** (**DROP** `kho_cuon` / `chieu_dai_cuon` / trọng lượng trên SP — dùng `san_pham_quy_doi`), **`supabase-san-pham-ten-ghep.sql`** (**DROP** `ten_ghep` — chỉ dùng `ten_san_xuat`), `supabase-san-pham-mien-conversion-precision.sql` (**mở rộng độ chính xác số quy đổi miền Bắc/Nam**), **`supabase-san-pham-audit-log.sql`** |

## API (`server.ts`)

| Method | Path | Dòng |
|--------|------|------|
| GET | `/api/san-pham` | ~7394 |
| GET | `/api/san-pham?format=table&mien=...` | Đơn hàng: Miền Bắc → `san_pham_mb`, Miền Nam → `san_pham_mn`, Tất cả → gộp hai nguồn, phân trang + khử trùng ID. Không truyền mien giữ API danh mục san_pham cũ. Quy tắc trong `src/utils/orderScope.ts`. |
| — | *(dùng bởi `/kho-hang` 2 tab Miền Bắc/Miền Nam)* | `?format=table&mien=Miền Bắc` chỉ `san_pham_mb`, `Miền Nam` chỉ `san_pham_mn` (đã xác nhận trên DB: 884 / 1716 dòng, `id` không trùng giữa hai bảng, `ma_sp` **không unique** trong từng bảng). Ghép tồn theo `id` / `ma_sp+ten_sp+ten_san_xuat`, xem [nhap_kho.md](./nhap_kho.md). |
| POST | `/api/san-pham` | ~7460 |
| GET | `/api/san-pham/:id/with-conversions` | Đọc bản ghi SP và đầy đủ quy đổi theo ID để tạo/chọn biến thể từ đơn hàng |
| POST | `/api/san-pham/import-batch` | batch insert `creates` + upsert `updates` (chunk phía client ~150) |
| PATCH | `/api/san-pham/:id` | ~7663 |
| GET | `/api/san-pham/:id/phieu-kho?loai=nhap\|xuat` | Nhật ký phiếu SP — khối Tồn kho + tab Nhập/Xuất kho trên `/kho-hang` & `/san-pham` |
| GET | `/api/san-pham/:id/audit-log` | Nhật ký tạo/sửa/xóa — `san_pham_audit_log` |
| DELETE | `/api/san-pham` | ~7626 |
| POST | `/api/kiem-kho/dong-bo-ton-dau` | Đồng bộ phiếu kiểm kho vào `ton_dau_ky` |

**Audit log:** client gửi header `X-Actor-Id` / `X-Actor-Username` / `X-Actor-Name` được mã hóa `encodeURIComponent`, kèm `X-Actor-Encoding: uri-component` (`src/utils/productActorHeaders.ts`). Server giải mã bằng `src/utils/productActor.ts` (vẫn đọc header cũ), ghi `san_pham_audit_log` (action + `changes` jsonb field→`{old,new,label}`) và stamp `created_by_*` / `updated_by_*` trên `san_pham` nếu đã chạy migration. UI form sửa SP: khối **Lịch sử thao tác**. Giá trị `changes[].old/new` có thể là object (vd quy đổi) — UI render qua `formatAuditValue` (JSON.stringify) để không crash trắng màn hình.

## Frontend

`POST /api/san-pham` hỗ trợ `createOrReuse: true` cho đơn hàng: bắt buộc đủ mã/tên/tên SX + quy đổi theo ĐVT; trùng nhận diện (`ma_amis+ten_sp+ten_san_xuat`) trả `{reused: true, product: {id}}`, không ghi đè. SP mới cấp `ma_sp = VAR-<hash bộ nhận diện>` độc lập `ma_amis`, tồn kho bằng 0. Lỗi lưu quy đổi xóa quy đổi mới trước rồi hoàn tác SP mới. Client phải đọc lại `with-conversions` trước khi chọn sản phẩm vào đơn.

| File | Nội dung |
|------|----------|
| `src/features/san-pham/index.tsx` | Panel / logic chính |
| `src/features/san-pham/ProductDetailLedger.tsx` | Tab **Sổ chi tiết** (mặc định khi click SP): bảng lịch sử NX/tồn kiểu sổ VT HH theo tháng |
| `src/features/san-pham/types.ts` | Panel / logic chính |
| `src/features/san-pham/productFieldClass.ts` | Panel / logic chính |
| `src/App.tsx` | Shell routing — import panel, không chứa logic bảng |
| `src/features/_shared/` | Helper dùng chung (storage, hr, recordHelpers) |


## Nẹp và hàng hóa

Nhóm `TP; PX Nẹp` (ĐVT `Cây`, hiện ở Kho Nẹp) và `HH` (hàng mua về bán, hiện ở Kho hàng hóa). `Cây` quy đổi như `Tấm`: kg/cây lưu ở `trong_luong_kg_tam`, mét dài/cây ở `kho_tam_dai`; không có cột riêng.

## Cột quan trọng

**Đã kiểm tra trực tiếp DB ngày 21/11/2026:** cả `san_pham`, `san_pham_mb`, `san_pham_mn` không có cột `ten_ghep` (PostgreSQL 42703). Code danh mục/đơn hàng/lệnh SX/phiếu trộn chỉ đọc `ten_san_xuat` (`productionName` nội bộ), không đọc fallback hoặc lưu một tên thứ hai. `supabase-san-pham-ten-ghep.sql` bao phủ cả ba bảng cho các môi trường chưa dọn.

`ma_sp`, `ten_sp`, `ten_san_xuat`, `don_vi` (`m`, `m2`, `Tấm`), `nhom_vthh`, `ton_dau_ky`, `npl_phan_tram` (JSON NPL, mỗi dòng lưu thêm `ten_nvl_sx` tương ứng từ Kho NVL).

Danh sách `/san-pham` lọc bằng **Nhóm** (`nhom_vthh`), **Màu** (`mau`), **Màng** (`mang`) và **ĐM** (`do_li_dm` hoặc `dinh_muc_kg`). Không còn lọc Tính chất.

Trên `san_pham_mb` và `san_pham_mn`: `ton_dau_ky` giữ số tồn đầu đã lưu. `nhap_trong_ky` và `xuat_trong_ky` là tổng số lượng từ `phieu_nhap_kho` / `phieu_xuat_kho` (ghép cùng luật `/kho-hang`, không cộng theo `ma_sp` đơn lẻ). `ton_cuoi_ky` = tồn đầu + nhập − xuất. `refreshSanPhamMienTonKy` ghi lại sau khi lưu hoặc xóa phiếu thành phẩm.

**Thứ tự danh sách hiển thị:** tăng dần theo **kg** (`tong_trong_luong` / `dinh_muc_kg`) rồi **số m** (`do_dai_m`) — `sortProductsByKgThenMeters` (`src/utils/productProductionName.ts`). Cùng luật trên dropdown Mã AMIS form đơn hàng (`normalizeOrderProducts` / `filterOrderProductsByRegion`).

Sản phẩm ĐVT `Cây` (nẹp): kg/cây lưu ở cột riêng `trong_luong_kg_cay` (`san_pham_mb` / `san_pham_mn` / `san_pham_quy_doi`), migration `supabase-san-pham-trong-luong-cay.sql` (chưa chạy thì chỉ không lưu được SP ĐVT Cây), dọn số cũ ở cột kg/tấm bằng `supabase-san-pham-trong-luong-cay-don-cot-tam.sql` (chạy sau khi deploy). Khi số chưa chuyển, `barWeightKg` (`src/utils/productUnitConversion.ts`) đọc tạm `trong_luong_kg_tam`. API không ghi cột này nếu client không gửi `kgPerBar`.

Các cột số có đơn vị trong bảng `/san-pham` hiển thị theo chuẩn `en-US`: dấu phẩy phân tách hàng nghìn, dấu chấm thập phân; quy đổi giữ giới hạn hiển thị tối đa 4 chữ số thập phân.

**Mã AMIS mới (lệnh cắt lẻ kho):** `ma_amis` của dòng biến thể CHÍNH LÀ mã mới (hạ khổ/hạ li/hạ mét/dán tem, sinh bằng `buildMaAmisMoi` trong `src/utils/productProductionName.ts`, mỗi biến thể một dòng SP) + `ma_amis_cu` (mã chuẩn gốc để truy vết/tổng hợp). Migration `supabase-san-pham-ma-amis-cu.sql`. Lookup mã nhận `ma_sp/ma_amis/ma_sp_moi/ma_amis_cu`. Unique: `ma_amis + ten_sp + ten_san_xuat` **hoặc** `ma_amis + ten_sp + ten_ghep`.

Thông số sản xuất (migration `supabase-san-pham-thong-so-sx.sql` + `supabase-san-pham-tcmb-zem-so-song.sql` + `supabase-san-pham-mau-np-tcmn.sql` + `supabase-san-pham-do-dai-tam-tieu-chuan.sql`): `ten_goc`, `mau`, `np`, `tcmn`, `gia_re`, `off`, `do_li`, `do_li_dm` (**chỉ** `(đm n li)`), `dinh_muc_kg` (`(đm n kg)`), `do_dai_tam_tieu_chuan` (mét dài tấm tiêu chuẩn của ĐM kg Sóng, vd `6m` trong `ĐM 9.5KG/6M` — **không** phải `do_dai_m`), `zem`, `so_song`, `tcmb` (boolean), `kho_rong`, `do_dai_m`, `mang`, `hang_phe`.  
**`mau`**: cột riêng. `Trắng` và `trắng sữa` là hai màu khác nhau; `trắng xứ` chuẩn hóa thành `trắng sữa`. Ghép tên lấy màu từ cột này, không cắt chữ `trắng` ra khỏi `trắng sữa`.  
**`do_li`**: chỉ nhận token `…li` tường minh (từ mã AMIS `- Nli` hoặc tên SX, chấp nhận dạng `10i` → chuẩn hóa `10li` qua `normalizeDoLiToken`); chứa KG hay ZEM thì không phải độ li (bỏ, suy tiếp hoặc để trống). **Tên có ZEM** (`6ZEM`, `8ZEM`…): không lấy `do_li`/`do_li_dm` (đm-li); ZEM tách sang cột `zem` và ghép **sau số sóng** (Sóng) hoặc **sau màu** (Đặc) — tức là token cuối của `ten_goc` trong tên canonical. Sửa dữ liệu cũ: `supabase-san-pham-xoa-do-li-zem.sql`.
**`do_li_dm` tự tính (Đặc)**: li < 1 → −0.05; li < 2.8 → −0.1; li < 5 → −0.2; còn lại → −0.3 (vd 0.8→0.75, 2.8→2.6, 5→4.7). Tên có sẵn thì giữ. Rỗng/Sóng không tự tính. `(đm n kg)` **không** nằm ở `do_li_dm` nữa mà ở `dinh_muc_kg` (API tự route khi client cũ gửi kg vào `do_li_dm`).
**`tcmb`** (checkbox form): `true` → chèn chữ `TCMB` ở phần thông số, sau token Sóng/ZEM và trước độ li/khổ/mét dài. **`so_song`**: số sóng (`11` của `11 SÓNG`) — đổi số thì thay tại chỗ trong `ten_goc` (`11 SÓNG` → `13 SÓNG`), chưa có thì nối `- N SÓNG`.
**`ten_goc`**: cắt đuôi li trùng `do_li` (`stripDuplicateLiFromTenGoc`, trừ khi trong ngoặc). Sửa dữ liệu cũ: `supabase-san-pham-sua-ten-goc-trung-li.sql`.
**`kho_rong`**: cột khổ rộng chính thức trong `san_pham`; chạy `supabase-san-pham-kho-rong.sql` để chuyển dữ liệu và xóa `do_day_m` trước các migration SQL cập nhật tên ghép. Frontend nội bộ vẫn dùng thuộc tính `doDayM`, API ánh xạ vào `kho_rong`. Cột `do_day_m` của bảng `nhap_kho` là trường riêng và tiếp tục được giữ.
**`ten_san_xuat` canonical:** lưu **chuỗi đã ghép**: tên gốc (ZEM theo quy tắc Sóng/Đặc) → thông số và quy cách (TCMB/TCMN, độ li, ĐM, khổ, mét dài) → **Màng → Hàng phế/NP → Giá rẻ** ở cuối. Các phân đoạn nối bằng `-` dính liền, **không khoảng trống quanh `-`** (khớp định dạng `ten_san_xuat` đã lưu trong `san_pham_mb`/`san_pham_mn`, vd `…TRẮNG-10li (đm 9.7 li)-1.22m-9m-STD`); parser vẫn đọc được tên cũ có `" - "`. Cùng thứ tự áp dụng cho Sóng, Đặc, Rỗng và tên tạo từ Excel. Composer áp dụng thứ tự này khi tạo hoặc sửa tên sản xuất. Dữ liệu hiện có đã được chuẩn hóa trên `san_pham`, `san_pham_mb`, `san_pham_mn`; 24 dòng gây trùng khóa nhận diện được giữ nguyên. Backfill ghi audit với actor `codex-production-name-structure`. Tên snapshot trong đơn hàng/lệnh SX cũ không bị sửa. **Đã bỏ cột `ten_ghep`** trên danh mục SP (`supabase-san-pham-ten-ghep.sql` = DROP). **Đã bỏ** `tong_trong_luong` / `kho_cuon` / `chieu_dai_cuon` / `trong_luong_loi` / `trong_luong_tui` / `trong_luong_nhua` trên `san_pham` (`supabase-san-pham-kho-cuon-trong-luong.sql` = DROP) — khổ cuộn & TL quy đổi chỉ ở `san_pham_quy_doi`. Danh sách `/san-pham` cột **Tên sản xuất** = `ten_san_xuat`. **Rỗng: bỏ khổ 2.1m mặc định khỏi tên** (`DEFAULT_RONG_WIDTH_M`, khổ khác vẫn giữ) **nhưng DB vẫn lưu `kho_rong`**. **Đặc và Rỗng: không có ĐM kg** — không ghép `(đm n kg)` vào tên SX và không tự điền cột `dinh_muc_kg` khi thêm mới. **Sóng: không hiện khổ rộng trong tên SX** (DB vẫn lưu `kho_rong`); **mét dài luôn có hậu tố `m`** (`2` → `2m`). **Thập phân trong tên SX / `kho_rong` / `do_dai_m`:** dấu `,` → `.` (`4,8` → `4.8`). Form gọi ô khổ **Khổ rộng (m)** (cột DB là `kho_rong`).
**Cảnh báo cấu trúc khi tạo SP:** `getProductionNameStructureWarnings` cảnh báo dấu gạch nối lặp, sai đầu tên theo nhóm, thứ tự Màng → Hàng phế/NP/OFF → Giá rẻ và phần cuối bị trùng. Không bắt buộc có các thông số tùy chọn; cảnh báo không chặn lưu.
**Trắng sứ ngừng kinh doanh**: Đặc có AMIS `STD01*` hoặc tên chứa `trắng sứ` → form thêm/sửa chặn, import bỏ qua (báo số dòng), API thêm/sửa/import-batch chặn 400; xóa dữ liệu cũ bằng `supabase-san-pham-xoa-trang-su.sql` (chạy tay, có SELECT preview).
**`hang_phe` chỉ khi `ten_san_xuat` ghi rõ** (`hàng chạy 100% NS Off` / `hàng 100% NS Off` / `hàng chạy 100% phế` / `hàng 100% phế` / `chạy 100% phế` / `hàng nguyên phế` / `hàng tiêu chuẩn` / `100%NS`→chuẩn hóa `100% NS` / `(GIÁ RẺ)` sóng NP2 → chuẩn hóa `Giá rẻ`); không suy diễn từ mã AMIS hay token `NP`. **Đặc + token `OFF` / `NS Off` trên tên:** chuẩn hóa `hang_phe` + tên SX thành **`hàng chạy 100% NS Off`** (bỏ `OFF` trần). Form chỉ tự đổi Hàng phế khi tên có marker, còn lại giữ giá trị đang có. Sửa dữ liệu cũ: `supabase-san-pham-fix-hang-phe.sql`; cập nhật riêng hàng nguyên phế: `supabase-san-pham-cap-nhat-hang-nguyen-phe.sql`; dropdown thêm `(GIÁ RẺ)`, `100% NS`, `hàng chạy 100% NS Off`; dropdown màng thêm `LUX`. Đơn cắt lẻ (`replaceCutLengthMeters`) thay mét dài chính và giữ cụm Màng – Phế/NP/OFF – Giá rẻ ở cuối tên.
**Import Excel** (`productCatalogExcel.ts`): cột mới `ZEM`, `Số sóng`, `ĐM (đm li)`, `ĐM (đm kg)`, `TCMB` (`x`/`1`/`có`); Độ li ghi tay chứa KG thì bỏ, dùng suy từ tên SX; ĐVT `CUỘN, TẤM` chuẩn hóa về `Tấm`; compose `ten_san_xuat` từ thông số và lưu DB. File cũ ghi `(đm n kg)` vào cột đm-li vẫn được tự route sang `dinh_muc_kg`.
**Form SP (cắt lẻ):** `Mét dài` (`doDaiM`, parse qua `parseDoDaiMLength`) **chính là** `Khổ tấm dài (m dài/tấm)` — đổi Mét dài thì Khổ tấm dài luôn đồng bộ theo (kể cả ô đã gõ tay), các thông tin gốc (khổ tấm rộng, khổ cuộn rộng/dài, diện tích, kg/1 m dài, kg/m2) giữ nguyên rồi tính lại `Trọng lượng (kg/Tấm)`, kg/cuộn theo `autoCalculateProductConversion`. Dữ liệu đã lưu lúc mở form không bị tự sửa (chỉ đồng bộ khi `doDaiM` đổi). Thêm mới: chọn SP chính theo AMIS → lấy sẵn toàn bộ quy đổi gốc nếu khối đang trống.
**Unique:** API chặn trùng nếu khớp `ma_amis + ten_sp + ten_san_xuat` (`findDuplicateProductIdentity`). Không tạo unique constraint DB mới trên các cột thông số.

Utils ghép tên: `src/utils/productProductionName.ts` (Đặc/Rỗng/Sóng; Sóng `do_dai_m` đúng theo tên SX của dòng; Đặc ưu tiên 8/9/20/30m làm m dài).

Đồng bộ kiểm kho dùng `supabase-san-pham-kiem-kho-dong-bo.sql` trên DB chính để bảo đảm mỗi `kiem_kho.id` chỉ cộng một lần.

Danh sách chỉ hiển thị `Thành phẩm`; mỗi sản phẩm là nhóm dòng, các đơn vị quy đổi hợp lệ (`m`, `m2`, `Tấm`, `kg`) nằm ở dòng con. Plan/mockup: `plan_danh_sach_san_pham.md`.

- `TP; PX Sóng` chọn được `Tấm`/`Cuộn` (form hiện dropdown khi nhóm có >1 ĐVT; `allowedOrderUnits` trong `src/features/_shared/orderHelpers.ts` dùng chung cho đơn hàng/lệnh SX).
- Chọn mã AMIS trong form tự fill Nhóm VTHH + Đơn vị tính + Tỷ lệ hàng hỏng (ưu tiên giá trị đã lưu của SP, fallback quy tắc nhóm).

### Excel danh mục SP

Đồng bộ quy đổi từ master miền vào `san_pham_mb` / `san_pham_mn`: `scripts/sync-region-conversions-from-excel.mjs` (mặc định dry-run; `--apply` mới ghi DB). Script dùng số thô/cached formula trong Excel, khóa `ma_amis + ten_san_xuat`, và chỉ sửa cột quy đổi. Chạy `supabase-san-pham-mien-conversion-precision.sql` trước nếu DB đang giới hạn numeric scale để tránh làm tròn.

Import bộ quy đổi vào `san_pham_quy_doi` từ 2 file master: `scripts/import-region-conversions-to-quy-doi.mjs` (dry-run mặc định, `--apply` ghi DB). Ghép theo `ma_amis + ten_san_xuat`, sau đó dùng `id` khớp được từ `san_pham_mb` / `san_pham_mn`; cần chạy `supabase-san-pham-quy-doi-region-ids.sql` để bảng quy đổi nhận ID từ ba catalog.

- ĐM kg Sóng nhận cả tên master không có nhãn ĐM: `5KG/6M`, `5,2KG/6M`, `5KG/6`; lưu riêng `dinh_muc_kg` và `do_dai_tam_tieu_chuan`, rồi ghép `(đm n kg/6m)` (khớp V01; vẫn đọc được nhãn cũ `( ĐM nKG/6M )`). Nhãn `(đm n kg)` tường minh vẫn được ưu tiên. Không tính lại các ô quy đổi từ tên này. Sóng + ZEM ghép `N SÓNG - nZEM`.

- Nút **Tải mẫu Excel** / **Tải Excel lên** (và **Tải mẫu Excel SP**) — `src/utils/productCatalogExcel.ts`
- Mẫu gọn theo miền nam v2: `Mã AMIS`, `Tên sản phẩm`, `Tên sản xuất mới`, `Loại`, `ĐVT`, `Tên gốc` (chỉ loại: `NHỰA SÓNG` / `Tấm nhựa đặc` / `Tấm nhựa rỗng`), thông số SX (`ZEM`, `Số sóng`, `ĐM`, `Mét dài ĐM`, `Màu`…) — **không** cột tồn kho / lõi túi
- Parser vẫn đọc file cũ (`Mã SP`, `Nhóm`, `Đơn vị`…); thiếu `Mã SP` thì lấy `Mã AMIS`; ưu tiên sheet tên `Sản phẩm`
- Quy đổi: `productConversionExcel.ts` ưu tiên sheet `Import quy doi` (file 2 sheet Phú Thọ); đọc Excel `raw: true` — **không làm tròn** theo format ô
- Catalog Excel cũng `raw: true` (`productCatalogExcel.ts`) — giữ đủ số lẻ trọng lượng / khổ (`cellToText` / `toPrecision(15)`)
- **Ô trống khi cập nhật giữ nguyên DB** (`productCatalogRowToPayload(..., { forUpdate: true })` bỏ field tương ứng ô Excel trống). Thêm mới vẫn điền đủ field.
- **Xem trước trước khi ghi:** modal báo thêm/cập nhật, mã trùng trong file (last-wins dòng cuối), cảnh báo cùng mã khác tên/tên SX; xác nhận mới gọi `POST /api/san-pham/import-batch` (chunk ~150).
- **Hàng phế:** chỉ cột Excel hoặc marker tường minh trong tên SX (`resolveImportHangPhe` / Đặc+OFF); **không** suy từ token `NP`.
- Upsert theo `ma_sp` — API chặn trùng `ma_amis + ten_sp + (ten_san_xuat hoặc ten_ghep)` bằng truy vấn tồn tại trực tiếp trong DB
- Nếu DB còn unique `ma_amis`: chạy `supabase-san-pham-ma-amis-khong-unique.sql`
- File mẫu cũ kiểu Tên NVL/Loại/Giá trị → báo lỗi hướng dẫn dùng mẫu danh mục
- Định mức NVL riêng: **Mẫu định mức NVL** / **Nhập định mức NVL**

### Tìm kiếm tên/mã sản phẩm

Bộ chuẩn hóa chung: `src/utils/searchNormalize.ts` (test: `tests/unit/searchNormalize.test.ts`). Dùng ở `SearchableSelect` (`src/components/shared/`, mọi ô chọn SP/AMIS) và ô tìm danh sách `/san-pham` (`filteredProducts`). Fold NFKC + bỏ dấu + `đ`; `2,5`=`2.5`=`2.50`; `2.5li`=`2.5 ly`=`2.5mm`=`li 2.5`; `250cm`=`2.5m`; `2m4`=`2.4m`; số so theo GIÁ TRỊ (không so chuỗi con: `2` không khớp `12.5`), đơn vị khác loại không khớp (`2.5li` ≠ `2.5m`); số có 0 đầu (`01`) là phần mã. Chế độ gần đúng (sai 1 ký tự chữ ≥ 5 ký tự) chỉ chạy khi chế độ chặt trả 0 kết quả; số không bao giờ được nới. Dấu phẩy kẹp giữa 2 chữ số là thập phân, không tách từ khóa.

## Không đọc

Các file feature ở trên — không mở `App.monolith.backup.tsx` trừ khi cần tham chiếu lịch sử.


### Danh mục theo miền

`/san-pham` có hai tab SP Miền Bắc và SP Miền Nam. Đọc dùng `?format=table&mien=Miền Bắc|Miền Nam`; ghi CRUD/import dùng `?scope=mb|mn` tương ứng `san_pham_mb|san_pham_mn`. Không có `scope` giữ API danh mục cũ. Các cột quy đổi được lưu trực tiếp trên `san_pham_mb` / `san_pham_mn`; API quy đổi theo miền đọc/ghi các cột này, không phụ thuộc `san_pham_quy_doi_mb` / `san_pham_quy_doi_mn`. Nhật ký theo miền vẫn dùng bảng audit riêng. `san_pham_quy_doi` chỉ phục vụ catalog cũ không có scope. Lịch sử phiếu miền dùng `matchMienMovement` ghép duy nhất theo ID hoặc định danh trên cả hai miền, không ghép theo mã đơn lẻ. QR, đồng bộ kiểm kho và import định mức chưa hỗ trợ miền; không ghi vào danh mục cũ từ các chức năng đó.
