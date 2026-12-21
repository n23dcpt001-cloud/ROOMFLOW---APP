import { z } from 'zod';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isNonNegativeIntString = (value) => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return true; // cho phép để trống, mặc định xử lý là 0
  const num = Number(trimmed);
  return Number.isInteger(num) && num >= 0;
};

const isPositiveIntString = (value) => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return false;
  const num = Number(trimmed);
  return Number.isInteger(num) && num > 0;
};

const isValidDateString = (value) => {
  if (!DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
};

export const invoiceItemSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên khoản thu'),
  amount: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập số tiền')
    .refine(
      (val) => {
        const num = Number(val);
        return Number.isInteger(num) && num >= 0;
      },
      { message: 'Số tiền phải là số nguyên không âm' }
    ),
  description: z.string().max(255, 'Ghi chú tối đa 255 ký tự'),
});

export const createInvoiceSchema = (isEditing = false) =>
  z
    .object({
      contractId: z.string(),
      month: z.string().min(1, 'Vui lòng chọn tháng'),
      year: z.string().min(1, 'Vui lòng chọn năm'),
      invoiceCode: z.string().max(60, 'Mã hóa đơn tối đa 60 ký tự'),
      dueDate: z
        .string()
        .trim()
        .min(1, 'Vui lòng chọn hạn thanh toán')
        .refine(isValidDateString, {
          message: 'Hạn thanh toán không hợp lệ',
        }),
      roomCharge: z.string().refine(isNonNegativeIntString, {
        message: 'Tiền phòng phải là số nguyên không âm',
      }),
      electricCharge: z.string().refine(isNonNegativeIntString, {
        message: 'Tiền điện phải là số nguyên không âm',
      }),
      waterCharge: z.string().refine(isNonNegativeIntString, {
        message: 'Tiền nước phải là số nguyên không âm',
      }),
      extraFee: z.string().refine(isNonNegativeIntString, {
        message: 'Phí phát sinh phải là số nguyên không âm',
      }),
      items: z.array(invoiceItemSchema),
    })
    .superRefine((data, ctx) => {
      if (!isEditing && !data.contractId.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['contractId'],
          message: 'Vui lòng chọn hợp đồng',
        });
      }
    });

export const createPaymentSchema = (maxAmount = 0) =>
  z.object({
    amount: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập số tiền thanh toán')
      .refine(isPositiveIntString, {
        message: 'Số tiền thanh toán phải là số nguyên dương',
      })
      .refine(
        (val) => {
          if (maxAmount <= 0) return true;
          return Number(val) <= maxAmount;
        },
        {
          message: `Số tiền không được vượt quá ${Number(maxAmount || 0).toLocaleString('vi-VN')} đ`,
        }
      ),
    method: z.enum(['BANK_TRANSFER', 'CASH'], {
      message: 'Phương thức thanh toán không hợp lệ',
    }),
    paidAt: z
      .string()
      .trim()
      .min(1, 'Vui lòng chọn ngày thu')
      .refine(isValidDateString, {
        message: 'Ngày thu không hợp lệ',
      }),
    note: z.string().max(500, 'Ghi chú tối đa 500 ký tự'),
  });

export const reminderSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập email người nhận')
    .regex(EMAIL_REGEX, 'Địa chỉ email không hợp lệ'),
  message: z.string().max(2000, 'Lời nhắn tối đa 2.000 ký tự'),
});
