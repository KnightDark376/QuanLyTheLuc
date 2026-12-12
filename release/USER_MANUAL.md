# Hướng dẫn Sử dụng (User Manual)

**Phần mềm Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh**  
**Phiên bản:** `1.0.0` (Đóng gói Desktop Windows `.exe` độc lập & Chia sẻ mạng LAN/Wi-Fi)

---

## Mục lục
1. [Cài đặt và Khởi chạy (Không cần công cụ ngoài)](#1-cài-đặt-và-khởi-chạy-không-cần-công-cụ-ngoài)
2. [Thiết lập Tài khoản Chỉ huy lần đầu](#2-thiết-lập-tài-khoản-chỉ-huy-lần-đầu)
3. [Chia sẻ dữ liệu cho các máy trong cùng mạng LAN / Wi-Fi](#3-chia-sẻ-dữ-liệu-cho-các-máy-trong-cùng-mạng-lan--wi-fi)
4. [Phân quyền người dùng nội bộ](#4-phân-quyền-người-dùng-nội-bộ)
5. [Hướng dẫn sử dụng 7 phân hệ chức năng](#5-hướng-dẫn-sử-dụng-7-phân-hệ-chức-năng)
6. [Sao lưu & Khôi phục dữ liệu](#6-sao-lưu--khôi-phục-dữ-liệu)
7. [Xử lý sự cố thường gặp](#7-xử-lý-sự-cố-thường-gặp)

---

## 1. Cài đặt và Khởi chạy (Không cần công cụ ngoài)

1. Sao chép tệp **`QuanLyTheLuc-TSQCB.exe`** vào một thư mục cố định trên máy tính dùng làm máy chủ của đơn vị (khuyến nghị đặt tại ổ D, ví dụ `D:\QuanLyTheLuc\QuanLyTheLuc-TSQCB.exe`, tránh đặt trong thư mục hệ thống `C:\Program Files`).
2. **Nhấp đúp chuột** vào `QuanLyTheLuc-TSQCB.exe` để khởi chạy.
   - *Nếu Windows hiện cảnh báo SmartScreen ("Windows protected your PC")*: Bấm **More info (Thông tin thêm)** → chọn **Run anyway (Vẫn chạy)**.
   - *Nếu Windows Firewall hỏi quyền truy cập mạng*: Tích chọn **Private networks (Mạng riêng tư)** → bấm **Allow access (Cho phép truy cập)** để các máy khác trong mạng LAN/Wi-Fi có thể kết nối.
3. Phần mềm sẽ tự động khởi chạy máy chủ nội bộ (cổng `3000`), tự tạo cơ sở dữ liệu tại thư mục `data\quanluc.db` nằm ngay cạnh tệp `.exe`, đồng thời tự mở cửa sổ ứng dụng Desktop.
4. **Lưu ý quan trọng:** Giữ nguyên cửa sổ dòng lệnh màu đen đang hiển thị địa chỉ LAN trong suốt thời gian đơn vị làm việc. Khi kết thúc ngày làm việc, đóng cửa sổ này để tắt máy chủ an toàn.

*(Bạn có thể nhấp chuột phải vào `QuanLyTheLuc-TSQCB.exe` → **Send to → Desktop (create shortcut)** để tạo biểu tượng mở nhanh ngoài màn hình chính).*

---

## 2. Thiết lập Tài khoản Chỉ huy lần đầu

Trong lần khởi chạy đầu tiên (khi cơ sở dữ liệu còn trống), màn hình **Thiết lập tài khoản Chỉ huy đơn vị** sẽ tự động hiển thị:

1. Nhập **Đơn vị cấp trên** và **Tên đơn vị quản lý** (thông tin này dùng để hiển thị trên đầu biểu mẫu xuất Excel và biên bản in A4).
2. Nhập **Quân hàm**, **Họ và tên Chỉ huy**, **Tên đăng nhập** (ví dụ `chihuy`) và **Mật khẩu** (tối thiểu 6 ký tự).
3. Tùy chọn tích vào ô **"Khởi tạo sẵn dữ liệu mẫu..."** nếu bạn muốn có sẵn dữ liệu minh họa để làm quen giao diện trước (hoặc bỏ tích nếu muốn nhập mới hoàn toàn dữ liệu thực tế của đơn vị).
4. Bấm **Hoàn tất thiết lập và vào hệ thống**.

---

## 3. Chia sẻ dữ liệu cho các máy trong cùng mạng LAN / Wi-Fi

Phần mềm hoạt động theo mô hình **1 Máy chủ cục bộ – Nhiều máy trạm nội bộ**:

1. **Trên máy chủ:** Đảm bảo `QuanLyTheLuc-TSQCB.exe` đang chạy. Vào mục **LAN & Quản trị → Mạng LAN & Desktop App** (hoặc nhìn trực tiếp trên cửa sổ màu đen lúc khởi chạy) để xem địa chỉ IP mạng nội bộ, có dạng:
   - `http://192.168.1.15:3000` *(địa chỉ IP thực tế phụ thuộc vào bộ phát Wi-Fi / mạng LAN đơn vị)*
2. **Trên máy tính / laptop / máy tính bảng khác cùng Wi-Fi hoặc mạng dây LAN:**
   - Mở trình duyệt **Edge, Chrome hoặc Safari**.
   - Nhập đúng địa chỉ IP ở bước 1 vào thanh địa chỉ.
   - Đăng nhập bằng tài khoản **Cán bộ huấn luyện** hoặc **Người xem** do Chỉ huy cấp phát.
   - *(Tùy chọn)* Bấm nút **Cài Desktop App** ở góc trên bên phải để ghim thành cửa sổ phần mềm độc lập trên máy trạm.
3. **Đồng bộ trực tiếp:** Mọi thay đổi điểm số, hồ sơ hay sức khỏe từ bất kỳ máy nào trong mạng LAN đều tự động cập nhật sang máy Chỉ huy và các máy khác theo thời gian thực (có chỉ báo *Đồng bộ LAN* ở góc dưới thanh điều hướng bên trái).

---

## 4. Phân quyền người dùng nội bộ

Chỉ huy quản lý và cấp tài khoản cho cán bộ tại mục **LAN & Quản trị → Tài khoản phân quyền**:

| Vai trò | Quyền hạn cụ thể |
| --- | --- |
| **Chỉ huy** | Toàn quyền: cấu hình đơn vị, thêm/sửa/xóa cơ cấu Đại đội – Trung đội, quản lý tài khoản LAN, tùy chỉnh thang chuẩn QĐNDVN & thêm môn thi mới, nhập điểm, quản lý lịch thi & sức khỏe, sao lưu & khôi phục JSON. |
| **Cán bộ huấn luyện** | Quản lý hồ sơ quân nhân (trong Đại đội được giao hoặc toàn đơn vị), nhập bảng điểm nhanh, tạo/cập nhật lịch kiểm tra, ghi nhận tình trạng sức khỏe & miễn giảm, xem phân tích & xuất báo cáo. |
| **Người xem** | Chỉ đọc: xem tổng quan chỉ huy, tra cứu hồ sơ quân nhân, xem lịch thi, sổ sức khỏe, biểu đồ tiến bộ, bảng xếp hạng, xuất Excel và in biên bản. Không thể chỉnh sửa hoặc xóa dữ liệu. |

---

## 5. Hướng dẫn sử dụng 7 phân hệ chức năng

### 5.1. Tổng quan chỉ huy
- Chọn **Đợt kiểm tra** ở góc trên bên phải để xem ngay 4 chỉ số trọng tâm: Tổng quân số, Tỷ lệ Đạt yêu cầu (tự đối chiếu mốc chuẩn ≥ 80%), Tỷ lệ Khá – Giỏi, và Số lượng quân nhân đang theo dõi sức khỏe/miễn giảm.
- Xem biểu đồ cột xếp chồng so sánh kết quả giữa các Đại đội và danh sách quân nhân cần chú ý (bấm trực tiếp vào từng dòng để mở hồ sơ chi tiết).

### 5.2. Hồ sơ quân nhân
- Lọc nhanh theo **Đại đội**, **Trung đội**, **Nhóm tuổi**, **Tình trạng sức khỏe** hoặc gõ tìm kiếm theo họ tên/mã QN/quân hàm.
- Bấm **Thêm quân nhân** để tạo hồ sơ mới, hoặc bấm vào bất kỳ hàng nào để mở ngăn chi tiết bên phải xem chỉ số BMI, lịch sử điểm qua các đợt và biểu đồ tiến bộ cá nhân.

### 5.3. Nhập điểm nhanh
- Chọn **Đợt kiểm tra**, **Đại đội** và **Trung đội** cần chấm điểm.
- Gõ trực tiếp thành tích vào từng ô:
  - **Chạy 100m:** nhập số giây (ví dụ `13.4`).
  - **Chạy 3000m vũ trang:** nhập dạng `phút:giây` (ví dụ `12:45`).
  - **Co tay xà đơn:** nhập số lần (ví dụ `14`).
  - **Bơi quân sự 100m:** chọn `Đạt` hoặc `Chưa đạt`.
- Nếu quân nhân được miễn riêng một nội dung, bấm chữ **Miễn** ngay trong ô đó (các trường hợp đã ghi nhận trong *Sổ sức khỏe* sẽ tự động hiển thị trạng thái miễn y tế).
- Hệ thống lập tức tính xem trước xếp loại từng môn và xếp loại chung theo đúng độ tuổi & giới tính. Bấm **Lưu bảng điểm** để ghi vào cơ sở dữ liệu và phát đồng bộ toàn mạng LAN.

### 5.4. Lịch kiểm tra
- Bấm **Tạo đợt kiểm tra** để lập kế hoạch kiểm tra Định kỳ, Tổng kiểm tra năm hoặc Đột xuất.
- Chuyển trạng thái đợt kiểm tra (`Sắp diễn ra` → `Đang kiểm tra` → `Đã hoàn thành`) trực tiếp trên bảng và theo dõi tiến độ quân số đã chấm điểm.

### 5.5. Sổ sức khỏe
- Bấm **Ghi nhận tình trạng sức khỏe** để cập nhật phân loại sức khỏe (Loại 1/2/3/Tạm miễn), mô tả chấn thương/bệnh lý, tích chọn các bài kiểm tra tạm miễn và ngày dự kiến tái kiểm tra.
- Khi quân nhân đã bình phục, tạo bản ghi phục hồi mới (chọn Loại 1 và bỏ tích toàn bộ môn miễn) để mở lại chế độ chấm điểm bình thường.

### 5.6. Phân tích & Báo cáo
- Xem biểu đồ đường tiến bộ của đơn vị qua các đợt kiểm tra và bảng xếp hạng quân nhân tiêu biểu.
- Chọn đợt kiểm tra và đơn vị cần báo cáo:
  - Bấm **Xuất Excel** để tải xuống tệp bảng tính `.xlsx` hoàn chỉnh, căn cột chuẩn tiếng Việt.
  - Bấm **In biên bản** để mở hộp thoại in khổ A4 ngang kèm sẵn quốc hiệu, tên đơn vị và phần chữ ký xác nhận Chỉ huy / Cán bộ huấn luyện.

### 5.7. LAN & Quản trị
- **Mạng LAN & Desktop App:** Lấy địa chỉ IP nội bộ để chia sẻ, xem danh sách các máy đang kết nối WebSocket trực tiếp.
- **Tiêu chuẩn QĐNDVN:** Xem hoặc tùy chỉnh ngưỡng điểm Giỏi / Khá / Đạt theo từng môn, giới tính và nhóm tuổi; thêm bài kiểm tra đặc thù của đơn vị.
- **Cơ cấu Đơn vị:** Thêm/xóa Đại đội và Trung đội.
- **Tài khoản phân quyền:** Cấp mới hoặc thu hồi tài khoản Cán bộ / Người xem.

---

## 6. Sao lưu & Khôi phục dữ liệu

- **Vị trí tệp dữ liệu gốc:** `data\quanluc.db` nằm trong cùng thư mục với tệp `QuanLyTheLuc-TSQCB.exe` (hoặc tại `%LOCALAPPDATA%\QuanLyTheLuc-TSQCB\data\quanluc.db` nếu tệp `.exe` đặt trong thư mục chỉ đọc).
- **Sao lưu (khuyến nghị làm định kỳ):** Đăng nhập quyền **Chỉ huy** → **LAN & Quản trị → Sao lưu & Cài đặt** → bấm **Tải bản sao lưu JSON** và lưu tệp vào USB dự phòng.
- **Khôi phục khi đổi máy chủ:** Chạy `QuanLyTheLuc-TSQCB.exe` trên máy chủ mới → thiết lập tài khoản Chỉ huy → vào **Sao lưu & Cài đặt** → bấm **Khôi phục từ tệp JSON** và chọn tệp sao lưu gần nhất.

---

## 7. Xử lý sự cố thường gặp

1. **Máy khác trong mạng LAN không vào được địa chỉ `http://192.168.x.x:3000`:**
   - Kiểm tra cả 2 máy đã kết nối **cùng một bộ phát Wi-Fi / cùng dải mạng LAN** chưa (tắt chế độ *AP Isolation / Cách ly máy khách* trên router Wi-Fi nếu có).
   - Trên máy chủ Windows, mở **Windows Defender Firewall → Allow an app through firewall** → đảm bảo `QuanLyTheLuc-TSQCB.exe` được tích chọn **Private** (hoặc tạo quy tắc Inbound mở cổng TCP `3000`).
2. **Quên mật khẩu tài khoản Cán bộ / Người xem:**
   - Chỉ huy vào **LAN & Quản trị → Tài khoản phân quyền**, thu hồi tài khoản cũ và tạo lại tài khoản mới với mật khẩu mới.
3. **Quên mật khẩu tài khoản Chỉ huy:**
   - Tắt cửa sổ ứng dụng trên máy chủ. Mở Command Prompt trong thư mục chứa tệp `.exe` và chạy lệnh đặt lại mật khẩu tạm thời (thay `MatKhauMoi123` bằng mật khẩu bạn muốn):
     ```cmd
     set ADMIN_INITIAL_PASSWORD=MatKhauMoi123
     QuanLyTheLuc-TSQCB.exe
     ```
   - Đăng nhập bằng mật khẩu mới; từ các lần sau có thể nhấp đúp mở tệp `.exe` như bình thường.
4. **Cổng 3000 đã bị phần mềm khác chiếm dụng:**
   - Mở Command Prompt trong thư mục chứa tệp `.exe` và chạy với cổng khác (ví dụ cổng `3005`):
     ```cmd
     set PORT=3005
     QuanLyTheLuc-TSQCB.exe
     ```
