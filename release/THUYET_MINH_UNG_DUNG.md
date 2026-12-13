# BẢN THUYẾT MINH KỸ THUẬT ỨNG DỤNG (APPLICATION SPECIFICATION) — PHIÊN BẢN v1.2.0

- **Tên hệ thống:** Phần mềm Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh
- **Đơn vị thụ hưởng:** Trường Sĩ quan Công binh (229B Bạch Đằng, Phường Thủ Dầu Một, Thành phố Hồ Chí Minh — ĐT: `(0274) 3859 632`)
- **Phiên bản phát hành:** `v1.2.0` (`QuanLyTheLuc-TSQCB.exe`)
- **Phạm vi tài liệu:** Trình bày xuyên suốt quy trình kỹ thuật phần mềm từ **Phân tích Yêu cầu (Requirements)** → **Thiết kế Hệ thống (Design)** → **Cài đặt Mã nguồn (Code)** → **Kiểm thử, Đóng gói & Phát hành (Release)**.

---

## CHƯƠNG 1. PHÂN TÍCH YÊU CẦU (REQUIREMENTS ANALYSIS)

### 1.1. Bối cảnh nghiệp vụ & Bài toán đặt ra
Công tác huấn luyện và kiểm tra thể lực tại Trường Sĩ quan Công binh diễn ra thường xuyên theo các đợt định kỳ hàng tháng, tổng kiểm tra năm và kiểm tra đột xuất trên nhiều đối tượng khác nhau (Học viên sĩ quan, Chiến sĩ nghĩa vụ, Sĩ quan và Quân nhân chuyên nghiệp theo nhóm tuổi). Trước đây, việc quản lý chủ yếu thực hiện thủ công bằng các bảng tính rời rạc dẫn đến nhiều hạn chế:
- Khó tổng hợp tức thời kết quả khi nhiều cán bộ huấn luyện cùng chấm điểm ngoài thao trường cho nhiều Đại đội/Trung đội.
- Dễ sai sót khi tra cứu chéo ngưỡng **Giỏi / Khá / Đạt** của 12 nội dung thuộc 5 nhóm tiêu chuẩn khác nhau (giây, phút:giây, số lần, mét, Đạt/Không đạt) trên nhiều bộ tiêu chuẩn đối tượng.
- Thiếu công cụ trực quan hóa tiến bộ dài hạn của từng quân nhân so với mốc tiêu chuẩn và mặt bằng trung bình đơn vị; tốn nhiều thời gian tổng hợp báo cáo định kỳ theo tháng gồm nhiều lần kiểm tra.
- Yêu cầu bảo mật quân sự: Dữ liệu biên chế và kết quả huấn luyện **không được lưu trên máy chủ đám mây công cộng**, phải vận hành **100% nội bộ (offline / mạng LAN)**, không phát sinh chi phí thuê server, dễ cài đặt không cần kiến thức CNTT chuyên sâu.

### 1.2. Yêu cầu chức năng (Functional Requirements)

| Mã YC | Nhóm chức năng | Mô tả yêu cầu chi tiết |
| :---: | :--- | :--- |
| **FR-01** | **Xác thực & Phân quyền (RBAC)** | Hỗ trợ khởi tạo tài khoản Chỉ huy lần đầu; đăng nhập bảo mật; phân quyền rõ 3 vai trò: Chỉ huy (`commander`), Cán bộ huấn luyện (`officer` — có thể giới hạn theo Đại đội phụ trách) và Người xem (`viewer`). |
| **FR-02** | **Quản lý Cơ cấu & Hồ sơ Quân nhân** | Quản lý đơn vị 2 cấp (Đại đội → Trung đội); lưu trữ hồ sơ quân nhân đầy đủ (Mã QN, Họ tên, Cấp bậc, Chức vụ, Ngày sinh, Giới tính, Chiều cao/Cân nặng → tự tính BMI, Sức khỏe, Danh sách môn miễn); tìm kiếm/lọc đa tiêu chí; giao diện đánh giá tiến bộ chi tiết toàn màn hình (12 biểu đồ + mốc G/K/Đ + đường TB đơn vị + nhận xét & biện pháp huấn luyện tự động từng môn + so sánh 2 quân nhân). |
| **FR-03** | **Đa Bộ tiêu chuẩn & 12+ Nội dung kiểm tra** | Tích hợp sẵn 5 nhóm tiêu chuẩn (Sức nhanh, Sức mạnh, Sức bền, Bài tập tổng hợp, Bơi), 12 nội dung cốt lõi và 4 bộ tiêu chuẩn theo đối tượng. Cho phép Chỉ huy thêm/sửa/xóa bộ tiêu chuẩn, thêm nội dung mới, điều chỉnh ngưỡng G/K/Đ và tự động tính lại toàn bộ điểm số bị ảnh hưởng. |
| **FR-04** | **Lịch kiểm tra & Định kỳ theo tháng** | Quản lý đợt kiểm tra (`Định kỳ`, `Tổng kiểm tra năm`, `Đột xuất`), gắn trực tiếp Bộ tiêu chuẩn ngay khi lập lịch; tự động xác định số thứ tự `Lần 1, Lần 2, ...` trong từng tháng dựa theo ngày tổ chức cho loại Định kỳ. |
| **FR-05** | **Nhập điểm nhanh & Chấm tự động** | Chọn đợt kiểm tra tự động áp dụng đúng bộ tiêu chuẩn; hỗ trợ lọc theo Đại đội, Trung đội, Quân nhân cụ thể và Nhóm tiêu chuẩn; phân tích linh hoạt định dạng nhập liệu; chấm xếp loại tức thì từng môn và xếp loại chung; hỗ trợ miễn môn & lưu hàng loạt (batch upsert). |
| **FR-06** | **Sổ theo dõi sức khỏe & Miễn giảm** | Lưu nhật ký quân y theo thời gian; phân loại sức khỏe (`Loại 1/2/3/Tạm miễn`), chỉ định miễn từng môn cụ thể & ngày tái kiểm tra; tự động đồng bộ sang Hồ sơ, Nhập điểm nhanh và danh sách cần chú ý. |
| **FR-07** | **Tổng quan, Phân tích & Xuất Báo cáo** | Bảng điều khiển Tổng quan (4 KPI, 5 thẻ nhóm tiêu chuẩn, biểu đồ thanh ngang so sánh theo tên Đại đội kèm mốc chỉ tiêu, biểu đồ đường so sánh các Đại đội theo 12 nội dung, danh sách cần chú ý). Xuất Excel `.xlsx` đúng mẫu quân sự (3 tầng gộp cho Định kỳ theo tháng; 2 tầng gộp không hàng Lần cho từng đợt) và In biên bản A4 ngang. |
| **FR-08** | **Đồng bộ LAN, iPhone & Sao lưu dữ liệu** | Đồng bộ dữ liệu tức thì giữa nhiều máy tính, iPhone/iPad trong cùng LAN/Wi-Fi qua WebSocket có nhịp tim Heartbeat và tự động phục hồi sau khi khóa màn hình; sinh mã QR ngoại tuyến kết nối nhanh; giao diện thẻ chấm điểm cảm ứng cho điện thoại ngoài thao trường; sao lưu và khôi phục toàn bộ CSDL bằng tệp JSON. |

### 1.3. Yêu cầu phi chức năng (Non-Functional Requirements)
- **Độc lập hạ tầng (Offline-first / Zero-dependency):** Đóng gói thành 01 tệp `.exe` duy nhất cho Windows 64-bit; không yêu cầu Internet, không cần cài Node.js, cơ sở dữ liệu hay trình quản trị ngoài.
- **Bảo mật cục bộ:** Mật khẩu băm một chiều bằng `scrypt` kết hợp salt ngẫu nhiên 16 byte và so sánh hằng thời gian (`timingSafeEqual`); phiên đăng nhập ký xác thực `HMAC-SHA256` (thời hạn 12 giờ); chặn leo thang đặc quyền ở tầng Backend API.
- **Hiệu năng & Toàn vẹn dữ liệu:** Cơ sở dữ liệu SQLite chế độ `WAL` (Write-Ahead Logging) bật kiểm tra khóa ngoại (`PRAGMA foreign_keys = ON`); thao tác ghi hàng loạt và khôi phục dữ liệu bọc trong `BEGIN ... COMMIT / ROLLBACK` bảo toàn tính nguyên tử (ACID).
- **Trải nghiệm người dùng (UI/UX):** Phong cách chính quy quân đội (đỏ quân kỳ `#7C1D1B`, vàng đồng `#F5D67B`, nền giấy ấm `#F4ECD8`), tích hợp **chế độ hiển thị Sáng / Tối (Light / Dark Mode)** đặt trực tiếp dưới khối Địa chỉ & SĐT trên thanh tiêu đề, hỗ trợ đầy đủ tiếng Việt chuẩn Unicode, phông chữ số dạng bảng (`tabular-nums`), phản hồi tức thì `< 200ms`.

---

## CHƯƠNG 2. THIẾT KẾ HỆ THỐNG (SYSTEM ARCHITECTURE & DESIGN)

### 2.1. Kiến trúc tổng thể (Local Full-Stack Client–Server + LAN Hub)
Hệ thống áp dụng kiến trúc **Client–Server cục bộ nhúng trong một tiến trình duy nhất**:

```text
+-----------------------------------------------------------------------+
|             MÁY CHỦ NỘI BỘ (QuanLyTheLuc-TSQCB.exe — Port 3000)       |
|                                                                       |
|  +---------------------------+      +------------------------------+  |
|  |  Static Assets (React UI) |      |   Express REST API (/api/*)  |  |
|  |  (nhúng trong Node SEA)   |      |   + Auth / RBAC Middleware   |  |
|  +---------------------------+      +--------------+---------------+  |
|                                                    |                  |
|  +---------------------------+      +--------------v---------------+  |
|  |  WebSocket Hub (/ws)      |<-----+  SQLite Engine (node:sqlite) |  |
|  |  (Presence + sync:refresh)|      |  data/quanluc.db (WAL Mode)  |  |
|  +-------------+-------------+      +------------------------------+  |
+----------------|------------------------------------------------------+
                 |  HTTP/REST + WebSocket qua mạng LAN / Wi-Fi nội bộ
      +----------+--------------------+--------------------+
      v                               v                    v
[Máy Chỉ huy]                 [Laptop Cán bộ ĐĐ1]   [iPhone / iPad Thao trường]
(Cửa sổ Desktop App)          (Edge / Chrome LAN)   (Quét QR Offline → Safari PWA)
```

- **Luồng đồng bộ thời gian thực & Độ bền với thiết bị di động (iOS Safari):**
  - Khi một máy trạm gửi yêu cầu ghi dữ liệu (ví dụ `POST /api/results/batch`), máy chủ xác thực token & quyền hạn, thực thi giao dịch SQLite, sau đó phát sự kiện `sync:refresh` (kèm `actorId`, tên người thao tác và tóm tắt thay đổi) qua WebSocket tới mọi thiết bị đã xác thực.
  - Phía máy chủ duy trì cơ chế **Heartbeat Ping/Pong mỗi 25 giây** để tự động phát hiện và dọn sạch các kết nối đã ngắt khi điện thoại tắt màn hình hoặc ra khỏi vùng phủ Wi-Fi; các cổng đọc trạng thái (`/api/auth/me`, `/api/bootstrap`, `/api/lan-info`) gắn cờ `Cache-Control: no-store` chống đọc dữ liệu cũ từ bộ nhớ đệm Safari.
  - Phía máy trạm iPhone lưu phiên đăng nhập bền vững trong `localStorage` kết hợp xác thực phục hồi qua `/api/auth/me`, tự động gửi gói thăm dò `ping` khi mở lại màn hình (`visibilitychange` / `pageshow` / `online`), nối lại WebSocket và đồng bộ bù toàn bộ dữ liệu phát sinh trong lúc thiết bị ngủ.
  - Tự động chấm điểm ưu tiên giao diện mạng (`getLocalLanUrls`) để đưa địa chỉ Wi-Fi thực (`192.168.x.x` / `10.x.x.x`) lên đầu danh sách và làm nguồn tạo **Mã QR SVG 100% ngoại tuyến**, loại bỏ nhầm lẫn từ card mạng ảo (WSL, Docker, Hyper-V) hay địa chỉ tự gán `169.254.x.x`.

### 2.2. Thiết kế Cơ sở dữ liệu (SQLite — 10 bảng quan hệ)

| STT | Tên bảng | Vai trò & Các trường dữ liệu chính | Ràng buộc & Quan hệ |
| :-: | :--- | :--- | :--- |
| 1 | `settings` | Cấu hình toàn hệ thống dạng `key / value` (`unit_name`, `parent_unit_name`, `pass_rate_target`). | `PRIMARY KEY (key)` |
| 2 | `units` | Cơ cấu đơn vị 2 cấp: `id`, `name`, `code`, `type` (`company` / `platoon`), `parent_id`, `commander_name`. | `parent_id → units(id) ON DELETE CASCADE` |
| 3 | `users` | Tài khoản truy cập LAN: `id`, `username`, `password_hash`, `full_name`, `rank`, `role`, `company_id`, `created_at`. | `UNIQUE(username)`, `company_id → units(id) ON DELETE SET NULL` |
| 4 | `soldiers` | Hồ sơ quân nhân: `id`, `code`, `full_name`, `rank`, `position`, `birth_year`, `birth_date`, `gender`, `company_id`, `platoon_id`, `height_cm`, `weight_kg`, `health_category`, `exempt_exercise_ids` (JSON), `health_note`, `active` (xóa mềm). | `UNIQUE(code)`, `company_id → units(id) ON DELETE RESTRICT`, `platoon_id → units(id) ON DELETE SET NULL` |
| 5 | `exercises` | Danh mục nội dung kiểm tra: `id`, `code`, `name`, `category` (5 nhóm tiêu chuẩn), `unit`, `unit_label`, `direction`, `is_mandatory`, `is_custom`, `description`, `sort_order`. | `UNIQUE(code)` |
| 6 | `standard_sets` | Các bộ tiêu chuẩn đối tượng: `id`, `name`, `description`, `is_default`, `sort_order`, `created_at`. | `PRIMARY KEY (id)` |
| 7 | `standards` | Bảng ngưỡng xếp loại theo từng bộ tiêu chuẩn & nội dung: `id`, `standard_set_id`, `exercise_id`, `gioi_threshold`, `kha_threshold`, `dat_threshold`. | `UNIQUE(standard_set_id, exercise_id)`, `ON DELETE CASCADE` |
| 8 | `sessions` | Danh sách đợt kiểm tra: `id`, `title`, `session_type`, `date`, `location`, `status`, `unit_scope`, `standard_set_id`, `notes`, `created_by`, `created_at`. | `CHECK(session_type, status)` |
| 9 | `results` | Kết quả chi tiết từng quân nhân × môn × đợt: `id`, `session_id`, `soldier_id`, `exercise_id`, `raw_value`, `display_value`, `grade`, `is_exempt`, `note`, `recorded_by`, `updated_at`. | `UNIQUE(session_id, soldier_id, exercise_id)`, `ON DELETE CASCADE` |
| 10 | `health_logs` | Nhật ký theo dõi quân y: `id`, `soldier_id`, `recorded_date`, `health_category`, `condition_title`, `exempt_exercise_ids`, `expected_recovery_date`, `notes`, `recorded_by`, `created_at`. | `soldier_id → soldiers(id) ON DELETE CASCADE` |

*(Ghi chú: Tổng cộng 10 bảng chuẩn hóa trong tệp `data/quanluc.db`, tối ưu cho truy vấn tổng hợp nhiều đợt và đảm bảo không mất toàn vẹn tham chiếu.)*

### 2.3. Thiết kế Giao diện (UI/UX, Chế độ Sáng/Tối & Hệ thống trực quan hóa)
- **Nhận diện Trường Sĩ quan Công binh:** Thanh tiêu đề cố định trên cùng hiển thị Quốc huy/Logo nhà trường, dòng tên `TRƯỜNG SĨ QUAN CÔNG BINH` kích thước lớn nổi bật hơn dòng khẩu hiệu `KỶ LUẬT - CHÍNH QUY - TINH NHUỆ - HIỆN ĐẠI`, kết hợp thông tin địa chỉ (`229B Bạch Đằng, Phường Thủ Dầu Một, TP. Hồ Chí Minh`), số điện thoại (`(0274) 3859 632`) và cụm nút chuyển chế độ **`Sáng | Tối`** căn phải ngay bên dưới.
- **Hệ màu 60–30–10 nhất quán (Chế độ Sáng mặc định):**
  - Nền chính (60%): Vàng giấy ấm `#F4ECD8` và bề mặt trắng `#FFFFFF` / `#FFFDF8` giảm mỏi mắt khi nhập liệu dài.
  - Cấu trúc & Viền (30%): Thanh bên Đỏ quân kỳ chuyển sắc `#7C1D1B → #5B1312`, đường viền mảnh `#DDD0B1`.
  - Trạng thái ngữ nghĩa (10%): Xanh lục `#1F6B3B` (Giỏi / Đạt chuẩn), Xanh lam `#1D5B8C` (Khá), Vàng đồng `#C6942D` (Đạt), Đỏ `#B91C1C` (Chưa đạt / Cảnh báo).
- **Kiến trúc Chế độ Tối (Dark Mode):**
  - Kích hoạt bằng lớp `.dark` trên phần tử gốc `<html>`, lưu bền vững trên từng trình duyệt qua khóa `localStorage['tsqcb_theme']` và khôi phục tức thì bằng đoạn mã đồng bộ trong `<head>` của `index.html` để loại bỏ hoàn toàn hiện tượng nháy sáng khi tải lại trang.
  - Bảng màu tối sử dụng nền than chì sâu (`#111318`), thẻ nổi (`#1B1F27`), viền trầm (`#313744`), chữ trắng ngà (`#F1EDE4`), thanh tiêu đề & thanh bên chuyển sắc đỏ trầm (`#541312 → #350B0A`), tự động điều chỉnh lưới/trục/chú giải của toàn bộ biểu đồ Recharts và được bao bọc trong `@media not print` để bảo toàn tuyệt đối định dạng nền trắng chữ đen khi in biên bản A4.
- **Hệ chữ, Bố cục đa thiết bị & Công thái học thao trường (iPhone):** Phông chữ `Plus Jakarta Sans` (tiêu đề), `Be Vietnam Pro` (nội dung tiếng Việt tối ưu dấu thanh), `JetBrains Mono` kết hợp `tabular-nums` (toàn bộ bảng điểm và số liệu KPI). Khung nội dung Desktop mở rộng toàn màn hình sau thanh bên `240px`; trên điện thoại iPhone (`375px–430px`), hỗ trợ `viewport-fit=cover` (`pt-safe` / `pb-safe`), nút chạm tối thiểu `44×44px`, ô nhập liệu cỡ `16px` triệt tiêu hiện tượng tự zoom của iOS Safari, chế độ **Thẻ chấm điểm theo từng quân nhân** kèm điều hướng **Trước / Tiếp theo** và thanh lưu cố định gọn trong vùng ngón cái.

### 2.4. Thiết kế Thuật toán nghiệp vụ cốt lõi (`src/shared/scoring.ts`)
1. **Phân tích đầu vào đa định dạng (`parseMeasurementInput`):** Chấp nhận đồng thời dấu `.` và `,`, ký hiệu giây `13"4`, phút:giây `12:30` / `12'30"` hoặc tổng giây `750`, quy chuẩn về một giá trị số gốc (`rawValue`) duy nhất để so sánh và vẽ biểu đồ chính xác.
2. **Đánh giá xếp loại hai chiều (`evaluateExerciseGrade`):** Tự động so sánh theo chiều `lower_better` (thời gian chạy/vượt vật cản — nhỏ hơn là tốt hơn), `higher_better` (xà đơn, xà kép, tạ, nhảy xa, bơi — lớn hơn là tốt hơn), và `pass_fail`.
3. **Đánh số lần kiểm tra định kỳ theo tháng (`computePeriodicMonthlyOrdinals` & `getPeriodicMonthGroups`):** Lọc tất cả các đợt có `sessionType === 'dinh_ky'`, gom nhóm theo khóa `YYYY-MM`, sắp xếp tăng dần theo ngày tổ chức để gán tự động `Lần 1, Lần 2, ...` và phục vụ xuất báo cáo định kỳ tháng.
4. **Phân tích tiến bộ & Đề xuất biện pháp huấn luyện (`analyzeSoldierProgression`):** Tính biến thiên thành tích giữa đợt gần nhất và đợt trước đó, đồng thời tính trung bình toàn đơn vị (`unitAvgRawValue`) cho từng cặp `(sessionId, exerciseId)`. Từ chiều biến thiên, xếp loại hiện tại và đặc thù từng bài tập (`EXERCISE_DRILLS_BY_ID`), sinh ra **Nhận xét chuyên môn** và **Biện pháp huấn luyện đề xuất** riêng cho từng môn.
5. **Tự động tính lại điểm khi thay đổi tiêu chuẩn (`recalculateGradesForExercise` / `recalculateGradesForSession`):** Đảm bảo tính nhất quán tuyệt đối — khi Chỉ huy đổi ngưỡng G/K/Đ hoặc đổi bộ tiêu chuẩn của một đợt, toàn bộ bản ghi trong bảng `results` bị ảnh hưởng được tính lại tức thời trong một giao dịch SQLite.

---

## CHƯƠNG 3. CÀI ĐẶT MÃ NGUỒN (CODE IMPLEMENTATION)

### 3.1. Ngăn xếp công nghệ (Technology Stack)

| Lớp hệ thống | Công nghệ & Thư viện sử dụng | Phiên bản |
| :--- | :--- | :---: |
| **Giao diện Frontend** | React, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide Icons, Recharts, `qrcode` (SVG offline) | React `19.0`, Tailwind `4.3`, Recharts `3.11`, qrcode `1.5` |
| **Công cụ Build & PWA** | Vite, `vite-plugin-pwa` | Vite `8.3` |
| **Máy chủ Backend** | Node.js Runtime, Express, WebSocket (`ws`), `node:crypto` | Node `v22`, Express `4.21`, ws `8.23` |
| **Cơ sở dữ liệu** | SQLite tích hợp sẵn trong Node (`node:sqlite` — `DatabaseSync`, chế độ WAL) | Native SQLite (Node 22) |
| **Xuất báo cáo & Tài liệu** | `write-excel-file` (xuất `.xlsx` gộp ô & viền ngay trên trình duyệt), `pdfkit` (xuất PDF tài liệu phát hành) | `write-excel-file 4.1`, `pdfkit 0.21` |
| **Đóng gói Executable** | `esbuild` (gom Backend thành 1 tệp CJS), Node.js SEA (`--experimental-sea-config`), `postject` | `esbuild 0.25`, `postject 1.0` |

### 3.2. Cấu trúc thư mục mã nguồn

```text
/
├── index.html                        # Trang HTML gốc, cấu hình phông chữ tiếng Việt & PWA meta
├── server.ts                         # Máy chủ Express REST API (~25 endpoints) + WebSocket LAN Hub
├── server/
│   ├── db.ts                         # Khởi tạo schema SQLite, mật mã scrypt, seed 12 môn & 4 bộ chuẩn, backup/restore
│   └── standalone.ts                 # Điểm khởi chạy khi đóng gói .exe (giải nén tài sản SEA, tự mở cửa sổ Desktop)
├── src/
│   ├── main.tsx & index.css          # Khởi chạy React, bảng màu chủ đề & quy tắc @media print khổ A4 ngang
│   ├── App.tsx                       # Khung ứng dụng chính, thanh bên 7 phân hệ, thanh tiêu đề & WebSocket Client
│   ├── shared/
│   │   ├── types.ts                  # Toàn bộ định nghĩa kiểu dữ liệu TypeScript dùng chung Client & Server
│   │   └── scoring.ts                # Thuật toán chấm điểm, định dạng đo, phân tích tiến bộ & đề xuất huấn luyện
│   ├── lib/
│   │   ├── api.ts                    # Lớp gọi HTTP REST API kèm Bearer Token tự động
│   │   ├── analyticsHelpers.ts       # Tính toán xếp hạng thi đua đơn vị, so sánh 2 đợt & sinh báo cáo giao ban
│   │   ├── exportExcel.ts            # Xuất Excel chuẩn 3 tầng (định kỳ tháng), 2 tầng (theo đợt) & biên chế
│   │   └── usePWAInstall.ts          # Hook kiểm tra trạng thái mạng & cài đặt Desktop App (PWA)
│   └── components/
│       ├── AuthGate.tsx              # Màn hình Thiết lập Chỉ huy lần đầu & Đăng nhập
│       ├── DashboardView.tsx         # Phân hệ Tổng quan (KPI, 5 nhóm chuẩn, tiến độ LAN, bản đồ nhiệt & cảnh báo)
│       ├── RosterView.tsx            # Phân hệ Hồ sơ quân nhân (Danh sách + Toàn màn hình Radar & 12 biểu đồ)
│       ├── SoldierCompareModal.tsx   # Cửa sổ so sánh đối chiếu trực tiếp 2 quân nhân
│       ├── QuickScoreView.tsx        # Phân hệ Nhập điểm nhanh (Trạm 1 môn, Bấm giờ tốp chạy, Bộ đếm +1, Lưu đệm)
│       ├── ScheduleView.tsx          # Phân hệ Lịch kiểm tra, gán bộ tiêu chuẩn & khóa biên bản
│       ├── HealthView.tsx            # Phân hệ Sổ sức khỏe & đồng bộ miễn môn
│       ├── AnalyticsReportsView.tsx  # Phân hệ Phân tích, Lọc sâu Trung đội/Xếp loại, Xuất Excel & In A4
│       ├── UnitEmulationRankingCard.tsx # Bảng xếp hạng thi đua cấp Đại đội & Trung đội
│       ├── SessionComparisonPanel.tsx   # So sánh 2 đợt kiểm tra bất kỳ & Top tiến bộ / tụt hạng
│       ├── BriefingSummaryCard.tsx   # Tự động soạn Tóm tắt Báo cáo giao ban & Sao chép 1 chạm
│       ├── OfflineQrCode.tsx         # Sinh mã QR dạng vector SVG 100% ngoại tuyến cho kết nối nhanh iPhone
│       └── AdminLanView.tsx          # Phân hệ Cài đặt, Mã QR LAN, Bộ tiêu chuẩn, Đơn vị, Tài khoản & Sao lưu
└── scripts/
    ├── build-release.mjs             # Quy trình tự động 7 bước đóng gói tệp QuanLyTheLuc-TSQCB.exe
    └── generate-docs-pdf.mjs         # Sinh tự động các tệp tài liệu PDF tiếng Việt chuẩn mẫu nhà trường
```

### 3.3. Danh mục giao diện lập trình Backend API (`server.ts`)
- **Xác thực:** `GET /api/auth/status`, `POST /api/auth/setup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
- **Dữ liệu tổng hợp & LAN:** `GET /api/bootstrap` (trả toàn bộ snapshot tối ưu tốc độ), `GET /api/lan-info`.
- **Đơn vị & Quân nhân:** `POST/PUT/DELETE /api/units`, `POST/PUT/DELETE /api/soldiers` (kiểm tra phạm vi Đại đội đối với vai trò `officer`), `POST /api/soldiers/bulk` (nhập hàng loạt tối đa 500 quân nhân từ Excel/CSV trong một Transaction SQLite nguyên tử).
- **Đợt kiểm tra & Nhập điểm:** `POST/PUT/DELETE /api/sessions`, `POST /api/sessions/:id/lock` (Chỉ huy khóa/mở khóa biên bản, cưỡng chế mã `423 Locked` đối với mọi thao tác sửa/xóa khi đã khóa), `POST /api/results/batch` (ghi hàng loạt trong Transaction, tự chấm xếp loại bằng bộ tiêu chuẩn của đợt, kết hợp hàng đợi ngoại tuyến `localStorage` phía client).
- **Sổ sức khỏe:** `POST /api/health-logs` (ghi nhật ký đồng thời cập nhật tức thì bảng `soldiers`).
- **Bộ tiêu chuẩn & Nội dung:** `POST/PUT /api/exercises`, `POST/PUT/DELETE /api/standard-sets`, `PUT /api/standards`.
- **Quản trị & Sao lưu:** `GET/POST/DELETE /api/users`, `PUT /api/settings`, `POST /api/admin/seed-sample`, `GET /api/admin/backup`, `POST /api/admin/restore`.

### 3.4. Mô-đun xuất Excel đa tầng (`src/lib/exportExcel.ts`)
- Sử dụng `write-excel-file/browser` chạy hoàn toàn phía trình duyệt, không phụ thuộc Microsoft Office cài sẵn trên máy.
- Hàm `groupExercisesByCategory` gom toàn bộ nội dung theo đúng **5 Nhóm tiêu chuẩn** (kể cả nội dung tùy chỉnh thêm mới), đảm bảo các cột dữ liệu luôn khớp tuyệt đối với tiêu đề gộp.
- Hàm `exportMonthlyPeriodicReportToExcel` xây dựng **3 hàng tiêu đề gộp** (`rowSpan: 3` cho 5 cột cố định `TT`, `Họ và tên`, `Cấp bậc`, `Chức vụ`, `Đơn vị` và cột `Tổng kết tháng`; `columnSpan = số_môn × số_lần` ở hàng 1; `columnSpan = số_lần` ở hàng 2; liệt kê `Lần 1, Lần 2, ...` ở hàng 3) kèm đầy đủ viền đen mảnh (`thin`) và các trang chi tiết riêng từng lần.
- Hàm `exportSessionToExcel` xây dựng **2 hàng tiêu đề gộp** (không có hàng Lần) dùng chung hàm tạo bảng `buildSingleSessionSheetRows`.

---

## CHƯƠNG 4. KIỂM THỬ, ĐÓNG GÓI & PHÁT HÀNH (TESTING, PACKAGING & RELEASE)

### 4.1. Quy trình kiểm thử chất lượng trước phát hành
1. **Kiểm tra tĩnh kiểu dữ liệu TypeScript (`npm run lint` / `tsc --noEmit`):** Xác minh 100% không tồn tại lỗi kiểu dữ liệu, biến không định nghĩa hoặc lỗi hợp đồng giao tiếp giữa `server.ts`, `src/shared/*` và các component React.
2. **Kiểm thử biên dịch sản xuất (`npm run build` / `vite build`):** Xác nhận toàn bộ gói Frontend (`dist/`) đóng gói thành công, tối ưu dung lượng, tích hợp Service Worker PWA và nhúng đầy đủ tài sản hình ảnh tĩnh (`/assets/aistudio/*`).
3. **Kiểm thử nghiệp vụ đầu cuối:** Xác minh toàn bộ luồng dữ liệu trên bộ dữ liệu mẫu 24 quân nhân × 12 nội dung × 5 đợt kiểm tra (1.440 bản ghi kết quả): kiểm tra tự động xếp loại theo 4 bộ tiêu chuẩn, đánh số lần định kỳ theo tháng, đồng bộ miễn môn từ Sổ sức khỏe, vẽ chính xác các biểu đồ (trục Y đồng đều, mốc G/K/Đ, TB đơn vị) và kiểm tra cấu trúc gộp ô của tệp `.xlsx` xuất ra.

### 4.2. Quy trình đóng gói 7 bước tạo tệp `.exe` độc lập (`scripts/build-release.mjs`)
Thay vì yêu cầu đơn vị cài đặt Node.js hay dùng công cụ đóng gói nặng như Electron (~150–250 MB), hệ thống sử dụng công nghệ **Node.js Single Executable Application (SEA)** giúp tệp thực thi gọn nhẹ, khởi động tức thì và nhúng trực tiếp SQLite:

1. **Bước 1 (`vite build`):** Biên dịch toàn bộ ứng dụng React + Tailwind CSS ra thư mục `dist/`.
2. **Bước 2 (Lập chỉ mục tài sản):** Quét toàn bộ tệp tĩnh trong `dist/` tạo `asset-manifest.json` để nhúng thẳng vào tài nguyên nội bộ của `.exe`.
3. **Bước 3 (`esbuild`):** Đóng gói toàn bộ mã nguồn Backend (`server/standalone.ts`, `server.ts`, `server/db.ts`, `src/shared/scoring.ts`) thành một tệp CommonJS tối ưu duy nhất (`quanluc-standalone.cjs`).
4. **Bước 4 (`--experimental-sea-config`):** Sinh khối nhị phân SEA (`sea-prep.blob`) độc lập nền tảng (`useCodeCache: false`) chứa mã Backend và toàn bộ tài sản Frontend.
5. **Bước 5 (Tải Windows Runtime):** Tải đúng tệp `node.exe` Windows x64 chính thức khớp phiên bản Node.js (`v22.x`).
6. **Bước 6 (Xử lý PE32+ & `postject`):** Gỡ bỏ bảng chứng thư số Authenticode cũ của `node.exe` (xóa `DataDirectory[4]` để tránh lỗi `ERROR_FILE_CORRUPT` của Windows khi viết lại phân đoạn `.rsrc`), sau đó dùng `postject` tiêm `NODE_SEA_BLOB` và lật cờ sentinel fuse sang `:1`.
7. **Bước 7 (Hoàn thiện & Kiểm chứng PE32+):** Kiểm tra ranh giới các phân đoạn bộ nhớ (`SizeOfImage`), tính lại và ghi đúng mã kiểm tra **PE32+ CheckSum** theo chuẩn Microsoft, tính mã băm **SHA-256** để xác thực toàn vẹn tệp `release/QuanLyTheLuc-TSQCB.exe` và dọn sạch thư mục tạm `build-sea/`.

### 4.3. Cơ chế tự vận hành của tệp `QuanLyTheLuc-TSQCB.exe` khi triển khai
- **Tự chọn thư mục dữ liệu có quyền ghi (`resolveWritableDataDir`):** Ưu tiên tạo thư mục `data\quanluc.db` ngay cạnh tệp `.exe` (chế độ portable dễ chép sang USB). Nếu người dùng lỡ đặt tệp trong thư mục chỉ đọc (như `C:\Program Files`), phần mềm tự động chuyển sang `%LOCALAPPDATA%\QuanLyTheLuc-TSQCB\data` để không bị lỗi khởi động.
- **Chống chạy trùng tiến trình (`checkExistingInstance`):** Nếu máy chủ đã đang chạy trên cổng 3000 mà người dùng nhấp đúp lần nữa, tệp `.exe` tự nhận biết và mở ngay cửa sổ ứng dụng đang chạy thay vì báo lỗi chiếm cổng.
- **Tự động mở cửa sổ Desktop (`openDesktopWindow`):** Tự động dò tìm Microsoft Edge hoặc Google Chrome có sẵn trên Windows để khởi mở ở chế độ ứng dụng độc lập (`--app=http://127.0.0.1:3000 --window-size=1360,860`) kết hợp cơ chế tự xóa bộ nhớ đệm cũ khi nâng cấp, mang lại trải nghiệm như phần mềm Windows thuần túy và luôn hiển thị đúng giao diện phiên bản mới nhất.

### 4.4. Quy chuẩn phát hành phiên bản v1.2.0 & Lộ trình cải tiến kiến trúc
- **Đóng gói bàn giao:** Toàn bộ sản phẩm phát hành nằm gọn trong thư mục `release/`, bao gồm tệp thực thi `QuanLyTheLuc-TSQCB.exe` phiên bản `v1.2.0` (kèm tệp `release-meta.json` chứa mã `Build ID` và mã kiểm chứng `SHA-256`), đầy đủ 3 bộ tài liệu song song định dạng `.md` và `.pdf` (`RELEASE_NOTES`, `USER_MANUAL`, `THUYET_MINH_UNG_DUNG`) và tệp `HUONG_DAN_NHANH.txt`.
- **Nâng cấp trọng tâm trong v1.2.0 (Phân tích & Báo cáo chuyên sâu):**
  - Bổ sung thư viện nghiệp vụ thuần offline `src/lib/analyticsHelpers.ts` cùng 3 khối giao diện mô-đun (`UnitEmulationRankingCard`, `SessionComparisonPanel`, `BriefingSummaryCard`) tính toán tức thời trên snapshot hiện có mà không phát sinh thêm tải truy vấn máy chủ.
  - Hỗ trợ lọc sâu tới cấp **Trung đội** đồng bộ sang Excel, tìm kiếm/lọc xếp loại/sắp xếp bảng báo cáo, liên kết bấm thẳng tên quân nhân sang Hồ sơ & Biểu đồ Radar, và sao chép văn bản giao ban tương thích môi trường HTTP LAN.
- **Nâng cấp đã tích hợp từ v1.1.0 & v1.1.1:**
  - Chuẩn hóa hệ biến màu `--chart-*` thích ứng 3 chế độ **Sáng / Tối / Nắng gắt** đạt tương phản WCAG AA/AAA cho toàn bộ biểu đồ Recharts và các hộp thông báo trên nền tối (`v1.1.1`).
  - Bổ sung cột `is_locked`, `locked_at`, `locked_by` vào bảng `sessions` với cơ chế tự động di trú an toàn (`PRAGMA table_info`); bộ công cụ trực quan hóa Chỉ huy (`CommanderLiveProgress`, `CommanderHeatmap`, `CommanderAlertCenter`, `SoldierRadarCard`) và bộ tác nghiệp thao trường (`Trạm 1 môn`, `FieldStopwatchPanel`, bộ đếm `+1/-1`, hàng đợi ngoại tuyến `offlineQueue.ts`, nhập hàng loạt `importRosterExcel.ts`).
