# HƯỚNG DẪN SỬ DỤNG PHẦN MỀM (USER MANUAL) — PHIÊN BẢN v1.2.0

- **Tên phần mềm:** Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh
- **Địa chỉ đơn vị:** 229B Bạch Đằng, Phường Thủ Dầu Một, Thành phố Hồ Chí Minh — ĐT: `(0274) 3859 632`
- **Đối tượng sử dụng:** Chỉ huy đơn vị, Cán bộ huấn luyện / Quân y, Người xem báo cáo
- **Phiên bản áp dụng:** `v1.2.0` (`QuanLyTheLuc-TSQCB.exe` — Windows 64-bit)

---

## PHẦN 1. CÀI ĐẶT, KHỞI CHẠY & THIẾT LẬP BAN ĐẦU

### 1.1. Khởi chạy trên máy chủ (Không cần cài đặt công cụ phụ trợ)
Phần mềm được đóng gói thành một tệp thực thi duy nhất `QuanLyTheLuc-TSQCB.exe`, tích hợp sẵn máy chủ nội bộ, giao diện ứng dụng và cơ sở dữ liệu SQLite.

1. **Bước 1:** Sao chép tệp `QuanLyTheLuc-TSQCB.exe` vào một thư mục cố định trên máy tính làm máy chủ (khuyến nghị đặt tại ổ D, ví dụ `D:\QuanLyTheLuc\QuanLyTheLuc-TSQCB.exe`; tránh đặt trong `C:\Program Files\` vì Windows hạn chế quyền ghi tệp dữ liệu tại đây).
2. **Bước 2:** Nhấp đúp chuột vào `QuanLyTheLuc-TSQCB.exe`:
   - Nếu **Windows SmartScreen** hiện cảnh báo ứng dụng nội bộ chưa ký số thương mại: bấm **More info** → **Run anyway**.
   - Nếu **Windows Firewall** hỏi quyền mạng: tích chọn **Private networks** → **Allow access** để cho phép các máy khác trong LAN truy cập.
3. **Bước 3:** Một cửa sổ dòng lệnh (Console) máy chủ sẽ mở ra hiển thị địa chỉ truy cập cục bộ (`http://localhost:3000`), địa chỉ chia sẻ LAN (`http://192.168.x.x:3000`) và đường dẫn tệp dữ liệu (`data\quanluc.db`). Đồng thời cửa sổ ứng dụng Desktop tự động bật lên.

> **Lưu ý vận hành:** Giữ cửa sổ dòng lệnh máy chủ luôn mở khi các máy trạm trong mạng LAN đang làm việc. Khi hết giờ làm việc, đóng cửa sổ này để tắt máy chủ an toàn. Có thể chuột phải vào tệp `.exe` → **Send to → Desktop (create shortcut)** để tạo lối tắt mở nhanh ngoài màn hình.

### 1.2. Thiết lập tài khoản Chỉ huy lần đầu
Khi chạy phần mềm lần đầu tiên trên cơ sở dữ liệu mới, màn hình **Thiết lập tài khoản Chỉ huy đơn vị** sẽ tự động hiển thị:
1. Nhập **Đơn vị cấp trên** và **Tên đơn vị quản lý** (dùng để hiển thị ở thanh bên và làm tiêu đề chính thức trên tệp Excel / Biên bản in A4).
2. Nhập **Quân hàm**, **Họ và tên Chỉ huy**, **Tên đăng nhập** (chữ thường không dấu, số, dấu gạch dưới; 3–32 ký tự, ví dụ `chihuy`) và **Mật khẩu** (tối thiểu 6 ký tự).
3. Tích chọn **Khởi tạo sẵn dữ liệu mẫu** nếu muốn nạp sẵn bộ dữ liệu Tiểu đoàn 1 (3 Đại đội, 6 Trung đội, 24 quân nhân, 5 đợt kiểm tra đã chấm điểm và 1 đợt sắp diễn ra) để dùng thử ngay; hoặc bỏ chọn để bắt đầu từ dữ liệu trắng.
4. Bấm **Hoàn tất thiết lập và vào hệ thống**. Từ các lần mở sau, hệ thống sẽ yêu cầu đăng nhập bình thường.

### 1.3. Chia sẻ trong mạng LAN / Wi-Fi, Kết nối iPhone bằng Mã QR & Cài Desktop App
- **Trên máy chủ Windows:** Vào mục **Cài đặt & Sao lưu → Mạng LAN & Desktop App** để xem địa chỉ IP Wi-Fi chính (ví dụ `http://192.168.1.25:3000`), **mã QR ngoại tuyến** và danh sách các máy đang kết nối trực tiếp.
- **Kết nối nhanh trên iPhone / iPad cùng Wi-Fi:**
  1. Đảm bảo iPhone và máy chủ Windows đang kết nối chung một bộ phát Wi-Fi nội bộ.
  2. Mở ứng dụng **Camera** trên iPhone, hướng vào **Mã QR** hiển thị trên màn hình máy chủ rồi chạm vào đường dẫn màu vàng để mở thẳng bằng **Safari** (không cần gõ tay địa chỉ IP, hoạt động 100% không cần Internet).
  3. **Ghim ra Màn hình chính (khuyên dùng ngoài thao trường):** Trên Safari bấm nút **Chia sẻ (Share)** ở cạnh dưới → chọn **Thêm vào Màn hình chính (Add to Home Screen)** → bấm **Thêm**. Từ lần sau chỉ cần chạm biểu tượng **Quân Lực** ngoài màn hình để mở toàn màn hình như ứng dụng cài sẵn.
  4. **Giữ phiên đăng nhập khi khóa màn hình:** Sau khi đăng nhập trên iPhone, phiên làm việc được lưu bền vững (trong 12 giờ hoạt động của máy chủ); khi khóa máy hoặc chuyển ứng dụng rồi quay lại, hệ thống tự động khôi phục phiên và kéo ngay dữ liệu mới nhất.
- **Trên máy tính trạm (PC / Laptop chung LAN/Wi-Fi):** Mở trình duyệt Edge hoặc Chrome, gõ đúng địa chỉ IP ở trên rồi đăng nhập bằng tài khoản do Chỉ huy cấp; có thể bấm nút **Cài Desktop App** trên thanh tiêu đề để ghim thành cửa sổ độc lập.
- **Đồng bộ thời gian thực:** Mọi thao tác lưu điểm, cập nhật hồ sơ, tạo lịch thi hoặc ghi nhận sức khỏe từ bất kỳ máy nào sẽ tự động đồng bộ ngay tới tất cả các máy khác thông qua kênh WebSocket nội bộ có nhịp tim kiểm tra kết nối định kỳ (hiển thị trạng thái **Đồng bộ LAN** ở góc dưới menu trái trên cả máy tính lẫn điện thoại).

---

## PHẦN 2. PHÂN QUYỀN NGƯỜI DÙNG TRONG HỆ THỐNG

| Vai trò | Phạm vi quyền hạn |
| :--- | :--- |
| **Chỉ huy** (`commander`) | **Toàn quyền hệ thống:** Cấu hình tên đơn vị & chỉ tiêu đạt chuẩn; thêm/sửa/xóa Đại đội và Trung đội; tạo/thu hồi tài khoản LAN; tạo/chỉnh sửa/xóa Bộ tiêu chuẩn & nội dung kiểm tra; quản lý hồ sơ quân nhân, nhập điểm, lập lịch kiểm tra, ghi sổ sức khỏe; sao lưu & khôi phục dữ liệu JSON; nạp dữ liệu mẫu. |
| **Cán bộ huấn luyện** (`officer`) | **Quyền tác nghiệp huấn luyện:** Thêm/chỉnh sửa hồ sơ quân nhân (giới hạn trong Đại đội được phân công nếu có gán phạm vi Đại đội, hoặc toàn đơn vị); nhập điểm nhanh; tạo và cập nhật lịch kiểm tra; ghi nhận sổ sức khỏe & miễn môn; xem thống kê, xuất Excel và in biên bản. Không xóa được quân nhân/đợt thi và không sửa được thang chuẩn/tài khoản. |
| **Người xem** (`viewer`) | **Chế độ chỉ đọc:** Xem Tổng quan, tra cứu Hồ sơ quân nhân & biểu đồ tiến bộ, xem Lịch kiểm tra, Sổ sức khỏe, Phân tích & Báo cáo, Xuất Excel và In biên bản A4. Không thể thêm, sửa hoặc xóa bất kỳ dữ liệu nào. |

---

## PHẦN 3. GIẢI THÍCH CHI TIẾT CÁC KÝ HIỆU, THUẬT NGỮ & QUY ƯỚC

Phần này giải thích đầy đủ ý nghĩa của từng ký hiệu, màu sắc, đơn vị đo và quy tắc tính điểm xuất hiện xuyên suốt phần mềm để cán bộ và chỉ huy tra cứu nhanh.

### 3.1. Ký hiệu xếp loại & Quy ước màu sắc

| Ký hiệu / Nhãn | Ý nghĩa | Quy đổi điểm trung bình (ĐTB) | Màu hiển thị chuẩn |
| :--- | :--- | :---: | :--- |
| **Giỏi** (viết tắt trên biểu đồ: **G**) | Thành tích đạt từ ngưỡng Giỏi trở lên theo Bộ tiêu chuẩn áp dụng. | `3,0` điểm | Xanh lục đậm (`#1F6B3B`) |
| **Khá** (viết tắt trên biểu đồ: **K**) | Thành tích đạt từ ngưỡng Khá đến cận ngưỡng Giỏi. | `2,0` điểm | Xanh lam chỉ huy (`#1D5B8C`) |
| **Đạt** (viết tắt trên biểu đồ: **Đ**) | Thành tích đạt từ ngưỡng Đạt đến cận ngưỡng Khá. | `1,0` điểm | Vàng đồng (`#C6942D` / `#9A6700`) |
| **Chưa đạt** | Thành tích chưa đạt mốc Đạt yêu cầu (bị xếp không đạt môn đó). | `0,0` điểm | Đỏ cảnh báo (`#B91C1C`) |
| **Miễn** | Quân nhân được miễn kiểm tra môn này (do bệnh lý, chấn thương hoặc chỉ định quân y); không bị tính là Chưa đạt. | Không tính vào mẫu số ĐTB | Nâu xám in nghiêng (`#6B4E3D`) |
| **Chưa nhập** (`—`) | Chưa có dữ liệu thành tích trong đợt kiểm tra đó. | Không tính vào mẫu số ĐTB | Xám trung tính (`#869288`) |

### 3.2. Quy tắc tự động xếp loại chung của một quân nhân trong đợt kiểm tra
Hệ thống áp dụng quy tắc xếp loại tổng hợp chuẩn quân sự trên tất cả các môn đã được chấm điểm (không tính môn được Miễn):
1. Nếu quân nhân thuộc diện **Tạm miễn** toàn bộ hoặc được miễn hết các môn bắt buộc mà chưa có điểm môn nào → Xếp loại **Miễn kiểm tra**.
2. Nếu chưa nhập điểm môn nào → **Chưa nhập**.
3. Nếu có **từ 01 nội dung trở lên bị Chưa đạt** → Xếp loại chung là **Chưa đạt** (nguyên tắc điểm liệt).
4. Nếu không có môn nào Chưa đạt, tính **Điểm trung bình (ĐTB)** theo thang `0 – 3` (`Giỏi = 3`, `Khá = 2`, `Đạt = 1`):
   - **Giỏi:** `ĐTB ≥ 2,50` và **không có môn nào dưới mức Khá** (trừ các môn chỉ đánh giá Đạt/Không đạt).
   - **Khá:** `ĐTB ≥ 1,65` (hoặc `≥ 2,50` nhưng có môn chỉ đạt mức Đạt).
   - **Đạt:** Các trường hợp còn lại (mọi môn đều từ Đạt trở lên).

### 3.3. Ký hiệu cột bảng, chỉ số và biểu đồ

| Ký hiệu / Thuật ngữ | Giải thích ý nghĩa chi tiết |
| :--- | :--- |
| **TT** / **STT** | Số thứ tự quân nhân trong bảng báo cáo hoặc danh sách. |
| **Mã QN** | Mã định danh duy nhất của từng quân nhân trong đơn vị (ví dụ `QN-101`). |
| **Đơn vị** | Đại đội và Trung đội trực thuộc (ví dụ `Đại đội 1 (Bộ binh) / Trung đội 1`). |
| **BMI** | Chỉ số khối cơ thể, tự động tính theo công thức `Cân nặng (kg) / [Chiều cao (m)]²`. Phân loại nhanh: `< 18,5` (Thiếu cân), `18,5 – 24,9` (Bình thường), `25,0 – 29,9` (Thừa cân), `≥ 30,0` (Béo phì). |
| **Nhóm tuổi** | Tự động suy ra từ năm sinh quân nhân: `≤ 35 tuổi`, `36–40 tuổi`, `41–45 tuổi`, `> 45 tuổi (Duy trì SK)`. |
| **Loại 1 / Loại 2 / Loại 3 / Tạm miễn** | Phân loại sức khỏe quân y: **Loại 1** (Sức khỏe tốt, kiểm tra đủ nội dung), **Loại 2** (Sức khỏe khá, theo dõi thể lực), **Loại 3** (Hạn chế một số nội dung cường độ cao), **Tạm miễn** (Đang điều trị/chấn thương, tạm miễn toàn bộ kiểm tra). |
| **Chỉ tiêu đạt chuẩn (Mốc `≥ 80%`)** | Tỷ lệ phần trăm quân số đạt từ mức **Đạt** trở lên để đơn vị hoàn thành chỉ tiêu huấn luyện (mặc định `80%`, Chỉ huy có thể chỉnh tại mục Cài đặt). Nếu `Tỷ lệ Đạt ≥ Chỉ tiêu` hiển thị xanh **Đạt chuẩn đơn vị**; ngược lại hiển thị đỏ **Dưới chỉ tiêu**. |
| **G / K / Đ** | Bộ ba ngưỡng điểm **Giỏi / Khá / Đạt** của một nội dung kiểm tra theo bộ tiêu chuẩn đang chọn. |
| **Đường mốc `G`, `K`, `Đ` (trên biểu đồ)** | Ba đường kẻ ngang đứt nét trên biểu đồ tiến bộ cá nhân, thể hiện ngưỡng Giỏi (xanh lục), Khá (xanh lam) và Đạt (vàng đồng) để nhìn ngay đường thành tích của quân nhân đang nằm ở vùng nào. |
| **TB toàn đơn vị** | Giá trị trung bình cộng của toàn bộ quân nhân đã chấm điểm (không tính miễn) trong cùng một đợt kiểm tra và cùng một nội dung. Trên biểu đồ hiển thị bằng đường nét đứt màu nâu xám để đối chiếu cá nhân/đại đội với mặt bằng chung đơn vị. |
| **Lần 1, Lần 2, Lần 3, ...** | Số thứ tự các đợt kiểm tra loại **Định kỳ** diễn ra trong cùng một tháng dương lịch (tự động sắp xếp theo ngày tổ chức từ sớm đến muộn). Dùng để gom nhóm trong **Báo cáo định kỳ theo tháng**. |
| **QN** | Viết tắt của **Quân nhân** (số người). |
| **ĐTB** | Viết tắt của **Điểm trung bình** (thang 0 – 3 quy đổi từ Giỏi/Khá/Đạt/Chưa đạt). |
| **Đồng bộ LAN (chấm xanh / chấm vàng)** | Chỉ báo kết nối thời gian thực ở góc dưới thanh menu trái: **Chấm xanh** = đã kết nối WebSocket đồng bộ tức thì với máy chủ nội bộ; **Chấm vàng** = đang tự động kết nối lại. Số `X máy` kế bên cho biết số thiết bị đang truy cập đồng thời. |
| **Chế độ `Sáng` / `Tối`** *(biểu tượng Mặt trời / Mặt trăng)* | Cụm nút chuyển giao diện nằm ngay **bên dưới Địa chỉ và Số điện thoại** ở góc trên bên phải thanh tiêu đề (trên điện thoại/máy tính bảng hiển thị dạng nút rút gọn bên phải thanh tiêu đề). Bấm **Sáng** để dùng nền giấy ấm truyền thống ban ngày; bấm **Tối** để chuyển sang nền tối giảm chói mắt khi làm việc buổi tối. Lựa chọn được lưu tự động trên từng máy và không làm thay đổi nền trắng khi in biên bản A4. |

### 3.4. Quy ước đơn vị đo & Cách nhập thành tích

| Dạng đơn vị | Ký hiệu hiển thị | Chiều đánh giá | Cách nhập hợp lệ trong ô Nhập điểm nhanh |
| :--- | :---: | :--- | :--- |
| **Giây** (`giay`) | `13"3` (13,3 giây) | Càng **nhỏ** càng tốt | Nhập số thập phân hoặc dấu ngoặc kép: `13.3`, `13,3`, `13"3` |
| **Phút:Giây** (`phut_giay`) | `12'30"` (12 phút 30 giây) hoặc `1'15"` | Càng **nhỏ** càng tốt | Nhập `phút:giây`, `phút'giây"`, hoặc tổng số giây: `12:30`, `12'30"`, `750`, `1:15`, `75` |
| **Lần** (`lan`) | `23` (lần) | Càng **lớn** càng tốt | Nhập số nguyên: `23`, `19`, `15` |
| **Mét** (`met`) | `5,00m` hoặc `100m` | Càng **lớn** càng tốt | Nhập số thập phân hoặc số nguyên: `5.0`, `4,7`, `7.35`, `100` |
| **Đạt / Không đạt** (`dat_khong_dat`) | `Đạt` / `Chưa đạt` | Đạt hoặc Chưa đạt | Chọn trực tiếp trong danh sách thả xuống (`Đạt` / `Chưa đạt`) |

### 3.5. Danh mục 5 Nhóm tiêu chuẩn, 12 Nội dung cốt lõi & 4 Bộ tiêu chuẩn mặc định
Hệ thống tích hợp sẵn **4 Bộ tiêu chuẩn** (*Tiêu chuẩn cho Học viên sĩ quan [Mặc định]*, *Tiêu chuẩn cho Chiến sĩ nghĩa vụ*, *Tiêu chuẩn cho Sĩ quan và QNCN dưới 36 tuổi*, *Tiêu chuẩn cho Sĩ quan và QNCN từ 36 đến 45 tuổi*). Bảng dưới minh họa mốc chuẩn mặc định (**Học viên sĩ quan**):

| STT | Nhóm tiêu chuẩn | Nội dung kiểm tra | Đơn vị | Mốc Giỏi (G) | Mốc Khá (K) | Mốc Đạt (Đ) |
| :-: | :--- | :--- | :---: | :---: | :---: | :---: |
| 1 | **Sức nhanh** | Chạy 100m *(Bắt buộc)* | Giây | `≤ 13"3` | `≤ 13"6` | `≤ 14"0` |
| 2 | **Sức nhanh** | Chạy 50mx2 | Giây | `≤ 16"3` | `≤ 16"6` | `≤ 17"0` |
| 3 | **Sức mạnh** | Co tay xà đơn *(Bắt buộc)* | Lần | `≥ 23` | `≥ 19` | `≥ 15` |
| 4 | **Sức mạnh** | Chống tay xà kép | Lần | `≥ 23` | `≥ 20` | `≥ 17` |
| 5 | **Sức mạnh** | Nâng tạ 25kg | Lần | `≥ 32` | `≥ 28` | `≥ 24` |
| 6 | **Sức mạnh** | Nhảy xa | Mét | `≥ 5,00m` | `≥ 4,70m` | `≥ 4,40m` |
| 7 | **Sức mạnh** | Bật 3 bước chụm chân | Mét | `≥ 7,70m` | `≥ 7,30m` | `≥ 6,90m` |
| 8 | **Sức bền** | Chạy vũ trang 3000m *(Bắt buộc)* | Phút | `≤ 12'30"` | `≤ 13'10"` | `≤ 13'50"` |
| 9 | **Sức bền** | Chạy 3000m | Phút | `≤ 11'30"` | `≤ 12'10"` | `≤ 12'50"` |
| 10 | **Bài tập tổng hợp** | Vượt v/c 100m+100m | Giây | `≤ 1'15"` (75s) | `≤ 1'20"` (80s) | `≤ 1'25"` (85s) |
| 11 | **Bài tập tổng hợp** | Vượt v/c K91 | Giây | `≤ 53"` | `≤ 58"` | `≤ 1'03"` (63s) |
| 12 | **Bơi** | Bơi tự do/3 phút *(Bắt buộc)* | Mét | `≥ 100m` | `≥ 80m` | `≥ 60m` |

---

## PHẦN 4. HƯỚNG DẪN SỬ DỤNG CHI TIẾT 7 PHÂN HỆ CHỨC NĂNG

### 4.1. Phân hệ Tổng quan
Đây là màn hình điều hành chính giúp Chỉ huy nắm bắt toàn cảnh chất lượng thể lực của đơn vị trong một đợt kiểm tra.
1. **Chọn đợt kiểm tra:** Chọn đợt ở góc trên bên phải. Ngay bên dưới thanh tiêu đề sẽ hiển thị dải thông tin **Bộ tiêu chuẩn áp dụng**, thứ tự lần kiểm tra định kỳ (nếu có) và ngày tổ chức.
2. **Đọc 4 thẻ KPI tổng hợp:** Theo dõi nhanh Tổng quân số, Tỷ lệ Đạt yêu cầu (kèm trạng thái Đạt chuẩn / Dưới chỉ tiêu), Tỷ lệ Khá – Giỏi và số trường hợp đang theo dõi sức khỏe/miễn giảm.
3. **Đọc dải kết quả 5 nhóm tiêu chuẩn:** Mỗi ô tương ứng một nhóm (Sức nhanh, Sức mạnh, Sức bền, Bài tập tổng hợp, Bơi), hiển thị tỷ lệ Đạt, tỷ lệ Giỏi, thanh tiến độ và chỉ rõ **nội dung có tỷ lệ đạt thấp nhất** trong nhóm để tập trung huấn luyện bù.
4. **Biểu đồ thanh ngang "So sánh kết quả theo Đại đội":**
   - Hiển thị đầy đủ **tên Đại đội**, số quân nhân đã chấm, tên Chỉ huy Đại đội, tỷ lệ Khá–Giỏi, tỷ lệ Đạt và trạng thái **Đạt chuẩn / Dưới chuẩn**.
   - Bấm nút **Tỷ lệ (%)** để so sánh chuẩn hóa 0–100% đối chiếu trực tiếp với đường nét đứt **Mốc chỉ tiêu đơn vị**; hoặc bấm **Quân số** để so sánh theo quy mô số lượng quân nhân thực tế.
5. **Biểu đồ đường "So sánh các Đại đội theo từng nội dung kiểm tra":**
   - Mỗi đường màu đại diện cho một Đại đội (theo tên đầy đủ); đường nét đứt màu nâu là **TB toàn đơn vị**; đường nét đứt đỏ (ở chế độ Tỷ lệ Đạt) là **Chỉ tiêu đơn vị**.
   - Bấm nút chuyển **Tỷ lệ Đạt (%)** hoặc **Tỷ lệ Khá – Giỏi (%)** ở góc phải; bấm các nút nhóm tiêu chuẩn (**Tất cả**, **Sức nhanh**, **Sức mạnh**, ...) để thu gọn vùng quan sát.
   - Di chuột vào bất kỳ điểm nào trên biểu đồ để xem bảng chi tiết gồm tỷ lệ, số quân nhân đạt và **thành tích trung bình thực tế** của từng Đại đội ở môn đó.
6. **Lịch kiểm tra & Quân nhân cần chú ý:** Theo dõi các đợt đang/sắp diễn ra ở khung bên phải; bảng phía dưới tự động lọc ra quân nhân **Chưa đạt** (ghi rõ môn không đạt kèm thành tích), **Miễn giảm** và **Giảm phong độ**. **Bấm trực tiếp vào bất kỳ hàng nào** để mở ngay hồ sơ đánh giá chi tiết của quân nhân đó.

### 4.2. Phân hệ Hồ sơ quân nhân
1. **Tra cứu & Lọc danh sách:** Sử dụng ô tìm kiếm (theo tên, mã QN, quân hàm) kết hợp bộ lọc **Đại đội**, **Trung đội**, **Nhóm tuổi**, **Sức khỏe**.
2. **Thêm / Sửa / Xóa hồ sơ:**
   - Bấm **Thêm quân nhân** (quyền Chỉ huy / Cán bộ) để nhập thông tin lý lịch, ngày sinh, chiều cao, cân nặng, đơn vị, tình trạng sức khỏe và các môn miễn (nếu có).
   - Bấm **Xuất Excel biên chế** để tải danh sách toàn bộ quân nhân đang lọc.
3. **Xem Hồ sơ Đánh giá tiến bộ chi tiết (Toàn màn hình):**
   - Bấm vào một quân nhân trong bảng để mở trang chi tiết toàn màn hình (không bị chia đôi với bảng danh sách).
   - Trên thanh điều hướng đầu trang có các nút: **← Quay lại danh sách quân nhân**, chuyển nhanh **Quân nhân trước / sau**, **Chọn so sánh** (so sánh trực tiếp thành tích 12 môn của 2 quân nhân cạnh nhau) và **Sửa hồ sơ**.
   - **Thẻ Nhận xét tổng hợp & Bộ tiêu chuẩn đối chiếu:** Tự động tổng hợp xu hướng tiến bộ chung (Tiến bộ / Ổn định / Giảm sút) qua các đợt kiểm tra. Có thể chọn **Bộ tiêu chuẩn đối chiếu** để đổi 3 đường mốc `G / K / Đ` hiển thị trên toàn bộ biểu đồ.
   - **Biểu đồ tiến bộ từng môn (12 nội dung):** Mỗi biểu đồ đường thể hiện diễn biến thành tích qua các đợt kiểm tra cùng **3 đường mốc Giỏi (G) – Khá (K) – Đạt (Đ)** và đường nét đứt **TB toàn đơn vị**. Ngay dưới mỗi biểu đồ là phần **Nhận xét tự động** (phân tích biến động cụ thể so với đợt trước & mặt bằng đơn vị) và **Biện pháp đề xuất** (giáo án rèn luyện bổ trợ sát với từng môn).

### 4.3. Phân hệ Nhập điểm nhanh *(Tối ưu cả Máy tính lẫn iPhone ngoài thao trường)*
1. **Chọn ngữ cảnh chấm điểm:**
   - Chọn **Đợt kiểm tra** (hệ thống tự động lấy và hiển thị **Bộ tiêu chuẩn** đang áp dụng của đợt đó — không cần chọn lại).
   - Lọc theo **Đại đội**, **Trung đội**, **Quân nhân / Học viên cụ thể** (khi chấm bổ sung cho 1 người) và **Nhóm tiêu chuẩn** (tất cả hoặc từng nhóm trong 5 nhóm để gọn dễ nhập).
   - Chọn chế độ hiển thị **`Thẻ quân nhân`** (mặc định trên điện thoại iPhone/máy tính bảng) hoặc **`Bảng tổng hợp`** (mặc định trên máy tính để đối chiếu ngang toàn Đại đội).
2. **Nhập thành tích trên máy tính (Bảng tổng hợp) hoặc trên iPhone (Thẻ quân nhân):**
   - **Trên iPhone ngoài thao trường (`Thẻ quân nhân`):** Chạm vào thẻ quân nhân cần chấm hoặc dùng thanh **Trước / Tiếp theo** ở đầu danh sách để chuyển lần lượt từng người đang xếp hàng kiểm tra. Các ô nhập cỡ chữ lớn chống tự phóng to trên Safari, tự mở bàn phím số phù hợp (`decimal` cho Giây/Mét, `numeric` cho Lần); riêng môn Đạt/Không đạt bấm trực tiếp 1 chạm nút **Đạt** hoặc **Chưa đạt**.
   - **Quy ước nhập liệu:** Gõ thành tích theo mục 3.4 (ví dụ `13.4` cho Chạy 100m, `12:40` cho Chạy 3000m, `20` cho Xà đơn, `85` cho Bơi). Ngay khi gõ, hệ thống tự động hiển thị nhãn dự kiến **Giỏi / Khá / Đạt / Chưa đạt** và cập nhật **Xếp loại chung** tức thì.
   - Bấm nút **Miễn** ngay cạnh ô nhập nếu quân nhân được miễn riêng môn đó trong đợt này (những môn đã đánh dấu miễn trong Sổ sức khỏe sẽ tự động bật sẵn trạng thái Miễn).
3. **Lưu bảng điểm:** Bấm **Lưu bảng điểm** (trên điện thoại thanh **Lưu bảng điểm** tự động nổi gọn ở cạnh dưới màn hình ngay vùng ngón cái khi có thay đổi chưa lưu). Kết quả lập tức ghi vào SQLite và đồng bộ tức thời sang máy Chỉ huy và các thiết bị khác.

### 4.4. Phân hệ Lịch kiểm tra
1. **Tạo đợt kiểm tra mới:** Bấm **Tạo đợt kiểm tra**, điền Tên đợt, chọn **Loại đợt** (`Định kỳ`, `Tổng kiểm tra năm`, hoặc `Đột xuất`), chọn **Ngày tổ chức**, **Bộ tiêu chuẩn áp dụng**, Địa điểm, Phạm vi đơn vị và Trạng thái.
   - *Lưu ý về loại Định kỳ:* Hệ thống tự động căn cứ vào **Ngày tổ chức** để xác định đây là **Lần 1, Lần 2, Lần 3, ...** trong tháng đó, phục vụ cho việc gộp kết quả khi xuất báo cáo định kỳ theo tháng.
2. **Cập nhật & Theo dõi tiến độ:** Đổi nhanh trạng thái đợt thi (`Sắp diễn ra` → `Đang kiểm tra` → `Đã hoàn thành`) ngay trên danh sách, xem tỷ lệ hoàn thành nhập điểm, sửa thông tin đợt thi (nếu đổi Bộ tiêu chuẩn, hệ thống tự động chấm lại toàn bộ kết quả đợt đó), hoặc bấm **Nhập điểm** để chuyển thẳng sang bảng chấm điểm.

### 4.5. Phân hệ Sổ sức khỏe
1. **Ghi nhận tình trạng sức khỏe mới:** Bấm **Ghi nhận tình trạng sức khỏe**, chọn Quân nhân, Ngày ghi nhận, Phân loại sức khỏe (`Loại 1 / 2 / 3 / Tạm miễn`), mô tả Chẩn đoán / Tình trạng, tích chọn các **nội dung kiểm tra tạm miễn** và nhập **Ngày dự kiến tái kiểm tra**.
2. **Tự động liên thông dữ liệu:** Khi lưu bản ghi mới, hệ thống tự động cập nhật trạng thái sức khỏe hiện hành và danh sách môn miễn vào Hồ sơ quân nhân và bảng Nhập điểm nhanh.
3. **Ghi nhận hồi phục:** Khi quân nhân khỏi bệnh/chấn thương, tạo một bản ghi mới chọn **Loại 1**, bỏ tích toàn bộ môn miễn và ghi chú "Đã hồi phục, đủ điều kiện kiểm tra bình thường".

### 4.6. Phân hệ Phân tích & Báo cáo *(Nâng cấp toàn diện ở v1.2.0)*
1. **Chọn chế độ báo cáo:**
   - **Báo cáo theo từng đợt:** Chọn một đợt kiểm tra cụ thể (hiển thị bộ tiêu chuẩn áp dụng, ngày kiểm tra, địa điểm).
   - **Báo cáo định kỳ theo tháng:** Chọn **Tháng** cần tổng hợp (hệ thống tự động gom tất cả các đợt kiểm tra loại *Định kỳ* diễn ra trong tháng đó theo đúng thứ tự Lần 1, Lần 2, ...).
2. **Lọc phạm vi tới cấp Trung đội & Nhóm tiêu chuẩn:** Lọc theo **Toàn đơn vị**, từng **Đại đội** và từng **Trung đội** trực thuộc (phạm vi lọc áp dụng đồng bộ cho toàn bộ KPI, biểu đồ, văn bản giao ban và tệp Excel xuất ra); dùng thanh nút nhóm tiêu chuẩn phía trên bảng chi tiết để xem tất cả 12 nội dung hoặc lọc riêng từng nhóm.
3. **Tóm tắt Báo cáo giao ban tự động (Mới ở v1.2.0):**
   - Khối **Tóm tắt báo cáo giao ban tự động** tự động biên soạn văn bản tổng hợp chuẩn quân đội (5 phần: Tình hình chung, Tổng hợp xếp loại, Xếp hạng đơn vị, Môn nổi bật & cần khắc phục, Quân nhân tiêu biểu & cần kèm cặp) theo đúng phạm vi đang chọn.
   - Bấm **Sao chép báo cáo** để chép nhanh toàn bộ nội dung dán vào Word/văn bản báo cáo; tích chọn **Kèm khi in A4** nếu muốn in kèm khối tóm tắt này ngay trên đầu biên bản A4.
4. **Bảng xếp hạng thi đua Đại đội & Trung đội (Mới ở v1.2.0):**
   - Chuyển đổi giữa **Cấp Đại đội** và **Cấp Trung đội**, tự động xếp thứ hạng (`#1`, `#2`, `#3`...) theo thứ tự ưu tiên: **Tỷ lệ Đạt → Tỷ lệ Khá–Giỏi → Điểm trung bình**, hiển thị thanh phân bổ 4 màu (Giỏi / Khá / Đạt / Không đạt).
   - **Bấm trực tiếp vào bất kỳ hàng đơn vị nào** để lọc nhanh toàn bộ trang báo cáo về đơn vị đó.
5. **So sánh 2 đợt kiểm tra bất kỳ & Top tiến bộ / tụt hạng (Mới ở v1.2.0):**
   - Chọn **Đợt A (Gốc)** và **Đợt B (Đối chiếu)** (có nút đảo chiều nhanh) để xem 4 thẻ biến động KPI, bảng chênh lệch trung bình thực tế của từng nội dung và danh sách **Top 5 Tiến bộ nổi bật** cùng **Top 5 Cần quan tâm / Tụt hạng**.
6. **Phân tích trực quan, Tìm kiếm/Lọc bảng & Bấm mở hồ sơ:**
   - Xem 5 thẻ KPI, biểu đồ đường **Xu hướng tiến bộ qua các đợt**, bảng xếp hạng **Quân nhân tiêu biểu**, biểu đồ cột **Tỷ lệ Đạt & Tỷ lệ Giỏi từng môn**, và bảng **Trung bình đơn vị theo 12 nội dung** đối chiếu mốc `G / K / Đ`.
   - Ngay phía trên bảng kết quả chi tiết hỗ trợ **Tìm kiếm nhanh** (tên, mã QN, cấp bậc, chức vụ), lọc theo **Xếp loại** (`Giỏi / Khá / Đạt / Không đạt / Miễn–Chưa`) và **Sắp xếp** (`Theo đơn vị`, `ĐTB cao → thấp`, `ĐTB thấp → cao`, `Tên A → Z`).
   - **Bấm trực tiếp vào tên bất kỳ quân nhân nào** trong bảng báo cáo, bảng Quân nhân tiêu biểu hoặc bảng So sánh 2 đợt để mở ngay Hồ sơ & Biểu đồ Radar chi tiết.
7. **Xuất Excel (`.xlsx`):**
   - Chế độ **Định kỳ theo tháng:** Tải tệp `Bao-cao-dinh-ky-thang-MM-YYYY.xlsx` gồm trang tổng hợp 3 tầng tiêu đề gộp (`TT | Họ và tên | Cấp bậc | Chức vụ | Đơn vị` → `Nhóm tiêu chuẩn` → `Tên nội dung kiểm tra` → `Lần 1 | Lần 2 | ...` → `Tổng kết tháng`) cộng thêm các trang chi tiết riêng từng lần.
   - Chế độ **Theo từng đợt:** Tải tệp `Ket-qua-the-luc-YYYY-MM-DD.xlsx` với bảng 2 tầng tiêu đề gộp (`TT | Họ và tên | Cấp bậc | Chức vụ | Đơn vị` → `Nhóm tiêu chuẩn` → `Tên nội dung kiểm tra` → `Xếp loại chung`), không có hàng hiển thị Lần.
8. **In biên bản A4 ngang:** Bấm **In biên bản**, chọn khổ giấy **A4 Landscape** trong hộp thoại in của trình duyệt để in biên bản chính thức có Quốc hiệu, Tiêu ngữ và phần ký duyệt.

### 4.7. Phân hệ Cài đặt & Sao lưu *(Chủ yếu dành cho Chỉ huy)*
1. **Mạng LAN, Mã QR & Desktop App:** Xem địa chỉ IP Wi-Fi chính (hệ thống tự sắp xếp ưu tiên dải Wi-Fi thực lên đầu), quét **mã QR ngoại tuyến** bằng Camera iPhone/iPad (bấm vào từng địa chỉ IP nếu muốn đổi mã QR tương ứng), xem hướng dẫn ghim lên Màn hình chính iOS, kích thước CSDL và danh sách các thiết bị đang kết nối trực tiếp.
2. **Bộ tiêu chuẩn & Nội dung kiểm tra:**
   - Thêm mới (hoặc nhân bản từ bộ có sẵn), đổi tên, đặt mặc định hoặc xóa **Bộ tiêu chuẩn**.
   - Chỉnh sửa trực tiếp ngưỡng **Giỏi / Khá / Đạt** cho từng nội dung trong bộ tiêu chuẩn đang chọn; sau khi bấm **Lưu**, hệ thống tự động tính lại xếp loại cho toàn bộ các đợt đang áp dụng bộ tiêu chuẩn đó.
   - Bấm **Thêm nội dung kiểm tra mới** để bổ sung bài tập đặc thù của đơn vị (tự động đưa vào tất cả các bộ tiêu chuẩn và bảng nhập điểm).
3. **Cơ cấu đơn vị:** Thêm, sửa tên/mã/chỉ huy hoặc xóa Đại đội và Trung đội (hệ thống bảo vệ không cho xóa đơn vị đang còn quân nhân biên chế).
4. **Tài khoản phân quyền:** Cấp mới tài khoản cho Cán bộ huấn luyện (có thể khóa phạm vi theo Đại đội phụ trách) hoặc Người xem; thu hồi tài khoản khi hết nhiệm vụ.
5. **Sao lưu, Khôi phục & Thông tin đơn vị:**
   - Chỉnh sửa Tên đơn vị cấp trên, Tên đơn vị và **Chỉ tiêu tỷ lệ Đạt (%)**.
   - Bấm **Tải bản sao lưu JSON** để sao lưu toàn bộ dữ liệu ra tệp `.json` cất vào USB dự phòng.
   - Bấm **Khôi phục từ tệp JSON** để phục hồi toàn bộ dữ liệu trên máy chủ mới.

### 4.8. Tính năng Nâng cao cho Chỉ huy & Tác nghiệp Thao trường (Mới từ v1.1.0)
1. **Theo dõi tiến độ chấm điểm trực tiếp & Bản đồ nhiệt điểm yếu (Phân hệ Tổng quan):**
   - Khối **Tiến độ chấm điểm trực tiếp thao trường (LAN)** cập nhật tức thì phần trăm hoàn thành toàn đợt, từng Đại đội, từng trạm môn thi và danh sách cán bộ đang kết nối Wi-Fi LAN.
   - **Bản đồ nhiệt điểm yếu (Đơn vị × Môn thi)** hỗ trợ chuyển đổi giữa cấp **Theo Đại đội** / **Theo Trung đội** và **Tỷ lệ Đạt (%)** / **Khá – Giỏi (%)**. Bấm vào bất kỳ ô nào để mở ngay danh sách quân nhân **Chưa đạt** và **Chưa chấm điểm** của ô đó.
   - **Trung tâm Cảnh báo tụt hạng & Nhắc tái kiểm tra** phân chia 3 thẻ rõ ràng: *Tụt hạng*, *Cần tái kiểm tra*, và *Hạn miễn y tế* (tự cảnh báo quân nhân quá hạn hoặc sắp hết hạn hồi phục trong 7 ngày).
2. **Biểu đồ Radar thể lực & Nhập danh sách quân nhân hàng loạt từ Excel (Phân hệ Hồ sơ quân nhân):**
   - Khi mở hồ sơ chi tiết một quân nhân, hệ thống hiển thị **Biểu đồ Radar cân bằng thể lực** đối chiếu đa giác **Đợt gần nhất vs Đợt trước** theo thang `0–100` (mốc Đạt `60`) kèm bảng biến động tăng/giảm từng môn.
   - Bấm **Nhập Excel / CSV** → chọn **Tải file mẫu** (`Mau_Nhap_Quan_Nhan_TSQCB.xlsx`) → điền danh sách (tối đa 500 quân nhân/lần) → chọn file để hệ thống kiểm tra trùng mã và đơn vị trên bảng xem trước trước khi lưu nguyên tử.
3. **Chế độ Trạm 1 môn, Đồng hồ bấm giờ tốp chạy, Bộ đếm `+1` & Lưu đệm ngoại tuyến (Phân hệ Nhập điểm nhanh):**
   - Chọn chế độ **`Trạm 1 môn`** để tập trung chấm duy nhất 1 nội dung kiểm tra; bật nút **Chỉ hiện chưa chấm** để lọc gọn các quân nhân còn thiếu điểm.
   - Với môn chạy/bơi tính giờ: sử dụng **Đồng hồ bấm giờ tốp chạy** ngay phía trên danh sách (chọn tốp 1–8 người → bấm **Bắt đầu** → chạm **Chốt giờ** cạnh từng quân nhân để điền thẳng kết quả vào ô điểm).
   - Với môn đếm số lần (`Xà đơn`, `Xà kép`, `Nâng tạ`): chạm trực tiếp nút **`+1`** / **`-1`** cỡ lớn thay vì gõ bàn phím.
   - Nếu mất Wi-Fi ngoài bãi tập khi bấm **Lưu bảng điểm**, dữ liệu được tự động giữ an toàn trong **Hàng đợi lưu đệm ngoại tuyến** và tự đẩy đồng bộ lên máy chủ LAN ngay khi có sóng trở lại.
4. **Khóa biên bản đợt kiểm tra & Chế độ Tương phản cao ngoài trời nắng gắt:**
   - Trong phân hệ **Lịch kiểm tra**, Chỉ huy bấm **Khóa biên bản** để niêm phong kết quả chính thức (mọi thiết bị LAN chuyển sang chế độ chỉ đọc đối với đợt đã khóa cho tới khi Chỉ huy bấm **Mở khóa**).
   - Trên thanh tiêu đề (cả máy tính lẫn iPhone/Android), chọn chế độ **`Nắng gắt`** để chuyển sang giao diện tương phản cao WCAG AAA (nền trắng tinh, chữ đen đậm, viền sắc nét) dễ quan sát dưới ánh nắng mặt trời.

---

## PHẦN 5. XỬ LÝ SỰ CỐ THƯỜNG GẶP

1. **Máy trạm hoặc iPhone trong mạng LAN không truy cập được địa chỉ IP:**
   - Kiểm tra máy chủ và iPhone đang kết nối cùng một mạng Wi-Fi/LAN (tắt tính năng *AP Isolation / Client Isolation* trên bộ phát Wi-Fi nếu có; trên iPhone vào *Cài đặt → Wi-Fi → (i)* kiểm tra không bật VPN và đã cấp quyền *Mạng cục bộ / Local Network* cho Safari).
   - Kiểm tra **Windows Defender Firewall** trên máy chủ đã cho phép `QuanLyTheLuc-TSQCB.exe` ở mạng **Private** (cổng TCP `3000`). Nếu máy Windows có nhiều card mạng ảo (WSL/Docker/VirtualBox), kiểm tra địa chỉ có nhãn *(Wi-Fi chính)* trong mục *Cài đặt & Sao lưu → Mạng LAN*.
2. **Quên mật khẩu tài khoản Cán bộ huấn luyện / Người xem:**
   - Chỉ huy đăng nhập vào mục **Cài đặt & Sao lưu → Tài khoản phân quyền**, xóa tài khoản cũ và cấp lại tài khoản mới.
3. **Quên mật khẩu tài khoản Chỉ huy:**
   - Tắt cửa sổ máy chủ trên máy tính chủ, mở **Command Prompt (CMD)** tại thư mục chứa tệp `.exe` và chạy 2 lệnh sau để đặt lại mật khẩu tạm thời (thay `MatKhauMoi123` bằng mật khẩu mới):
     ```cmd
     set ADMIN_INITIAL_PASSWORD=MatKhauMoi123
     QuanLyTheLuc-TSQCB.exe
     ```
4. **Cổng 3000 bị phần mềm khác chiếm dụng:**
   - Mở Command Prompt tại thư mục chứa `.exe` và khởi chạy trên cổng khác (ví dụ cổng `3005`):
     ```cmd
     set PORT=3005
     QuanLyTheLuc-TSQCB.exe
     ```
