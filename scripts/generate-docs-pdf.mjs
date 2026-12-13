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

function stripInlineMd(str) {
  return str
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\\\|/g, '|')
    .trim();
}

function parseInlineRuns(text) {
  const runs = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let m;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > lastIndex) {
      runs.push({text: text.slice(lastIndex, m.index), style: 'regular'});
    }
    const token = m[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push({text: token.slice(2, -2), style: 'bold'});
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push({text: token.slice(1, -1), style: 'mono'});
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push({text: token.slice(1, -1), style: 'regular'});
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    runs.push({text: text.slice(lastIndex), style: 'regular'});
  }
  return runs.length > 0 ? runs : [{text, style: 'regular'}];
}

function renderRichText(doc, text, x, y, opts) {
  const {width, fontSize = 9.2, lineGap = 2.6, defaultColor = COLORS.ink} = opts;
  const runs = parseInlineRuns(text);
  doc.x = x;
  doc.y = y;
  runs.forEach((run, idx) => {
    const isLast = idx === runs.length - 1;
    if (run.style === 'bold') {
      doc.font('Bold').fontSize(fontSize).fillColor(defaultColor);
    } else if (run.style === 'mono') {
      doc.font('Mono').fontSize(Math.max(8, fontSize - 0.6)).fillColor(COLORS.crimsonDark);
    } else {
      doc.font('Regular').fontSize(fontSize).fillColor(defaultColor);
    }
    doc.text(run.text, idx === 0 ? x : undefined, idx === 0 ? y : undefined, {
      width,
      lineGap,
      continued: !isLast,
    });
  });
}

function createPdfBuilder(outPath, docTitle, docSubtitle, metaLines) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: {top: 48, bottom: 54, left: 44, right: 44},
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
  const bannerHeight = 94;
  doc.rect(0, 0, pageWidth, bannerHeight).fill(COLORS.crimson);
  doc.rect(0, bannerHeight, pageWidth, 4).fill(COLORS.goldAccent);

  if (fs.existsSync(LOGO_PATH)) {
    doc.save();
    doc.circle(left + 28, 47, 27).fill(COLORS.white);
    doc.circle(left + 28, 47, 26).clip();
    doc.image(LOGO_PATH, left + 2, 21, {width: 52, height: 52});
    doc.restore();
  }

  doc
    .font('Bold')
    .fontSize(17)
    .fillColor(COLORS.white)
    .text('TRƯỜNG SĨ QUAN CÔNG BINH', left + 68, 20, {lineBreak: false});

  doc
    .font('Bold')
    .fontSize(8.8)
    .fillColor(COLORS.goldAccent)
    .text('KỶ LUẬT - CHÍNH QUY - TINH NHUỆ - HIỆN ĐẠI', left + 68, 44, {lineBreak: false});

  doc
    .font('Regular')
    .fontSize(8)
    .fillColor('#F7E8D0')
    .text(
      '229B Bạch Đằng, Phường Thủ Dầu Một, TP. Hồ Chí Minh  ·  ĐT: (0274) 3859 632',
      left + 68,
      62,
      {lineBreak: false}
    );

  // Document Title Block
  doc.y = bannerHeight + 22;
  doc.font('Bold').fontSize(16.5).fillColor(COLORS.crimson).text(docTitle, left, doc.y, {
    width: contentWidth,
  });

  if (docSubtitle) {
    doc.moveDown(0.2);
    doc.font('Regular').fontSize(10).fillColor(COLORS.muted).text(docSubtitle, {
      width: contentWidth,
    });
  }

  if (metaLines.length > 0) {
    doc.moveDown(0.6);
    const metaY = doc.y;
    let totalMetaH = 14;
    const measured = metaLines.map(([label, value]) => {
      doc.font('Regular').fontSize(8.8);
      const h = doc.heightOfString(`${label}: ${value}`, {width: contentWidth - 24, lineGap: 2});
      totalMetaH += Math.max(14, h + 3);
      return {label, value, h: Math.max(14, h + 3)};
    });

    doc
      .roundedRect(left, metaY, contentWidth, totalMetaH, 4)
      .fillAndStroke(COLORS.goldSoft, COLORS.goldBorder);

    let curY = metaY + 8;
    for (const item of measured) {
      doc
        .font('Bold')
        .fontSize(8.8)
        .fillColor(COLORS.ink)
        .text(`${item.label}: `, left + 12, curY, {
          continued: true,
          width: contentWidth - 24,
          lineGap: 2,
        });
      doc.font('Regular').fillColor(COLORS.muted).text(item.value);
      curY += item.h;
    }
    doc.y = metaY + totalMetaH + 14;
  }

  function ensureSpace(minHeight = 56) {
    if (doc.y + minHeight > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      doc.y = doc.page.margins.top;
    }
  }

  function h2(text) {
    ensureSpace(52);
    doc.moveDown(0.45);
    const y = doc.y;
    doc.font('Bold').fontSize(12).fillColor(COLORS.crimson).text(stripInlineMd(text), left, y, {
      width: contentWidth,
    });
    const lineY = doc.y + 3;
    doc
      .moveTo(left, lineY)
      .lineTo(left + contentWidth, lineY)
      .lineWidth(0.8)
      .strokeColor(COLORS.goldBorder)
      .stroke();
    doc.y = lineY + 7;
  }

  function h3(text) {
    ensureSpace(36);
    doc.moveDown(0.3);
    doc.font('Bold').fontSize(10.2).fillColor(COLORS.ink).text(stripInlineMd(text), left, doc.y, {
      width: contentWidth,
    });
    doc.moveDown(0.18);
  }

  function para(text) {
    doc.font('Regular').fontSize(9.2);
    const estH = doc.heightOfString(stripInlineMd(text), {width: contentWidth, lineGap: 2.6});
    ensureSpace(Math.min(estH + 8, 90));
    renderRichText(doc, text, left, doc.y, {width: contentWidth, fontSize: 9.2, lineGap: 2.6});
    doc.moveDown(0.3);
  }

  function bullet(marker, text, indent = 0) {
    const xStart = left + indent;
    const textX = xStart + (marker.length > 2 ? 20 : 14);
    const w = contentWidth - (textX - left);
    doc.font('Regular').fontSize(9.1);
    const estH = doc.heightOfString(stripInlineMd(text), {width: w, lineGap: 2.4});
    ensureSpace(Math.min(estH + 8, 70));
    const y = doc.y;
    doc.font('Bold').fontSize(9.1).fillColor(COLORS.crimson).text(marker, xStart + 2, y, {
      lineBreak: false,
    });
    renderRichText(doc, text, textX, y, {width: w, fontSize: 9.1, lineGap: 2.4});
    doc.moveDown(0.22);
  }

  function codeBlock(lines) {
    const lineH = 12.2;
    const height = lines.length * lineH + 14;
    ensureSpace(Math.min(height + 10, 140));
    if (doc.y + height > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      doc.y = doc.page.margins.top;
    }
    const y = doc.y;
    doc
      .roundedRect(left + 4, y, contentWidth - 8, height, 4)
      .fillAndStroke(COLORS.goldBg, COLORS.goldBorder);
    doc.font('Mono').fontSize(7.6).fillColor(COLORS.ink);
    let cy = y + 7;
    for (const line of lines) {
      doc.text(line, left + 12, cy, {width: contentWidth - 24, lineBreak: false});
      cy += lineH;
    }
    doc.y = y + height + 8;
  }

  function callout(bodyText) {
    const clean = stripInlineMd(bodyText);
    doc.font('Regular').fontSize(8.9);
    const textHeight = doc.heightOfString(clean, {width: contentWidth - 24, lineGap: 2.4});
    const boxH = textHeight + 16;
    ensureSpace(boxH + 8);
    const y = doc.y;
    doc
      .roundedRect(left, y, contentWidth, boxH, 4)
      .fillAndStroke(COLORS.goldSoft, COLORS.goldBorder);
    renderRichText(doc, bodyText, left + 12, y + 8, {
      width: contentWidth - 24,
      fontSize: 8.9,
      lineGap: 2.4,
    });
    doc.y = y + boxH + 8;
  }

  function table(headers, rows) {
    const colCount = headers.length;
    if (colCount === 0) return;

    // Auto-calculate proportional column widths from header + content lengths
    const weights = headers.map((h, i) => {
      const hLen = stripInlineMd(h).length;
      const sampleMax = rows.reduce((max, r) => {
        const len = stripInlineMd(r[i] || '').length;
        return Math.max(max, Math.min(len, 58));
      }, 0);
      const base = Math.max(hLen * 1.15, sampleMax * 0.72, 6);
      // Keep STT / Mã / Đơn vị columns compact
      if (hLen <= 6 && sampleMax <= 10) return Math.min(base, 9);
      return base;
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    const colWidths = weights.map((w) => (w / totalW) * contentWidth);

    const padX = 5.5;
    const padY = 5;
    const fontSize = colCount >= 6 ? 7.8 : 8.4;

    const drawHeader = (startY) => {
      doc.font('Bold').fontSize(fontSize);
      const hHeights = headers.map((h, i) =>
        doc.heightOfString(stripInlineMd(h), {width: Math.max(12, colWidths[i] - padX * 2), lineGap: 1.5})
      );
      const headerH = Math.max(...hHeights, 13) + padY * 2;
      let x = left;
      headers.forEach((h, i) => {
        doc.rect(x, startY, colWidths[i], headerH).fill(COLORS.crimson);
        doc
          .font('Bold')
          .fontSize(fontSize)
          .fillColor(COLORS.white)
          .text(stripInlineMd(h), x + padX, startY + padY, {
            width: Math.max(12, colWidths[i] - padX * 2),
            lineGap: 1.5,
          });
        x += colWidths[i];
      });
      return startY + headerH;
    };

    ensureSpace(58);
    let y = drawHeader(doc.y);

    rows.forEach((row, rIdx) => {
      doc.font('Regular').fontSize(fontSize);
      const cellHeights = headers.map((_, i) =>
        doc.heightOfString(stripInlineMd(row[i] || ''), {
          width: Math.max(12, colWidths[i] - padX * 2),
          lineGap: 1.8,
        })
      );
      const rowH = Math.max(...cellHeights, 12) + padY * 2;

      if (y + rowH > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        y = drawHeader(doc.page.margins.top);
      }

      const bg = rIdx % 2 === 1 ? COLORS.goldSoft : COLORS.white;
      let cx = left;
      headers.forEach((_, i) => {
        const cellText = stripInlineMd(row[i] || '');
        doc.rect(cx, y, colWidths[i], rowH).fillAndStroke(bg, COLORS.goldBorder);
        doc
          .font(i === 0 ? 'Bold' : 'Regular')
          .fontSize(fontSize)
          .fillColor(COLORS.ink)
          .text(cellText, cx + padX, y + padY, {
            width: Math.max(12, colWidths[i] - padX * 2),
            lineGap: 1.8,
          });
        cx += colWidths[i];
      });
      y += rowH;
    });

    doc.y = y + 9;
  }

  function finalize() {
    return new Promise((resolve, reject) => {
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const prevBottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;

        const footerY = doc.page.height - 32;
        doc
          .moveTo(left, footerY - 6)
          .lineTo(left + contentWidth, footerY - 6)
          .lineWidth(0.5)
          .strokeColor(COLORS.goldBorder)
          .stroke();

        doc.font('Regular').fontSize(7.8).fillColor(COLORS.muted);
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

  return {h2, h3, para, bullet, codeBlock, callout, table, finalize};
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

async function renderMarkdownToPdf(mdPath, pdfPath, fallbackTitle, subtitle) {
  const raw = fs.readFileSync(mdPath, 'utf8').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');

  let title = fallbackTitle;
  const metaLines = [];
  let startIdx = 0;

  // Parse leading H1 and leading metadata bullets before first ---
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith('# ')) {
      title = line.slice(2).trim();
      startIdx = i + 1;
      continue;
    }
    if (line.startsWith('- **') && line.includes(':**')) {
      const m = line.match(/^- \*\*(.+?):\*\*\s*(.+)$/);
      if (m) {
        metaLines.push([m[1].trim(), stripInlineMd(m[2])]);
        startIdx = i + 1;
        continue;
      }
    }
    if (line === '---') {
      startIdx = i + 1;
      break;
    }
    break;
  }

  const pdf = createPdfBuilder(pdfPath, title, subtitle, metaLines);

  let i = startIdx;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line || line === '---') {
      i++;
      continue;
    }

    // Fenced code block
    if (line.startsWith('```')) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      pdf.codeBlock(codeLines);
      continue;
    }

    // Markdown table
    if (line.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const headers = splitTableRow(line);
      i += 2; // skip header & separator
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      pdf.table(headers, rows);
      continue;
    }

    // Blockquote
    if (line.startsWith('>')) {
      const quoteParts = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteParts.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      pdf.callout(quoteParts.join(' '));
      continue;
    }

    // Headings
    if (line.startsWith('## ')) {
      pdf.h2(line.slice(3).trim());
      i++;
      continue;
    }
    if (line.startsWith('### ')) {
      pdf.h3(line.slice(4).trim());
      i++;
      continue;
    }

    // Bullet item (supports nested indent)
    const bulletMatch = rawLine.match(/^(\s*)[-*]\s+(.+)$/);
    if (bulletMatch) {
      const indentSpaces = bulletMatch[1].length;
      pdf.bullet('•', bulletMatch[2].trim(), indentSpaces >= 2 ? 12 : 0);
      i++;
      continue;
    }

    // Numbered list item
    const numMatch = rawLine.match(/^(\s*)(\d+\.)\s+(.+)$/);
    if (numMatch) {
      const indentSpaces = numMatch[1].length;
      pdf.bullet(numMatch[2], numMatch[3].trim(), indentSpaces >= 2 ? 12 : 0);
      i++;
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const paraLines = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('|') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^(\s*)[-*]\s+/.test(lines[i]) &&
      !/^(\s*)\d+\.\s+/.test(lines[i]) &&
      lines[i].trim() !== '---'
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    pdf.para(paraLines.join(' '));
  }

  await pdf.finalize();
  console.log('Generated PDF:', pdfPath);
}

async function main() {
  fs.mkdirSync(RELEASE_DIR, {recursive: true});
  await renderMarkdownToPdf(
    path.join(RELEASE_DIR, 'RELEASE_NOTES.md'),
    path.join(RELEASE_DIR, 'RELEASE_NOTES.pdf'),
    'GHI CHÚ PHÁT HÀNH (RELEASE NOTES) — v1.0.0',
    'Phần mềm Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh'
  );
  await renderMarkdownToPdf(
    path.join(RELEASE_DIR, 'USER_MANUAL.md'),
    path.join(RELEASE_DIR, 'USER_MANUAL.pdf'),
    'HƯỚNG DẪN SỬ DỤNG (USER MANUAL) — v1.0.0',
    'Hướng dẫn chi tiết 7 phân hệ và bảng giải thích đầy đủ chức năng, ký hiệu, quy ước chấm điểm'
  );
  await renderMarkdownToPdf(
    path.join(RELEASE_DIR, 'THUYET_MINH_UNG_DUNG.md'),
    path.join(RELEASE_DIR, 'THUYET_MINH_UNG_DUNG.pdf'),
    'BẢN THUYẾT MINH KỸ THUẬT ỨNG DỤNG — v1.0.0',
    'Tài liệu kỹ thuật đầy đủ từ Phân tích Yêu cầu -> Thiết kế -> Cài đặt Mã nguồn -> Kiểm thử & Phát hành'
  );
}

main().catch((err) => {
  console.error('Failed to generate PDFs:', err);
  process.exit(1);
});
