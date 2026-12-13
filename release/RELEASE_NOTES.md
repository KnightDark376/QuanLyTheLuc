# GHI CHÚ PHÁT HÀNH (RELEASE NOTES) — PHIÊN BẢN v1.0.0

- **Tên phần mềm:** Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh
- **Đơn vị áp dụng:** Trường Sĩ quan Công binh (229B Bạch Đằng, Phường Thủ Dầu Một, Thành phố Hồ Chí Minh — ĐT: `(0274) 3859 632`)
- **Phiên bản:** `v1.0.0` (Bản phát hành chính thức đầu tiên)
- **Ngày phát hành:** 13/12/2026
- **Nền tảng mục tiêu:** Windows 10 / Windows 11 (64-bit) — Tệp thực thi độc lập `QuanLyTheLuc-TSQCB.exe`
- **Mô hình vận hành:** 100% nội bộ, miễn phí, lưu trữ SQLite cục bộ, đồng bộ thời gian thực qua mạng LAN / Wi-Fi

---

## 1. Thành phần trong gói phát hành (`release/`)

| Tệp tin | Mô tả |
| :--- | :--- |
| `QuanLyTheLuc-TSQCB.exe` | Ứng dụng Desktop Windows 64-bit độc lập (tích hợp sẵn máy chủ nội bộ Express, giao diện React, cơ sở dữ liệu SQLite và kênh đồng bộ LAN WebSocket). Không cần cài Node.js hay phần mềm phụ trợ. |
| `RELEASE_NOTES.md` / `.pdf` | Tài liệu Ghi chú Phát hành chính thức phiên bản `v1.0.0`. |
| `USER_MANUAL.md` / `.pdf` | Tài liệu Hướng dẫn Sử dụng chi tiết cho 7 phân hệ và bảng giải thích đầy đủ toàn bộ chức năng, ký hiệu, quy ước chấm điểm. |
| `THUYET_MINH_UNG_DUNG.md` / `.pdf` | Bản Thuyết minh Kỹ thuật ứng dụng đầy đủ từ Phân tích yêu cầu → Thiết kế hệ thống → Cài đặt mã nguồn → Kiểm thử, đóng gói & phát hành. |
| `HUONG_DAN_NHANH.txt` | Hướng dẫn khởi chạy nhanh (mở trực tiếp bằng Notepad trên Windows). |

---

## 2. Tính năng chính trong phiên bản v1.0.0

### 2.1. Phân hệ Tổng quan
- Hiển thị bộ lọc theo **Đợt kiểm tra**, tự động gắn nhãn **Bộ tiêu chuẩn áp dụng** và thứ tự lần kiểm tra định kỳ trong tháng (ví dụ: *Định kỳ Tháng 12/2026 — Lần 2*).
- **4 thẻ chỉ số trọng tâm (KPI):** Quân số biên chế & tiến độ chấm điểm, Tỷ lệ Đạt yêu cầu (đối chiếu chỉ tiêu đơn vị mặc định `≥ 80%`), Tỷ lệ Khá – Giỏi, và Sức khỏe & Miễn giảm.
- **Dải kết quả theo 5 nhóm tiêu chuẩn (12 nội dung):** Hiển thị tỷ lệ Đạt, tỷ lệ Giỏi và tự động chỉ rõ nội dung có tỷ lệ đạt thấp nhất trong từng nhóm.
- **Biểu đồ thanh ngang so sánh kết quả theo Đại đội:** Hiển thị đầy đủ **tên Đại đội**, chuyển đổi linh hoạt giữa chế độ **Tỷ lệ (%)** (có vạch mốc chỉ tiêu đơn vị) và **Quân số**, kèm tên chỉ huy Đại đội và phân bố chi tiết Giỏi / Khá / Đạt / Chưa đạt.
- **Biểu đồ đường so sánh các Đại đội theo từng nội dung kiểm tra:** So sánh trực quan sự khác biệt giữa các Đại đội và đường **TB toàn đơn vị** trên toàn bộ 12 nội dung, có bộ lọc theo 5 nhóm tiêu chuẩn, nút chuyển **Tỷ lệ Đạt (%)** / **Tỷ lệ Khá – Giỏi (%)** và chú giải hiển thị thành tích trung bình thực tế khi di chuột.
- **Lịch kiểm tra hiện hành & sắp tới** kèm bộ tiêu chuẩn áp dụng, và danh sách **Quân nhân cần chú ý** (liệt kê chính xác môn chưa đạt, môn tạm miễn hoặc trường hợp giảm phong độ — bấm trực tiếp vào từng dòng để mở hồ sơ chi tiết).

### 2.2. Phân hệ Hồ sơ quân nhân
- Quản lý biên chế 2 cấp (**Đại đội / Trung đội**), hỗ trợ thêm, chỉnh sửa, tìm kiếm và lọc nhanh theo đơn vị, nhóm tuổi, phân loại sức khỏe.
- Tự động tính tuổi, nhóm tuổi QĐNDVN và chỉ số **BMI**.
- **Giao diện đánh giá chi tiết toàn màn hình:** Khi chọn một quân nhân, hệ thống mở toàn bộ trang chi tiết (có nút quay lại danh sách, chuyển nhanh quân nhân trước/sau, so sánh trực tiếp 2 quân nhân và sửa hồ sơ).
- **Phân tích tiến bộ tự động 12 nội dung:** Hiển thị biểu đồ đường riêng cho từng nội dung kèm **3 đường ngưỡng tiêu chuẩn (G / K / Đ)** theo bộ tiêu chuẩn tùy chọn, **đường Trung bình toàn đơn vị**, **Nhận xét tự động** và **Biện pháp huấn luyện đề xuất** cụ thể cho từng môn.
- Hỗ trợ xuất danh sách biên chế quân nhân ra tệp Excel (`.xlsx`).

### 2.3. Phân hệ Nhập điểm nhanh
- Chọn **Đợt kiểm tra** là hệ thống tự động áp dụng đúng **Bộ tiêu chuẩn** đã cấu hình từ lịch kiểm tra (hiển thị rõ bộ tiêu chuẩn đang dùng).
- Hỗ trợ lọc linh hoạt theo **Đại đội**, **Trung đội**, **Học viên / Quân nhân cụ thể** và **Nhóm tiêu chuẩn** (5 nhóm / 12 nội dung).
- Tự động nhận diện linh hoạt định dạng nhập liệu (giây `13.4` / `13"4`, phút:giây `12:45` / `12'45"`, số lần, mét, Đạt/Không đạt), tính trước xếp loại từng môn và xếp loại chung tức thì.
- **Hai chế độ nhập điểm thích ứng thiết bị (`Thẻ quân nhân` | `Bảng tổng hợp`):** Trên điện thoại iPhone/máy tính bảng, tự động hiển thị chế độ **Thẻ chấm điểm gọn theo từng quân nhân** tối ưu thao tác một tay ngoài thao trường (ô nhập cỡ chữ `16px` chống tự phóng to trên iOS Safari, nút chạm `≥ 44px`, thanh chuyển nhanh **Trước / Tiếp theo**, nút chọn 1 chạm **Đạt / Chưa đạt** và thanh lưu cố định ở vùng ngón cái); trên máy tính giữ nguyên bảng ma trận đầy đủ.
- Hỗ trợ đánh dấu **Miễn** riêng từng môn (tự động đồng bộ từ Sổ sức khỏe), lưu hàng loạt theo giao dịch SQLite (Transaction) và đồng bộ tức thời qua LAN.

### 2.4. Phân hệ Lịch kiểm tra
- Quản lý toàn bộ kế hoạch kiểm tra: **Định kỳ hàng tháng**, **Tổng kiểm tra năm** và **Kiểm tra đột xuất**.
- Chọn trực tiếp **Bộ tiêu chuẩn áp dụng** ngay khi lập lịch; khi đổi bộ tiêu chuẩn của đợt kiểm tra, hệ thống tự động tính lại toàn bộ xếp loại của đợt đó.
- Với loại **Định kỳ**, hệ thống tự động xác định số thứ tự **Lần 1, Lần 2, ...** trong từng tháng dựa theo ngày tổ chức để gộp báo cáo định kỳ theo tháng.
- Cập nhật nhanh trạng thái đợt kiểm tra (**Sắp diễn ra** / **Đang kiểm tra** / **Đã hoàn thành**) và mở thẳng sang màn hình Nhập điểm nhanh.

### 2.5. Phân hệ Sổ sức khỏe
- Ghi nhận lịch sử theo dõi quân y: phân loại sức khỏe (**Loại 1**, **Loại 2**, **Loại 3**, **Tạm miễn**), chẩn đoán chấn thương/bệnh lý, tích chọn danh sách nội dung miễn kiểm tra và ngày dự kiến tái kiểm tra.
- Tự động đồng bộ trạng thái sức khỏe và danh sách môn miễn sang **Hồ sơ quân nhân**, **Nhập điểm nhanh** và bảng **Quân nhân cần chú ý**.

### 2.6. Phân hệ Phân tích & Báo cáo
- Hai chế độ báo cáo độc lập: **Báo cáo theo từng đợt** và **Báo cáo định kỳ theo tháng** (chọn tháng cần xuất, tự động gộp toàn bộ các lần kiểm tra định kỳ trong tháng).
- Hiển thị 5 thẻ KPI, biểu đồ xu hướng tiến bộ qua các đợt, bảng xếp hạng **Quân nhân tiêu biểu**, biểu đồ tỷ lệ Đạt/Giỏi theo từng môn và bảng đối chiếu **TB đơn vị vs mốc G / K / Đ**.
- **Xuất Excel (`.xlsx`) chuẩn mẫu biểu quân sự:**
  - **Định kỳ theo tháng:** Bảng tổng hợp 3 tầng tiêu đề gộp (`TT | Họ và tên | Cấp bậc | Chức vụ | Đơn vị` → `Nhóm tiêu chuẩn` → `Tên nội dung kiểm tra` → `Lần 1 | Lần 2 | ...` → `Tổng kết tháng`) kèm các trang chi tiết riêng cho từng lần kiểm tra trong tháng.
  - **Theo từng đợt kiểm tra:** Bảng 2 tầng tiêu đề gộp (`TT | Họ và tên | Cấp bậc | Chức vụ | Đơn vị` → `Nhóm tiêu chuẩn` → `Tên nội dung kiểm tra` → `Xếp loại chung`), không có hàng hiển thị Lần.
- **In biên bản khổ A4 ngang:** Có đầy đủ Quốc hiệu, Tiêu ngữ, Tên đơn vị và phần chữ ký xác nhận của Cán bộ huấn luyện & Chỉ huy đơn vị.

### 2.7. Phân hệ Cài đặt & Sao lưu
- **Mạng LAN, Mã QR ngoại tuyến & Desktop App:** Tự động ưu tiên hiển thị đúng địa chỉ IP Wi-Fi thực của máy Windows (`192.168.x.x` / `10.x.x.x`, lọc bỏ địa chỉ card ảo và `169.254.x.x`), tích hợp **mã QR SVG tạo 100% ngoại tuyến** để quét nhanh bằng Camera iPhone/iPad, danh sách thiết bị đang kết nối trực tiếp qua WebSocket và dung lượng tệp CSDL SQLite.
- **Quản lý Bộ tiêu chuẩn & Nội dung kiểm tra:** Tích hợp sẵn **4 bộ tiêu chuẩn** (*Học viên sĩ quan*, *Chiến sĩ nghĩa vụ*, *Sĩ quan & QNCN dưới 36 tuổi*, *Sĩ quan & QNCN từ 36–45 tuổi*) cùng **12 nội dung thuộc 5 nhóm tiêu chuẩn**. Chỉ huy có thể tạo/nhân bản/xóa bộ tiêu chuẩn, thêm nội dung mới hoặc điều chỉnh mốc Giỏi/Khá/Đạt (hệ thống tự động tính lại toàn bộ kết quả liên quan).
- **Cơ cấu đơn vị & Phân quyền tài khoản:** Quản lý Đại đội/Trung đội; cấp phát và thu hồi tài khoản theo 3 vai trò (**Chỉ huy**, **Cán bộ huấn luyện**, **Người xem**).
- **Sao lưu & Khôi phục JSON + Nạp dữ liệu mẫu:** Xuất toàn bộ dữ liệu ra tệp `.json` dự phòng và khôi phục sang máy chủ mới chỉ với một thao tác.

### 2.8. Giao diện Sáng / Tối & Nhận diện chính quy
- **Chuyển đổi chế độ Sáng / Tối ngay trên thanh tiêu đề:** Nút chuyển dạng thanh chọn **`Sáng | Tối`** được bố trí gọn gàng ngay bên dưới khối **Địa chỉ & Số điện thoại** ở góc trên bên phải (và nút rút gọn trên màn hình máy tính bảng/điện thoại).
- **Chế độ Tối (Dark Mode) tối ưu ban đêm:** Chuyển toàn bộ giao diện, bảng điểm, biểu mẫu, hộp thoại và hệ thống biểu đồ Recharts sang nền tối độ tương phản cao (`#111318` / `#1B1F27`) kết hợp đỏ quân kỳ trầm và điểm nhấn vàng đồng; tự động ghi nhớ lựa chọn theo từng máy (`localStorage`) không bị nháy sáng khi tải lại trang.
- **Bảo toàn bản in A4:** Khi bấm **In biên bản A4**, hệ thống tự động tách riêng kiểu in nền trắng chữ đen bất kể người dùng đang bật chế độ Sáng hay Tối.

### 2.9. Tối ưu toàn diện cho iPhone (iOS Safari) & Độ bền đồng bộ Wi-Fi LAN
- **Kết nối iPhone trong 5 giây qua Mã QR ngoại tuyến:** Không cần gõ địa chỉ IP thủ công; hỗ trợ hướng dẫn ghim trực tiếp lên **Màn hình chính iPhone** (chế độ toàn màn hình tương thích Dynamic Island / vùng an toàn `viewport-fit=cover`).
- **Duy trì phiên đăng nhập khi khóa màn hình:** Lưu phiên đăng nhập bền vững và tự xác thực lại qua `/api/auth/me` khi Safari tải lại trang sau khi khóa máy ngoài thao trường.
- **Đồng bộ LAN chống treo & tự phục hồi khi mở khóa iPhone:** Bổ sung nhịp tim WebSocket **Ping/Pong mỗi 25 giây** phía máy chủ để tự dọn thiết bị ngủ/mất sóng; phía iPhone tự động kiểm tra kết nối, nối lại WebSocket và tải ngay dữ liệu mới nhất (`Cache-Control: no-store`) khi quay lại ứng dụng (`visibilitychange` / `pageshow` / `online`).
- **Tối ưu hiển thị màn hình nhỏ (`375px–430px`):** Thanh tiêu đề tự co gọn không tràn ngang, menu di động tích hợp trực tiếp chỉ báo trạng thái **Đồng bộ LAN** và cơ chế sao chép địa chỉ dự phòng tương thích HTTP LAN trên iOS.

---

## 3. Yêu cầu hệ thống & Lưu ý triển khai

| Thành phần | Yêu cầu tối thiểu |
| :--- | :--- |
| **Máy chủ chạy `.exe`** | Windows 10 / Windows 11 (64-bit), RAM ≥ 2 GB, ổ đĩa trống ≥ 200 MB. Không cần cài Node.js hoặc trình quản trị CSDL rời. |
| **Máy trạm LAN / Wi-Fi** | Bất kỳ PC, Laptop, Máy tính bảng hoặc Điện thoại dùng trình duyệt Edge / Chrome / Safari chung mạng LAN hoặc Wi-Fi nội bộ. |
| **Cổng mạng nội bộ** | TCP `3000` (có thể đổi bằng biến môi trường `PORT`). |

### Lưu ý khi khởi chạy lần đầu trên Windows
1. Khuyến nghị đặt tệp `QuanLyTheLuc-TSQCB.exe` trong thư mục riêng có quyền ghi (ví dụ `D:\QuanLyTheLuc\`), tránh đặt trong `C:\Program Files\`.
2. Nếu Windows SmartScreen hiển thị cảnh báo tệp nội bộ chưa ký chứng thư thương mại, bấm **More info** → **Run anyway**.
3. Khi Windows Defender Firewall hỏi quyền truy cập mạng, tích chọn **Private networks** → **Allow access** để các máy trong mạng LAN kết nối được.
4. Dữ liệu được lưu tự động tại thư mục `data\quanluc.db` nằm ngay cạnh tệp `.exe`. Nên sao lưu định kỳ tệp `.json` sang USB sau mỗi đợt kiểm tra lớn.
