# Ghi chú Phát hành (Release Notes) — v1.0.0

**Sản phẩm:** Phần mềm Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh  
**Phiên bản:** `1.0.0`  
**Ngày phát hành:** 12/12/2026  
**Nền tảng:** Windows 10 / Windows 11 (64-bit) — Tệp thực thi độc lập (`.exe`), không cần cài đặt Node.js hay công cụ bổ trợ.  
**Chi phí vận hành:** 0 đồng (chạy hoàn toàn cục bộ, chia sẻ dữ liệu nội bộ qua mạng LAN/Wi-Fi).

---

## 1. Thành phần trong gói phát hành (`release/`)

| Tệp tin | Mô tả |
| --- | --- |
| `QuanLyTheLuc-TSQCB.exe` | Ứng dụng Desktop Windows 64-bit độc lập (tích hợp sẵn máy chủ nội bộ, giao diện ứng dụng, cơ sở dữ liệu SQLite và kênh đồng bộ LAN thời gian thực). |
| `USER_MANUAL.md` | Tài liệu Hướng dẫn Sử dụng chi tiết cho Chỉ huy, Cán bộ huấn luyện và Người xem. |
| `RELEASE_NOTES.md` | Ghi chú phát hành phiên bản `v1.0.0`. |
| `HUONG_DAN_NHANH.txt` | Hướng dẫn khởi chạy nhanh đọc trực tiếp bằng Notepad trên Windows. |

---

## 2. Tính năng nổi bật trong phiên bản v1.0.0

### 2.1. Quản lý Hồ sơ Quân nhân theo biên chế
- Tổ chức đơn vị phân cấp 2 lớp (**Đại đội → Trung đội**), hỗ trợ thêm/sửa/xóa cơ cấu đơn vị linh hoạt.
- Quản lý hồ sơ cá nhân đầy đủ: Mã quân nhân, Họ tên, Quân hàm, Chức vụ, Năm sinh (tự tính tuổi và nhóm tuổi QĐNDVN), Giới tính, Chiều cao/Cân nặng (tự tính BMI), Phân loại sức khỏe và ghi chú y tế.
- Ngăn xem chi tiết cá nhân kèm biểu đồ tiến bộ và lịch sử kiểm tra qua nhiều đợt.

### 2.2. Nhập kết quả nhanh & Tự động xếp loại chuẩn QĐNDVN
- Tích hợp sẵn bảng tiêu chuẩn rèn luyện thể lực QĐNDVN theo **giới tính (Nam/Nữ)** và **4 nhóm tuổi** (`≤ 35 tuổi`, `36–40 tuổi`, `41–45 tuổi`, `> 45 tuổi duy trì sức khỏe`) cho các nội dung: **Chạy 100m**, **Chạy 3000m vũ trang**, **Co tay xà đơn**, **Bơi quân sự 100m**, và **Bật xa tại chỗ**.
- Nhập điểm tốc độ cao dạng bảng tính; tự động xem trước và tính xếp loại từng môn và xếp loại chung (`Giỏi`, `Khá`, `Đạt`, `Chưa đạt`, `Miễn kiểm tra`).
- Chỉ huy có thể chỉnh sửa ngưỡng điểm hoặc thêm nội dung kiểm tra đặc thù của đơn vị; hệ thống tự động tính lại xếp loại toàn bộ kết quả liên quan.

### 2.3. Lịch kiểm tra & Sổ theo dõi sức khỏe
- Quản lý các đợt kiểm tra Định kỳ, Tổng kiểm tra năm, Đột xuất kèm trạng thái (`Sắp diễn ra`, `Đang kiểm tra`, `Đã hoàn thành`) và thống kê quân số tham gia / tỷ lệ Đạt.
- Sổ theo dõi sức khỏe quân nhân (Loại 1, Loại 2, Loại 3, Tạm miễn kiểm tra) hỗ trợ đánh dấu miễn riêng từng môn kiểm tra và ngày dự kiến tái kiểm tra — tự động đồng bộ sang bảng nhập điểm để tránh chấm nhầm *Chưa đạt*.

### 2.4. Phân tích, Xếp hạng, Xuất Excel & In biên bản
- Bảng điều khiển tổng quan chỉ huy hiển thị tỷ lệ Đạt đối chiếu mốc chuẩn đơn vị (mặc định ≥ 80%), biểu đồ cột xếp chồng so sánh giữa các Đại đội và danh sách quân nhân cần chú ý.
- Biểu đồ đường theo dõi tiến bộ qua các đợt kiểm tra và bảng xếp hạng quân nhân tiêu biểu.
- Xuất tệp **Excel (`.xlsx`)** định dạng chuẩn tiếng Việt và chế độ **In biên bản A4** theo biểu mẫu hành chính quân sự.

### 2.5. Chia sẻ mạng LAN/Wi-Fi thời gian thực & An toàn dữ liệu
- Đồng bộ tức thì qua **WebSocket nội bộ**: khi Cán bộ nhập điểm từ laptop hoặc máy tính bảng cùng mạng Wi-Fi, máy Chỉ huy lập tức cập nhật bảng điểm và biểu đồ.
- Phân quyền truy cập 3 vai trò rõ ràng trên máy chủ: **Chỉ huy** (toàn quyền), **Cán bộ huấn luyện** (theo Đại đội hoặc toàn đơn vị), **Người xem** (chỉ đọc và xuất báo cáo).
- Mật khẩu lưu dưới dạng mã băm `scrypt` kèm muối ngẫu nhiên; toàn bộ dữ liệu lưu trong một tệp `data\quanluc.db` duy nhất và hỗ trợ **Sao lưu / Khôi phục toàn phần bằng tệp JSON**.

---

## 3. Yêu cầu hệ thống

- **Máy chủ (máy chạy `QuanLyTheLuc-TSQCB.exe`):** Windows 10 hoặc Windows 11 (64-bit), RAM tối thiểu 2 GB, dung lượng trống tối thiểu 200 MB. Không cần cài thêm Node.js, cơ sở dữ liệu hay công cụ bên ngoài.
- **Các máy trạm truy cập qua LAN/Wi-Fi:** Bất kỳ máy tính Windows/macOS/Linux, điện thoại hoặc máy tính bảng nào có trình duyệt web hiện đại (Microsoft Edge, Google Chrome, Safari) và kết nối chung mạng LAN/Wi-Fi với máy chủ.

---

## 4. Lưu ý vận hành

- Khi chạy `QuanLyTheLuc-TSQCB.exe` lần đầu trên Windows, nếu xuất hiện cảnh báo **Windows protected your PC (SmartScreen)** do tệp nội bộ chưa ký chứng thư thương mại, bấm **More info** → **Run anyway**.
- Nếu **Windows Defender Firewall** hiện hộp thoại yêu cầu cấp quyền mạng, hãy tích chọn **Private networks** và bấm **Allow access** để các máy khác trong mạng LAN/Wi-Fi kết nối được qua cổng `3000`.
- Nên sao lưu định kỳ tệp JSON trong mục **LAN & Quản trị → Sao lưu & Cài đặt** sang USB dự phòng hàng tháng hoặc sau mỗi đợt tổng kiểm tra.
