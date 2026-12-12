import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

const ROOT = process.cwd();
const RELEASE_DIR = path.join(ROOT, 'release');
const LOGO_PATH = path.join(ROOT, 'public', 'assets', 'aistudio', 'image_703b6c36.png');

const FONT_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf';

const COLORS = {
  crimson: '#7C1D1B',
  crimsonDark: '#5B1312',
  goldBg: '#F4ECD8',
  goldSoft: '#FBF7EC',
  goldBorder: '#DDD0B1',
  goldAccent: '#F5D67B',
  ink: '#3A1B12',
  muted: '#6B4E3D',
  white: '#FFFFFF',
};

function createDoc(outPath, docTitle, docSubtitle, metaLines) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: {top: 52, bottom: 58, left: 48, right: 48},
    bufferPages: true,
    info: {
      Title: docTitle,
      Author: 'Trường Sĩ quan Công binh',
      Subject: docSubtitle,
    },
  });

  const stream = fs.createWriteStream(outPath);
  doc.pipe(stream);

  doc.registerFont('Regular', FONT_REGULAR);
  doc.registerFont('Bold', FONT_BOLD);
  doc.registerFont('Mono', FONT_MONO);

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - doc.page.margins.left - doc.page.margins.right;
  const left = doc.page.margins.left;

  // Top Header Banner (Crimson + Gold accent)
  const bannerHeight = 86;
  doc.rect(0, 0, pageWidth, bannerHeight).fill(COLORS.crimson);
  doc.rect(0, bannerHeight, pageWidth, 4).fill(COLORS.goldAccent);

  if (fs.existsSync(LOGO_PATH)) {
    doc.save();
    doc.circle(left + 26, 43, 25).fill(COLORS.white);
    doc.circle(left + 26, 43, 24).clip();
    doc.image(LOGO_PATH, left + 2, 19, {width: 48, height: 48});
    doc.restore();
  }

  doc
    .font('Bold')
    .fontSize(15)
    .fillColor(COLORS.white)
    .text('TRƯỜNG SĨ QUAN CÔNG BINH', left + 64, 24, {lineBreak: false});

  doc
    .font('Bold')
    .fontSize(8.5)
    .fillColor(COLORS.goldAccent)
    .text('KỶ LUẬT - CHÍNH QUY - TINH NHUỆ - HIỆN ĐẠI', left + 64, 46, {lineBreak: false});

  doc
    .font('Regular')
    .fontSize(8.5)
    .fillColor('#F7E8D0')
    .text('Phần mềm Quản lý thể lực quân nhân nội bộ — Phiên bản 1.0.0', left + 64, 62, {
      lineBreak: false,
    });

  // Document Title Block
  doc.y = bannerHeight + 24;
  doc.font('Bold').fontSize(18).fillColor(COLORS.crimson).text(docTitle, left, doc.y, {
    width: contentWidth,
  });

  doc.moveDown(0.25);
  doc.font('Regular').fontSize(10.5).fillColor(COLORS.muted).text(docSubtitle, {
    width: contentWidth,
  });

  // Meta Box
  doc.moveDown(0.7);
  const metaY = doc.y;
  const metaHeight = metaLines.length * 16 + 16;
  doc
    .roundedRect(left, metaY, contentWidth, metaHeight, 4)
    .fillAndStroke(COLORS.goldSoft, COLORS.goldBorder);

  let curY = metaY + 9;
  for (const [label, value] of metaLines) {
    doc
      .font('Bold')
      .fontSize(9)
      .fillColor(COLORS.ink)
      .text(`${label}: `, left + 12, curY, {continued: true, width: contentWidth - 24});
    doc.font('Regular').fillColor(COLORS.muted).text(value);
    curY += 16;
  }
  doc.y = metaY + metaHeight + 16;

  function ensureSpace(minHeight = 65) {
    if (doc.y + minHeight > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
    }
  }

  function h2(text) {
    ensureSpace(50);
    doc.moveDown(0.5);
    const y = doc.y;
    doc.font('Bold').fontSize(12.5).fillColor(COLORS.crimson).text(text, left, y, {
      width: contentWidth,
    });
    const lineY = doc.y + 3;
    doc
      .moveTo(left, lineY)
      .lineTo(left + contentWidth, lineY)
      .lineWidth(0.8)
      .strokeColor(COLORS.goldBorder)
      .stroke();
    doc.y = lineY + 8;
  }

  function h3(text) {
    ensureSpace(38);
    doc.moveDown(0.3);
    doc.font('Bold').fontSize(10.5).fillColor(COLORS.ink).text(text, left, doc.y, {
      width: contentWidth,
    });
    doc.moveDown(0.2);
  }

  function para(text) {
    ensureSpace(28);
    doc.font('Regular').fontSize(9.5).fillColor(COLORS.ink).text(text, left, doc.y, {
      width: contentWidth,
      lineGap: 3,
    });
    doc.moveDown(0.35);
  }

  function bullet(lead, body) {
    ensureSpace(26);
    const y = doc.y;
    doc.font('Bold').fontSize(9.5).fillColor(COLORS.crimson).text('•', left + 6, y, {
      lineBreak: false,
    });
    if (lead) {
      doc
        .font('Bold')
        .fontSize(9.5)
        .fillColor(COLORS.ink)
        .text(`${lead}: `, left + 18, y, {continued: true, width: contentWidth - 18, lineGap: 2.5});
      doc.font('Regular').fillColor(COLORS.ink).text(body);
    } else {
      doc
        .font('Regular')
        .fontSize(9.5)
        .fillColor(COLORS.ink)
        .text(body, left + 18, y, {width: contentWidth - 18, lineGap: 2.5});
    }
    doc.moveDown(0.25);
  }

  function codeBlock(lines) {
    const height = lines.length * 14 + 14;
    ensureSpace(height + 10);
    const y = doc.y;
    doc
      .roundedRect(left + 8, y, contentWidth - 16, height, 4)
      .fillAndStroke(COLORS.goldBg, COLORS.goldBorder);
    doc.font('Mono').fontSize(8.8).fillColor(COLORS.ink);
    let cy = y + 8;
    for (const line of lines) {
      doc.text(line, left + 18, cy, {width: contentWidth - 36});
      cy += 14;
    }
    doc.y = y + height + 8;
  }

  function callout(title, body) {
    doc.font('Regular').fontSize(9);
    const textHeight = doc.heightOfString(body, {width: contentWidth - 28, lineGap: 2.5});
    const boxH = textHeight + 30;
    ensureSpace(boxH + 10);
    const y = doc.y;
    doc
      .roundedRect(left, y, contentWidth, boxH, 4)
      .fillAndStroke(COLORS.goldSoft, COLORS.goldBorder);
    doc.font('Bold').fontSize(9.5).fillColor(COLORS.crimson).text(title, left + 12, y + 8, {
      width: contentWidth - 24,
    });
    doc
      .font('Regular')
      .fontSize(9)
      .fillColor(COLORS.ink)
      .text(body, left + 12, y + 23, {width: contentWidth - 24, lineGap: 2.5});
    doc.y = y + boxH + 10;
  }

  function table(headers, rows, colWidths) {
    const padX = 7;
    const padY = 6;

    // Header row
    ensureSpace(50);
    let y = doc.y;
    const headerH = 24;
    let x = left;
    headers.forEach((h, i) => {
      doc.rect(x, y, colWidths[i], headerH).fill(COLORS.crimson);
      doc
        .font('Bold')
        .fontSize(8.8)
        .fillColor(COLORS.white)
        .text(h, x + padX, y + 7, {width: colWidths[i] - padX * 2});
      x += colWidths[i];
    });
    y += headerH;

    rows.forEach((row, rIdx) => {
      doc.font('Regular').fontSize(8.8);
      const cellHeights = row.map((cell, i) =>
        doc.heightOfString(cell, {width: colWidths[i] - padX * 2, lineGap: 2})
      );
      const rowH = Math.max(...cellHeights, 14) + padY * 2;

      if (y + rowH > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        y = doc.page.margins.top;
      }

      const bg = rIdx % 2 === 1 ? COLORS.goldSoft : COLORS.white;
      let cx = left;
      row.forEach((cell, i) => {
        doc.rect(cx, y, colWidths[i], rowH).fillAndStroke(bg, COLORS.goldBorder);
        doc
          .font(i === 0 ? 'Bold' : 'Regular')
          .fontSize(8.8)
          .fillColor(COLORS.ink)
          .text(cell, cx + padX, y + padY, {width: colWidths[i] - padX * 2, lineGap: 2});
        cx += colWidths[i];
      });
      y += rowH;
    });

    doc.y = y + 10;
  }

  function finalize() {
    return new Promise((resolve, reject) => {
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const prevBottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;

        const footerY = doc.page.height - 34;
        doc
          .moveTo(left, footerY - 6)
          .lineTo(left + contentWidth, footerY - 6)
          .lineWidth(0.5)
          .strokeColor(COLORS.goldBorder)
          .stroke();

        doc.font('Regular').fontSize(8).fillColor(COLORS.muted);
        doc.text(
          'Trường Sĩ quan Công binh — Phần mềm Quản lý thể lực quân nhân nội bộ (v1.0.0)',
          left,
          footerY,
          {lineBreak: false}
        );

        const pageLabel = `Trang ${i + 1} / ${range.count}`;
        const labelWidth = doc.widthOfString(pageLabel);
        doc.text(pageLabel, left + contentWidth - labelWidth, footerY, {
          lineBreak: false,
        });

        doc.page.margins.bottom = prevBottomMargin;
      }

      stream.on('finish', resolve);
      stream.on('error', reject);
      doc.end();
    });
  }

  return {doc, h2, h3, para, bullet, codeBlock, callout, table, finalize};
}

async function generateReleaseNotesPdf() {
  const outPath = path.join(RELEASE_DIR, 'RELEASE_NOTES.pdf');
  const pdf = createDoc(
    outPath,
    'GHI CHÚ PHÁT HÀNH (RELEASE NOTES)',
    'Phần mềm Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh',
    [
      ['Phiên bản', '1.0.0 (Bản phát hành chính thức đầu tiên)'],
      ['Ngày phát hành', '12/12/2026'],
      ['Nền tảng mục tiêu', 'Windows 10 / Windows 11 (64-bit) — Tệp thực thi độc lập (.exe)'],
      ['Chi phí & Mạng', 'Miễn phí 100%, chạy cục bộ, đồng bộ nội bộ qua mạng LAN / Wi-Fi'],
    ]
  );

  pdf.h2('1. Thành phần trong gói phát hành (release/)');
  pdf.table(
    ['Tệp tin', 'Mô tả chức năng'],
    [
      [
        'QuanLyTheLuc-TSQCB.exe',
        'Ứng dụng Desktop Windows 64-bit độc lập (tích hợp sẵn máy chủ nội bộ, giao diện ứng dụng, cơ sở dữ liệu SQLite và kênh đồng bộ LAN thời gian thực). Không cần cài thêm Node.js hay phần mềm phụ trợ.',
      ],
      ['USER_MANUAL.pdf / .md', 'Tài liệu Hướng dẫn Sử dụng đầy đủ cho Chỉ huy, Cán bộ huấn luyện và Người xem.'],
      ['RELEASE_NOTES.pdf / .md', 'Tài liệu Ghi chú Phát hành phiên bản v1.0.0.'],
      ['HUONG_DAN_NHANH.txt', 'Hướng dẫn khởi chạy nhanh đọc trực tiếp bằng Notepad trên Windows.'],
    ],
    [165, 334]
  );

  pdf.h2('2. Các tính năng nổi bật trong phiên bản v1.0.0');

  pdf.h3('2.1. Quản lý Hồ sơ Quân nhân theo biên chế');
  pdf.bullet(
    'Phân cấp đơn vị 2 lớp',
    'Quản lý theo Đại đội và Trung đội, hỗ trợ thêm/xóa cơ cấu đơn vị linh hoạt theo biên chế thực tế.'
  );
  pdf.bullet(
    'Hồ sơ thể lực toàn diện',
    'Lưu trữ Mã quân nhân, Họ tên, Quân hàm, Chức vụ, Năm sinh (tự tính tuổi & nhóm tuổi QĐNDVN), Giới tính, Chiều cao/Cân nặng (tự tính BMI), phân loại sức khỏe và ghi chú y tế.'
  );
  pdf.bullet(
    'Tra cứu tiến bộ cá nhân',
    'Ngăn chi tiết bên phải hiển thị đầy đủ lịch sử điểm qua nhiều đợt kiểm tra và biểu đồ tiến bộ cá nhân.'
  );

  pdf.h3('2.2. Nhập kết quả nhanh & Tự động xếp loại chuẩn QĐNDVN');
  pdf.bullet(
    'Thang chuẩn tích hợp sẵn',
    'Áp dụng chuẩn rèn luyện thể lực QĐNDVN theo giới tính (Nam/Nữ) và 4 nhóm tuổi (≤ 35 tuổi, 36–40 tuổi, 41–45 tuổi, > 45 tuổi duy trì sức khỏe) cho Chạy 100m, Chạy 3000m vũ trang, Co tay xà đơn, Bơi quân sự 100m và Bật xa tại chỗ.'
  );
  pdf.bullet(
    'Chấm điểm tốc độ cao',
    'Bảng nhập liệu trực tiếp dạng bảng tính, tự động tính trước xếp loại từng môn và xếp loại chung (Giỏi, Khá, Đạt, Chưa đạt, Miễn kiểm tra).'
  );
  pdf.bullet(
    'Tùy chỉnh linh hoạt',
    'Chỉ huy có thể điều chỉnh ngưỡng điểm hoặc thêm nội dung kiểm tra đặc thù của đơn vị; hệ thống tự động tính lại toàn bộ kết quả liên quan.'
  );

  pdf.h3('2.3. Lịch kiểm tra & Sổ theo dõi sức khỏe');
  pdf.bullet(
    'Quản lý đợt kiểm tra',
    'Lập kế hoạch kiểm tra Định kỳ, Tổng kiểm tra năm, Đột xuất; cập nhật trạng thái (Sắp diễn ra / Đang kiểm tra / Đã hoàn thành) và theo dõi tỷ lệ quân số hoàn thành.'
  );
  pdf.bullet(
    'Theo dõi y tế & miễn môn',
    'Ghi nhận phân loại sức khỏe (Loại 1/2/3, Tạm miễn), đánh dấu miễn riêng từng môn kiểm tra và ngày dự kiến tái kiểm tra — tự động đồng bộ sang bảng nhập điểm.'
  );

  pdf.h3('2.4. Phân tích, Xếp hạng, Xuất Excel & In biên bản');
  pdf.bullet(
    'Tổng quan Chỉ huy',
    'Thống kê quân số, Tỷ lệ Đạt (đối chiếu chỉ tiêu ≥ 80%), Tỷ lệ Khá – Giỏi, biểu đồ cột xếp chồng so sánh các Đại đội và danh sách quân nhân cần chú ý.'
  );
  pdf.bullet(
    'Xuất báo cáo chuyên nghiệp',
    'Xuất bảng tính Excel (.xlsx) chuẩn tiếng Việt và hỗ trợ In biên bản A4 ngang theo mẫu hành chính quân sự có phần chữ ký Chỉ huy và Cán bộ huấn luyện.'
  );

  pdf.h3('2.5. Chia sẻ mạng LAN/Wi-Fi thời gian thực & An toàn dữ liệu');
  pdf.bullet(
    'Đồng bộ tức thì qua WebSocket',
    'Cán bộ nhập điểm từ laptop hoặc máy tính bảng cùng Wi-Fi/LAN thì máy Chỉ huy lập tức cập nhật bảng điểm và biểu đồ.'
  );
  pdf.bullet(
    'Phân quyền & Bảo mật nội bộ',
    '3 vai trò (Chỉ huy, Cán bộ huấn luyện, Người xem), mật khẩu băm một chiều (scrypt + salt), cơ sở dữ liệu SQLite cục bộ (data\\quanluc.db) và tính năng Sao lưu / Khôi phục tệp JSON.'
  );

  pdf.h2('3. Yêu cầu hệ thống & Lưu ý vận hành');
  pdf.bullet(
    'Máy chủ (chạy .exe)',
    'Windows 10 / 11 (64-bit), RAM tối thiểu 2 GB, ổ cứng trống tối thiểu 200 MB. Không cần cài thêm Node.js hay bất kỳ phần mềm phụ trợ nào.'
  );
  pdf.bullet(
    'Máy trạm LAN / Wi-Fi',
    'Bất kỳ máy tính, điện thoại, máy tính bảng nào có trình duyệt Edge/Chrome/Safari kết nối chung mạng LAN/Wi-Fi.'
  );
  pdf.callout(
    'Lưu ý quan trọng khi khởi chạy lần đầu trên Windows',
    '1) Nếu Windows SmartScreen hiện cảnh báo tệp nội bộ chưa ký số thương mại, chọn "More info" -> "Run anyway".\n2) Nếu Windows Firewall yêu cầu cấp quyền mạng, tích "Private networks" -> "Allow access" để các máy khác trong mạng LAN kết nối được qua cổng 3000.\n3) Nên sao lưu định kỳ tệp JSON trong mục LAN & Quản trị sang USB dự phòng sau mỗi đợt kiểm tra.'
  );

  await pdf.finalize();
  console.log('Generated:', outPath);
}

async function generateUserManualPdf() {
  const outPath = path.join(RELEASE_DIR, 'USER_MANUAL.pdf');
  const pdf = createDoc(
    outPath,
    'HƯỚNG DẪN SỬ DỤNG (USER MANUAL)',
    'Phần mềm Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh',
    [
      ['Đối tượng áp dụng', 'Chỉ huy đơn vị, Cán bộ huấn luyện / Quân y, Người xem báo cáo'],
      ['Phiên bản áp dụng', 'v1.0.0 — Tệp chạy độc lập QuanLyTheLuc-TSQCB.exe (Windows 64-bit)'],
      ['Mô hình triển khai', '1 Máy chủ nội bộ (LAN/Wi-Fi) + Nhiều máy trạm truy cập qua trình duyệt'],
    ]
  );

  pdf.h2('1. Cài đặt và Khởi chạy nhanh (Không cần công cụ ngoài)');
  pdf.para(
    'Phần mềm được đóng gói thành một tệp thực thi duy nhất (QuanLyTheLuc-TSQCB.exe), đã tích hợp sẵn máy chủ nội bộ, giao diện ứng dụng và hệ quản trị cơ sở dữ liệu SQLite. Người dùng không cần cài đặt Node.js hay bất kỳ phần mềm nào khác.'
  );
  pdf.bullet(
    'Bước 1',
    'Sao chép tệp QuanLyTheLuc-TSQCB.exe vào một thư mục cố định trên máy tính làm máy chủ (khuyến nghị đặt tại ổ D, ví dụ D:\\QuanLyTheLuc\\QuanLyTheLuc-TSQCB.exe; hạn chế đặt trong C:\\Program Files để tránh giới hạn quyền ghi dữ liệu).'
  );
  pdf.bullet(
    'Bước 2',
    'Nhấp đúp chuột vào QuanLyTheLuc-TSQCB.exe. Nếu Windows SmartScreen hiện cảnh báo, bấm "More info" -> "Run anyway". Nếu Windows Firewall hỏi quyền mạng, tích "Private networks" -> "Allow access".'
  );
  pdf.bullet(
    'Bước 3',
    'Hệ thống tự khởi động máy chủ nội bộ tại cổng 3000, tự tạo tệp dữ liệu data\\quanluc.db ngay cạnh tệp .exe và tự động mở cửa sổ phần mềm Desktop.'
  );
  pdf.callout(
    'Mẹo sử dụng hàng ngày',
    'Nhấp chuột phải vào QuanLyTheLuc-TSQCB.exe -> Send to -> Desktop (create shortcut) để tạo biểu tượng mở nhanh ngoài màn hình. Giữ cửa sổ dòng lệnh máy chủ luôn mở khi các máy khác trong mạng LAN đang kết nối; đóng cửa sổ này để tắt máy chủ an toàn khi hết giờ làm việc.'
  );

  pdf.h2('2. Thiết lập Tài khoản Chỉ huy lần đầu');
  pdf.para(
    'Lần đầu mở phần mềm trên máy chủ mới, màn hình "Thiết lập tài khoản Chỉ huy đơn vị" sẽ xuất hiện tự động:'
  );
  pdf.bullet('1. Thông tin đơn vị', 'Nhập tên Đơn vị cấp trên và Tên đơn vị quản lý (dùng làm tiêu đề báo cáo Excel và biên bản in A4).');
  pdf.bullet('2. Thông tin Chỉ huy', 'Nhập Quân hàm, Họ và tên, Tên đăng nhập (ví dụ: chihuy) và Mật khẩu (tối thiểu 6 ký tự).');
  pdf.bullet('3. Dữ liệu khởi tạo', 'Có thể tích chọn nạp sẵn dữ liệu mẫu Tiểu đoàn 1 để dùng thử ngay, hoặc bỏ chọn để bắt đầu nhập biên chế thực tế.');
  pdf.bullet('4. Hoàn tất', 'Bấm "Hoàn tất thiết lập và vào hệ thống". Từ các lần mở sau, hệ thống sẽ hiển thị màn hình đăng nhập bình thường.');

  pdf.h2('3. Chia sẻ dữ liệu trong cùng mạng LAN / Wi-Fi');
  pdf.bullet(
    'Trên máy chủ',
    'Đảm bảo QuanLyTheLuc-TSQCB.exe đang chạy. Xem địa chỉ IP nội bộ (dạng http://192.168.1.x:3000) hiển thị trên cửa sổ khởi chạy hoặc trong mục "LAN & Quản trị -> Mạng LAN & Desktop App".'
  );
  pdf.bullet(
    'Trên các máy trạm (Laptop, PC, Máy tính bảng cùng Wi-Fi/LAN)',
    'Mở trình duyệt Edge, Chrome hoặc Safari, gõ đúng địa chỉ IP ở trên rồi đăng nhập bằng tài khoản Cán bộ huấn luyện hoặc Người xem do Chỉ huy cấp.'
  );
  pdf.bullet(
    'Cài dạng Desktop App trên máy trạm',
    'Bấm nút "Cài Desktop App" trên thanh công cụ góc trên bên phải trình duyệt để ghim phần mềm thành cửa sổ độc lập ngoài Desktop.'
  );
  pdf.bullet(
    'Đồng bộ thời gian thực',
    'Khi Cán bộ nhập điểm ngoài thao trường, máy Chỉ huy và các máy khác trong mạng LAN sẽ tự động cập nhật ngay lập tức qua kênh WebSocket nội bộ.'
  );

  pdf.h2('4. Bảng phân quyền người dùng nội bộ');
  pdf.para(
    'Chỉ huy cấp phát và thu hồi tài khoản cho đơn vị tại mục "LAN & Quản trị -> Tài khoản phân quyền":'
  );
  pdf.table(
    ['Vai trò', 'Quyền hạn trong hệ thống'],
    [
      [
        'Chỉ huy',
        'Toàn quyền: cấu hình tên đơn vị, quản lý cơ cấu Đại đội/Trung đội, tạo & thu hồi tài khoản LAN, tùy chỉnh thang chuẩn QĐNDVN & thêm bài kiểm tra mới, nhập/sửa/xóa hồ sơ & điểm số, lập lịch thi, sổ sức khỏe, sao lưu & khôi phục JSON.',
      ],
      [
        'Cán bộ huấn luyện',
        'Quản lý hồ sơ quân nhân (trong Đại đội được phân công hoặc toàn đơn vị), nhập điểm nhanh, tạo/cập nhật lịch kiểm tra, ghi nhận sổ sức khỏe & miễn bài thi, xem phân tích và xuất báo cáo Excel/In.',
      ],
      [
        'Người xem',
        'Chế độ chỉ đọc: xem tổng quan chỉ huy, tra cứu danh sách quân nhân, xem bảng điểm, lịch thi, sổ sức khỏe, biểu đồ tiến bộ, bảng xếp hạng, xuất Excel và in biên bản A4. Không thể sửa hoặc xóa dữ liệu.',
      ],
    ],
    [125, 374]
  );

  pdf.h2('5. Hướng dẫn thao tác 7 phân hệ chức năng');

  pdf.h3('5.1. Tổng quan chỉ huy');
  pdf.para(
    'Chọn Đợt kiểm tra ở góc phải để theo dõi 4 chỉ số trọng tâm (Quân số, Tỷ lệ Đạt so với mốc ≥ 80%, Tỷ lệ Khá – Giỏi, Sức khỏe & Miễn giảm), biểu đồ cột xếp chồng so sánh kết quả giữa các Đại đội và danh sách quân nhân chưa đạt hoặc đang theo dõi y tế.'
  );

  pdf.h3('5.2. Hồ sơ quân nhân');
  pdf.para(
    'Lọc nhanh theo Đại đội, Trung đội, Nhóm tuổi, Tình trạng sức khỏe hoặc ô tìm kiếm. Bấm "Thêm quân nhân" để bổ sung quân số mới; bấm vào bất kỳ hàng nào trong bảng để mở ngăn chi tiết xem BMI, lịch sử các đợt kiểm tra và biểu đồ tiến bộ cá nhân.'
  );

  pdf.h3('5.3. Nhập điểm nhanh & Tự động xếp loại');
  pdf.para('Chọn Đợt kiểm tra, Đại đội và Trung đội cần chấm điểm, sau đó nhập trực tiếp thành tích vào từng ô:');
  pdf.bullet('Chạy 100m', 'Nhập số giây, ví dụ 13.4 hoặc 14.0.');
  pdf.bullet('Chạy 3000m vũ trang', 'Nhập theo định dạng phút:giây, ví dụ 12:45 hoặc 13:20.');
  pdf.bullet('Co tay xà đơn', 'Nhập số lần kéo đạt kỹ thuật, ví dụ 14.');
  pdf.bullet('Bơi quân sự 100m', 'Chọn Đạt hoặc Chưa đạt.');
  pdf.bullet(
    'Đánh dấu Miễn & Lưu',
    'Bấm chữ "Miễn" trong ô nếu quân nhân được miễn riêng môn đó (các trường hợp miễn trong Sổ sức khỏe đã được tự động đồng bộ). Sau khi nhập xong, bấm "Lưu bảng điểm" để ghi SQLite và đồng bộ LAN.'
  );

  pdf.h3('5.4. Lịch kiểm tra');
  pdf.para(
    'Bấm "Tạo đợt kiểm tra" để lên lịch các đợt kiểm tra Định kỳ, Tổng kiểm tra năm hoặc Đột xuất. Có thể đổi trực tiếp trạng thái đợt thi (Sắp diễn ra -> Đang kiểm tra -> Đã hoàn thành) ngay trên bảng danh sách.'
  );

  pdf.h3('5.5. Sổ sức khỏe');
  pdf.para(
    'Bấm "Ghi nhận tình trạng sức khỏe" để phân loại sức khỏe (Loại 1/2/3/Tạm miễn), nhập chẩn đoán chấn thương, tích chọn các bài thi tạm miễn và ngày dự kiến tái kiểm tra. Khi quân nhân bình phục, tạo bản ghi phục hồi về Loại 1 và bỏ tích các môn miễn.'
  );

  pdf.h3('5.6. Phân tích, Xếp hạng & Xuất báo cáo');
  pdf.para(
    'Theo dõi biểu đồ đường tiến bộ toàn đơn vị qua các đợt thi và bảng xếp hạng quân nhân tiêu biểu. Chọn Đợt kiểm tra và Đơn vị rồi bấm "Xuất Excel" để tải tệp .xlsx chuẩn tiếng Việt, hoặc bấm "In biên bản" để in khổ A4 ngang có đầy đủ quốc hiệu và phần chữ ký xác nhận.'
  );

  pdf.h3('5.7. LAN & Quản trị');
  pdf.para(
    'Quản lý địa chỉ truy cập LAN, danh sách thiết bị đang kết nối đồng bộ trực tiếp, tùy chỉnh thang điểm chuẩn QĐNDVN (hoặc thêm môn kiểm tra đặc thù), quản lý cơ cấu Đại đội/Trung đội, phân quyền tài khoản và sao lưu dữ liệu.'
  );

  pdf.h2('6. Sao lưu & Khôi phục dữ liệu');
  pdf.bullet(
    'Tệp cơ sở dữ liệu gốc',
    'Tự động lưu tại thư mục data\\quanluc.db nằm ngay cạnh tệp QuanLyTheLuc-TSQCB.exe.'
  );
  pdf.bullet(
    'Sao lưu định kỳ',
    'Đăng nhập quyền Chỉ huy -> LAN & Quản trị -> Sao lưu & Cài đặt -> bấm "Tải bản sao lưu JSON" và lưu vào USB dự phòng sau mỗi đợt kiểm tra.'
  );
  pdf.bullet(
    'Khôi phục sang máy chủ mới',
    'Chạy QuanLyTheLuc-TSQCB.exe trên máy mới -> thiết lập tài khoản Chỉ huy -> vào Sao lưu & Cài đặt -> bấm "Khôi phục từ tệp JSON" và chọn tệp sao lưu gần nhất.'
  );

  pdf.h2('7. Xử lý sự cố thường gặp');
  pdf.bullet(
    'Máy khác trong LAN không truy cập được địa chỉ IP',
    'Đảm bảo hai máy dùng chung mạng LAN/Wi-Fi (tắt AP Isolation trên router nếu có) và kiểm tra Windows Firewall trên máy chủ đã cho phép QuanLyTheLuc-TSQCB.exe ở mạng Private (cổng TCP 3000).'
  );
  pdf.bullet(
    'Quên mật khẩu Cán bộ / Người xem',
    'Chỉ huy vào mục Tài khoản phân quyền, thu hồi tài khoản cũ và tạo lại tài khoản mới.'
  );
  pdf.bullet(
    'Quên mật khẩu tài khoản Chỉ huy',
    'Tắt phần mềm trên máy chủ, mở Command Prompt tại thư mục chứa tệp .exe và chạy 2 lệnh sau để đặt lại mật khẩu tạm thời (thay MatKhauMoi123 bằng mật khẩu mong muốn):'
  );
  pdf.codeBlock(['set ADMIN_INITIAL_PASSWORD=MatKhauMoi123', 'QuanLyTheLuc-TSQCB.exe']);
  pdf.bullet(
    'Cổng 3000 bị phần mềm khác chiếm dụng',
    'Mở Command Prompt trong thư mục chứa tệp .exe và chạy trên cổng khác (ví dụ 3005):'
  );
  pdf.codeBlock(['set PORT=3005', 'QuanLyTheLuc-TSQCB.exe']);

  await pdf.finalize();
  console.log('Generated:', outPath);
}

async function main() {
  fs.mkdirSync(RELEASE_DIR, {recursive: true});
  await generateReleaseNotesPdf();
  await generateUserManualPdf();
}

main().catch((err) => {
  console.error('Failed to generate PDFs:', err);
  process.exit(1);
});
