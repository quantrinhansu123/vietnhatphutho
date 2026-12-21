# nhan_su

- `DELETE /api/nhan-su/:code/attachments` nhận `{ url }`: nút Xóa gọi ngay, chuyển file Drive trong đúng folder nhân viên vào thùng rác và cập nhật riêng `file_dinh_kem` trong Supabase, không cần bấm Cập nhật. Link ngoài chỉ gỡ khỏi danh sách đã lưu. Dùng so sánh JSON ban đầu khi ghi để tránh ghi đè thay đổi đồng thời.

### Kết nối Drive của tôi qua Google Identity Services SDK

- Server dùng `GOOGLE_DRIVE_CLIENT_ID` + `GOOGLE_DRIVE_CLIENT_SECRET` và đọc refresh token server-side từ `public.google_account`; service account chỉ dùng nếu không cấu hình OAuth (Shared Drive).
- Cấu hình callback Web OAuth Client: `http://127.0.0.1:43123/api/google-drive/oauth/callback`.
- Chạy `npm run connect:hr-drive`: trang local bind loopback, thời hạn 15 phút; nút dùng Google Identity Services Code Client SDK với `select_account` để luôn hiện bước chọn tài khoản. Backend chỉ lưu kết nối nếu xác minh đúng `itvietnhatpt@gmail.com`.
- Trên Vercel, nút **Đăng nhập Google Drive** mở luồng GIS popup và lưu refresh token qua backend. Với OAuth client, thêm `https://vietnhatphutho.vercel.app` vào **Authorized JavaScript origins** và **Authorized redirect URIs** (hoặc dùng hostname production của dự án). Backend chỉ nhận code từ cùng origin, xác minh email chính xác và quyền ghi folder trước khi lưu.
- Callback đổi authorization code rồi xác minh email đã xác thực qua Google UserInfo; chỉ khớp chính xác `itvietnhatpt@gmail.com` mới được kiểm tra folder và lưu refresh token vào `public.google_account`. Tài khoản khác bị từ chối và token không được lưu.
- Nếu đang có token cũ trong `.env`, chạy `npm run migrate:google-account` sau khi tạo bảng; script upsert token cho tài khoản đã xác minh và gỡ biến refresh token khỏi `.env`.
- Chạy migration `supabase-google-account.sql` một lần. Bảng bật RLS và chỉ backend dùng `SUPABASE_SERVICE_KEY` được truy cập. Công cụ kiểm tra folder và quyền thêm file trước khi upsert token. Không trả token cho browser, không in token ra log.
- Với Vercel, cấu hình `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_HR_FOLDER_ID`, `SUPABASE_URL` và `SUPABASE_SERVICE_KEY` trong môi trường server rồi redeploy. Refresh token nằm trong bảng Supabase, không nằm trong `.env` hoặc source.
- OAuth hiện xin scope Drive để dùng thư mục HSNS có sẵn; không giả định scope chỉ giới hạn một thư mục. Mã upload chỉ đặt file vào thư mục nhân sự dưới HSNS. Google Auth Platform ở chế độ Testing có thể làm refresh token hết hạn sau 7 ngày; cần cấu hình xuất bản phù hợp khi dùng lâu dài.

| **Bảng** | `nhan_su` |
| **Tab** | `hr` → `/nhan-su` |
| **SQL** | `supabase-nhan-su.sql`, `supabase-nhan-su-dang-nhap.sql`, `supabase-nhan-su-vi-tri.sql`, `supabase-nhan-su-vi-tri-gan.sql`, `supabase-nhan-su-quyen-xem.sql`, `supabase-nhan-su-soft-delete.sql`, `supabase-nhan-su-khu-vuc.sql`, `supabase-nhan-su-may-phan-cong.sql` (cột `may_phan_cong` jsonb: mảng `ma_may`, trống = không giới hạn máy), `supabase-nhan-su-ho-so-chi-tiet.sql` (`so_so_bao_hiem`, `so_cccd`, `hop_dong`, `mtcv`, `che_do_luong`, `ngay_vao_cong_ty`, `nguoi_lien_he` jsonb, `file_dinh_kem` jsonb; chạy `node scripts/migrate-nhan-su-ho-so-chi-tiet.mjs`), `supabase-nhan-su-checklist-ho-so-giay.sql` (`ho_so_giay` jsonb), `supabase-nhan-su-qc-le-manh-hung.sql` (cấp quyền toàn bộ mục QC cho Lê Mạnh Hùng) |

**API:** `server.ts` — `/api/nhan-su`, `POST /api/nhan-su/sync-vi-tri`, `POST /api/nhan-su/bulk-delete`, `POST /api/nhan-su/bulk-restore`, `POST /api/nhan-su/:code/restore`, `PATCH /api/nhan-su/:code/vi-tri-gan`, `POST /api/google-drive/hr-files/upload`, `GET /api/google-drive/hr-files/:fileId/content` (mọi tệp hồ sơ nhân sự qua Google Drive)
**UI:** `src/features/nhan-su/index.tsx` — `HumanResourcesPanel`, `StaffDetailModal`, `AddStaffModal`; tab **File đính kèm** có tải tài liệu theo loại (gồm Đánh giá thử việc, Phiếu yêu cầu đào tạo) và checklist giấy gồm Đơn xin việc, Cam kết bảo mật, Xác nhận bảo lãnh gia đình, Xác nhận học nội quy và sổ tay. Checklist lưu trong `nhan_su.ho_so_giay` (chạy migration `supabase-nhan-su-checklist-ho-so-giay.sql`).
**Gán vị trí (Cài đặt):** `src/features/cai-dat-thoi-gian/StaffRoleAssignmentPanel.tsx`  
**Utils:** `src/features/_shared/hr.ts`, `src/utils/shiftSettings.ts` — ca làm việc; `src/utils/staffExcel.ts` — mẫu/xuất/nhập Excel  
**Test:** `tests/unit/nhanSuHoSoChiTiet.test.ts`

### Excel

- **Tải mẫu Excel** / **Xuất Excel** / **Tải Excel lên** trên toolbar `/nhan-su`
- Cột: Mã NV, Họ tên, Phòng ban, Mã chức vụ, Địa điểm làm việc, Ngày vào làm, Giới tính, Ngày sinh, CCCD, Ngày cấp, Số BHXH, Số HĐLĐ, Địa chỉ, Trạng thái, NVKD miền (không có cột ca làm hoặc thông tin đăng nhập).
- Cần chạy `supabase-nhan-su-excel-fields.sql` để thêm giới tính, ngày sinh, ngày cấp CCCD, số HĐLĐ và địa chỉ vào bảng `nhan_su`.
- Mã nhân viên mới theo dạng `NV` + 4 chữ số (ví dụ `NV0001`); nhập thiếu mã thì tự sinh theo dạng này. Nhập: upsert theo `ma_nhan_su`; mật khẩu trống khi cập nhật thì giữ mật khẩu cũ

### Xóa hàng loạt (xóa mềm)

- Checkbox từng dòng + chọn đang xem / **Chọn hết** / **Xóa đã chọn** (xóa mềm)
- Khi tick đủ toàn bộ mã → confirm 2 lần trước khi xóa hết
- API: `POST /api/nhan-su/bulk-delete` body `{ codes: string[] }` (xóa mềm; thêm `hard: true` để xóa vĩnh viễn)

### Xóa mềm (soft delete)

- Migration: chạy `supabase-nhan-su-soft-delete.sql` (thêm cột `deleted_at`, `deleted_by`).
- `DELETE /api/nhan-su/:code` và `POST /api/nhan-su/bulk-delete` chỉ gán `deleted_at` (ẩn khỏi danh sách),
  không `DELETE` vật lý. Thêm `?hard=1` / `{ hard: true }` để xóa vĩnh viễn.
- Mọi API đọc (`format=groups`, list, `by-code`) mặc định ẩn bản ghi đã xóa;
  thêm `?includeDeleted=1` để lấy cả bản ghi đã xóa.
- Khôi phục: `POST /api/nhan-su/:code/restore`, `POST /api/nhan-su/bulk-restore` body `{ codes }`.
- UI `/nhan-su`: bản ghi đã xóa luôn bị ẩn khỏi danh sách; không còn nút xem hoặc khôi phục đã xóa. API khôi phục vẫn có thể được gọi riêng khi cần. Sửa (PUT) hoặc thêm trùng mã + trùng tên sẽ tự khôi phục bản ghi đã xóa.

Dùng trong: `ShiftInfoForm`, bảng điều khiển, phân quyền (Vị trí = `cong_viec` / cột `vi_tri`).

### Cột vị trí (`vi_tri`)

- Nút **Cập nhật vị trí** trên toolbar → `POST /api/nhan-su/sync-vi-tri` ghi `vi_tri = {phong_ban}_{chuc_vu}` với mọi dấu cách → `_`.
- Khi thêm/sửa nhân sự: payload gửi `vi_tri` theo cùng rule.

### Cột gán nhiều vị trí (`vi_tri_gan` jsonb)

- Tab **Gán quyền nhân sự** tại `/cai-dat` → `PATCH /api/nhan-su/:ma_nhan_su/vi-tri-gan`
- Giá trị: `[{ department, position, permissionKey }]`
- Khóa theo **`ma_nhan_su`** (tên chỉ hiển thị)
- Chạy `supabase-nhan-su-vi-tri-gan.sql` nếu chưa có cột

### Tệp hồ sơ nhân sự trên Google Drive

- Ảnh, chữ ký, PDF và mọi tệp tải lên ở tab **File đính kèm** được đưa vào thư mục con `<mã nhân viên>` trong folder Drive HSNS `1EJF8ibfiqCWtd_L1OZDSZqPr2JEmzNM5`. Link đính kèm thủ công chỉ nhận link Google Drive/Docs.
- Chạy `npm run migrate:hr-files-drive` để chuyển tham chiếu hồ sơ cũ từ Cloudinary sang Google Drive sau khi đã kết nối Google Drive. Script cập nhật `file_dinh_kem` và `link_chu_ky`; file cũ trên Cloudinary được giữ nguyên làm bản nguồn.
- OAuth dùng các biến `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_HR_FOLDER_ID`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`; refresh token được lưu trong `public.google_account`. Chạy migration `supabase-google-account.sql` trước khi kết nối.
- Khi chạy local, nút **Đăng nhập Google Drive** trên toolbar mở trang kết nối tại `127.0.0.1:43123`. Nếu app OAuth ở chế độ Testing, tài khoản phải được thêm trong **Google Auth Platform → Audience → Test users**. Callback URI: `http://127.0.0.1:43123/api/google-drive/oauth/callback`.
- Tệp hồ sơ nhân sự tải lên Google Drive giới hạn 25 MB/file; API JSON cho phép 36 MB để đủ dung lượng cho tệp mã hóa Base64.
- Script `npm run connect:hr-drive` nhận consent, chỉ chấp nhận email `itvietnhatpt@gmail.com`, kiểm tra quyền ghi vào folder HSNS, rồi lưu refresh token vào `google_account`; sau khi kết nối thành công, trình duyệt tự quay về `/nhan-su`. Trên hosting, lưu các biến OAuth và Supabase trong cấu hình môi trường của hosting; không commit token hoặc `.env`.
- OAuth hiện yêu cầu quyền Drive rộng để ghi được vào folder có sẵn. Không bật chia sẻ công khai cho ảnh; ảnh được phục vụ qua API của ứng dụng.
