# GHI CHÚ PHÁT HÀNH (RELEASE NOTES) — PHIÊN BẢN v1.2.0

- **Tên phần mềm:** Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh
- **Đơn vị áp dụng:** Trường Sĩ quan Công binh (229B Bạch Đằng, Phường Thủ Dầu Một, Thành phố Hồ Chí Minh — ĐT: `(0274) 3859 632`)
- **Phiên bản:** `v1.2.0` (Bản nâng cấp Phân tích & Báo cáo chuyên sâu cho Chỉ huy)
- **Ngày phát hành:** 13/12/2026
- **Nền tảng mục tiêu:** Windows 10 / Windows 11 (64-bit) — Tệp thực thi độc lập `QuanLyTheLuc-TSQCB.exe`
- **Mô hình vận hành:** 100% nội bộ, miễn phí, lưu trữ SQLite cục bộ, đồng bộ thời gian thực qua mạng LAN / Wi-Fi (hỗ trợ cả iPhone / Android)

---

## 1. Thành phần trong gói phát hành (`release/`)

| Tệp tin | Mô tả |
| :--- | :--- |
| `QuanLyTheLuc-TSQCB.exe` | Ứng dụng Desktop Windows 64-bit độc lập phiên bản `v1.2.0` (tích hợp sẵn máy chủ Express, giao diện React, CSDL SQLite và WebSocket LAN). |
| `RELEASE_NOTES.md` / `.pdf` | Tài liệu Ghi chú Phát hành chính thức phiên bản `v1.2.0`. |
| `USER_MANUAL.md` / `.pdf` | Tài liệu Hướng dẫn Sử dụng chi tiết cho 7 phân hệ, Phân tích & Báo cáo nâng cao v1.2.0 và bảng tra cứu ký hiệu. |
| `THUYET_MINH_UNG_DUNG.md` / `.pdf` | Bản Thuyết minh Kỹ thuật ứng dụng đầy đủ từ Phân tích yêu cầu → Thiết kế hệ thống → Cài đặt mã nguồn → Kiểm thử, đóng gói & phát hành. |
| `HUONG_DAN_NHANH.txt` | Hướng dẫn khởi chạy nhanh (mở trực tiếp bằng Notepad trên Windows). |

---

## 2. Điểm mới nổi bật trong phiên bản v1.2.0 (Nâng cấp Phân tích & Báo cáo)

- **Tóm tắt Báo cáo giao ban tự động & Sao chép 1 chạm:** Tự động tổng hợp văn bản báo cáo chuẩn văn phong quân đội theo đúng phạm vi đang lọc (Đợt / Tháng, Đại đội / Trung đội) gồm 5 mục rõ ràng (Tình hình chung, Tổng hợp xếp loại, Xếp hạng đơn vị dẫn đầu/cần quan tâm, Môn nổi bật & điểm yếu, Quân nhân tiêu biểu & cần kèm cặp). Hỗ trợ sao chép 1 chạm tương thích cả mạng LAN nội bộ (`HTTP`) để dán nhanh vào Word/báo cáo giao ban và tùy chọn **Kèm khi in A4**.
- **Bảng xếp hạng thi đua Đại đội & Trung đội:** Chuyển đổi linh hoạt giữa cấp **Đại đội** và **Trung đội**, tự động xếp thứ hạng (`#1`, `#2`, `#3`...) theo thứ tự ưu tiên quân sự (**Tỷ lệ Đạt → Tỷ lệ Khá–Giỏi → Điểm trung bình**), kèm thanh phân bổ 4 màu (Giỏi / Khá / Đạt / Không đạt) và bấm trực tiếp vào bất kỳ đơn vị nào để lọc nhanh toàn bộ báo cáo.
- **So sánh 2 đợt kiểm tra bất kỳ & Top tiến bộ / tụt hạng:** Cho phép Chỉ huy chọn so sánh **Đợt A** với **Đợt B** (kèm nút đổi chiều nhanh), hiển thị 4 thẻ biến động KPI, bảng so sánh trung bình thực tế cả 12 nội dung và 2 danh sách **Top 5 Tiến bộ nổi bật** & **Top 5 Cần quan tâm / Tụt hạng** để bấm mở ngay hồ sơ quân nhân.
- **Lọc sâu cấp Trung đội, Xếp loại, Tìm kiếm, Sắp xếp & Bấm xem hồ sơ:** Bổ sung bộ lọc **Trung đội** đồng bộ xuyên suốt toàn trang báo cáo và tệp Excel xuất ra; thêm thanh tìm kiếm nhanh (tên, mã QN, cấp bậc, chức vụ), lọc theo **Xếp loại** (`Giỏi / Khá / Đạt / Không đạt / Miễn–Chưa`) và **Sắp xếp** linh hoạt ngay trên bảng chi tiết. Mọi tên quân nhân trên bảng báo cáo, bảng Quân nhân tiêu biểu và bảng So sánh 2 đợt đều bấm trực tiếp để mở Hồ sơ & Biểu đồ Radar cá nhân.

---

## 3. Các nâng cấp đã tích hợp từ v1.1.0 & v1.1.1

### 3.1. Bản vá Độ tương phản Chế độ Tối toàn diện (v1.1.1)
- **Biểu đồ Radar & 12 Biểu đồ thành tích cá nhân sắc nét ở Chế độ Tối:** Chuyển toàn bộ nhãn trục tọa độ cực (`Sức nhanh`, `Sức mạnh`, `Sức bền`, `Bài tập tổng hợp`, `Bơi`), đường đa giác, lưới mạng nhện, dải chú thích (`Quân nhân`, `TB toàn đơn vị`, `Mốc Giỏi / Khá / Đạt`) và nhãn đường tham chiếu sang hệ biến màu `--chart-*` thích ứng tức thì 3 chế độ **Sáng / Tối / Nắng gắt**.
- **Khắc phục triệt để các hộp chữ mờ trên nền tối:** Nâng tương phản đạt chuẩn WCAG AA (`≥ 4,5:1`) cho hộp **Biện pháp đề xuất** (xanh lá / đỏ / trung tính), các ô màu **Bản đồ nhiệt điểm yếu**, dải cảnh báo **Hàng đợi ngoại tuyến**, thông báo **Khóa biên bản** và toàn bộ biểu đồ Tổng quan / Phân tích / So sánh quân nhân.

### 3.2. Trực quan hóa quản lý cho Chỉ huy (v1.1.0)
- **Bảng theo dõi tiến độ chấm điểm trực tiếp LAN:** Hiển thị thanh tiến độ hoàn thành toàn đợt kiểm tra theo thời gian thực (`%` lượt môn và quân số đã chấm), tiến độ từng Đại đội, tình trạng từng trạm môn thi (đủ/còn thiếu bao nhiêu quân nhân) và danh sách cán bộ đang trực tuyến trong mạng LAN.
- **Bản đồ nhiệt điểm yếu theo Đơn vị × Môn thi:** Ma trận trực quan chuyển đổi linh hoạt giữa cấp **Đại đội** / **Trung đội** và chỉ số **Tỷ lệ Đạt (%)** / **Khá – Giỏi (%)**. Mỗi ô hiển thị rõ cả phần trăm lẫn tỷ số thực tế; bấm vào bất kỳ ô nào sẽ mở ngay danh sách quân nhân **Chưa đạt** và **Chưa chấm** để bấm xem hồ sơ tức thì.
- **Biểu đồ Radar thể lực cá nhân & Chênh lệch tiến bộ:** Trong hồ sơ chi tiết từng quân nhân, tự động quy đổi thành tích các nhóm thể lực về thang chuẩn `0–100` (mốc Đạt `60`, Khá `80`, Giỏi `≥ 90`), vẽ đa giác đối chiếu **Đợt gần nhất vs Đợt trước** cùng bảng biến động tăng/giảm chi tiết từng môn.
- **Trung tâm Cảnh báo tụt hạng & Nhắc tái kiểm tra:** Phân tách rõ 3 nhóm hành động: **Tụt hạng & Giảm phong độ** (đối chiếu tự động với đợt kiểm tra liền trước), **Cần tái kiểm tra** (liệt kê chính xác môn chưa đạt), và **Hạn miễn y tế** (cảnh báo quân nhân quá hạn hoặc sắp hết hạn dự kiến hồi phục trong 7 ngày tới).

### 3.3. Nâng cấp Tác nghiệp Thao trường cho Cán bộ chấm điểm (v1.1.0)
- **Chế độ Trạm kiểm tra 1 môn (`Trạm 1 môn`) & Bộ lọc "Chỉ hiện chưa chấm":** Tập trung chấm nhanh một nội dung duy nhất theo từng trạm ngoài thao trường; lọc gọn những quân nhân chưa có điểm và hỗ trợ 1 chạm đánh dấu **Miễn / Vắng**.
- **Đồng hồ bấm giờ tốp chạy & Bộ đếm `+1` chạm tay:**
  - Với các môn tính thời gian (`Giây`, `Phút:Giây`): tích hợp đồng hồ bấm giờ cho tốp từ 1–8 quân nhân dùng đồng hồ thời gian thực (`Date.now()` + `requestAnimationFrame`) giữ chuẩn xác ngay cả khi khóa màn hình iPhone; bấm **Chốt giờ** cạnh từng quân nhân để tự động điền đúng định dạng vào bảng điểm.
  - Với các môn đếm số lần (`Lần` như Xà đơn, Xà kép, Nâng tạ): cung cấp nút cảm ứng lớn **`-1`** / **`+1`** (`≥ 48px`, phản hồi rung nhẹ) để đếm trực tiếp mà không cần mở bàn phím.
- **Hàng đợi lưu đệm ngoại tuyến tự động khi mất Wi-Fi:** Nếu cán bộ di chuyển ra góc khuất mất sóng Wi-Fi trên thao trường, các điểm vừa chấm sẽ tự động lưu an toàn vào hàng đợi cục bộ của thiết bị và tự đẩy đồng bộ lên máy chủ ngay khi có sóng Wi-Fi LAN trở lại (kèm nút **Đồng bộ ngay**).
- **Nhập danh sách quân nhân hàng loạt từ Excel / CSV:** Tích hợp nút **Nhập Excel / CSV** ngay trong phân hệ Hồ sơ quân nhân kèm **Tải file mẫu (.xlsx)**, tự động ánh xạ Đại đội/Trung đội, kiểm tra trùng mã và lỗi dữ liệu trên bảng xem trước rồi ghi nguyên tử tối đa 500 quân nhân/lần.
- **Khóa biên bản đợt kiểm tra (Quyền Chỉ huy):** Chỉ huy có thể bấm **Khóa biên bản** trên màn hình Lịch kiểm tra để chốt kết quả chính thức; máy chủ cưỡng chế từ chối mọi yêu cầu sửa điểm/xóa đợt (`HTTP 423 Locked`) từ tất cả thiết bị LAN cho tới khi Chỉ huy mở khóa.
- **Chế độ Tương phản cao ngoài trời nắng gắt (`Nắng gắt`):** Nâng cấp bộ chuyển giao diện trên thanh tiêu đề thành 3 chế độ **`Sáng | Tối | Nắng gắt`** (đạt độ tương phản WCAG AAA `≥ 7:1`: nền trắng tinh, chữ đen đậm, viền sắc nét, dễ đọc rõ dưới ánh nắng trực tiếp).

---

## 4. Nền tảng tính năng cốt lõi kế thừa từ v1.0.0

### 4.1. Phân hệ Tổng quan
- Hiển thị bộ lọc theo **Đợt kiểm tra**, tự động gắn nhãn **Bộ tiêu chuẩn áp dụng** và thứ tự lần kiểm tra định kỳ trong tháng (ví dụ: *Định kỳ Tháng 12/2026 — Lần 2*).
- **4 thẻ chỉ số trọng tâm (KPI):** Quân số biên chế & tiến độ chấm điểm, Tỷ lệ Đạt yêu cầu (đối chiếu chỉ tiêu đơn vị mặc định `≥ 80%`), Tỷ lệ Khá – Giỏi, và Sức khỏe & Miễn giảm.
- **Dải kết quả theo 5 nhóm tiêu chuẩn (12 nội dung):** Hiển thị tỷ lệ Đạt, tỷ lệ Giỏi và tự động chỉ rõ nội dung có tỷ lệ đạt thấp nhất trong từng nhóm.
- **Biểu đồ thanh ngang so sánh kết quả theo Đại đội:** Hiển thị đầy đủ **tên Đại đội**, chuyển đổi linh hoạt giữa chế độ **Tỷ lệ (%)** (có vạch mốc chỉ tiêu đơn vị) và **Quân số**, kèm tên chỉ huy Đại đội và phân bố chi tiết Giỏi / Khá / Đạt / Chưa đạt.
- **Biểu đồ đường so sánh các Đại đội theo từng nội dung kiểm tra:** So sánh trực quan sự khác biệt giữa các Đại đội và đường **TB toàn đơn vị** trên toàn bộ 12 nội dung, có bộ lọc theo 5 nhóm tiêu chuẩn, nút chuyển **Tỷ lệ Đạt (%)** / **Tỷ lệ Khá – Giỏi (%)** và chú giải hiển thị thành tích trung bình thực tế khi di chuột.
- **Lịch kiểm tra hiện hành & sắp tới** kèm bộ tiêu chuẩn áp dụng, và danh sách **Quân nhân cần chú ý** (liệt kê chính xác môn chưa đạt, môn tạm miễn hoặc trường hợp giảm phong độ — bấm trực tiếp vào từng dòng để mở hồ sơ chi tiết).

### 4.2. Phân hệ Hồ sơ quân nhân
- Quản lý biên chế 2 cấp (**Đại đội / Trung đội**), hỗ trợ thêm, chỉnh sửa, tìm kiếm và lọc nhanh theo đơn vị, nhóm tuổi, phân loại sức khỏe.
- Tự động tính tuổi, nhóm tuổi QĐNDVN và chỉ số **BMI**.
- **Giao diện đánh giá chi tiết toàn màn hình:** Khi chọn một quân nhân, hệ thống mở toàn bộ trang chi tiết (có nút quay lại danh sách, chuyển nhanh quân nhân trước/sau, so sánh trực tiếp 2 quân nhân và sửa hồ sơ).
- **Phân tích tiến bộ tự động 12 nội dung:** Hiển thị biểu đồ đường riêng cho từng nội dung kèm **3 đường ngưỡng tiêu chuẩn (G / K / Đ)** theo bộ tiêu chuẩn tùy chọn, **đường Trung bình toàn đơn vị**, **Nhận xét tự động** và **Biện pháp huấn luyện đề xuất** cụ thể cho từng môn.
- Hỗ trợ xuất danh sách biên chế quân nhân ra tệp Excel (`.xlsx`).

### 4.3. Phân hệ Nhập điểm nhanh
- Chọn **Đợt kiểm tra** là hệ thống tự động áp dụng đúng **Bộ tiêu chuẩn** đã cấu hình từ lịch kiểm tra (hiển thị rõ bộ tiêu chuẩn đang dùng).
- Hỗ trợ lọc linh hoạt theo **Đại đội**, **Trung đội**, **Học viên / Quân nhân cụ thể** và **Nhóm tiêu chuẩn** (5 nhóm / 12 nội dung).
- Tự động nhận diện linh hoạt định dạng nhập liệu (giây `13.4` / `13"4`, phút:giây `12:45` / `12'45"`, số lần, mét, Đạt/Không đạt), tính trước xếp loại từng môn và xếp loại chung tức thì.
- **Hai chế độ nhập điểm thích ứng thiết bị (`Thẻ quân nhân` | `Bảng tổng hợp`):** Trên điện thoại iPhone/máy tính bảng, tự động hiển thị chế độ **Thẻ chấm điểm gọn theo từng quân nhân** tối ưu thao tác một tay ngoài thao trường (ô nhập cỡ chữ `16px` chống tự phóng to trên iOS Safari, nút chạm `≥ 44px`, thanh chuyển nhanh **Trước / Tiếp theo**, nút chọn 1 chạm **Đạt / Chưa đạt** và thanh lưu cố định ở vùng ngón cái); trên máy tính giữ nguyên bảng ma trận đầy đủ.
- Hỗ trợ đánh dấu **Miễn** riêng từng môn (tự động đồng bộ từ Sổ sức khỏe), lưu hàng loạt theo giao dịch SQLite (Transaction) và đồng bộ tức thời qua LAN.

### 4.4. Phân hệ Lịch kiểm tra
- Quản lý toàn bộ kế hoạch kiểm tra: **Định kỳ hàng tháng**, **Tổng kiểm tra năm** và **Kiểm tra đột xuất**.
- Chọn trực tiếp **Bộ tiêu chuẩn áp dụng** ngay khi lập lịch; khi đổi bộ tiêu chuẩn của đợt kiểm tra, hệ thống tự động tính lại toàn bộ xếp loại của đợt đó.
- Với loại **Định kỳ**, hệ thống tự động xác định số thứ tự **Lần 1, Lần 2, ...** trong từng tháng dựa theo ngày tổ chức để gộp báo cáo định kỳ theo tháng.
- Cập nhật nhanh trạng thái đợt kiểm tra (**Sắp diễn ra** / **Đang kiểm tra** / **Đã hoàn thành**) và mở thẳng sang màn hình Nhập điểm nhanh.

### 4.5. Phân hệ Sổ sức khỏe
- Ghi nhận lịch sử theo dõi quân y: phân loại sức khỏe (**Loại 1**, **Loại 2**, **Loại 3**, **Tạm miễn**), chẩn đoán chấn thương/bệnh lý, tích chọn danh sách nội dung miễn kiểm tra và ngày dự kiến tái kiểm tra.
- Tự động đồng bộ trạng thái sức khỏe và danh sách môn miễn sang **Hồ sơ quân nhân**, **Nhập điểm nhanh** và bảng **Quân nhân cần chú ý**.

### 4.6. Phân hệ Phân tích & Báo cáo
- Hai chế độ báo cáo độc lập: **Báo cáo theo từng đợt** và **Báo cáo định kỳ theo tháng** (chọn tháng cần xuất, tự động gộp toàn bộ các lần kiểm tra định kỳ trong tháng).
- Hiển thị 5 thẻ KPI, biểu đồ xu hướng tiến bộ qua các đợt, bảng xếp hạng **Quân nhân tiêu biểu**, biểu đồ tỷ lệ Đạt/Giỏi theo từng môn và bảng đối chiếu **TB đơn vị vs mốc G / K / Đ**.
- **Xuất Excel (`.xlsx`) chuẩn mẫu biểu quân sự:**
  - **Định kỳ theo tháng:** Bảng tổng hợp 3 tầng tiêu đề gộp (`TT | Họ và tên | Cấp bậc | Chức vụ | Đơn vị` → `Nhóm tiêu chuẩn` → `Tên nội dung kiểm tra` → `Lần 1 | Lần 2 | ...` → `Tổng kết tháng`) kèm các trang chi tiết riêng cho từng lần kiểm tra trong tháng.
  - **Theo từng đợt kiểm tra:** Bảng 2 tầng tiêu đề gộp (`TT | Họ và tên | Cấp bậc | Chức vụ | Đơn vị` → `Nhóm tiêu chuẩn` → `Tên nội dung kiểm tra` → `Xếp loại chung`), không có hàng hiển thị Lần.
- **In biên bản khổ A4 ngang:** Có đầy đủ Quốc hiệu, Tiêu ngữ, Tên đơn vị và phần chữ ký xác nhận của Cán bộ huấn luyện & Chỉ huy đơn vị.

### 4.7. Phân hệ Cài đặt & Sao lưu
- **Mạng LAN, Mã QR ngoại tuyến & Desktop App:** Tự động ưu tiên hiển thị đúng địa chỉ IP Wi-Fi thực của máy Windows (`192.168.x.x` / `10.x.x.x`, lọc bỏ địa chỉ card ảo và `169.254.x.x`), tích hợp **mã QR SVG tạo 100% ngoại tuyến** để quét nhanh bằng Camera iPhone/iPad, danh sách thiết bị đang kết nối trực tiếp qua WebSocket và dung lượng tệp CSDL SQLite.
- **Quản lý Bộ tiêu chuẩn & Nội dung kiểm tra:** Tích hợp sẵn **4 bộ tiêu chuẩn** (*Học viên sĩ quan*, *Chiến sĩ nghĩa vụ*, *Sĩ quan & QNCN dưới 36 tuổi*, *Sĩ quan & QNCN từ 36–45 tuổi*) cùng **12 nội dung thuộc 5 nhóm tiêu chuẩn**. Chỉ huy có thể tạo/nhân bản/xóa bộ tiêu chuẩn, thêm nội dung mới hoặc điều chỉnh mốc Giỏi/Khá/Đạt (hệ thống tự động tính lại toàn bộ kết quả liên quan).
- **Cơ cấu đơn vị & Phân quyền tài khoản:** Quản lý Đại đội/Trung đội; cấp phát và thu hồi tài khoản theo 3 vai trò (**Chỉ huy**, **Cán bộ huấn luyện**, **Người xem**).
- **Sao lưu & Khôi phục JSON + Nạp dữ liệu mẫu:** Xuất toàn bộ dữ liệu ra tệp `.json` dự phòng và khôi phục sang máy chủ mới chỉ với một thao tác.

### 4.8. Giao diện Sáng / Tối / Nắng gắt & Nhận diện chính quy
- **Chuyển đổi chế độ ngay trên thanh tiêu đề:** Nút chuyển dạng thanh chọn **`Sáng | Tối | Nắng gắt`** được bố trí gọn gàng ngay bên dưới khối **Địa chỉ & Số điện thoại** ở góc trên bên phải (và nút rút gọn trên màn hình máy tính bảng/điện thoại).
- **Chế độ Tối (Dark Mode) tối ưu ban đêm:** Chuyển toàn bộ giao diện, bảng điểm, biểu mẫu, hộp thoại và hệ thống biểu đồ Recharts sang nền tối độ tương phản cao (`#111318` / `#1B1F27`) kết hợp đỏ quân kỳ trầm và điểm nhấn vàng đồng; tự động ghi nhớ lựa chọn theo từng máy (`localStorage`) không bị nháy sáng khi tải lại trang.
- **Bảo toàn bản in A4:** Khi bấm **In biên bản A4**, hệ thống tự động tách riêng kiểu in nền trắng chữ đen bất kể người dùng đang bật chế độ Sáng hay Tối.

### 4.9. Tối ưu toàn diện cho iPhone (iOS Safari) & Độ bền đồng bộ Wi-Fi LAN
- **Kết nối iPhone trong 5 giây qua Mã QR ngoại tuyến:** Không cần gõ địa chỉ IP thủ công; hỗ trợ hướng dẫn ghim trực tiếp lên **Màn hình chính iPhone** (chế độ toàn màn hình tương thích Dynamic Island / vùng an toàn `viewport-fit=cover`).
- **Duy trì phiên đăng nhập khi khóa màn hình:** Lưu phiên đăng nhập bền vững và tự xác thực lại qua `/api/auth/me` khi Safari tải lại trang sau khi khóa máy ngoài thao trường.
- **Đồng bộ LAN chống treo & tự phục hồi khi mở khóa iPhone:** Bổ sung nhịp tim WebSocket **Ping/Pong mỗi 25 giây** phía máy chủ để tự dọn thiết bị ngủ/mất sóng; phía iPhone tự động kiểm tra kết nối, nối lại WebSocket và tải ngay dữ liệu mới nhất (`Cache-Control: no-store`) khi quay lại ứng dụng (`visibilitychange` / `pageshow` / `online`).
- **Tối ưu hiển thị màn hình nhỏ (`375px–430px`):** Thanh tiêu đề tự co gọn không tràn ngang, menu di động tích hợp trực tiếp chỉ báo trạng thái **Đồng bộ LAN** và cơ chế sao chép địa chỉ dự phòng tương thích HTTP LAN trên iOS.

---

## 5. Yêu cầu hệ thống & Lưu ý triển khai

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
