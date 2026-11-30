# Sơ đồ và Đặc tả Quy trình Cắt lẻ (Việt Nhật Phú Thọ)

| Thông tin | Chi tiết |
| --- | --- |
| **Dự án** | Nhà máy Nhựa Việt Nhật Phú Thọ (`vietnhatphutho`) |
| **Phiên bản tài liệu** | 2.0 (Chuẩn hóa toàn diện quy trình đơn cắt lẻ) |
| **Ngày lập** | 30/11/2026 |
| **Tài liệu căn cứ** | [quy-trinh-cat-le (1).md](file:///D:/vietnhatphutho/quy-trinh-cat-le%20(1).md), [dac-ta-db-cat-le (1).html](file:///D:/vietnhatphutho/dac-ta-db-cat-le%20(1).html), [dac-ta-hoan-thien-cat-le (1).md](file:///D:/vietnhatphutho/dac-ta-hoan-thien-cat-le%20(1).md), [lenh_cat_le.md](file:///D:/vietnhatphutho/docs/ai-tables/lenh_cat_le.md), [AGENTS.md](file:///D:/vietnhatphutho/AGENTS.md) |
| **Mục đích** | Trực quan hóa toàn diện quy trình cắt lẻ từ lúc kinh doanh lên đơn đến khi xuất kho giao khách; làm rõ vai trò, nhánh xử lý thiếu hàng, kỹ thuật cắt hai bước (dài trước - hạ khổ sau), cơ chế duyệt - ghi kho, và các điểm còn câu hỏi mở. |

---

## Mục lục

1. [Tổng quan và Ma trận Phân công Vai trò (RACI)](#1-tổng-quan-và-ma-trận-phân-công-vai-trò-raci)
2. [Sơ đồ Luồng Nghiệp vụ Toàn trình (End-to-End Workflow)](#2-sơ-đồ-luồng-nghiệp-vụ-toàn-trình-end-to-end-workflow)
3. [Sơ đồ Phối hợp Liên vai trò (Sequence Diagram)](#3-sơ-đồ-phối-hợp-liên-vai-trò-sequence-diagram)
4. [Chi tiết Nhánh Xử lý Thiếu hàng (Phiếu đặt sản xuất)](#4-chi-tiết-nhánh-xử-lý-thiếu-hàng-phiếu-đặt-sản-xuất)
5. [Quy tắc Kỹ thuật: Cắt dài trước, Hạ khổ sau](#5-quy-tắc-kỹ-thuật-cắt-dài-trước-hạ-khổ-sau)
   - 5.1. [Tại sao bắt buộc cắt dài trước rồi mới hạ khổ?](#51-tại-sao-bắt-buộc-cắt-dài-trước-rồi-mới-hạ-khổ)
   - 5.2. [Sơ đồ hình học cắt 2 bước](#52-sơ-đồ-hình-học-cắt-2-bước)
   - 5.3. [Công thức bảo toàn diện tích và khối lượng](#53-công-thức-bảo-toàn-diện-tích-và-khối-lượng)
   - 5.4. [Ví dụ số học minh họa](#54-ví-dụ-số-học-minh-họa)
   - 5.5. [Quy tắc xử lý phần thừa dưới 2m (Quyết định 30/11/2026)](#55-quy-tắc-xử-lý-phần-thừa-dưới-2m-quyết-định-30112026)
   - 5.6. [Quy tắc kiểm tra màu trà](#56-quy-tắc-kiểm-tra-màu-trà)
6. [Quy trình Duyệt Lệnh và Cơ chế Ghi nhận Kho](#6-quy-trình-duyệt-lệnh-và-cơ-chế-ghi-nhận-kho)
   - 6.1. [Vòng đời trạng thái lệnh cắt](#61-vòng-đời-trạng-thái-lệnh-cắt)
   - 6.2. [Checklist 6 điểm kiểm tra bắt buộc trước khi duyệt](#62-checklist-6-điểm-kiểm-tra-bắt-buộc-trước-khi-duyệt)
   - 6.3. [Luồng ghi nhận cơ sở dữ liệu khi bấm Duyệt](#63-luồng-ghi-nhận-cơ-sở-dữ-liệu-khi-bấm-duyệt)
   - 6.4. [Quy tắc mã AMIS cũ và mã AMIS mới](#64-quy-tắc-mã-amis-cũ-và-mã-amis-mới)
7. [Danh mục các Điểm chưa xác nhận (Câu hỏi mở) & Phương án Đề xuất](#7-danh-mục-các-điểm-chưa-xác-nhận-câu-hỏi-mở--phương-án-đề-xuất)
8. [Sơ đồ Cấu trúc Bảng Dữ liệu (Entity Relationship Diagram)](#8-sơ-đồ-cấu-trúc-bảng-dữ-liệu-entity-relationship-diagram)

---

## 1. Tổng quan và Ma trận Phân công Vai trò (RACI)

Quy trình cắt lẻ phục vụ các đơn hàng mà khách yêu cầu kích thước lẻ (chiều dài $l$ hoặc chiều rộng/khổ $w$ khác quy cách chuẩn). Để đảm bảo tính chính xác, không thất thoát vật tư và giảm tải thao tác thủ công, quy trình phân định rõ 4 vai trò chính:

| Vai trò | Trách nhiệm chính | Thao tác trên Hệ thống / Thực tế |
| --- | --- | --- |
| **Kinh doanh (Sales)** | Tiếp nhận yêu cầu khách hàng, lập đơn cắt lẻ, theo dõi tiến độ, tạo phiếu đặt SX khi thiếu hàng và xuất hàng khi đủ. | • Lập `don_hang` loại Đơn cắt lẻ (kèm quy cách $w \times l$, số lượng).<br>• Khi kho báo thiếu: kiểm tra kế hoạch xưởng, lập `phieu_dat_sx` gắn với đơn gốc.<br>• Khi xưởng từ chối: liên hệ khách thỏa thuận lại hoặc hủy đơn.<br>• Khi đủ hàng: lập `lenh_xuat_hang` giao cho khách. |
| **Kho / Tổ cắt (Warehouse / Cutting)** | Kiểm tra tồn kho tấm nguồn/phần thừa, thực hiện cắt theo chuẩn kỹ thuật, phân loại thành phẩm và phần thừa, lập lệnh cắt. | • Kiểm tra tồn (hệ thống tự gợi ý tấm nguồn hoặc chọn tay; ưu tiên phần thừa nhỏ đủ dùng, FIFO).<br>• Báo kinh doanh nếu không có tấm nguồn phù hợp.<br>• Nếu là hàng màu trà: so màu trực tiếp với mẫu vật lý và tick chọn "Đã so màu với mẫu".<br>• Cắt đúng kỹ thuật: **cắt dài trước, hạ khổ sau**.<br>• Cân đo, dán nhãn tem mã mới cho thành phẩm và phần thừa.<br>• Lập `lenh_cat_le` (trạng thái `moi` - chờ duyệt). |
| **Người phụ trách sản xuất / Xưởng (Production - anh Văn)** | Tiếp nhận yêu cầu từ phiếu đặt sản xuất khi kho không có sẵn hàng cắt, đánh giá khả năng sản xuất. | • Xem `phieu_dat_sx` liên kết với đơn cắt lẻ gốc.<br>• Quyết định xác nhận (`xac_nhan`) hoặc từ chối (`tu_choi` kèm lý do).<br>• Nếu xác nhận: bố trí chạy máy, sản phẩm hoàn thành nhập kho (`hoan_thanh`) và báo kho cắt. |
| **Người duyệt (Approver / QL Kho / Kế toán)** | Kiểm soát chất lượng, đối chiếu kích thước, khối lượng bảo toàn, thẩm định trước khi ghi kho. | • Rà soát 6 tiêu chí kiểm tra (checklist).<br>• Bấm **Duyệt** (`POST /api/lenh-cat-le/:id/hoan-thanh`).<br>• Hệ thống tự động xuất tấm nguồn, nhập thành phẩm, nhập phần thừa, ghi `bang_cat_le`, chuyển trạng thái `hoan_thanh` (khóa không cho sửa/xóa). |

---

## 2. Sơ đồ Luồng Nghiệp vụ Toàn trình (End-to-End Workflow)

```mermaid
flowchart TD
    Start(["Khách đặt hàng cắt lẻ"]) --> KD_LapDon["Kinh doanh: Lập Đơn cắt lẻ (chưa ghi kho)"]
    KD_LapDon --> Kho_KiemTon{"Kho: Kiểm tra tồn kho tấm nguồn?"}

    %% Nhánh thiếu hàng
    Kho_KiemTon -- "Thiếu hàng (không có tấm/phần thừa)" --> KD_CheckSX{"KD: Xưởng có kế hoạch sản xuất không?"}
    KD_CheckSX -- "Có / Có thể chạy" --> KD_TaoPhieuSX["KD: Lập Phiếu đặt sản xuất (gắn mã đơn gốc)"]
    KD_CheckSX -- "Không thể chạy" --> KD_BaoKhachHuy["KD: Báo khách hàng (thỏa thuận lại hoặc hủy)"]
    KD_BaoKhachHuy --> EndHuy(["Kết thúc đơn"])

    KD_TaoPhieuSX --> Xuong_DuyetSX{"Xưởng (anh Văn): Xác nhận sản xuất?"}
    Xuong_DuyetSX -- "Từ chối (tu_choi)" --> KD_BaoKhachHuy
    Xuong_DuyetSX -- "Đồng ý (xac_nhan)" --> Xuong_ChayHang["Xưởng: Chạy máy sản xuất tấm nguyên"]
    Xuong_ChayHang --> Xuong_NhapKho["Nhập tấm nguyên về kho (phieu_dat_sx: hoan_thanh)"]
    Xuong_NhapKho --> Kho_KiemTon

    %% Nhánh đủ hàng
    Kho_KiemTon -- "Đủ hàng (gợi ý tấm nguồn/phần thừa)" --> Kho_CheckMau{"Sản phẩm là Màu trà?"}
    Kho_CheckMau -- "Đúng" --> Kho_SoMau{"So màu thực tế với mẫu đạt không?"}
    Kho_SoMau -- "Không đạt màu" --> Kho_BaoKDSaiMau["Kho: Báo Kinh doanh đổi tấm khác hoặc báo khách"]
    Kho_BaoKDSaiMau --> EndHuy
    Kho_SoMau -- "Đạt màu" --> Kho_TickMau["Kho: Đánh dấu Đã so màu với mẫu trên lệnh"]
    Kho_CheckMau -- "Sai (màu khác)" --> Kho_ChonTam["Kho: Chọn tấm nguồn (xuất kho thực tế mang đi cắt)"]
    Kho_TickMau --> Kho_ChonTam

    %% Quy trình cắt 2 bước
    subgraph QuyTrinhCatKho ["Quy trình Cắt 2 Bước (Bắt buộc)"]
        Kho_ChonTam --> B1_CatDai["Bước 1: Cắt theo chiều dài (giữ nguyên khổ W)\nSinh: Tấm trung gian (W x l) + Phần thừa 1 (W x (L - l))"]
        B1_CatDai --> CheckHaKho{"Có cần hạ khổ (giảm chiều rộng) không?"}
        CheckHaKho -- "Có hạ khổ" --> B2_HaKho["Bước 2: Hạ khổ tấm trung gian (giữ dài l)\nSinh: Thành phẩm theo đơn (w x l) + Phần thừa 2 ((W - w) x l)"]
        CheckHaKho -- "Không hạ khổ (giữ khổ W)" --> B2_BoQua["Chỉ cắt dài: Tấm trung gian chính là Thành phẩm (w = W)"]
    end

    B2_HaKho --> PhanLoaiThua["Tổ cắt: Cân đo, kiểm tra khối lượng, dán nhãn tem mã mới"]
    B2_BoQua --> PhanLoaiThua

    PhanLoaiThua --> LapLenhDraft["Tạo Lệnh cắt lẻ trên hệ thống (trạng thái: moi - Chờ duyệt)"]
    LapLenhDraft --> NguoiDuyet_KiemTra{"Người duyệt: Kiểm tra 6 tiêu chí đối soát?"}

    NguoiDuyet_KiemTra -- "Không đạt (sai quy cách/lệch kg)" --> SuaLenh["Sửa lệnh nháp / Cắt lại / Hủy lệnh (trang_thai: huy)"]
    SuaLenh --> LapLenhDraft

    NguoiDuyet_KiemTra -- "Đạt chuẩn" --> BamDuyet["Người duyệt: Bấm DUYỆT (POST /hoan-thanh)"]

    %% Cơ chế ghi kho
    subgraph GhiNhanKho ["Ghi nhận Tự động vào Hệ thống"]
        BamDuyet --> DB_XuatNguon["1. Phiếu xuất kho: Xuất tấm nguồn (ma_phieu_xuat)"]
        BamDuyet --> DB_NhapTP["2. Phiếu nhập kho: Nhập thành phẩm (ma_phieu_nhap_tp)"]
        BamDuyet --> DB_NhapThua["3. Phiếu nhập kho: Nhập phần thừa (ma_phieu_nhap_thua)\n(Bao gồm cả phần thừa dưới 2m vào Kho cắt lẻ)"]
        BamDuyet --> DB_BangCatLe["4. Ghi chi tiết từng miếng vào bang_cat_le (mã cũ + mới)"]
        BamDuyet --> DB_KhoaLenh["5. Đổi trạng thái lenh_cat_le sang hoan_thanh (Khóa cứng)"]
    end

    DB_KhoaLenh --> KD_LapLenhXuat["Kinh doanh: Lập Lệnh xuất hàng (lenh_xuat_hang)"]
    KD_LapLenhXuat --> XuatGiaoKhach["Kho: Xuất giao hàng thành phẩm cho khách"]
    XuatGiaoKhach --> HoanTat(["Đơn hàng hoàn tất"])
```

---

## 3. Sơ đồ Phối hợp Liên vai trò (Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor KD as Kinh doanh
    actor Kho as Kho / Tổ cắt
    actor Xuong as Xưởng SX (anh Văn)
    actor Duyet as Người duyệt
    participant App as Hệ thống (App/DB)

    KD->>App: Tạo Đơn cắt lẻ (kèm quy cách W x L, số lượng)
    Kho->>App: Tra cứu đơn cắt lẻ & kiểm tra tồn kho tấm nguồn
    alt Tồn kho không đủ tấm nguồn
        Kho-->>KD: Báo thiếu hàng trong kho
        KD->>Xuong: Kiểm tra khả năng sản xuất bù
        alt Xưởng không thể sản xuất
            Xuong-->>KD: Từ chối sản xuất (tu_choi kèm lý do)
            KD-->>KD: Liên hệ khách hàng hủy/đổi đơn
        else Xưởng đồng ý sản xuất
            KD->>App: Lập Phiếu đặt sản xuất (gắn mã đơn cắt lẻ gốc)
            Xuong->>App: Xác nhận nhận lệnh (xac_nhan)
            Xuong->>Kho: Chạy máy xong, nhập tấm nguyên vào kho (hoan_thanh)
            Kho->>App: Cập nhật tồn kho sẵn sàng
        end
    end

    opt Nếu là mặt hàng Màu trà
        Kho->>Kho: Lấy mẫu vật lý so màu trực quan bằng mắt
        Kho->>App: Tick chọn "Đã so màu với mẫu" trên form lệnh
    end

    Note over Kho: BƯỚC 1: Cắt theo chiều dài (giữ khổ W)<br/>BƯỚC 2: Hạ khổ tấm trung gian (giữ dài l)
    Kho->>Kho: Cân khối lượng, đo kích thước thực tế, in/dán tem mã mới
    Kho->>App: Lập Lệnh cắt lẻ (trạng thái: moi - Chờ duyệt)

    Duyet->>App: Mở lệnh nháp, kiểm tra Checklist 6 tiêu chí
    alt Thông tin sai lệch / Lỗi quy cách
        Duyet->>Kho: Yêu cầu chỉnh sửa lệnh nháp hoặc xử lý lại
        Kho->>App: Sửa hoặc Hủy lệnh nháp (trang_thai: huy)
    else Thông tin chuẩn xác
        Duyet->>App: Bấm "DUYỆT" (POST /hoan-thanh)
        Note over App: Tự động sinh phiếu xuất tấm nguồn<br/>Tự động sinh phiếu nhập thành phẩm<br/>Tự động sinh phiếu nhập phần thừa (kể cả <2m)<br/>Ghi từng dòng vào bảng bang_cat_le<br/>Khóa lệnh (hoan_thanh, cấm sửa/xóa)
        App-->>Duyet: Thông báo Duyệt thành công
    end

    KD->>App: Thấy lệnh cắt hoàn tất, lập Lệnh xuất hàng (lenh_xuat_hang)
    Kho->>KD: Xuất kho thành phẩm theo đơn giao khách hàng
```

---

## 4. Chi tiết Nhánh Xử lý Thiếu hàng (Phiếu đặt sản xuất)

Khi kho không đủ tấm nguồn (hoặc không có phần thừa phù hợp kích thước), quy trình chuyển sang nhánh sản xuất với các nguyên tắc nghiêm ngặt:

```mermaid
flowchart LR
    subgraph KhoCheck ["1. Kiểm tra kho"]
        A1["Đơn cắt lẻ"] --> A2{"Có tấm nguồn\nhoặc phần thừa?"}
        A2 -- "Không đủ" --> A3["Báo Kinh doanh"]
    end

    subgraph KDAction ["2. Xử lý Kinh doanh"]
        A3 --> B1{"Xưởng có\nlịch chạy loại này?"}
        B1 -- "Không" --> B2["Báo khách hàng\n(hủy / đổi ngày)"]
        B1 -- "Có" --> B3["Tạo Phiếu đặt SX\n(trang_thai: moi)"]
    end

    subgraph XuongAction ["3. Xưởng Sản xuất"]
        B3 --> C1{"Anh Văn duyệt\nsản xuất được?"}
        C1 -- "Từ chối (tu_choi)" --> B2
        C1 -- "Đồng ý (xac_nhan)" --> C2["Lên máy chạy tấm nguyên"]
        C2 --> C3["Nhập kho tấm nguyên\n(trang_thai: hoan_thanh)"]
    end

    subgraph QuayLai ["4. Quay lại Cắt"]
        C3 --> D1["Kho thấy tồn mới\nTiến hành chọn tấm & cắt"]
    end
```

### Các nguyên tắc cốt lõi của Nhánh thiếu hàng:
1. **Gắn liền với Đơn gốc**: Phiếu đặt sản xuất (`phieu_dat_sx`) bắt buộc phải lưu khóa ngoại tham chiếu `ma_lenh_cat_le` hoặc `ma_don_cat_le`. **Tuyệt đối không tạo Đơn cắt lẻ mới**, nhằm tránh việc nhân đôi số liệu nhu cầu bán hàng trên hệ thống.
2. **Vòng đời trạng thái Phiếu đặt sản xuất**:
   - `moi`: Kinh doanh vừa gửi yêu cầu sang xưởng.
   - `xac_nhan`: Xưởng tiếp nhận và cam kết đưa vào ca chạy máy.
   - `tu_choi`: Xưởng không thể sản xuất (kèm lý do: thiếu khuôn, thiếu hạt màu, số lượng quá ít...). Kinh doanh phải dừng đơn và phản hồi khách.
   - `hoan_thanh`: Hàng đã ra lò, kiểm tra đạt chuẩn và nhập kho, sẵn sàng xuất cho tổ cắt.

---

## 5. Quy tắc Kỹ thuật: Cắt dài trước, Hạ khổ sau

### 5.1. Tại sao bắt buộc cắt dài trước rồi mới hạ khổ?

Quy định **cắt theo chiều dài trước, sau đó mới hạ khổ (chiều rộng)** là nguyên lý cơ học và quản trị kho bắt buộc:

1. **Khả năng vận hành máy móc**: Tấm nhựa lấy sáng/polycarbonate được lưu kho dạng cuộn hoặc tấm dài (ví dụ: khổ chuẩn $W = 2.1\text{m}$, dài $L = 6.0\text{m}$ đến $30\text{m}$). Máy cắt ngang (guillotine/bàn cắt trượt) cắt đứt theo chiều ngang rất nhanh, vuông góc và chuẩn xác. Nếu đem xẻ dọc (hạ khổ) một cuộn dài hàng chục mét trước, đường xẻ sẽ dễ cong vẹo, kẹt dao và nguy cơ hỏng toàn bộ cuộn.
2. **Bảo tồn giá trị thương mại của phần thừa**:
   - Khi cắt chiều dài trước, phần thừa số 1 (đuôi dài) luôn giữ nguyên **khổ chuẩn ban đầu $W$** ($W \times (L - l)$). Phần thừa này có tính thanh khoản rất cao, dễ dàng bán cho khách cần tấm ngắn nguyên khổ hoặc làm phôi chuẩn cho các đơn cắt tiếp theo.
   - Nếu hạ khổ trước, sẽ sinh ra một dải thừa chạy dọc suốt chiều dài cuộn nhưng bề rộng cực kỳ hẹp (ví dụ rộng $0.3\text{m} \times$ dài $20\text{m}$). Dải nhựa hẹp này hầu như không thể bán cho ai và không thể tận dụng, chỉ còn cách bỏ phế.

### 5.2. Sơ đồ hình học cắt 2 bước

```
+-----------------------------------------------------------------------------------+
| TẤM NGUỒN BAN ĐẦU: Khổ W  x  Chiều dài L   (Khối lượng: K kg)                     |
+-----------------------------------------------------------------------------------+
                                          |
                                          | BƯỚC 1: Cắt ngang theo chiều dài l (giữ nguyên khổ W)
                                          v
+---------------------------------------------------+-------------------------------+
| TẤM TRUNG GIAN:                                   | PHẦN THỪA 1 (Đuôi dài):       |
| Khổ W  x  Dài l                                   | Khổ W  x  Dài (L - l)         |
| (Mang tiếp sang Bước 2)                           | (Giữ nguyên khổ chuẩn W!)     |
+---------------------------------------------------+-------------------------------+
                          |
                          | BƯỚC 2: Xẻ dọc hạ khổ theo chiều rộng w (giữ nguyên chiều dài l)
                          v
+---------------------------------+-----------------+
| THÀNH PHẨM THEO ĐƠN (cat_1):    | PHẦN THỪA 2:    |
| Khổ w  x  Dài l                 | Khổ (W - w)     |
| (Đúng quy cách khách đặt giao)  |      x Dài l    |
+---------------------------------+-----------------+
```

### 5.3. Công thức bảo toàn diện tích và khối lượng

Ký hiệu:
- Tấm nguồn: Khổ $W$, Chiều dài $L$, Khối lượng $K$ (kg). Diện tích $S_{\text{nguồn}} = W \times L$.
- Đơn hàng yêu cầu: Khổ $w$ ($w \le W$), Chiều dài $l$ ($l \le L$).

1. **Sau Bước 1 (Cắt dài)**:
   - Tấm trung gian: Kích thước $W \times l$, Diện tích $S_{\text{tg}} = W \times l$.
   - Phần thừa 1 (Đuôi dài): Kích thước $W \times (L - l)$, Diện tích $S_{\text{thừa 1}} = W \times (L - l)$.
2. **Sau Bước 2 (Hạ khổ tấm trung gian)**:
   - Thành phẩm theo đơn: Kích thước $w \times l$, Diện tích $S_{\text{tp}} = w \times l$.
   - Phần thừa 2 (Khổ thừa): Kích thước $(W - w) \times l$, Diện tích $S_{\text{thừa 2}} = (W - w) \times l$.
3. **Định luật bảo toàn bắt buộc**:
   $$\sum S = S_{\text{tp}} + S_{\text{thừa 1}} + S_{\text{thừa 2}} = w \cdot l + W \cdot (L - l) + (W - w) \cdot l = W \cdot L = S_{\text{nguồn}}$$
   $$kg_i = K \times \frac{S_i}{S_{\text{nguồn}}}$$
   $$\sum kg = kg_{\text{tp}} + kg_{\text{thừa 1}} + kg_{\text{thừa 2}} = K \quad (\text{Sai số cho phép do làm tròn số thập phân})$$

*Lưu ý các trường hợp đặc biệt:*
- **Cắt 1 chiều (chỉ cắt dài, giữ nguyên khổ $w = W$):** Bỏ qua Bước 2. Chỉ sinh Thành phẩm ($W \times l$) và Phần thừa 1 ($W \times (L - l)$).
- **Cắt 1 chiều (chỉ hạ khổ, giữ nguyên dài $l = L$):** Bỏ qua Bước 1. Chỉ sinh Thành phẩm ($w \times L$) và Phần thừa 2 ($(W - w) \times L$).
- **Không cắt (kích thước trùng tấm nguồn):** Xuất bán nguyên tấm, không sinh bất kỳ phần thừa nào (`keptIdentical`).

### 5.4. Ví dụ số học minh họa

Giả sử tấm nguồn ban đầu:
- Quy cách: Khổ $W = 2.1\text{ m}$, Chiều dài $L = 6.0\text{ m}$. Khối lượng $K = 25.2\text{ kg}$.
- Diện tích tấm nguồn: $S_{\text{nguồn}} = 2.1 \times 6.0 = 12.60\text{ m}^2$. Định mức: $2.0\text{ kg/m}^2$.
- Khách hàng yêu cầu: Khổ $w = 1.0\text{ m}$, Chiều dài $l = 4.0\text{ m}$.

| Phần phân tách | Chiều rộng (m) | Chiều dài (m) | Diện tích ($m^2$) | Khối lượng (kg) | Tỷ lệ diện tích | Ghi chú quy cách |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| **Thành phẩm theo đơn** | $1.0$ | $4.0$ | $4.00$ | $8.00$ | $31.75\%$ | Đúng theo quy cách khách đặt |
| **Phần thừa 1 (Đuôi dài)** | $2.1$ | $2.0$ | $4.20$ | $8.40$ | $33.33\%$ | Giữ nguyên khổ chuẩn 2.1m |
| **Phần thừa 2 (Khổ thừa)** | $1.1$ | $4.0$ | $4.40$ | $8.80$ | $34.92\%$ | Biên xẻ tấm trung gian |
| **TỔNG CỘNG** | — | — | **$12.60$** | **$25.20$** | **$100.00\%$** | **Bảo toàn 100% diện tích và kg** |

### 5.5. Quy tắc xử lý phần thừa dưới 2m (Quyết định 30/11/2026)

Theo quyết định nghiệp vụ mới nhất ngày 30/11/2026:
- Tất cả các phần thừa có chiều dài **dưới 2m ($l < 2.0\text{m}$)** vẫn **GIỮ Ở KHO CẮT LẺ**, nhập lại kho như một phần thừa bình thường với mã AMIS mới tương ứng.
- **BÃI BỎ** luồng tự động chuyển vào Kho tái chế (loại bỏ bảng/cột `kho_tai_che`, `ma_phieu_*_tai_che` theo script `supabase-lenh-cat-le-bo-tai-che.sql`).
- *Lý do:* Các tấm dưới 2m hoàn toàn có thể tái sử dụng cho các đơn cắt lẻ mẫu, đơn che chắn diện tích nhỏ của khách sau đó, việc chuyển kho tái chế làm thất thoát và khó tra cứu tồn.

### 5.6. Quy tắc kiểm tra màu trà

- Màu trà là một màu sắc tiêu chuẩn trong danh mục, không có mã vật tư hay phân loại bảng riêng biệt.
- Tuy nhiên, độ đậm nhạt của màu trà giữa các lô đùn hạt nhựa có thể có sự chênh lệch nhỏ.
- **Quy tắc bắt buộc:** Trước khi đưa tấm nguồn màu trà lên bàn cắt, thủ kho/thợ cắt bắt buộc phải đem mẫu đối chứng của khách hàng để so màu trực tiếp dưới ánh sáng tự nhiên.
- Chỉ khi màu khớp mẫu, thợ cắt mới tick chọn trường `mau_tra_da_so = true` trên form lệnh cắt. Nếu màu không đạt, lập tức báo kinh doanh đổi tấm nguồn khác hoặc thỏa thuận với khách.

---

## 6. Quy trình Duyệt Lệnh và Cơ chế Ghi nhận Kho

### 6.1. Vòng đời trạng thái lệnh cắt

```mermaid
stateDiagram-v2
    [*] --> moi: Kho tạo lệnh cắt nháp (lưu thông tin cắt 2 bước)

    state moi {
        [*] --> ChoDuyet: Đang chờ kiểm tra
        ChoDuyet --> SuaLenh: Sửa kích thước / cân đo lại
        SuaLenh --> ChoDuyet
    }

    moi --> huy: Người duyệt hoặc Kho bấm Hủy lệnh
    moi --> hoan_thanh: Người duyệt bấm Duyệt (POST /hoan-thanh)

    state hoan_thanh {
        [*] --> DaGhiKho: Tự động sinh phiếu xuất/nhập & bang_cat_le
        DaGhiKho --> KhoaHeThong: Khóa vĩnh viễn (Cấm sửa, Cấm xóa)
    }

    huy --> [*]: Kết thúc (Không ảnh hưởng tồn kho)
    hoan_thanh --> [*]: Sẵn sàng lập Lệnh xuất hàng
```

### 6.2. Checklist 6 điểm kiểm tra bắt buộc trước khi duyệt

Người duyệt lệnh (quản lý kho hoặc kế toán) bắt buộc phải đối chiếu đầy đủ 6 tiêu chí trước khi bấm nút Duyệt:

- [ ] **1. Tấm nguồn thực tế:** Mã AMIS tấm nguồn trên lệnh phải trùng khớp $100\%$ với mã tấm nhựa thực tế đã rút ra khỏi giá kho.
- [ ] **2. Kỹ thuật cắt:** Xác nhận đã tuân thủ đúng thứ tự cắt chiều dài trước, hạ khổ sau.
- [ ] **3. Cân bằng vật chất:** Tổng diện tích $\sum S$ và tổng khối lượng $\sum kg$ của (Thành phẩm + Các phần thừa) phải khớp với Tấm nguồn gốc (sai số làm tròn $\le 0.05\text{kg}$).
- [ ] **4. Khớp đơn hàng:** Số lượng và kích thước thành phẩm cắt ra phải khớp hoàn toàn với Đơn cắt lẻ của kinh doanh.
- [ ] **5. Nhãn mã phần thừa:** Các phần thừa sinh ra (kể cả phần $< 2\text{m}$) đã được tách riêng, dán tem nhãn có mã AMIS mới do hệ thống sinh.
- [ ] **6. Xác nhận màu trà:** Nếu sản phẩm là màu trà, ô tick "Đã so màu với mẫu" (`mau_tra_da_so`) bắt buộc phải được đánh dấu.

### 6.3. Luồng ghi nhận cơ sở dữ liệu khi bấm Duyệt

Khi người duyệt bấm nút **Duyệt** (`POST /api/lenh-cat-le/:id/hoan-thanh`), hệ thống thực hiện một chuỗi thao tác cơ sở dữ liệu dạng Transaction nguyên tử (Atomic):

```mermaid
flowchart TD
    ClickDuyet["Người duyệt bấm DUYỆT"] --> CheckTon{"Kiểm tra tồn kho tấm nguồn?"}
    CheckTon -- "Không đủ tồn" --> BaoLoi["Báo lỗi Rollback: Không đủ tồn kho tấm nguồn"]
    CheckTon -- "Đủ tồn" --> StepXuat["1. Tạo Phiếu Xuất kho:\nXuất tấm nguồn khỏi Kho Đặc / Sóng / Rỗng / Cắt lẻ\n(Lưu mã vào lenh_cat_le.ma_phieu_xuat)"]

    StepXuat --> StepNhapTP["2. Tạo Phiếu Nhập kho Thành phẩm:\nNhập miếng cắt 1 vào Kho thành phẩm/Kho nguồn\n(Lưu mã vào lenh_cat_le.ma_phieu_nhap_tp)"]

    StepNhapTP --> StepNhapThua["3. Tạo Phiếu Nhập kho Phần thừa:\nNhập phần thừa 1, 2 (kể cả < 2m) vào Kho cắt lẻ\n(Lưu mã vào lenh_cat_le.ma_phieu_nhap_thua)"]

    StepNhapThua --> StepBangCatLe["4. Ghi từng dòng vào bảng bang_cat_le:\n• Dòng nguồn (loai = 'nguon')\n• Dòng cắt 1 (loai = 'cat_1')\n• Dòng thừa 1 (loai = 'cat_2')\n• Dòng thừa 2 (loai = 'cat_3')\nMỗi dòng lưu rõ: ma_amis mới, ma_amis_cu, số lượng, ngày, kho"]

    StepBangCatLe --> StepUpdateLenh["5. Cập nhật lenh_cat_le:\nChuyển trang_thai = 'hoan_thanh'\nCập nhật updated_at"]

    StepUpdateLenh --> Success["Duyệt thành công! Khóa lệnh vĩnh viễn."]
```

### 6.4. Quy tắc mã AMIS cũ và mã AMIS mới

Để phục vụ công tác theo dõi tồn kho và lên 2 báo cáo quan trọng (`/bao-cao-don-cat-le` và `/theo-doi-cat-le`), hệ thống áp dụng nguyên tắc truy vết mã kép:

1. **Mã AMIS cũ (`ma_amis_cu`)**:
   - Luôn luôn quy về **Mã sản phẩm nguồn gốc ban đầu** (`resolveOriginMaCu`).
   - Nếu tấm đem cắt đã là một phần thừa từ một lần cắt trước đó, hệ thống tự động truy ngược chuỗi phả hệ để lấy mã gốc ban đầu, tuyệt đối không lưu mã trung gian làm mã cũ.
   - Nhờ đó, Báo cáo đơn cắt lẻ có thể tổng hợp toàn bộ nhập - xuất - tồn của một dòng sản phẩm theo mã gốc.
2. **Mã AMIS mới (`ma_amis`)**:
   - Do hệ thống tự động sinh ra dựa trên thuật toán ghép quy cách (`buildCutAmisCodeFull`), người dùng không được tự ý gõ tay.
   - Cấu trúc mã mới: `[Mã gốc] + [Viết tắt Tên SX] + [Màng/Zem/Độ li] + [*Nm nếu hạ khổ] + [Mét dài]`.
   - *Ví dụ:* Nếu tấm nguồn khổ $2.1\text{m}$ bị hạ khổ xuống còn $1.0\text{m}$ và cắt dài $4.0\text{m}$, mã mới sẽ chứa đoạn nhận diện `*1m-4m`.

---

## 7. Danh mục các Điểm chưa xác nhận (Câu hỏi mở) & Phương án Đề xuất

Theo quy định quản lý dự án, các điểm dưới đây là **câu hỏi nghiệp vụ mở**, cần được Ban Giám đốc hoặc Trưởng các bộ phận liên quan chính thức phê duyệt trước khi lập trình hoàn thiện:

| STT | Vấn đề chưa xác nhận | Thực trạng hiện tại | Đề xuất giải pháp chuẩn hóa | Bên cần xác nhận |
| :---: | --- | --- | --- | :--- |
| **1** | **Số hóa Phiếu đặt sản xuất (`phieu_dat_sx`)** | Hiện tại đang vận hành bằng giấy tờ viết tay bên ngoài; chưa có bảng và màn hình riêng trong app. | Triển khai bảng DB `phieu_dat_sx` theo bản đặc tả v2.0; thêm modal tạo nhanh phiếu đặt SX ngay tại màn hình Đơn cắt lẻ khi kho bấm báo thiếu. | Phòng Kỹ thuật & Quản đốc Xưởng (anh Văn) |
| **2** | **Thuật toán tự động gợi ý chọn tấm nguồn** | Chưa thống nhất khi có nhiều tấm tồn kho trùng mã thì hệ thống ưu tiên tấm nào. | **Đề xuất ưu tiên 2 tầng:**<br>1. Ưu tiên số 1: Tận dụng phần thừa nhỏ nhất có kích thước vừa đủ cho đơn.<br>2. Ưu tiên số 2: Nếu không có phần thừa phù hợp, chọn tấm nguyên nhập trước xuất trước (FIFO). Kho vẫn có quyền chọn lại bằng tay nếu cần. | Thủ kho & Kế toán trưởng |
| **3** | **Kho nhập đích cho Phần thừa** | Code và tài liệu đang đan xen giữa hai cách: nhập về Kho nguồn theo nhóm VTHH (Kho Đặc/Sóng/Rỗng) hay nhập chung vào `Kho cắt lẻ`. | **Đề xuất thống nhất:** Thành phẩm theo đơn nhập về đúng kho theo nhóm VTHH để xuất bán; Toàn bộ phần thừa (kể cả phần thừa dài và phần thừa $< 2\text{m}$) gom nhập về `Kho cắt lẻ` để tiện tập trung quản lý phôi cắt. | Kế toán kho & Quản lý sản xuất |
| **4** | **Quy trình xử lý sai sót sau khi Duyệt** | Lệnh cắt khi đã `hoan_thanh` bị khóa cứng không sửa/xóa; chưa có nút hủy duyệt. | **Đề xuất:** Không cho phép hủy duyệt trực tiếp. Khi phát hiện sai sót thực tế (cắt nhầm quy cách, nhập sai số cân):<br>• Lập "Phiếu điều chỉnh kho cắt lẻ" độc lập có duyệt của Kế toán trưởng, HOẶC<br>• Bổ sung tính năng "Lệnh đảo cắt lẻ (Reverse)" để hệ thống tự động sinh phiếu nhập lại tấm nguồn và xuất hủy các miếng đã cắt. | Kế toán trưởng & Ban Giám đốc |
| **5** | **Cơ chế phân quyền người duyệt (RBAC)** | Trường `nguoi_lap` và `nguoi_thuc_hien` hiện lưu dạng text tự do; nút Duyệt chưa kiểm tra quyền tài khoản người dùng đăng nhập. | Bổ sung phân quyền role trong Supabase Auth: Chỉ user có role `admin`, `manager`, hoặc `accountant` mới được kích hoạt nút "Duyệt lệnh". Nhân viên kho chỉ có quyền tạo và sửa lệnh ở trạng thái `moi`. | Kỹ thuật phần mềm & Phòng HCNS |
| **6** | **Chuẩn hóa cấu trúc ký hiệu mã AMIS mới (`*Nm`)** | Đoạn ký hiệu `*Nm` khi hạ khổ và các tiền tố/hậu tố viết tắt mã mới chưa được xác nhận đồng bộ với danh mục của phần mềm kế toán AMIS. | Trình danh sách mẫu mã AMIS tự sinh cho bộ phận Kế toán AMIS duyệt bằng văn bản trước khi áp dụng chính thức vào thuật toán tạo mã tự động. | Kế toán AMIS |

---

## 8. Sơ đồ Cấu trúc Bảng Dữ liệu (Entity Relationship Diagram)

Sơ đồ thể hiện mối quan hệ dữ liệu xoay quanh module Cắt lẻ theo đặc tả database v2.0:

```mermaid
erDiagram
    don_hang ||--o{ lenh_cat_le : "gợi ý thông tin"
    don_hang ||--o{ phieu_dat_sx : "gắn mã đơn khi thiếu hàng"
    lenh_cat_le ||--o{ phieu_dat_sx : "liên kết lệnh cắt"

    lenh_cat_le ||--|| phieu_xuat_kho : "sinh ma_phieu_xuat (xuất tấm nguồn)"
    lenh_cat_le ||--|| phieu_nhap_kho : "sinh ma_phieu_nhap_tp (nhập thành phẩm)"
    lenh_cat_le ||--|| phieu_nhap_kho : "sinh ma_phieu_nhap_thua (nhập phần thừa)"

    lenh_cat_le ||--|{ bang_cat_le : "ghi nhận chi tiết từng miếng cắt khi Duyệt"

    san_pham ||--o{ bang_cat_le : "đối chiếu mã AMIS"
    san_pham ||--o{ nhap_kho : "truy vết specs cắt lẻ"

    lenh_cat_le {
        uuid id PK
        string ma_lenh UK
        date ngay_cat
        string trang_thai "moi | hoan_thanh | huy"
        string kho_nguon "Kho nguồn (Đặc/Sóng/Rỗng/Cắt lẻ)"
        string kho_dich "Kho thành phẩm"
        jsonb san_pham "Chi tiết SP nguồn, cắt 1, cắt 2, cắt 3"
        string ma_phieu_xuat
        string ma_phieu_nhap_tp
        string ma_phieu_nhap_thua
        boolean mau_tra_da_so "Đã so màu với mẫu (mới)"
        string ma_don_cat_le "Mã đơn cắt lẻ liên kết (mới)"
        string nguoi_lap
        string nguoi_thuc_hien
    }

    phieu_dat_sx {
        uuid id PK
        string ma_phieu UK
        string ma_lenh_cat_le FK "Gắn với lệnh/đơn gốc"
        string ma_amis
        numeric so_luong
        string don_vi
        string trang_thai "moi | xac_nhan | tu_choi | hoan_thanh"
        string nguoi_xac_nhan "Anh Văn xưởng xác nhận"
        timestamptz ngay_xac_nhan
        string ghi_chu
    }

    bang_cat_le {
        uuid id PK
        string ma_lenh FK
        string loai "nguon | cat_1 | cat_2 | cat_3"
        string ma_amis "Mã AMIS mới"
        string ma_amis_cu "Mã AMIS tấm nguồn gốc"
        string ten_sp
        date ngay
        string kho
        string nhom_vthh
        numeric so_luong
        string don_vi
    }

    nhap_kho {
        bigint id PK
        string ma_sp "Mã AMIS mới"
        string ma_sp_cu "Mã AMIS gốc"
        string ten_goc
        numeric do_day_m "Khổ rộng (đổi khi xẻ khổ)"
        numeric do_dai_m "Chiều dài (đổi khi cắt ngắn)"
        string do_li
        string do_li_dm
        string mang
        string hang_phe
    }
```

---

## 9. Tổng kết và Hướng dẫn Dành cho Nhân sự / Kỹ sư Phần mềm

1. **Đối với Nhân viên Kinh doanh**: Khi khách đặt kích thước lẻ, lên đơn loại `Đơn cắt lẻ`. Nếu kho báo thiếu, làm việc với anh Văn xưởng sản xuất để tạo phiếu đặt SX gắn liền mã đơn gốc; chỉ lập `Lệnh xuất hàng` khi kho đã duyệt cắt xong và có đủ thành phẩm.
2. **Đối với Thủ kho & Thợ cắt**: Luôn kiểm tra màu trà trước khi cắt; tuân thủ nghiêm ngặt **Cắt dài trước, Hạ khổ sau**; giữ toàn bộ phần thừa (kể cả $< 2\text{m}$) tại Kho cắt lẻ; kiểm tra cân đo bảo toàn diện tích và khối lượng trước khi chuyển duyệt.
3. **Đối với Người duyệt**: Rà soát kỹ checklist 6 điểm. Bấm Duyệt là hành động không thể đảo ngược (ghi xuất/nhập kho và khóa lệnh vĩnh viễn).
4. **Đối với Kỹ sư Phần mềm / AI**: Tuyệt đối không thay đổi schema database đang chạy nếu chưa có lệnh migration; không thay đổi logic bảo toàn khối lượng và chuỗi mã cũ quy về gốc (`resolveOriginMaCu`). Khi phát triển UI, tham khảo các quy định giao diện tiếng Việt tại [AGENTS.md](file:///D:/vietnhatphutho/AGENTS.md).
