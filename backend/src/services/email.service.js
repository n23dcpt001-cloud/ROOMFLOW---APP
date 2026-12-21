const nodemailer = require('nodemailer');

let cachedTestAccount = null;

const createHttpError = (statusCode, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatCurrency = (value) =>
  `${Number(value || 0).toLocaleString('vi-VN')} đ`;

const formatDateDisplay = (value) => {
  if (!value) return '--';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '--';
  const ymd = d.toISOString().slice(0, 10);
  const [y, m, day] = ymd.split('-');
  return `${day}/${m}/${y}`;
};

const STATUS_LABEL_META = {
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

const hasSmtpCredentials = () =>
  Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

const getTransporter = async () => {
  if (hasSmtpCredentials()) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure =
      process.env.SMTP_SECURE === 'true' || port === 465;

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const from =
      process.env.MAIL_FROM ||
      `RoomFlow <${process.env.SMTP_USER}>`;

    return { transporter, from, mode: 'smtp' };
  }

  // Fallback sang Ethereal để test khi chưa cấu hình SMTP thật
  if (!cachedTestAccount) {
    cachedTestAccount = await nodemailer.createTestAccount();
  }

  const transporter = nodemailer.createTransport({
    host: cachedTestAccount.smtp.host,
    port: cachedTestAccount.smtp.port,
    secure: cachedTestAccount.smtp.secure,
    auth: {
      user: cachedTestAccount.user,
      pass: cachedTestAccount.pass,
    },
  });

  return {
    transporter,
    from: 'RoomFlow Demo <no-reply@roomflow.local>',
    mode: 'ethereal',
  };
};

const buildReminderEmailContent = ({
  invoice,
  paidAmount,
  remainingAmount,
  customMessage,
  landlordName,
}) => {
  const period = `${String(invoice.month).padStart(2, '0')}/${invoice.year}`;
  const roomNumber = invoice.room?.roomNumber || '--';
  const propertyName = invoice.room?.property?.name || 'Khu trọ RoomFlow';
  const tenantName = invoice.contract?.tenant?.fullName || 'Quý khách';
  const dueDateText = formatDateDisplay(invoice.dueDate);
  const statusMeta =
    STATUS_LABEL_META[invoice.status] || STATUS_LABEL_META.UNPAID;

  const isPaid = invoice.status === 'PAID' || remainingAmount <= 0;
  const subject = isPaid
    ? `[RoomFlow] Xác nhận đã thanh toán hóa đơn ${invoice.invoiceCode} - Kỳ ${period}`
    : `[RoomFlow] Nhắc thanh toán hóa đơn ${invoice.invoiceCode} - Phòng ${roomNumber} (Kỳ ${period})`;

  const extraRows = [];
  if (Array.isArray(invoice.items) && invoice.items.length > 0) {
    for (const item of invoice.items) {
      extraRows.push({
        label: item.description
          ? `${item.name} (${item.description})`
          : item.name,
        amount: item.amount,
      });
    }
  } else if (invoice.extraFee > 0) {
    extraRows.push({
      label: 'Phí phát sinh',
      amount: invoice.extraFee,
    });
  }

  const feeRowsHtml = [
    { label: 'Tiền thuê phòng', amount: invoice.roomCharge },
    { label: 'Tiền điện', amount: invoice.electricCharge },
    { label: 'Tiền nước', amount: invoice.waterCharge },
    ...extraRows,
  ]
    .map(
      (row) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #334155;">${escapeHtml(row.label)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: right; color: #0f172a; font-weight: 500;">${escapeHtml(formatCurrency(row.amount))}</td>
      </tr>`
    )
    .join('');

  const customNoteHtml = customMessage
    ? `
      <div style="margin: 16px 0; padding: 12px 14px; background: #f8fafc; border-left: 4px solid #4f46e5; border-radius: 6px; color: #334155; font-size: 14px; line-height: 1.5;">
        <strong>Lời nhắn từ chủ trọ:</strong><br />
        ${escapeHtml(customMessage).replace(/\n/g, '<br />')}
      </div>`
    : '';

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8" /></head>
<body style="margin: 0; padding: 24px; background-color: #f1f5f9; font-family: Arial, sans-serif; color: #0f172a;">
  <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
    <div style="background: #4f46e5; color: #ffffff; padding: 20px 24px;">
      <h1 style="margin: 0; font-size: 20px;">RoomFlow</h1>
      <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.9;">
        ${isPaid ? 'Xác nhận thanh toán hóa đơn' : 'Thông báo hóa đơn & nhắc hạn thanh toán'}
      </p>
    </div>

    <div style="padding: 24px;">
      <p style="margin: 0 0 12px; font-size: 15px;">Xin chào <strong>${escapeHtml(tenantName)}</strong>,</p>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6; color: #334155;">
        ${
          isPaid
            ? `Hệ thống xác nhận hóa đơn tiền trọ kỳ <strong>${escapeHtml(period)}</strong> của <strong>Phòng ${escapeHtml(roomNumber)} (${escapeHtml(propertyName)})</strong> đã được thanh toán đầy đủ.`
            : `Đây là thông báo chi tiết hóa đơn tiền trọ kỳ <strong>${escapeHtml(period)}</strong> của <strong>Phòng ${escapeHtml(roomNumber)} (${escapeHtml(propertyName)})</strong>. Vui lòng hoàn tất thanh toán trước ngày <strong>${escapeHtml(dueDateText)}</strong>.`
        }
      </p>

      <div style="margin-bottom: 16px; padding: 12px 14px; background: #f8fafc; border-radius: 8px; font-size: 13px; color: #334155;">
        <strong>Mã hóa đơn:</strong> ${escapeHtml(invoice.invoiceCode)} &nbsp;|&nbsp;
        <strong>Hạn thu:</strong> ${escapeHtml(dueDateText)} &nbsp;|&nbsp;
        <span style="display: inline-block; padding: 2px 8px; border-radius: 999px; background: ${statusMeta.bg}; color: ${statusMeta.color}; font-weight: 600; font-size: 12px;">
          ${escapeHtml(statusMeta.label)}
        </span>
      </div>

      ${customNoteHtml}

      <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 8px; border: 1px solid #e2e8f0;">
        <thead>
          <tr style="background: #f8fafc;">
            <th style="padding: 10px 12px; text-align: left; border-bottom: 1px solid #e2e8f0; color: #475569; font-size: 12px; text-transform: uppercase;">Khoản thu</th>
            <th style="padding: 10px 12px; text-align: right; border-bottom: 1px solid #e2e8f0; color: #475569; font-size: 12px; text-transform: uppercase;">Số tiền</th>
          </tr>
        </thead>
        <tbody>
          ${feeRowsHtml}
          <tr style="background: #f8fafc;">
            <td style="padding: 10px 12px; font-weight: 700;">Tổng cộng</td>
            <td style="padding: 10px 12px; text-align: right; font-weight: 700;">${escapeHtml(formatCurrency(invoice.totalAmount))}</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; color: #047857;">Đã thanh toán</td>
            <td style="padding: 8px 12px; text-align: right; color: #047857; font-weight: 600;">${escapeHtml(formatCurrency(paidAmount))}</td>
          </tr>
          <tr>
            <td style="padding: 10px 12px; color: #be123c; font-weight: 700; border-top: 1px solid #e2e8f0;">Còn phải thanh toán</td>
            <td style="padding: 10px 12px; text-align: right; color: #be123c; font-weight: 700; font-size: 16px; border-top: 1px solid #e2e8f0;">${escapeHtml(formatCurrency(remainingAmount))}</td>
          </tr>
        </tbody>
      </table>

      <p style="margin: 20px 0 0; font-size: 13px; color: #64748b; line-height: 1.5;">
        Nếu bạn đã thanh toán hoặc cần đối soát chỉ số điện nước, vui lòng phản hồi trực tiếp cho chủ trọ${landlordName ? ` (${escapeHtml(landlordName)})` : ''}.
      </p>
    </div>

    <div style="padding: 14px 24px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8; text-align: center;">
      Email được gửi tự động từ hệ thống quản lý nhà trọ RoomFlow.
    </div>
  </div>
</body>
</html>
  `.trim();

  const textLines = [
    `Xin chào ${tenantName},`,
    `Mã hóa đơn: ${invoice.invoiceCode} | Kỳ: ${period} | Phòng: ${roomNumber} (${propertyName})`,
    `Hạn thanh toán: ${dueDateText} | Trạng thái: ${statusMeta.label}`,
    `Tiền phòng: ${formatCurrency(invoice.roomCharge)}`,
    `Tiền điện: ${formatCurrency(invoice.electricCharge)}`,
    `Tiền nước: ${formatCurrency(invoice.waterCharge)}`,
    ...extraRows.map((row) => `${row.label}: ${formatCurrency(row.amount)}`),
    `Tổng cộng: ${formatCurrency(invoice.totalAmount)}`,
    `Đã thanh toán: ${formatCurrency(paidAmount)}`,
    `Còn phải thanh toán: ${formatCurrency(remainingAmount)}`,
    customMessage ? `Lời nhắn: ${customMessage}` : null,
  ].filter(Boolean);

  return { subject, html, text: textLines.join('\n') };
};

const sendInvoiceReminderEmail = async ({
  invoice,
  paidAmount,
  remainingAmount,
  recipientEmail,
  customMessage,
  landlordName,
}) => {
  try {
    const { transporter, from, mode } = await getTransporter();
    const { subject, html, text } = buildReminderEmailContent({
      invoice,
      paidAmount,
      remainingAmount,
      customMessage,
      landlordName,
    });

    const info = await transporter.sendMail({
      from,
      to: recipientEmail,
      subject,
      text,
      html,
    });

    const previewUrl =
      mode === 'ethereal' ? nodemailer.getTestMessageUrl(info) || null : null;

    return {
      messageId: info.messageId,
      to: recipientEmail,
      subject,
      mode,
      previewUrl,
    };
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(
      502,
      `Không thể gửi email: ${err.message || 'Vui lòng kiểm tra cấu hình SMTP hoặc kết nối mạng.'}`
    );
  }
};

module.exports = {
  sendInvoiceReminderEmail,
};
