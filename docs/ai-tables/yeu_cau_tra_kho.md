# yeu_cau_tra_kho (Trả lại kho)

Sản xuất gửi yêu cầu trả NVL còn tại máy → kho xác nhận → sinh phiếu nhập lại về đúng kho đã xuất NVL đó cho máy.

| | |
|---|---|
| **Bảng** | `yeu_cau_tra_kho`; `chi_tiet` là mảng dòng NVL + kho + SL; `trang_thai`: `cho_xac_nhan`, `da_xac_nhan`, `tu_choi`, `da_huy` |
| **SQL** | `supabase-yeu-cau-tra-kho.sql`, sau đó chạy lại `supabase-phieu-kho-transaction.sql` (danh sách bảng được phép ghi) |
| **Tab** | Sản xuất: `tra-lai-kho` → `/tra-lai-kho` (quyền theo `so-tron-list`). Kho: tab **Xác nhận trả kho** trong `/thong-ke-nvl` (quyền sửa `phieu-nhap-xuat-tong-hop`) |

## API (`src/features/tra-lai-kho/registerRoutes.ts`)

| Method | Path | Ghi chú |
|--------|------|---------|
| GET | `/api/yeu-cau-tra-kho?trang_thai=&ma_may=` | 200 yêu cầu mới nhất; `phieu_da_bo` khi phiếu nhập đã bị hủy / xóa |
| GET | `/api/yeu-cau-tra-kho/nguon?ma_may=` | NVL còn tại máy theo Sổ trộn mới nhất, kèm các kho đã xuất cho máy |
| POST | `/api/yeu-cau-tra-kho` | Gửi yêu cầu, chưa đổi tồn |
| POST | `/api/yeu-cau-tra-kho/:id/huy` | Sản xuất rút yêu cầu |
| POST | `/api/yeu-cau-tra-kho/:id/tu-choi` | Kho từ chối, bắt buộc `ly_do` |
| POST | `/api/yeu-cau-tra-kho/:id/xac-nhan` | Sinh phiếu nhập qua `createSlip`; phiếu và trạng thái yêu cầu ghi cùng một transaction. Nhận `so_luong_thuc[]` (bắt buộc), `ly_do`, `don_gia[]` |

## Frontend

| File | Nội dung |
|------|----------|
| `src/features/tra-lai-kho/index.tsx` | Màn hình sản xuất |
| `src/features/tra-lai-kho/TraKhoSoTron.tsx` | Ô tích từng dòng và nút Trả lại kho trong form Sổ trộn (bảng Nhựa bàn giao ca sau); số trên form khác số đã lưu thì bắt lưu trước. Không hỏi thời điểm trả và loại SX: máy chủ điền giữa đợt và loại SX của phiếu xuất gần nhất cho máy |
| `src/features/tra-lai-kho/TraKhoForm.tsx` | Form số lượng + kho nhận, dùng chung cho hai chỗ trên |
| `src/features/tra-lai-kho/XacNhanTraKhoTab.tsx` | Tab phía kho |
| `src/features/tra-lai-kho/RequestList.tsx` | Thẻ yêu cầu dùng chung, `callTraKho` |
| `src/features/tra-lai-kho/logic.ts` | Phần tính thuần |

## Quy ước

- Còn trả được = `ton_cuoi_ca` của Sổ trộn − đã nhập lại − đang chờ kho.
- Kho trả về chỉ gồm kho đã xuất NVL đó cho máy; chưa có phiếu xuất thì lấy kho của dòng danh mục trên Sổ trộn.
- Ô tích: kho tích NVL nào thì chỉ nhập lại NVL đó; dòng không tích gửi SL thực tế 0, yêu cầu vẫn đóng, hàng còn tại máy.
- SL thực tế: kho điền cho dòng đã tích khi xác nhận; phiếu nhập và tồn tính theo số này, dòng 0 không vào phiếu, được vượt tồn Sổ trộn (`overMachineStock`; phiếu lập tay và lúc sản xuất gửi yêu cầu vẫn chặn). Lưu ở `chi_tiet[].so_luong_thuc`, `so_luong` giữ số sản xuất yêu cầu; phần thiếu vẫn tính là còn tại máy.
- Lý do: điền sẵn "Trả lại kho từ <máy>", kho sửa được, ghi vào `ly_do` của phiếu nhập.
- Đơn giá: chỉ yêu cầu trả cuối đợt có ô giá khi kho xác nhận (`don_gia[]` theo thứ tự dòng, không bắt buộc). Trả giữa đợt ghi giá 0.
- `GET /api/so-tron` gắn `tra_kho` vào từng phiếu; tồn đầu ca sau lấy `tonSauTraKho` (`src/utils/soTronTraKho.ts`).
- Lượng đã trộn (`tong_su_dung`) không đổi khi trả kho, chỉ tồn máy giảm.
- Test: `tests/unit/traLaiKho.test.ts`, `tests/integration/phieuKhoTransactionSql.mjs`.
