import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

const ROOT = process.cwd();
const RELEASE_DIR = path.join(ROOT, 'release');
const LOGO_PATH = path.join(ROOT, 'public', 'assets', 'aistudio', 'image_703b6c36.png');

// Verified full-Vietnamese Unicode fonts installed in system
const FONTS = {
  SansReg: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  SansBold: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  SansItalic: '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf',
  SansBoldItalic: '/usr/share/fonts/truetype/noto/NotoSans-BoldItalic.ttf',
  SerifReg: '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf',
  SerifBold: '/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf',
  SerifItalic: '/usr/share/fonts/truetype/noto/NotoSerif-Italic.ttf',
  MonoReg: '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf',
  MonoBold: '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf',
  FallbackReg: '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  FallbackBold: '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
};

// Official Trường Sĩ quan Công binh Academic & Military Palette
const COLORS = {
  crimson: '#7C1D1B',
  crimsonDark: '#5B1312',
  crimsonSoft: '#F9F0EE',
  goldAccent: '#D4AF37',
  goldLight: '#F5D67B',
  parchment: '#FAF6EC',
  codeBg: '#F3EFE6',
  codeBorder: '#DED3BC',
  border: '#DDD0B1',
  borderLight: '#ECE3CE',
  ink: '#221814',
  body: '#2C211C',
  muted: '#665347',
  white: '#FFFFFF',
};

function cleanNfc(str) {
  return String(str ?? '').normalize('NFC');
}

function stripInlineMd(str) {
  return cleanNfc(str)
    .replace(/\*\*`([^`]+)`\*\*/g, '$1')
    .replace(/`\*\*([^*]+)\*\*`/g, '$1')
    .replace(/\*\*\*(.+?)\*\*\*/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\\\|/g, '|')
    .trim();
}

/**
 * Parse inline Markdown into styled segments without losing nesting like **`Sáng | Tối`**.
 */
function parseInlineRuns(rawText) {
  const text = cleanNfc(rawText).replace(/\\\|/g, '|');
  const runs = [];
  const regex = /(\*\*`[^`]+`\*\*|`\*\*[^*]+\*\*`|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push({text: text.slice(lastIndex, match.index), style: 'regular'});
    }
    const token = match[0];
    if (token.startsWith('**`') && token.endsWith('`**')) {
      runs.push({text: token.slice(3, -3), style: 'codeBold'});
    } else if (token.startsWith('`**') && token.endsWith('**`')) {
      runs.push({text: token.slice(3, -3), style: 'codeBold'});
    } else if (token.startsWith('***') && token.endsWith('***')) {
      runs.push({text: token.slice(3, -3), style: 'boldItalic'});
    } else if (token.startsWith('**') && token.endsWith('**')) {
      // Strip any inner stray backticks inside bold spans
      const inner = token.slice(2, -2);
      if (inner.includes('`')) {
        const subParts = inner.split(/(`[^`]+`)/g).filter(Boolean);
        for (const sp of subParts) {
          if (sp.startsWith('`') && sp.endsWith('`')) {
            runs.push({text: sp.slice(1, -1), style: 'codeBold'});
          } else {
            runs.push({text: sp, style: 'bold'});
          }
        }
      } else {
        runs.push({text: inner, style: 'bold'});
      }
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push({text: token.slice(1, -1), style: 'code'});
    } else if (token.startsWith('*') && token.endsWith('*')) {
      const inner = token.slice(1, -1);
      if (inner.includes('`')) {
        const subParts = inner.split(/(`[^`]+`)/g).filter(Boolean);
        for (const sp of subParts) {
          if (sp.startsWith('`') && sp.endsWith('`')) {
            runs.push({text: sp.slice(1, -1), style: 'code'});
          } else {
            runs.push({text: sp, style: 'italic'});
          }
        }
      } else {
        runs.push({text: inner, style: 'italic'});
      }
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    runs.push({text: text.slice(lastIndex), style: 'regular'});
  }
  return runs.length > 0 ? runs : [{text, style: 'regular'}];
}

function createFontHelper(doc) {
  const fontObjs = {};
  for (const [name, filePath] of Object.entries(FONTS)) {
    doc.registerFont(name, filePath);
    doc.font(name);
    fontObjs[name] = doc._font.font;
  }

  function hasGlyph(fontName, cp) {
    return fontObjs[fontName].hasGlyphForCodePoint(cp);
  }

  /**
   * Split text into sub-runs switching cleanly to FallbackReg/FallbackBold
   * only for characters missing in NotoSans/NotoSerif (e.g., → ← ≥ ≤).
   */
  function splitForGlyphFallback(text, primaryFont, isBold = false) {
    const fallback = isBold ? 'FallbackBold' : 'FallbackReg';
    const out = [];
    let curFont = primaryFont;
    let buf = '';

    for (const ch of text) {
      const cp = ch.codePointAt(0);
      const useFont = cp <= 127 || hasGlyph(primaryFont, cp) ? primaryFont : fallback;
      if (useFont !== curFont) {
        if (buf) out.push({text: buf, font: curFont});
        curFont = useFont;
        buf = ch;
      } else {
        buf += ch;
      }
    }
    if (buf) out.push({text: buf, font: curFont});
    return out;
  }

  function measureSegment(text, primaryFont, fontSize, isBold = false) {
    const parts = splitForGlyphFallback(text, primaryFont, isBold);
    let width = 0;
    for (const part of parts) {
      doc.font(part.font).fontSize(fontSize);
      width += doc.widthOfString(part.text);
    }
    return width;
  }

  function drawSegment(text, x, y, primaryFont, fontSize, color, isBold = false) {
    const parts = splitForGlyphFallback(text, primaryFont, isBold);
    let cx = x;
    for (const part of parts) {
      doc.font(part.font).fontSize(fontSize).fillColor(color);
      doc.text(part.text, cx, y, {lineBreak: false});
      cx += doc.widthOfString(part.text);
    }
    return cx;
  }

  function resolveStyleSpec(style, baseFontSize, defaultColor, baseBold = false) {
    if (style === 'code') {
      return {
        font: 'MonoReg',
        size: Math.max(7.2, baseFontSize - 0.8),
        color: COLORS.crimsonDark,
        isBold: false,
        isCode: true,
      };
    }
    if (style === 'codeBold') {
      return {
        font: 'MonoBold',
        size: Math.max(7.2, baseFontSize - 0.8),
        color: COLORS.crimsonDark,
        isBold: true,
        isCode: true,
      };
    }
    if (style === 'bold') {
      return {
        font: 'SansBold',
        size: baseFontSize,
        color: defaultColor,
        isBold: true,
        isCode: false,
      };
    }
    if (style === 'italic') {
      return {
        font: baseBold ? 'SansBoldItalic' : 'SansItalic',
        size: baseFontSize,
        color: defaultColor,
        isBold: baseBold,
        isCode: false,
      };
    }
    if (style === 'boldItalic') {
      return {
        font: 'SansBoldItalic',
        size: baseFontSize,
        color: defaultColor,
        isBold: true,
        isCode: false,
      };
    }
    return {
      font: baseBold ? 'SansBold' : 'SansReg',
      size: baseFontSize,
      color: defaultColor,
      isBold: baseBold,
      isCode: false,
    };
  }

  /**
   * Custom greedy word-level rich-text line wrapper.
   * Eliminates pdfkit's buggy continued:true line breaks across font switches.
   */
  function layoutRichText(rawText, maxWidth, opts = {}) {
    const {fontSize = 9.5, defaultColor = COLORS.body, baseBold = false} = opts;
    const runs = parseInlineRuns(rawText);

    // Tokenize runs into atomic drawable pieces (words + spaces)
    const tokens = [];
    for (const run of runs) {
      const spec = resolveStyleSpec(run.style, fontSize, defaultColor, baseBold);
      if (spec.isCode) {
        // Keep short inline code intact as a single pill; break only if wider than maxWidth
        const rawW = measureSegment(run.text, spec.font, spec.size, spec.isBold);
        const pad = 2.6;
        if (rawW + pad * 2 <= maxWidth) {
          tokens.push({
            text: run.text,
            spec,
            width: rawW + pad * 2,
            innerWidth: rawW,
            pad,
            isSpace: false,
          });
        } else {
          // Split long code token by spaces or slashes
          const pieces = run.text.split(/(\s+|\/|\\|\|)/g).filter(Boolean);
          for (const p of pieces) {
            const pw = measureSegment(p, spec.font, spec.size, spec.isBold);
            const isSp = /^\s+$/.test(p);
            tokens.push({
              text: p,
              spec,
              width: isSp ? pw : pw + 1.4,
              innerWidth: pw,
              pad: isSp ? 0 : 0.7,
              isSpace: isSp,
            });
          }
        }
      } else {
        const pieces = run.text.split(/(\s+)/g).filter(Boolean);
        for (const p of pieces) {
          const isSp = /^\s+$/.test(p);
          const pw = measureSegment(p, spec.font, spec.size, spec.isBold);
          tokens.push({
            text: p,
            spec,
            width: pw,
            innerWidth: pw,
            pad: 0,
            isSpace: isSp,
          });
        }
      }
    }

    // Hard-break any single non-space token wider than maxWidth
    const safeTokens = [];
    for (const tok of tokens) {
      if (!tok.isSpace && tok.width > maxWidth) {
        let chunk = '';
        let chunkW = 0;
        for (const ch of tok.text) {
          const cw = measureSegment(ch, tok.spec.font, tok.spec.size, tok.spec.isBold);
          if (chunk && chunkW + cw > maxWidth - 2) {
            safeTokens.push({
              text: chunk,
              spec: tok.spec,
              width: chunkW,
              innerWidth: chunkW,
              pad: 0,
              isSpace: false,
            });
            chunk = ch;
            chunkW = cw;
          } else {
            chunk += ch;
            chunkW += cw;
          }
        }
        if (chunk) {
          safeTokens.push({
            text: chunk,
            spec: tok.spec,
            width: chunkW,
            innerWidth: chunkW,
            pad: 0,
            isSpace: false,
          });
        }
      } else {
        safeTokens.push(tok);
      }
    }

    // Group contiguous non-space tokens so opening/closing punctuation like "(" + `code` + ")" stay glued
    const groups = [];
    let curGroup = [];
    let curGroupW = 0;
    for (const tok of safeTokens) {
      if (tok.isSpace) {
        if (curGroup.length > 0) {
          groups.push({tokens: curGroup, width: curGroupW, isSpace: false});
          curGroup = [];
          curGroupW = 0;
        }
        groups.push({tokens: [tok], width: tok.width, isSpace: true});
      } else {
        // Only split a glued group if the combined group itself exceeds maxWidth
        if (curGroup.length > 0 && curGroupW + tok.width > maxWidth) {
          groups.push({tokens: curGroup, width: curGroupW, isSpace: false});
          curGroup = [tok];
          curGroupW = tok.width;
        } else {
          curGroup.push(tok);
          curGroupW += tok.width;
        }
      }
    }
    if (curGroup.length > 0) {
      groups.push({tokens: curGroup, width: curGroupW, isSpace: false});
    }

    // Pack atomic groups into lines cleanly
    const lines = [];
    let curLine = [];
    let curW = 0;

    for (const grp of groups) {
      if (grp.isSpace && curLine.length === 0) continue; // No leading whitespace on new line

      if (curLine.length > 0 && curW + grp.width > maxWidth + 0.25) {
        while (curLine.length > 0 && curLine[curLine.length - 1].isSpace) {
          curW -= curLine.pop().width;
        }
        if (curLine.length > 0) {
          lines.push({tokens: curLine, width: curW});
        }
        curLine = [];
        curW = 0;
        if (grp.isSpace) continue;
      }

      for (const t of grp.tokens) {
        curLine.push(t);
      }
      curW += grp.width;
    }

    while (curLine.length > 0 && curLine[curLine.length - 1].isSpace) {
      curW -= curLine.pop().width;
    }
    if (curLine.length > 0) {
      lines.push({tokens: curLine, width: curW});
    }

    return lines;
  }

  function drawRichLine(line, x, y, maxWidth, opts = {}) {
    const {align = 'left', fontSize = 9.5} = opts;
    let startX = x;
    if (align === 'center') {
      startX = x + Math.max(0, (maxWidth - line.width) / 2);
    } else if (align === 'right') {
      startX = x + Math.max(0, maxWidth - line.width);
    }

    let cx = startX;
    for (const tok of line.tokens) {
      if (tok.spec.isCode && !tok.isSpace) {
        const pillH = fontSize + 2.8;
        const pillY = y - 0.6;
        doc
          .save()
          .roundedRect(cx, pillY, tok.width, pillH, 2)
          .fillAndStroke(COLORS.codeBg, COLORS.codeBorder)
          .restore();
        const baselineShift = (fontSize - tok.spec.size) * 0.55;
        drawSegment(
          tok.text,
          cx + tok.pad,
          y + baselineShift,
          tok.spec.font,
          tok.spec.size,
          tok.spec.color,
          tok.spec.isBold
        );
        cx += tok.width;
      } else {
        drawSegment(
          tok.text,
          cx,
          y,
          tok.spec.font,
          tok.spec.size,
          tok.spec.color,
          tok.spec.isBold
        );
        cx += tok.width;
      }
    }
  }

  return {
    measureSegment,
    drawSegment,
    layoutRichText,
    drawRichLine,
  };
}

/**
 * Create an academic/production-standard PDF builder with optional Cover Page + Auto TOC.
 */
function createAcademicPdfBuilder(config) {
  const {
    outPath,
    docTitle,
    shortTitle,
    docSubtitle,
    classification,
    metaLines,
    useCoverAndToc = false,
    tocPagesReserved = 1,
  } = config;

  const doc = new PDFDocument({
    size: 'A4',
    margins: {top: 56, bottom: 54, left: 48, right: 48},
    bufferPages: true,
    info: {
      Title: docTitle,
      Author: 'Trường Sĩ quan Công binh',
      Subject: docSubtitle,
      Creator: 'Hệ thống Quản lý Thể lực Quân nhân — Trường Sĩ quan Công binh',
    },
  });

  const stream = fs.createWriteStream(outPath);
  doc.pipe(stream);

  const fh = createFontHelper(doc);
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const left = doc.page.margins.left;
  const right = doc.page.margins.right;
  const top = doc.page.margins.top;
  const bottom = doc.page.margins.bottom;
  const contentWidth = pageWidth - left - right;

  const tocEntries = [];
  let currentPageIndex = 0; // 0-based physical page index
  let tocStartPageIndex = -1;

  function addContentPage() {
    doc.addPage();
    currentPageIndex++;
    doc.y = top;
  }

  function ensureSpace(neededHeight) {
    if (doc.y + neededHeight > pageHeight - bottom) {
      addContentPage();
      return true;
    }
    return false;
  }

  // ==================== COVER PAGE OR EXECUTIVE MASTHEAD ====================
  if (useCoverAndToc) {
    // Formal Vietnamese Academy & Military Cover Page (Page 1)
    // Subtle outer institutional border frame
    doc
      .save()
      .rect(24, 24, pageWidth - 48, pageHeight - 48)
      .lineWidth(1.2)
      .strokeColor(COLORS.crimson)
      .stroke();
    doc
      .rect(28, 28, pageWidth - 56, pageHeight - 56)
      .lineWidth(0.45)
      .strokeColor(COLORS.goldAccent)
      .stroke()
      .restore();

    // Formal Dual Top Header (Left: School, Right: National Motto)
    const headerY = 48;
    const leftColW = 220;
    const rightColX = pageWidth - right - 245;

    doc.font('SerifReg').fontSize(9.5).fillColor(COLORS.muted);
    doc.text('BỘ QUỐC PHÒNG', left, headerY, {width: leftColW, align: 'center'});
    doc.font('SerifBold').fontSize(10.5).fillColor(COLORS.crimson);
    doc.text('TRƯỜNG SĨ QUAN CÔNG BINH', left, headerY + 14, {width: leftColW, align: 'center'});
    doc
      .moveTo(left + 58, headerY + 31)
      .lineTo(left + leftColW - 58, headerY + 31)
      .lineWidth(0.8)
      .strokeColor(COLORS.crimson)
      .stroke();

    doc.font('SerifBold').fontSize(9.5).fillColor(COLORS.ink);
    doc.text('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', rightColX, headerY, {
      width: 245,
      align: 'center',
    });
    doc.font('SerifBold').fontSize(9.5).fillColor(COLORS.ink);
    doc.text('Độc lập – Tự do – Hạnh phúc', rightColX, headerY + 14, {
      width: 245,
      align: 'center',
    });
    doc
      .moveTo(rightColX + 60, headerY + 31)
      .lineTo(rightColX + 185, headerY + 31)
      .lineWidth(0.8)
      .strokeColor(COLORS.ink)
      .stroke();

    // Centered Official School Emblem
    const emblemCenterY = 166;
    if (fs.existsSync(LOGO_PATH)) {
      doc.save();
      doc.circle(pageWidth / 2, emblemCenterY, 50).fillAndStroke(COLORS.white, COLORS.goldAccent);
      doc.circle(pageWidth / 2, emblemCenterY, 46).lineWidth(1.2).strokeColor(COLORS.crimson).stroke();
      doc.circle(pageWidth / 2, emblemCenterY, 44).clip();
      doc.image(LOGO_PATH, pageWidth / 2 - 44, emblemCenterY - 44, {width: 88, height: 88});
      doc.restore();
    }

    // Motto Strip
    doc.font('SansBold').fontSize(9).fillColor(COLORS.crimson);
    doc.text('KỶ LUẬT – CHÍNH QUY – TINH NHUỆ – HIỆN ĐẠI', left, 228, {
      width: contentWidth,
      align: 'center',
      characterSpacing: 0.6,
    });

    // Classification Ribbon
    const ribbonY = 266;
    doc
      .save()
      .roundedRect(left + 88, ribbonY, contentWidth - 176, 24, 3)
      .fill(COLORS.crimson)
      .restore();
    doc.font('SansBold').fontSize(8.8).fillColor(COLORS.goldLight);
    doc.text(classification || 'TÀI LIỆU CHÍNH THỨC — PHIÊN BẢN v1.0.0', left + 88, ribbonY + 6.5, {
      width: contentWidth - 176,
      align: 'center',
      characterSpacing: 0.4,
    });

    // Main Cover Title
    const titleY = 312;
    doc.font('SerifBold').fontSize(22).fillColor(COLORS.crimsonDark);
    doc.text(cleanNfc(docTitle), left + 10, titleY, {
      width: contentWidth - 20,
      align: 'center',
      lineGap: 5,
    });

    // Subtitle (rendered via rich-text layout for full glyph fallback on arrows → ← ≥ ≤)
    const subY = doc.y + 12;
    const subW = contentWidth - 44;
    const subLines = fh.layoutRichText(docSubtitle, subW, {
      fontSize: 10.6,
      defaultColor: COLORS.muted,
    });
    let sy = subY;
    for (const ln of subLines) {
      fh.drawRichLine(ln, left + 22, sy, subW, {align: 'center', fontSize: 10.6});
      sy += 16;
    }

    // Gold decorative divider
    const divY = sy + 14;
    doc
      .moveTo(pageWidth / 2 - 80, divY)
      .lineTo(pageWidth / 2 + 80, divY)
      .lineWidth(1.5)
      .strokeColor(COLORS.goldAccent)
      .stroke();

    // Formal Metadata Box on Cover
    if (metaLines.length > 0) {
      const boxY = Math.max(divY + 28, 468);
      const labelW = 132;
      const valW = contentWidth - labelW - 36;
      const rowLayouts = metaLines.map(([label, val]) => {
        const lines = fh.layoutRichText(val, valW, {fontSize: 9.2, defaultColor: COLORS.body});
        const h = Math.max(16, lines.length * 13.5 + 8);
        return {label: cleanNfc(label), lines, h};
      });
      const totalH = rowLayouts.reduce((s, r) => s + r.h, 0) + 16;

      doc
        .save()
        .roundedRect(left + 6, boxY, contentWidth - 12, totalH, 4)
        .fillAndStroke(COLORS.parchment, COLORS.border)
        .restore();

      let ry = boxY + 8;
      rowLayouts.forEach((row, idx) => {
        if (idx > 0) {
          doc
            .moveTo(left + 18, ry - 2)
            .lineTo(left + contentWidth - 18, ry - 2)
            .lineWidth(0.4)
            .strokeColor(COLORS.borderLight)
            .stroke();
        }
        doc.font('SansBold').fontSize(9.2).fillColor(COLORS.crimsonDark);
        doc.text(row.label, left + 18, ry + 3, {width: labelW - 8, lineBreak: false});
        let ly = ry + 3;
        for (const ln of row.lines) {
          fh.drawRichLine(ln, left + 18 + labelW, ly, valW, {fontSize: 9.2});
          ly += 13.5;
        }
        ry += row.h;
      });
    }

    // Bottom Publication Line on Cover
    doc.font('SansReg').fontSize(8.6).fillColor(COLORS.muted);
    doc.text(
      '229B Bạch Đằng, Phường Thủ Dầu Một, Thành phố Hồ Chí Minh  ·  Điện thoại: (0274) 3859 632',
      left,
      pageHeight - 92,
      {width: contentWidth, align: 'center'}
    );
    doc.font('SerifBold').fontSize(9.5).fillColor(COLORS.ink);
    doc.text('THỦ DẦU MỘT, TP. HỒ CHÍ MINH — THÁNG 12/2026', left, pageHeight - 72, {
      width: contentWidth,
      align: 'center',
      characterSpacing: 0.5,
    });

    // Reserve TOC page(s)
    tocStartPageIndex = 1;
    for (let t = 0; t < tocPagesReserved; t++) {
      addContentPage();
    }

    // Start actual body on the next page after TOC
    addContentPage();
  } else {
    // Compact Executive Masthead (for Release Notes)
    const bannerH = 92;
    doc.rect(0, 0, pageWidth, bannerH).fill(COLORS.crimson);
    doc.rect(0, bannerH, pageWidth, 3.5).fill(COLORS.goldAccent);

    if (fs.existsSync(LOGO_PATH)) {
      doc.save();
      doc.circle(left + 26, 46, 26).fill(COLORS.white);
      doc.circle(left + 26, 46, 24.5).clip();
      doc.image(LOGO_PATH, left + 1.5, 21.5, {width: 49, height: 49});
      doc.restore();
    }

    doc.font('SerifBold').fontSize(17.5).fillColor(COLORS.white);
    doc.text('TRƯỜNG SĨ QUAN CÔNG BINH', left + 64, 19, {lineBreak: false});
    doc.font('SansBold').fontSize(8.5).fillColor(COLORS.goldLight);
    doc.text('KỶ LUẬT – CHÍNH QUY – TINH NHUỆ – HIỆN ĐẠI', left + 64, 43, {
      lineBreak: false,
      characterSpacing: 0.4,
    });
    doc.font('SansReg').fontSize(8).fillColor('#F5E8D2');
    doc.text(
      '229B Bạch Đằng, Phường Thủ Dầu Một, TP. Hồ Chí Minh  ·  ĐT: (0274) 3859 632',
      left + 64,
      61,
      {lineBreak: false}
    );

    doc.y = bannerH + 20;
    doc.font('SerifBold').fontSize(16.5).fillColor(COLORS.crimsonDark);
    doc.text(cleanNfc(docTitle), left, doc.y, {width: contentWidth, lineGap: 3});

    if (docSubtitle) {
      doc.y += 4;
      const subLines = fh.layoutRichText(docSubtitle, contentWidth, {
        fontSize: 9.6,
        defaultColor: COLORS.muted,
      });
      for (const ln of subLines) {
        fh.drawRichLine(ln, left, doc.y, contentWidth, {align: 'left', fontSize: 9.6});
        doc.y += 14;
      }
    }

    if (metaLines.length > 0) {
      doc.y += 12;
      const boxY = doc.y;
      const labelW = 118;
      const valW = contentWidth - labelW - 24;
      const rows = metaLines.map(([label, val]) => {
        const lines = fh.layoutRichText(val, valW, {fontSize: 8.8, defaultColor: COLORS.body});
        const h = Math.max(15, lines.length * 12.8 + 5);
        return {label: cleanNfc(label), lines, h};
      });
      const totalH = rows.reduce((s, r) => s + r.h, 0) + 12;

      doc
        .save()
        .roundedRect(left, boxY, contentWidth, totalH, 4)
        .fillAndStroke(COLORS.parchment, COLORS.border)
        .restore();

      let ry = boxY + 6;
      rows.forEach((row) => {
        doc.font('SansBold').fontSize(8.8).fillColor(COLORS.crimsonDark);
        doc.text(`${row.label}:`, left + 12, ry + 2, {width: labelW - 6, lineBreak: false});
        let ly = ry + 2;
        for (const ln of row.lines) {
          fh.drawRichLine(ln, left + 12 + labelW, ly, valW, {fontSize: 8.8});
          ly += 12.8;
        }
        ry += row.h;
      });
      doc.y = boxY + totalH + 14;
    }
  }

  // ==================== BLOCK RENDERERS ====================

  function h2(text) {
    const clean = stripInlineMd(text);
    const titleLines = fh.layoutRichText(clean, contentWidth - 14, {
      fontSize: 12.2,
      defaultColor: COLORS.crimsonDark,
      baseBold: true,
    });
    const blockH = titleLines.length * 16.5 + 145; // keepWithNext (keeps H2 + immediate H3 + first lines together)
    ensureSpace(blockH);

    doc.y += doc.y > top + 8 ? 10 : 0;
    const startY = doc.y;

    // Crimson accent left bar
    const barH = titleLines.length * 16.5 + 2;
    doc.save().rect(left, startY + 1, 3.5, barH).fill(COLORS.crimson).restore();

    let ly = startY;
    for (const ln of titleLines) {
      fh.drawRichLine(ln, left + 11, ly, contentWidth - 14, {fontSize: 12.2});
      ly += 16.5;
    }

    const ruleY = ly + 3;
    doc
      .moveTo(left, ruleY)
      .lineTo(left + contentWidth, ruleY)
      .lineWidth(0.75)
      .strokeColor(COLORS.border)
      .stroke();

    tocEntries.push({level: 2, title: clean, page: currentPageIndex + 1});
    doc.y = ruleY + 9;
  }

  function h3(text) {
    const clean = stripInlineMd(text);
    const titleLines = fh.layoutRichText(clean, contentWidth, {
      fontSize: 10.4,
      defaultColor: COLORS.ink,
      baseBold: true,
    });
    ensureSpace(titleLines.length * 14.5 + 88); // keepWithNext (prevents orphaned H3 before tables/lists)

    doc.y += doc.y > top + 8 ? 7 : 0;
    let ly = doc.y;
    for (const ln of titleLines) {
      fh.drawRichLine(ln, left, ly, contentWidth, {fontSize: 10.4});
      ly += 14.5;
    }
    tocEntries.push({level: 3, title: clean, page: currentPageIndex + 1});
    doc.y = ly + 4;
  }

  function para(text) {
    const fontSize = 9.4;
    const lineH = 14.2;
    const lines = fh.layoutRichText(text, contentWidth, {fontSize, defaultColor: COLORS.body});
    if (lines.length === 0) return;

    ensureSpace(Math.min(lines.length, 3) * lineH + 4);

    for (const ln of lines) {
      if (doc.y + lineH > pageHeight - bottom) {
        addContentPage();
      }
      fh.drawRichLine(ln, left, doc.y, contentWidth, {fontSize});
      doc.y += lineH;
    }
    doc.y += 4.5;
  }

  function bullet(marker, text, indent = 0) {
    const fontSize = 9.3;
    const lineH = 13.8;
    const xStart = left + indent;
    const markerGap = marker.length > 2 ? 20 : 13;
    const textX = xStart + markerGap;
    const w = contentWidth - (textX - left);

    const lines = fh.layoutRichText(text, w, {fontSize, defaultColor: COLORS.body});
    if (lines.length === 0) return;

    const isLeadIn = stripInlineMd(text).endsWith(':');
    ensureSpace(Math.min(lines.length, 2) * lineH + (isLeadIn ? 48 : 4));

    lines.forEach((ln, idx) => {
      if (doc.y + lineH > pageHeight - bottom) {
        addContentPage();
      }
      if (idx === 0) {
        fh.drawSegment(marker, xStart + 1, doc.y, 'SansBold', fontSize, COLORS.crimson, true);
      }
      fh.drawRichLine(ln, textX, doc.y, w, {fontSize});
      doc.y += lineH;
    });
    doc.y += 2.6;
  }

  function callout(bodyText) {
    const fontSize = 9.0;
    const lineH = 13.6;
    const innerW = contentWidth - 26;
    const lines = fh.layoutRichText(bodyText, innerW, {fontSize, defaultColor: COLORS.body});
    const boxH = lines.length * lineH + 16;

    ensureSpace(boxH + 8);
    const y = doc.y;

    doc
      .save()
      .roundedRect(left, y, contentWidth, boxH, 3)
      .fillAndStroke(COLORS.parchment, COLORS.border)
      .rect(left, y, 3.5, boxH)
      .fill(COLORS.crimson)
      .restore();

    let ly = y + 8;
    for (const ln of lines) {
      fh.drawRichLine(ln, left + 14, ly, innerW, {fontSize});
      ly += lineH;
    }
    doc.y = y + boxH + 8;
  }

  function codeBlock(rawLines) {
    const lines = rawLines.map((l) => cleanNfc(l.replace(/\t/g, '  ')));
    // Auto-scale mono font size so wide ASCII diagrams fit cleanly without clipping
    let fontSize = 7.6;
    const innerW = contentWidth - 22;
    const maxRawW = Math.max(
      ...lines.map((l) => fh.measureSegment(l, 'MonoReg', fontSize, false)),
      1
    );
    if (maxRawW > innerW) {
      fontSize = Math.max(5.8, (fontSize * innerW) / maxRawW);
    }
    const lineH = fontSize * 1.48;
    const totalH = lines.length * lineH + 16;

    if (totalH <= pageHeight - top - bottom) {
      ensureSpace(totalH + 6);
    } else {
      ensureSpace(64);
    }

    // Render possibly multi-page code block cleanly
    let idx = 0;
    while (idx < lines.length) {
      const avail = pageHeight - bottom - doc.y - 16;
      const fitCount = Math.max(1, Math.floor(avail / lineH));
      const slice = lines.slice(idx, idx + fitCount);
      const chunkH = slice.length * lineH + 14;
      const y = doc.y;

      doc
        .save()
        .roundedRect(left, y, contentWidth, chunkH, 3)
        .fillAndStroke('#F7F5F0', COLORS.codeBorder)
        .restore();

      let cy = y + 7;
      for (const ln of slice) {
        fh.drawSegment(ln, left + 11, cy, 'MonoReg', fontSize, COLORS.ink, false);
        cy += lineH;
      }

      doc.y = y + chunkH + 8;
      idx += slice.length;
      if (idx < lines.length) {
        addContentPage();
      }
    }
  }

  function table(headers, alignments, rows) {
    const colCount = headers.length;
    if (colCount === 0) return;

    const fontSize = colCount >= 6 ? 7.8 : 8.5;
    const lineH = fontSize * 1.42;
    const padX = colCount >= 6 ? 4.5 : 6.5;
    const padY = 5.5;

    // Intelligent column width sizing: prevents awkward mid-word splits on filenames/codes
    const colSpecs = headers.map((h, i) => {
      const hClean = stripInlineMd(h);
      const hW = fh.measureSegment(hClean, 'SansBold', fontSize, true) + padX * 2 + 4;
      let maxTokenW = 0;
      let avgLen = 0;
      let maxLen = hClean.length;

      for (const r of rows) {
        const rawCell = String(r[i] || '');
        const cellClean = stripInlineMd(rawCell);
        maxLen = Math.max(maxLen, cellClean.length);
        avgLen += cellClean.length;
        const runs = parseInlineRuns(rawCell);
        for (const run of runs) {
          const isCodeRun = run.style === 'code' || run.style === 'codeBold';
          if (isCodeRun) {
            const cSize = Math.max(7.2, fontSize - 0.8);
            const cFont = run.style === 'codeBold' ? 'MonoBold' : 'MonoReg';
            // Measure shortest unbroken code chunk (or full code if single identifier without spaces)
            const parts = run.text.includes(' ') ? run.text.split(/\s+/) : [run.text];
            for (const p of parts) {
              const tw = fh.measureSegment(p, cFont, cSize, run.style === 'codeBold') + 6.5;
              if (tw > maxTokenW) maxTokenW = tw;
            }
          } else {
            const fName = i === 0 || run.style === 'bold' ? 'SansBold' : 'SansReg';
            const isB = i === 0 || run.style === 'bold';
            for (const tok of run.text.split(/\s+/)) {
              const tw = fh.measureSegment(tok, fName, fontSize, isB);
              if (tw > maxTokenW) maxTokenW = tw;
            }
          }
        }
      }
      avgLen = rows.length ? avgLen / rows.length : hClean.length;

      const isCompactCol =
        /^(STT|TT|Mã YC|Đơn vị|Phiên bản|Mốc .*|Quy đổi.*)$/i.test(hClean) ||
        (hClean.length <= 7 && maxLen <= 12);

      const minW = isCompactCol
        ? Math.max(hW, Math.min(maxTokenW + padX * 2 + 4, 72), 26)
        : Math.max(hW, Math.min(maxTokenW + padX * 2 + 5, contentWidth * 0.34), 54);

      const desiredW = isCompactCol
        ? minW
        : Math.max(minW, Math.min(avgLen * (fontSize * 0.56) + padX * 2, contentWidth * 0.65));

      return {minW, desiredW, isCompactCol};
    });

    // Distribute width proportionally respecting minW
    const sumMin = colSpecs.reduce((s, c) => s + c.minW, 0);
    let colWidths;
    if (sumMin >= contentWidth) {
      colWidths = colSpecs.map((c) => (c.minW / sumMin) * contentWidth);
    } else {
      const extraAvail = contentWidth - sumMin;
      const extraDesired = colSpecs.reduce((s, c) => s + Math.max(0, c.desiredW - c.minW), 0);
      if (extraDesired > 0) {
        colWidths = colSpecs.map(
          (c) => c.minW + (Math.max(0, c.desiredW - c.minW) / extraDesired) * extraAvail
        );
      } else {
        colWidths = colSpecs.map((c) => c.minW + extraAvail / colCount);
      }
    }

    const drawHeaderRow = (startY) => {
      const headerLayouts = headers.map((h, i) =>
        fh.layoutRichText(stripInlineMd(h), Math.max(14, colWidths[i] - padX * 2), {
          fontSize,
          defaultColor: COLORS.white,
          baseBold: true,
        })
      );
      const maxLines = Math.max(...headerLayouts.map((l) => l.length), 1);
      const headerH = maxLines * lineH + padY * 2;

      let cx = left;
      headers.forEach((_, i) => {
        doc
          .save()
          .rect(cx, startY, colWidths[i], headerH)
          .fillAndStroke(COLORS.crimson, COLORS.crimsonDark)
          .restore();

        const lines = headerLayouts[i];
        const textBlockH = lines.length * lineH;
        let ly = startY + (headerH - textBlockH) / 2;
        for (const ln of lines) {
          fh.drawRichLine(ln, cx + padX, ly, colWidths[i] - padX * 2, {
            align: alignments[i] || 'left',
            fontSize,
          });
          ly += lineH;
        }
        cx += colWidths[i];
      });
      return startY + headerH;
    };

    ensureSpace(64);
    let y = drawHeaderRow(doc.y);

    rows.forEach((row, rIdx) => {
      const cellLayouts = headers.map((_, i) =>
        fh.layoutRichText(row[i] || '', Math.max(14, colWidths[i] - padX * 2), {
          fontSize,
          defaultColor: COLORS.body,
          baseBold: i === 0 && !String(row[i] || '').includes('**') && colCount <= 4,
        })
      );
      const maxLines = Math.max(...cellLayouts.map((l) => l.length), 1);
      const rowH = maxLines * lineH + padY * 2;

      if (y + rowH > pageHeight - bottom) {
        addContentPage();
        y = drawHeaderRow(doc.y);
      }

      const bg = rIdx % 2 === 1 ? COLORS.parchment : COLORS.white;
      let cx = left;
      headers.forEach((_, i) => {
        doc
          .save()
          .rect(cx, y, colWidths[i], rowH)
          .fillAndStroke(bg, COLORS.border)
          .restore();

        let ly = y + padY;
        for (const ln of cellLayouts[i]) {
          fh.drawRichLine(ln, cx + padX, ly, colWidths[i] - padX * 2, {
            align: alignments[i] || 'left',
            fontSize,
          });
          ly += lineH;
        }
        cx += colWidths[i];
      });
      y += rowH;
    });

    doc.y = y + 10;
  }

  // ==================== FINALIZE: RENDER TOC + HEADERS/FOOTERS ====================

  function finalize() {
    return new Promise((resolve, reject) => {
      const range = doc.bufferedPageRange();
      const totalPages = range.count;

      // 1. Render Automatic Table of Contents on reserved TOC page(s)
      if (useCoverAndToc && tocStartPageIndex >= 0 && tocEntries.length > 0) {
        let tocPageOffset = 0;
        doc.switchToPage(tocStartPageIndex);
        let y = top + 6;

        doc.font('SerifBold').fontSize(15).fillColor(COLORS.crimsonDark);
        doc.text('MỤC LỤC', left, y, {width: contentWidth, align: 'center', characterSpacing: 1});
        y += 24;
        doc
          .moveTo(left + 160, y)
          .lineTo(left + contentWidth - 160, y)
          .lineWidth(1.2)
          .strokeColor(COLORS.goldAccent)
          .stroke();
        y += 18;

        for (const entry of tocEntries) {
          const isH2 = entry.level === 2;
          const rowH = isH2 ? 17.5 : 14.5;
          if (y + rowH > pageHeight - bottom - 6) {
            if (tocPageOffset + 1 < tocPagesReserved) {
              tocPageOffset++;
              doc.switchToPage(tocStartPageIndex + tocPageOffset);
              y = top + 12;
            } else {
              break;
            }
          }

          if (isH2 && y > top + 54) {
            y += 3;
          }

          const indent = isH2 ? 0 : 18;
          const fontName = isH2 ? 'SansBold' : 'SansReg';
          const fontSize = isH2 ? 9.4 : 8.7;
          const color = isH2 ? COLORS.crimsonDark : COLORS.body;
          const pageStr = String(entry.page);
          const pageW = fh.measureSegment(pageStr, 'SansBold', fontSize, true);

          // Truncate very long heading gently for single-line TOC cleanliness
          const maxTitleW = contentWidth - indent - pageW - 26;
          let displayTitle = entry.title;
          while (
            displayTitle.length > 10 &&
            fh.measureSegment(displayTitle, fontName, fontSize, isH2) > maxTitleW
          ) {
            displayTitle = displayTitle.slice(0, -2) + '…';
          }

          const titleW = fh.measureSegment(displayTitle, fontName, fontSize, isH2);
          fh.drawSegment(displayTitle, left + indent, y, fontName, fontSize, color, isH2);

          // Dotted leader line
          const dotStart = left + indent + titleW + 6;
          const dotEnd = left + contentWidth - pageW - 6;
          if (dotEnd > dotStart + 8) {
            doc
              .save()
              .moveTo(dotStart, y + fontSize - 1.2)
              .lineTo(dotEnd, y + fontSize - 1.2)
              .lineWidth(0.55)
              .dash(1, {space: 2.5})
              .strokeColor('#B8A98E')
              .stroke()
              .undash()
              .restore();
          }

          fh.drawSegment(
            pageStr,
            left + contentWidth - pageW,
            y,
            'SansBold',
            fontSize,
            isH2 ? COLORS.crimsonDark : COLORS.muted,
            true
          );

          y += rowH;
        }
      }

      // 2. Render Running Headers & Footers on all content pages
      for (let i = range.start; i < range.start + totalPages; i++) {
        // Skip Cover Page completely (Page 1 when useCoverAndToc = true)
        if (useCoverAndToc && i === 0) continue;

        doc.switchToPage(i);
        const prevTop = doc.page.margins.top;
        const prevBottom = doc.page.margins.bottom;
        doc.page.margins.top = 0;
        doc.page.margins.bottom = 0;

        // Running Header on all pages after Page 1
        if (i > 0) {
          const headerY = 24;
          fh.drawSegment(shortTitle, left, headerY, 'SansItalic', 7.8, COLORS.muted, false);
          const rightHeader = 'Trường Sĩ quan Công binh  ·  Phiên bản v1.0.0';
          const rhW = fh.measureSegment(rightHeader, 'SansReg', 7.8, false);
          fh.drawSegment(
            rightHeader,
            left + contentWidth - rhW,
            headerY,
            'SansReg',
            7.8,
            COLORS.muted,
            false
          );
          doc
            .moveTo(left, headerY + 13)
            .lineTo(left + contentWidth, headerY + 13)
            .lineWidth(0.55)
            .strokeColor(COLORS.border)
            .stroke();
        }

        // Running Footer
        const footerY = pageHeight - 32;
        doc
          .moveTo(left, footerY - 6)
          .lineTo(left + contentWidth, footerY - 6)
          .lineWidth(0.55)
          .strokeColor(COLORS.border)
          .stroke();

        fh.drawSegment(
          'Trường Sĩ quan Công binh — Phần mềm Quản lý Thể lực Quân nhân Nội bộ (v1.0.0)',
          left,
          footerY,
          'SansReg',
          7.6,
          COLORS.muted,
          false
        );

        const pageLabel = `Trang ${i + 1} / ${totalPages}`;
        const plW = fh.measureSegment(pageLabel, 'SansBold', 7.8, true);
        fh.drawSegment(
          pageLabel,
          left + contentWidth - plW,
          footerY,
          'SansBold',
          7.8,
          COLORS.crimsonDark,
          true
        );

        doc.page.margins.top = prevTop;
        doc.page.margins.bottom = prevBottom;
      }

      stream.on('finish', resolve);
      stream.on('error', reject);
      doc.end();
    });
  }

  return {h2, h3, para, bullet, callout, codeBlock, table, finalize};
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let cur = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (trimmed[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += trimmed[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseTableAlignments(sepLine) {
  return splitTableRow(sepLine).map((cell) => {
    const c = cell.replace(/\s+/g, '');
    if (c.startsWith(':') && c.endsWith(':')) return 'center';
    if (c.endsWith(':')) return 'right';
    return 'left';
  });
}

async function renderMarkdownToPdf(options) {
  const {mdPath, pdfPath, fallbackTitle, shortTitle, subtitle, classification, useCoverAndToc, tocPagesReserved} =
    options;
  const raw = fs.readFileSync(mdPath, 'utf8').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');

  let title = fallbackTitle;
  const metaLines = [];
  let startIdx = 0;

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
        metaLines.push([m[1].trim(), m[2].trim()]);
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

  const pdf = createAcademicPdfBuilder({
    outPath: pdfPath,
    docTitle: title,
    shortTitle,
    docSubtitle: subtitle,
    classification,
    metaLines,
    useCoverAndToc,
    tocPagesReserved,
  });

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
      i++;
      pdf.codeBlock(codeLines);
      continue;
    }

    // Markdown table
    if (line.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const headers = splitTableRow(line);
      const alignments = parseTableAlignments(lines[i + 1]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      pdf.table(headers, alignments, rows);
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

    // Bullet list (supports nested indent)
    const bulletMatch = rawLine.match(/^(\s*)[-*]\s+(.+)$/);
    if (bulletMatch) {
      const indentSpaces = bulletMatch[1].length;
      const isNested = indentSpaces >= 2;
      pdf.bullet(isNested ? '▪' : '•', bulletMatch[2].trim(), isNested ? 14 : 0);
      i++;
      continue;
    }

    // Numbered list
    const numMatch = rawLine.match(/^(\s*)(\d+\.)\s+(.+)$/);
    if (numMatch) {
      const indentSpaces = numMatch[1].length;
      pdf.bullet(numMatch[2], numMatch[3].trim(), indentSpaces >= 2 ? 14 : 0);
      i++;
      continue;
    }

    // Paragraph (join contiguous plain lines)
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
  console.log('Generated academic PDF:', pdfPath);
}

async function main() {
  fs.mkdirSync(RELEASE_DIR, {recursive: true});

  await renderMarkdownToPdf({
    mdPath: path.join(RELEASE_DIR, 'RELEASE_NOTES.md'),
    pdfPath: path.join(RELEASE_DIR, 'RELEASE_NOTES.pdf'),
    fallbackTitle: 'GHI CHÚ PHÁT HÀNH (RELEASE NOTES) — PHIÊN BẢN v1.2.0',
    shortTitle: 'Ghi chú Phát hành (Release Notes) v1.2.0',
    subtitle: 'Phần mềm Quản lý Thể lực Quân nhân Nội bộ — Trường Sĩ quan Công binh',
    classification: 'GHI CHÚ PHÁT HÀNH CHÍNH THỨC — PHIÊN BẢN v1.2.0',
    useCoverAndToc: false,
  });

  await renderMarkdownToPdf({
    mdPath: path.join(RELEASE_DIR, 'USER_MANUAL.md'),
    pdfPath: path.join(RELEASE_DIR, 'USER_MANUAL.pdf'),
    fallbackTitle: 'TÀI LIỆU HƯỚNG DẪN SỬ DỤNG PHẦN MỀM',
    shortTitle: 'Hướng dẫn Sử dụng Phần mềm (User Manual) v1.2.0',
    subtitle:
      'Hướng dẫn chi tiết 7 phân hệ chức năng, Phân tích & Báo cáo nâng cao v1.2.0 và bảng tra cứu đầy đủ ký hiệu, quy ước chấm điểm thể lực chuẩn QĐNDVN',
    classification: 'TÀI LIỆU HƯỚNG DẪN SỬ DỤNG — PHIÊN BẢN v1.2.0',
    useCoverAndToc: true,
    tocPagesReserved: 1,
  });

  await renderMarkdownToPdf({
    mdPath: path.join(RELEASE_DIR, 'THUYET_MINH_UNG_DUNG.md'),
    pdfPath: path.join(RELEASE_DIR, 'THUYET_MINH_UNG_DUNG.pdf'),
    fallbackTitle: 'BẢN THUYẾT MINH KỸ THUẬT ỨNG DỤNG',
    shortTitle: 'Bản Thuyết minh Kỹ thuật Ứng dụng v1.2.0',
    subtitle:
      'Hồ sơ kỹ thuật phần mềm xuyên suốt từ Phân tích Yêu cầu → Thiết kế Hệ thống → Cài đặt Mã nguồn → Kiểm thử & Phát hành',
    classification: 'BẢN THUYẾT MINH KỸ THUẬT — PHIÊN BẢN v1.2.0',
    useCoverAndToc: true,
    tocPagesReserved: 1,
  });
}

main().catch((err) => {
  console.error('Failed to generate PDFs:', err);
  process.exit(1);
});
