const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const STATUS_META = {
  UNPAID: {
    label: 'Chưa thanh toán',
    bg: '#fef3c7',
    color: '#b45309',
  },
  PAID: {
    label: 'Đã thanh toán',
    bg: '#d1fae5',
    color: '#047857',
  },
  OVERDUE: {
    label: 'Quá hạn',
    bg: '#ffe4e6',
    color: '#be123c',
  },
};

const PAYMENT_METHOD_LABEL = {
  BANK_TRANSFER: 'Chuyển khoản',
  CASH: 'Tiền mặt',
};

const getFontCandidates = () => {
  const candidates = [];

  if (process.env.PDF_FONT_PATH) {
    candidates.push({
      regular: process.env.PDF_FONT_PATH,
      bold: process.env.PDF_FONT_BOLD_PATH || process.env.PDF_FONT_PATH,
    });
  }

  const localFontsDir = path.join(__dirname, '../assets/fonts');
  candidates.push(
    {
      regular: path.join(localFontsDir, 'Roboto-Regular.ttf'),
      bold: path.join(localFontsDir, 'Roboto-Bold.ttf'),
    },
    {
      regular: path.join(localFontsDir, 'DejaVuSans.ttf'),
      bold: path.join(localFontsDir, 'DejaVuSans-Bold.ttf'),
    },
    // Windows system fonts (đủ dấu tiếng Việt)
    {
      regular: 'C:\\Windows\\Fonts\\arial.ttf',
      bold: 'C:\\Windows\\Fonts\\arialbd.ttf',
    },
    {
      regular: 'C:\\Windows\\Fonts\\tahoma.ttf',
      bold: 'C:\\Windows\\Fonts\\tahomabd.ttf',
    },
    {
      regular: 'C:\\Windows\\Fonts\\segoeui.ttf',
      bold: 'C:\\Windows\\Fonts\\segoeuib.ttf',
    },
    {
      regular: 'C:\\Windows\\Fonts\\times.ttf',
      bold: 'C:\\Windows\\Fonts\\timesbd.ttf',
    },
    // Linux / macOS system fonts (khi deploy)
    {
      regular: '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      bold: '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    },
    {
      regular: '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
      bold: '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    },
    {
      regular: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
      bold: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    },
    {
      regular: '/System/Library/Fonts/Supplemental/Arial.ttf',
      bold: '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    }
  );

  return candidates;
};

const resolveFonts = () => {
  const candidates = getFontCandidates();
  for (const pair of candidates) {
    if (pair.regular && fs.existsSync(pair.regular)) {
      const boldPath =
        pair.bold && fs.existsSync(pair.bold) ? pair.bold : pair.regular;
      return {
        regular: pair.regular,
        bold: boldPath,
        isCustom: true,
      };
    }
  }

  return {
    regular: 'Helvetica',
    bold: 'Helvetica-Bold',
    isCustom: false,
  };
};

const stripVietnamese = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');

const safeText = (value, isCustomFont) => {
  const str = String(value ?? '');
  return isCustomFont ? str : stripVietnamese(str);
};

const formatCurrency = (value, isCustomFont) => {
  const unit = isCustomFont ? 'đ' : 'VND';
  return `${Number(value || 0).toLocaleString('vi-VN')} ${unit}`;
};

const formatDateDisplay = (value) => {
  if (!value) return '--';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '--';
  const ymd = d.toISOString().slice(0, 10);
  const [y, m, day] = ymd.split('-');
  return `${day}/${m}/${y}`;
};

const formatNowDisplay = () => {
  try {
    return new Date().toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return formatDateDisplay(new Date());
  }
};

const ensureSpace = (doc, neededHeight) => {
  const bottomLimit = doc.page.height - doc.page.margins.bottom;
  if (doc.y + neededHeight > bottomLimit) {
    doc.addPage();
    doc.x = doc.page.margins.left;
  }
};

const generateInvoicePdfBuffer = ({
  invoice,
  paidAmount,
  remainingAmount,
  utilityReading,
}) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    const fontInfo = resolveFonts();
    const t = (text) => safeText(text, fontInfo.isCustom);
    const money = (value) => formatCurrency(value, fontInfo.isCustom);

    const period = `${String(invoice.month).padStart(2, '0')}/${invoice.year}`;
    const roomNumber = invoice.room?.roomNumber || '--';
    const floorText =
      invoice.room?.floor !== undefined && invoice.room?.floor !== null
        ? `Tầng ${invoice.room.floor}`
        : '--';
    const propertyName = invoice.room?.property?.name || 'Khu trọ RoomFlow';
    const propertyAddress = invoice.room?.property?.address || '--';
    const tenantName = invoice.contract?.tenant?.fullName || '--';
    const tenantPhone = invoice.contract?.tenant?.phone || '--';
    const tenantEmail = invoice.contract?.tenant?.email || '--';
    const statusMeta = STATUS_META[invoice.status] || STATUS_META.UNPAID;

    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Hoa don ${invoice.invoiceCode}`,
        Author: 'RoomFlow',
        Subject: `Hoa don tien phong ky ${period} - Phong ${roomNumber}`,
      },
    });

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    try {
      let FONT_REGULAR = 'Helvetica';
      let FONT_BOLD = 'Helvetica-Bold';

      if (fontInfo.isCustom) {
        doc.registerFont('RF_Regular', fontInfo.regular);
        doc.registerFont('RF_Bold', fontInfo.bold);
        FONT_REGULAR = 'RF_Regular';
        FONT_BOLD = 'RF_Bold';
      }

      const margin = doc.page.margins.left;
      const contentWidth =
        doc.page.width - doc.page.margins.left - doc.page.margins.right;

      // ===== 1. HEADER BANNER =====
      doc.rect(0, 0, doc.page.width, 96).fill('#4f46e5');

      doc
        .font(FONT_BOLD)
        .fontSize(22)
        .fillColor('#ffffff')
        .text('RoomFlow', margin, 26, { width: 220 });

      doc
        .font(FONT_REGULAR)
        .fontSize(9.5)
        .fillColor('#e0e7ff')
        .text(t('HỆ THỐNG QUẢN LÝ NHÀ TRỌ'), margin, 54, { width: 220 });

      doc
        .font(FONT_BOLD)
        .fontSize(15)
        .fillColor('#ffffff')
        .text(t('HÓA ĐƠN TIỀN PHÒNG'), margin, 24, {
          width: contentWidth,
          align: 'right',
        });

      doc
        .font(FONT_REGULAR)
        .fontSize(10)
        .fillColor('#e0e7ff')
        .text(t(`Mã HĐ: ${invoice.invoiceCode}`), margin, 46, {
          width: contentWidth,
          align: 'right',
        })
        .text(t(`Kỳ thu: Tháng ${period}`), margin, 62, {
          width: contentWidth,
          align: 'right',
        });

      // ===== 2. STATUS & DATE STRIP =====
      let currentY = 114;
      doc
        .font(FONT_REGULAR)
        .fontSize(10)
        .fillColor('#334155')
        .text(
          t(`Ngày lập: ${formatDateDisplay(invoice.createdAt)}`),
          margin,
          currentY + 4,
          { width: 170 }
        )
        .text(
          t(`Hạn thanh toán: ${formatDateDisplay(invoice.dueDate)}`),
          margin + 170,
          currentY + 4,
          { width: 200 }
        );

      const badgeWidth = 118;
      const badgeHeight = 22;
      const badgeX = doc.page.width - margin - badgeWidth;
      doc
        .roundedRect(badgeX, currentY, badgeWidth, badgeHeight, 11)
        .fill(statusMeta.bg);

      doc
        .font(FONT_BOLD)
        .fontSize(9.5)
        .fillColor(statusMeta.color)
        .text(t(statusMeta.label), badgeX, currentY + 5, {
          width: badgeWidth,
          align: 'center',
        });

      currentY += 36;

      // ===== 3. INFO BOX (2 COLUMNS) =====
      const boxPadding = 12;
      const colGap = 20;
      const infoColWidth = (contentWidth - boxPadding * 2 - colGap) / 2;

      const leftLines = [
        { label: 'Khu trọ', value: propertyName },
        { label: 'Địa chỉ', value: propertyAddress },
        { label: 'Phòng', value: `Phòng ${roomNumber} (${floorText})` },
        { label: 'Hợp đồng', value: `#${invoice.contractId}` },
      ];
      const rightLines = [
        { label: 'Người thuê', value: tenantName },
        { label: 'Số điện thoại', value: tenantPhone },
        { label: 'Email', value: tenantEmail },
      ];

      doc.font(FONT_REGULAR).fontSize(9.5);
      const measureColumnHeight = (lines) => {
        let total = 18; // Title height
        for (const line of lines) {
          total +=
            doc.heightOfString(t(`${line.label}: ${line.value}`), {
              width: infoColWidth,
            }) + 4;
        }
        return total;
      };

      const infoBoxHeight =
        Math.max(
          measureColumnHeight(leftLines),
          measureColumnHeight(rightLines)
        ) +
        boxPadding * 2;

      doc
        .roundedRect(margin, currentY, contentWidth, infoBoxHeight, 8)
        .fillAndStroke('#f8fafc', '#e2e8f0');

      const leftX = margin + boxPadding;
      const rightX = leftX + infoColWidth + colGap;

      doc
        .font(FONT_BOLD)
        .fontSize(9.5)
        .fillColor('#4f46e5')
        .text(t('THÔNG TIN PHÒNG & KHU TRỌ'), leftX, currentY + boxPadding, {
          width: infoColWidth,
        });

      let leftY = currentY + boxPadding + 18;
      for (const line of leftLines) {
        const lineText = t(`${line.label}: ${line.value}`);
        doc
          .font(FONT_REGULAR)
          .fontSize(9.5)
          .fillColor('#1e293b')
          .text(lineText, leftX, leftY, { width: infoColWidth });
        leftY += doc.heightOfString(lineText, { width: infoColWidth }) + 4;
      }

      doc
        .font(FONT_BOLD)
        .fontSize(9.5)
        .fillColor('#4f46e5')
        .text(t('THÔNG TIN NGƯỜI THUÊ'), rightX, currentY + boxPadding, {
          width: infoColWidth,
        });

      let rightY = currentY + boxPadding + 18;
      for (const line of rightLines) {
        const lineText = t(`${line.label}: ${line.value}`);
        doc
          .font(FONT_REGULAR)
          .fontSize(9.5)
          .fillColor('#1e293b')
          .text(lineText, rightX, rightY, { width: infoColWidth });
        rightY += doc.heightOfString(lineText, { width: infoColWidth }) + 4;
      }

      doc.y = currentY + infoBoxHeight + 18;
      doc.x = margin;

      // ===== 4. COST BREAKDOWN TABLE =====
      const electricPrice = invoice.contract?.electricityPrice ?? 0;
      const waterPrice = invoice.contract?.waterPrice ?? 0;

      let electricNote = 'Theo hóa đơn';
      let waterNote = 'Theo hóa đơn';

      if (utilityReading) {
        const electricUsed = Math.max(
          0,
          Number(utilityReading.electricNew) -
            Number(utilityReading.electricOld)
        );
        const waterUsed = Math.max(
          0,
          Number(utilityReading.waterNew) - Number(utilityReading.waterOld)
        );
        electricNote = `${utilityReading.electricOld} → ${utilityReading.electricNew} (${electricUsed} kWh × ${money(electricPrice)})`;
        waterNote = `${utilityReading.waterOld} → ${utilityReading.waterNew} (${waterUsed} m³ × ${money(waterPrice)})`;
      }

      const feeRows = [
        {
          name: 'Tiền thuê phòng',
          detail: `Kỳ ${period}`,
          amount: invoice.roomCharge,
        },
        {
          name: 'Tiền điện',
          detail: electricNote,
          amount: invoice.electricCharge,
        },
        {
          name: 'Tiền nước',
          detail: waterNote,
          amount: invoice.waterCharge,
        },
      ];

      if (Array.isArray(invoice.items) && invoice.items.length > 0) {
        for (const item of invoice.items) {
          feeRows.push({
            name: item.name,
            detail: item.description || 'Phí phát sinh',
            amount: item.amount,
          });
        }
      } else if (invoice.extraFee > 0) {
        feeRows.push({
          name: 'Phí phát sinh',
          detail: 'Tổng hợp phụ phí',
          amount: invoice.extraFee,
        });
      }

      doc
        .font(FONT_BOLD)
        .fontSize(11)
        .fillColor('#0f172a')
        .text(t('CHI TIẾT CÁC KHOẢN THU'), margin, doc.y);
      doc.y += 8;

      const feeCol1 = 155;
      const feeCol3 = 120;
      const feeCol2 = contentWidth - feeCol1 - feeCol3;

      const drawFeeHeader = () => {
        const hY = doc.y;
        doc
          .rect(margin, hY, contentWidth, 26)
          .fill('#f1f5f9');
        doc.font(FONT_BOLD).fontSize(9.5).fillColor('#475569');
        doc.text(t('Khoản thu'), margin + 10, hY + 8, { width: feeCol1 - 14 });
        doc.text(t('Chi tiết / Chỉ số'), margin + feeCol1 + 4, hY + 8, {
          width: feeCol2 - 8,
        });
        doc.text(t('Thành tiền'), margin + feeCol1 + feeCol2, hY + 8, {
          width: feeCol3 - 10,
          align: 'right',
        });
        doc.y = hY + 26;
      };

      drawFeeHeader();

      for (let i = 0; i < feeRows.length; i += 1) {
        const row = feeRows[i];
        doc.font(FONT_REGULAR).fontSize(9.5);
        const h1 = doc.heightOfString(t(row.name), { width: feeCol1 - 14 });
        const h2 = doc.heightOfString(t(row.detail), { width: feeCol2 - 8 });
        const rowHeight = Math.max(h1, h2, 14) + 14;

        ensureSpace(doc, rowHeight + 10);
        const rY = doc.y;

        if (i % 2 === 1) {
          doc.rect(margin, rY, contentWidth, rowHeight).fill('#f8fafc');
        }

        doc
          .font(FONT_BOLD)
          .fontSize(9.5)
          .fillColor('#0f172a')
          .text(t(row.name), margin + 10, rY + 7, { width: feeCol1 - 14 });

        doc
          .font(FONT_REGULAR)
          .fontSize(9)
          .fillColor('#475569')
          .text(t(row.detail), margin + feeCol1 + 4, rY + 7, {
            width: feeCol2 - 8,
          });

        doc
          .font(FONT_REGULAR)
          .fontSize(9.5)
          .fillColor('#0f172a')
          .text(money(row.amount), margin + feeCol1 + feeCol2, rY + 7, {
            width: feeCol3 - 10,
            align: 'right',
          });

        doc
          .moveTo(margin, rY + rowHeight)
          .lineTo(margin + contentWidth, rY + rowHeight)
          .lineWidth(0.5)
          .strokeColor('#e2e8f0')
          .stroke();

        doc.y = rY + rowHeight;
      }

      // ===== 5. TOTALS SUMMARY =====
      doc.y += 12;
      ensureSpace(doc, 90);

      const sumWidth = 260;
      const sumX = doc.page.width - margin - sumWidth;
      const sumStartY = doc.y;

      doc
        .roundedRect(sumX, sumStartY, sumWidth, 82, 8)
        .fillAndStroke('#f8fafc', '#e2e8f0');

      const drawSummaryRow = (label, value, offsetY, options = {}) => {
        doc
          .font(options.bold ? FONT_BOLD : FONT_REGULAR)
          .fontSize(options.size || 10)
          .fillColor(options.color || '#334155')
          .text(t(label), sumX + 14, sumStartY + offsetY, { width: 120 });

        doc
          .font(options.bold ? FONT_BOLD : FONT_REGULAR)
          .fontSize(options.valueSize || options.size || 10)
          .fillColor(options.valueColor || options.color || '#0f172a')
          .text(value, sumX + 130, sumStartY + offsetY, {
            width: sumWidth - 144,
            align: 'right',
          });
      };

      drawSummaryRow('Tổng cộng:', money(invoice.totalAmount), 12, {
        bold: true,
        color: '#0f172a',
      });
      drawSummaryRow('Đã thanh toán:', money(paidAmount), 34, {
        color: '#047857',
      });

      doc
        .moveTo(sumX + 14, sumStartY + 52)
        .lineTo(sumX + sumWidth - 14, sumStartY + 52)
        .lineWidth(0.5)
        .strokeColor('#cbd5e1')
        .stroke();

      drawSummaryRow('Còn lại:', money(remainingAmount), 58, {
        bold: true,
        color: remainingAmount > 0 ? '#be123c' : '#047857',
        valueSize: 11.5,
      });

      doc.y = sumStartY + 98;
      doc.x = margin;

      // ===== 6. PAYMENT HISTORY =====
      if (Array.isArray(invoice.payments) && invoice.payments.length > 0) {
        ensureSpace(doc, 72);
        doc
          .font(FONT_BOLD)
          .fontSize(11)
          .fillColor('#0f172a')
          .text(
            t(`LỊCH SỬ THANH TOÁN (${invoice.payments.length})`),
            margin,
            doc.y
          );
        doc.y += 8;

        const pCol1 = 95;
        const pCol2 = 105;
        const pCol4 = 115;
        const pCol3 = contentWidth - pCol1 - pCol2 - pCol4;

        const phY = doc.y;
        doc.rect(margin, phY, contentWidth, 24).fill('#f1f5f9');
        doc.font(FONT_BOLD).fontSize(9).fillColor('#475569');
        doc.text(t('Ngày thu'), margin + 10, phY + 7, { width: pCol1 - 12 });
        doc.text(t('Phương thức'), margin + pCol1, phY + 7, { width: pCol2 });
        doc.text(t('Ghi chú'), margin + pCol1 + pCol2, phY + 7, {
          width: pCol3,
        });
        doc.text(t('Số tiền'), margin + pCol1 + pCol2 + pCol3, phY + 7, {
          width: pCol4 - 10,
          align: 'right',
        });
        doc.y = phY + 24;

        for (const p of invoice.payments) {
          const noteText = p.note || '--';
          const methodText = PAYMENT_METHOD_LABEL[p.method] || p.method;
          doc.font(FONT_REGULAR).fontSize(9);
          const rowHeight =
            Math.max(
              doc.heightOfString(t(noteText), { width: pCol3 - 6 }),
              13
            ) + 12;

          ensureSpace(doc, rowHeight + 8);
          const py = doc.y;

          doc
            .font(FONT_REGULAR)
            .fontSize(9)
            .fillColor('#1e293b')
            .text(formatDateDisplay(p.paidAt), margin + 10, py + 6, {
              width: pCol1 - 12,
            })
            .text(t(methodText), margin + pCol1, py + 6, { width: pCol2 })
            .text(t(noteText), margin + pCol1 + pCol2, py + 6, {
              width: pCol3 - 6,
            });

          doc
            .font(FONT_BOLD)
            .fontSize(9)
            .fillColor('#047857')
            .text(
              `+${money(p.amount)}`,
              margin + pCol1 + pCol2 + pCol3,
              py + 6,
              { width: pCol4 - 10, align: 'right' }
            );

          doc
            .moveTo(margin, py + rowHeight)
            .lineTo(margin + contentWidth, py + rowHeight)
            .lineWidth(0.5)
            .strokeColor('#e2e8f0')
            .stroke();

          doc.y = py + rowHeight;
        }

        doc.y += 16;
      }

      // ===== 7. SIGNATURE & FOOTER =====
      ensureSpace(doc, 96);
      const sigY = doc.y + 12;
      const halfWidth = contentWidth / 2;

      doc
        .font(FONT_BOLD)
        .fontSize(10)
        .fillColor('#0f172a')
        .text(t('Người lập hóa đơn'), margin, sigY, {
          width: halfWidth,
          align: 'center',
        })
        .text(t('Người thuê phòng'), margin + halfWidth, sigY, {
          width: halfWidth,
          align: 'center',
        });

      doc
        .font(FONT_REGULAR)
        .fontSize(8.5)
        .fillColor('#64748b')
        .text(t('(Ký và ghi rõ họ tên)'), margin, sigY + 16, {
          width: halfWidth,
          align: 'center',
        })
        .text(t('(Ký và ghi rõ họ tên)'), margin + halfWidth, sigY + 16, {
          width: halfWidth,
          align: 'center',
        });

      doc
        .font(FONT_REGULAR)
        .fontSize(8.5)
        .fillColor('#94a3b8')
        .text(
          t(`Hóa đơn được xuất tự động từ RoomFlow lúc ${formatNowDisplay()}.`),
          margin,
          sigY + 68,
          { width: contentWidth, align: 'center' }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });

module.exports = {
  generateInvoicePdfBuffer,
};
